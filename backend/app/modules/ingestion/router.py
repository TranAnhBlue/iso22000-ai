from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.authorization import AuthContext
from app.core.database import get_db
from app.core.dependencies import get_auth_context, require_permissions
from app.core.repository import TenantRepository, parse_tenant_uuid
from app.modules.haccp.measurement_service import record_ccp_measurement_atomic
from app.modules.haccp.models import CCPDefinition
from app.modules.ingestion.ml_predictor import replay_trend_predictions
from app.modules.ingestion.models import AIDecision, AISuggestion, OcrJob, SourceConnector
from app.modules.ingestion.rag_service import index_document_chunks, query_rag_suggestion
from app.modules.ingestion.schemas import (
    AIDecisionRequest,
    AISuggestionOut,
    AISuggestionRequest,
    AdapterMeasurementIn,
    DocumentIndexRequest,
    OcrJobConfirmRequest,
    OcrJobCreate,
    OcrJobOut,
    PredictionReplayRequest,
    PredictionReplayResponse,
)

ingestion_router = APIRouter(prefix="/ingestion", tags=["OCR & Source Adapters"])
ai_router = APIRouter(prefix="/ai", tags=["SLM + RAG Assistant"])


def _extract_ocr_fields(raw_text: Optional[str], ccp: CCPDefinition, batch_hint: Optional[str]) -> tuple[Dict[str, Any], List[str], float]:
    text = (raw_text or "").strip()
    suspect: List[str] = []
    confidence = 0.92

    # Parse numeric value (supports negative signs like -18.5)
    num_match = re.search(r"(-?\d+(?:[.,]\d+)?)", text)
    if num_match:
        val_str = num_match.group(1).replace(",", ".")
        measured_value: Optional[float] = float(val_str)
    else:
        measured_value = None
        suspect.append("measured_value")
        confidence = 0.45

    # Parse unit
    unit_match = re.search(r"(°\s*[CF]|deg[CF]|ppm|mg/L|kg|g|min|s)\b", text, re.IGNORECASE)
    target_unit = (ccp.critical_limit or {}).get("unit", "°C") if isinstance(ccp.critical_limit, dict) else "°C"
    extracted_unit = unit_match.group(1).replace(" ", "") if unit_match else target_unit
    if not unit_match or extracted_unit.lower() != target_unit.lower():
        suspect.append("unit")
        confidence = min(confidence, 0.68)

    # Flag negative or blurry indicators for QC verification
    if any(marker in text.lower() for marker in ["?", "mờ", "blur", "unclear"]):
        if "measured_value" not in suspect:
            suspect.append("measured_value")
        confidence = min(confidence, 0.55)

    batch_match = re.search(r"(?:ME|LOT|BATCH)[-_]?[A-Z0-9-]+", text, re.IGNORECASE)
    batch_number = batch_match.group(0).upper() if batch_match else (batch_hint or "PENDING-BATCH")
    if not batch_match and not batch_hint:
        suspect.append("batch_number")

    return (
        {
            "batch_number": batch_number,
            "measured_value": measured_value,
            "unit": extracted_unit,
        },
        suspect,
        confidence,
    )


@ingestion_router.post("/ocr-jobs", response_model=OcrJobOut, status_code=status.HTTP_202_ACCEPTED)
def create_ocr_job(
    payload: OcrJobCreate,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("ccp:record", "ocr:verify")),
):
    ccp = db.get(CCPDefinition, payload.ccp_id)
    if not ccp:
        raise HTTPException(status_code=404, detail="Không tìm thấy điểm kiểm soát CCP.")

    tenant_uuid = uuid.UUID(ctx.tenant_id) if ctx.tenant_id else None
    extracted, suspect, conf = _extract_ocr_fields(payload.raw_text, ccp, payload.batch_number_hint)

    job = OcrJob(
        tenant_id=tenant_uuid,
        ccp_id=ccp.ccp_id,
        image_url=payload.image_url,
        raw_text=payload.raw_text,
        status="EXTRACTED",
        extracted_fields=extracted,
        suspect_fields=suspect,
        confidence=conf,
        created_by=uuid.UUID(ctx.user_id) if ctx.user_id else None,
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return job


@ingestion_router.get("/ocr-jobs/{job_id}", response_model=OcrJobOut)
def get_ocr_job(
    job_id: uuid.UUID,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    job = db.get(OcrJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ trong phạm vi truy cập.")
    if ctx.tenant_id and job.tenant_id and str(job.tenant_id) != str(ctx.tenant_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ trong phạm vi truy cập.")
    return job


@ingestion_router.post("/ocr-jobs/{job_id}/confirm")
def confirm_ocr_job(
    job_id: uuid.UUID,
    payload: OcrJobConfirmRequest,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("ocr:verify")),
):
    job = db.get(OcrJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ OCR.")
    if ctx.tenant_id and job.tenant_id and str(job.tenant_id) != str(ctx.tenant_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ OCR trong phạm vi doanh nghiệp.")

    ccp = db.get(CCPDefinition, job.ccp_id)
    if not ccp:
        raise HTTPException(status_code=404, detail="Không tìm thấy điểm kiểm soát CCP.")

    log, nc_id, event_ids = record_ccp_measurement_atomic(
        db,
        ctx=ctx,
        ccp=ccp,
        batch_number=payload.batch_number,
        measured_value=payload.measured_value,
        unit=payload.unit,
        test_time=payload.test_time,
        source="OCR",
        idempotency_key=f"ocr:{job.job_id}",
        evidence_urls=[job.image_url] if job.image_url else None,
        deviation_action=payload.deviation_action,
        notes=payload.reason or f"Xác minh OCR từ job {job.job_id}",
        verification_status="VERIFIED",
    )

    job.status = "CONFIRMED"
    job.verified_by = uuid.UUID(ctx.user_id) if ctx.user_id else None
    job.confirmed_log_id = log.log_id
    db.commit()

    return {
        "job_id": str(job.job_id),
        "log_id": str(log.log_id),
        "status": log.status,
        "measured_value": float(log.measured_value),
        "unit": log.unit,
        "nc_id": str(nc_id) if nc_id else None,
        "verification_status": log.verification_status,
    }


@ingestion_router.post("/measurements", status_code=status.HTTP_201_CREATED)
def ingest_external_measurement(
    payload: AdapterMeasurementIn,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("ccp:record", "integration:configure")),
):
    ccp = None
    if payload.ccp_id:
        ccp = db.get(CCPDefinition, payload.ccp_id)
    elif payload.ccp_code:
        ccp = db.query(CCPDefinition).filter(CCPDefinition.ccp_code == payload.ccp_code).first()
    if not ccp:
        raise HTTPException(status_code=404, detail="Không tìm thấy điểm kiểm soát CCP đích.")

    log, nc_id, _ = record_ccp_measurement_atomic(
        db,
        ctx=ctx,
        ccp=ccp,
        batch_number=payload.batch_number,
        measured_value=payload.measured_value,
        unit=payload.unit,
        test_time=payload.test_time,
        source="API",
        idempotency_key=f"{payload.source_code}:{payload.source_record_id}",
        material_source=payload.material_source,
        material_lot_code=payload.material_lot_code,
        device_code=payload.device_code,
        dataset_tag=payload.dataset_tag,
        verification_status="PENDING",
    )

    tenant_uuid = uuid.UUID(ctx.tenant_id) if ctx.tenant_id else None
    conn = (
        db.query(SourceConnector)
        .filter(SourceConnector.source_code == payload.source_code, SourceConnector.tenant_id == tenant_uuid)
        .first()
    )
    if not conn:
        conn = SourceConnector(
            tenant_id=tenant_uuid,
            source_code=payload.source_code,
            source_name=f"Connector {payload.source_code}",
            last_checkpoint=payload.source_record_id,
        )
        db.add(conn)
    else:
        conn.last_checkpoint = payload.source_record_id
    db.commit()

    return {
        "log_id": str(log.log_id),
        "source_record_id": payload.source_record_id,
        "status": log.status,
        "nc_id": str(nc_id) if nc_id else None,
        "checkpoint": payload.source_record_id,
    }


class SourceConnectorIn(BaseModel):
    source_code: str
    source_name: str
    endpoint_url: Optional[str] = None
    unit_mapping: Optional[Dict[str, str]] = None
    status: str = "ACTIVE"


@ingestion_router.get("/connectors")
def list_source_connectors(
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    repo = TenantRepository(db, SourceConnector, ctx)
    rows = repo.query().order_by(SourceConnector.created_at.desc()).all()
    return [
        {
            "connector_id": str(r.connector_id),
            "tenant_id": str(r.tenant_id) if r.tenant_id else None,
            "source_code": r.source_code,
            "source_name": r.source_name,
            "endpoint_url": r.endpoint_url,
            "unit_mapping": r.unit_mapping or {},
            "last_checkpoint": r.last_checkpoint,
            "last_error": r.last_error,
            "status": r.status,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@ingestion_router.post("/connectors", status_code=status.HTTP_201_CREATED)
def upsert_source_connector(
    payload: SourceConnectorIn,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("organization.write", "haccp.write")),
):
    tenant_uuid = parse_tenant_uuid(ctx)
    repo = TenantRepository(db, SourceConnector, ctx)
    existing = repo.query().filter(SourceConnector.source_code == payload.source_code).first()
    if existing:
        existing.source_name = payload.source_name
        existing.endpoint_url = payload.endpoint_url
        existing.unit_mapping = payload.unit_mapping or {}
        existing.status = payload.status
        db.commit()
        db.refresh(existing)
        r = existing
    else:
        r = SourceConnector(
            tenant_id=tenant_uuid,
            source_code=payload.source_code.strip(),
            source_name=payload.source_name.strip(),
            endpoint_url=payload.endpoint_url,
            unit_mapping=payload.unit_mapping or {},
            status=payload.status,
        )
        db.add(r)
        db.commit()
        db.refresh(r)

    return {
        "connector_id": str(r.connector_id),
        "tenant_id": str(r.tenant_id) if r.tenant_id else None,
        "source_code": r.source_code,
        "source_name": r.source_name,
        "endpoint_url": r.endpoint_url,
        "unit_mapping": r.unit_mapping or {},
        "last_checkpoint": r.last_checkpoint,
        "last_error": r.last_error,
        "status": r.status,
        "created_at": r.created_at.isoformat() if r.created_at else None,
    }


@ingestion_router.delete("/connectors/{connector_id}")
def delete_source_connector(
    connector_id: uuid.UUID,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("organization.write", "haccp.write")),
):
    repo = TenantRepository(db, SourceConnector, ctx)
    obj = repo.get_or_404("connector_id", connector_id, "Không tìm thấy cấu hình kết nối.")
    db.delete(obj)
    db.commit()
    return {"status": "deleted", "connector_id": str(connector_id)}


@ingestion_router.post("/predict-replay/{ccp_id}", response_model=PredictionReplayResponse)
def replay_ccp_predictions(
    ccp_id: uuid.UUID,
    payload: PredictionReplayRequest,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    ccp = db.get(CCPDefinition, ccp_id)
    if not ccp:
        raise HTTPException(status_code=404, detail="Không tìm thấy điểm kiểm soát CCP.")

    pts = [(p.test_time, p.measured_value, p.actual_breach) for p in payload.points]
    metrics = replay_trend_predictions(pts, ccp.critical_limit, horizon_minutes=payload.horizon_minutes)
    return PredictionReplayResponse(
        ccp_id=ccp.ccp_id,
        model_version="ols-trend-v1",
        **metrics,
    )


@ingestion_router.post("/documents/{document_id}/index")
def index_document_for_rag(
    document_id: uuid.UUID,
    payload: DocumentIndexRequest,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("sop:draft", "sop:review", "sop:approve")),
):
    tenant_uuid = uuid.UUID(ctx.tenant_id) if ctx.tenant_id else None
    count = index_document_chunks(
        db,
        tenant_id=tenant_uuid,
        document_id=document_id,
        doc_code=payload.doc_code,
        doc_title=payload.doc_title,
        version=payload.version,
        content=payload.content,
        is_effective=payload.is_effective,
    )
    return {"document_id": str(document_id), "indexed_chunks": count, "is_effective": payload.is_effective}


@ai_router.get("/suggestions")
def list_ai_suggestions(
    limit: int = 30,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("ai:ask")),
):
    """Lấy nhật ký gợi ý AI và quyết định phê duyệt (AG-14) trong phạm vi doanh nghiệp."""
    q = db.query(AISuggestion)
    if ctx.tenant_id:
        q = q.filter(AISuggestion.tenant_id == uuid.UUID(ctx.tenant_id))
    rows = q.order_by(AISuggestion.created_at.desc()).limit(min(max(limit, 1), 100)).all()

    sug_ids = [r.suggestion_id for r in rows]
    decisions_map: Dict[uuid.UUID, AIDecision] = {}
    if sug_ids:
        decs = (
            db.query(AIDecision)
            .filter(AIDecision.suggestion_id.in_(sug_ids))
            .order_by(AIDecision.decided_at.asc())
            .all()
        )
        for d in decs:
            decisions_map[d.suggestion_id] = d

    return [
        {
            "suggestion_id": str(r.suggestion_id),
            "task_type": r.task_type,
            "prompt": r.prompt_text,
            "answer": r.answer_text,
            "citations": r.citations or [],
            "model_version": r.model_version,
            "has_sufficient_evidence": r.has_sufficient_evidence,
            "created_at": r.created_at.isoformat() if r.created_at else None,
            "decision": (
                {
                    "decision_id": str(decisions_map[r.suggestion_id].decision_id),
                    "decision": decisions_map[r.suggestion_id].decision,
                    "edited_text": decisions_map[r.suggestion_id].edited_text,
                    "reason": decisions_map[r.suggestion_id].reason,
                    "decided_at": (
                        decisions_map[r.suggestion_id].decided_at.isoformat()
                        if decisions_map[r.suggestion_id].decided_at
                        else None
                    ),
                }
                if r.suggestion_id in decisions_map
                else None
            ),
        }
        for r in rows
    ]


@ai_router.post("/suggestions", response_model=AISuggestionOut)
def create_ai_suggestion(
    payload: AISuggestionRequest,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("ai:ask")),
):
    tenant_uuid = uuid.UUID(ctx.tenant_id) if ctx.tenant_id else None
    user_uuid = uuid.UUID(ctx.user_id) if ctx.user_id else None
    sug = query_rag_suggestion(
        db,
        tenant_id=tenant_uuid,
        user_id=user_uuid,
        prompt=payload.prompt,
        task_type=payload.task_type,
        target_entity_type=payload.target_entity_type,
        target_entity_id=payload.target_entity_id,
    )
    return AISuggestionOut(
        suggestion_id=sug.suggestion_id,
        answer=sug.answer_text,
        citations=sug.citations or [],
        model_version=sug.model_version,
        has_sufficient_evidence=sug.has_sufficient_evidence,
        is_suggestion=True,
    )


@ai_router.post("/suggestions/{suggestion_id}/decision")
def decide_ai_suggestion(
    suggestion_id: uuid.UUID,
    payload: AIDecisionRequest,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("ai:decide")),
):
    sug = db.get(AISuggestion, suggestion_id)
    if not sug:
        raise HTTPException(status_code=404, detail="Không tìm thấy gợi ý AI.")
    if ctx.tenant_id and sug.tenant_id and str(sug.tenant_id) != str(ctx.tenant_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy gợi ý AI trong phạm vi doanh nghiệp.")

    decision_val = payload.decision.upper().strip()
    if decision_val not in {"ACCEPT", "EDIT", "REJECT"}:
        raise HTTPException(status_code=422, detail="Quyết định phải là ACCEPT, EDIT hoặc REJECT.")

    dec = AIDecision(
        tenant_id=sug.tenant_id,
        suggestion_id=sug.suggestion_id,
        decision=decision_val,
        target_version=payload.target_version,
        edited_text=payload.edited_text,
        reason=payload.reason,
        decided_by=uuid.UUID(ctx.user_id) if ctx.user_id else None,
    )
    db.add(dec)
    db.commit()
    db.refresh(dec)
    return {
        "decision_id": str(dec.decision_id),
        "suggestion_id": str(sug.suggestion_id),
        "decision": dec.decision,
        "decided_by": ctx.username,
    }
