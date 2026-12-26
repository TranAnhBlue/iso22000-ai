import asyncio
import logging
import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from app.core.database import SessionLocal
from app.core.dependencies import get_current_user
from app.core.migrations import run_migrations
from app.modules.dashboard.alert_dispatcher import (
    dispatch_outbox_items,
    run_sla_escalation_pass,
)
from app.modules import (
    auth,
    organization,
    documents,
    haccp,
    capa,
    audits,
    dashboard,
    forms,
)
from app.modules.ingestion import ingestion_router, ai_router
from app.modules.dashboard.alert_router import alerts_router
from app.modules.dashboard.pilot_router import pilot_router

async def _alert_background_worker(interval_seconds: int) -> None:
    """Periodically escalate overdue Level 2 alerts to Level 3 and dispatch outbox."""
    while True:
        try:
            await asyncio.sleep(interval_seconds)
            db = SessionLocal()
            try:
                esc = run_sla_escalation_pass(db)
                disp = dispatch_outbox_items(db)
                if esc["escalated_count"] or disp["retried_count"]:
                    logger.info(
                        "[ALERT WORKER] escalated=%s, dispatched=%s (sent=%s, failed=%s)",
                        esc["escalated_count"],
                        disp["retried_count"],
                        disp["sent_count"],
                        disp["failed_count"],
                    )
            finally:
                db.close()
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.warning(f"[ALERT WORKER] cycle error: {exc}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Đồng bộ schema và chạy migrations tự động khi khởi động
    run_migrations()
    worker_task = None
    enable_worker = os.getenv("ENABLE_ALERT_WORKER", "true").strip().lower() in {"1", "true", "yes"}
    if enable_worker and not os.getenv("PYTEST_CURRENT_TEST"):
        interval = max(15, int(os.getenv("ALERT_WORKER_INTERVAL_SECONDS", "60")))
        worker_task = asyncio.create_task(_alert_background_worker(interval))
    try:
        yield
    finally:
        if worker_task is not None:
            worker_task.cancel()
            try:
                await worker_task
            except asyncio.CancelledError:
                pass

app = FastAPI(
    title="WCERT ISO 22000:2018 FSMS API",
    version="1.0.0",
    lifespan=lifespan,
)

logger = logging.getLogger("uvicorn.error")

# Đọc cấu hình origins từ biến môi trường nếu có
custom_origins = os.getenv("CORS_ORIGINS", "").split(",")
allowed_origins_list = [
    "http://localhost:8080",
    "http://127.0.0.1:8080",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://iso22000-ai.vercel.app",
]
for o in custom_origins:
    cleaned = o.strip()
    if cleaned and cleaned not in allowed_origins_list:
        allowed_origins_list.append(cleaned)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception(f"[INTERNAL SERVER ERROR] {request.method} {request.url.path}: {exc}")
    
    # Trong môi trường production, không để lộ cấu trúc DB hoặc runtime exception
    is_prod = os.getenv("ENVIRONMENT", "production").lower() == "production"
    error_msg = "Đã xảy ra lỗi máy chủ nội bộ. Vui lòng thử lại sau." if is_prod else f"Lỗi máy chủ: {str(exc)}"

    origin = request.headers.get("origin")
    cors_headers = {}
    if origin and (origin in allowed_origins_list or "*" in allowed_origins_list):
        cors_headers["Access-Control-Allow-Origin"] = origin
        cors_headers["Access-Control-Allow-Credentials"] = "true"
        cors_headers["Access-Control-Allow-Methods"] = "*"
        cors_headers["Access-Control-Allow-Headers"] = "*"
    elif "*" in allowed_origins_list:
        cors_headers["Access-Control-Allow-Origin"] = "*"

    return JSONResponse(
        status_code=500,
        content={"detail": error_msg},
        headers=cors_headers,
    )

# Router xác thực công khai (login, register, departments)
app.include_router(auth.router, prefix="/api/v1")
app.include_router(auth.router, prefix="", tags=["Authentication Direct Fallback"])

# Áp dụng xác thực mặc định (JWT Bearer Token) cho toàn bộ endpoint nghiệp vụ /api/v1.
# Khai báo tập trung giúp tránh vô tình bỏ sót dependency khi bổ sung module mới.
default_auth = [Depends(get_current_user)]
protected_router_specs = (
    (organization.router, "/api/v1", None),
    (documents.router, "/api/v1", None),
    (haccp.router, "/api/v1", None),
    (capa.router, "/api/v1/capa", ["CAPA & Non-Conformance"]),
    (audits.router, "/api/v1/audits", ["Internal Audit & Training"]),
    (dashboard.router, "/api/v1/dashboard", ["Executive Dashboard & Alerts"]),
    (forms.router, "/api/v1", None),
    (ingestion_router, "/api/v1", None),
    (ai_router, "/api/v1", None),
    (alerts_router, "/api/v1", None),
    (pilot_router, "/api/v1", None),
)

for router, prefix, tags in protected_router_specs:
    include_options = {"prefix": prefix, "dependencies": default_auth}
    if tags:
        include_options["tags"] = tags
    app.include_router(router, **include_options)

@app.get("/")
def root():
    return {
        "status": "online",
        "app": "WCERT ISO 22000 FSMS Backend API",
        "version": "1.0.0",
        "docs": "/docs",
    }

@app.get("/health")
def health():
    return {"status": "healthy"}
