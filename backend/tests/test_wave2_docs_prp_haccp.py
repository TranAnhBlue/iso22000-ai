"""Wave 2 Tests: TC-AG-03 (SOP Revision & Independence), TC-AG-04 (Idempotent CCP/PRP & Negative Limits), TC-AG-05 (7 Modules Removed)."""

import uuid
from datetime import date, datetime, timezone
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from sqlalchemy.dialects.postgresql import UUID as PG_UUID, JSONB as PG_JSONB
from sqlalchemy.ext.compiler import compiles

from app.core.database import Base, get_db
from app.core.security import get_password_hash
from app.main import app
from app.modules.auth.models import User, Role, user_roles, AuditLog
from app.modules.organization.models import Tenant, Membership, MembershipRole, Site, ProductionLine, Shift, Assignment
from app.modules.haccp.models import (
    HACCPPlan,
    ProcessStep,
    HazardAnalysis,
    CCPDefinition,
    CCPMonitoringLog,
    PRPProgram,
    PRPChecklistLog,
    ProductionBatch,
    ScheduleOccurrence,
)
from app.modules.capa.models import NonConformance
from app.modules.dashboard.alert_models import SafetyEvent, AlertOutbox, NotificationSubscription


@compiles(PG_UUID, "sqlite")
def _compile_uuid_sqlite(type_, compiler, **kw):
    return "CHAR(36)"


@compiles(PG_JSONB, "sqlite")
def _compile_jsonb_sqlite(type_, compiler, **kw):
    return "TEXT"


@pytest.fixture
def wave2_db():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    tables = [
        User.__table__,
        Role.__table__,
        user_roles,
        AuditLog.__table__,
        Tenant.__table__,
        Site.__table__,
        ProductionLine.__table__,
        Shift.__table__,
        Membership.__table__,
        MembershipRole.__table__,
        Assignment.__table__,
        HACCPPlan.__table__,
        ProcessStep.__table__,
        HazardAnalysis.__table__,
        CCPDefinition.__table__,
        CCPMonitoringLog.__table__,
        PRPProgram.__table__,
        PRPChecklistLog.__table__,
        ProductionBatch.__table__,
        ScheduleOccurrence.__table__,
        NonConformance.__table__,
        SafetyEvent.__table__,
        AlertOutbox.__table__,
        NotificationSubscription.__table__,
    ]
    Base.metadata.create_all(bind=engine, tables=tables)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine, tables=tables)


@pytest.fixture
def wave2_client(wave2_db):
    def _override_db():
        try:
            yield wave2_db
        finally:
            pass

    app.dependency_overrides.clear()
    app.dependency_overrides[get_db] = _override_db
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c
    app.dependency_overrides.clear()


def _seed_operator_and_ccp(db):
    tenant = Tenant(tenant_code="DN-W2", tenant_name="DN Wave 2")
    db.add(tenant)
    db.flush()

    op_user = User(
        username="op_w2",
        password_hash=get_password_hash("StrongPass@2026"),
        full_name="Operator Wave 2",
        is_active=True,
        approval_status="APPROVED",
    )
    db.add(op_user)
    db.flush()

    m = Membership(user_id=op_user.user_id, tenant_id=tenant.tenant_id, status="ACTIVE", is_default=True)
    db.add(m)
    db.flush()
    db.add(MembershipRole(membership_id=m.membership_id, role_code="operator"))

    ccp = CCPDefinition(
        tenant_id=tenant.tenant_id,
        ccp_code="CCP-COLD-01",
        name="Kho lạnh bảo quản (-18°C)",
        hazard_description="Tăng sinh vi sinh vật do nhiệt độ cao hơn -18°C",
        critical_limit={"min_val": -30.0, "max_val": -18.0, "warning_max": -19.0, "unit": "°C"},
        limit_version=3,
        monitoring_frequency="Mỗi ca",
        monitoring_method="Nhiệt kế tự ghi",
        corrective_action_plan="Chuyển hàng sang kho dự phòng và lập NC",
        status="ACTIVE",
    )
    db.add(ccp)

    prp = PRPProgram(
        tenant_id=tenant.tenant_id,
        program_code="GMP-01",
        program_name="Vệ sinh bề mặt tiếp xúc",
        group="GMP",
    )
    db.add(prp)
    db.commit()
    return tenant, op_user, ccp, prp


def test_tc_ag_04_idempotent_ccp_and_prp_and_negative_limits(wave2_client: TestClient, wave2_db):
    """TC-AG-04: Duplicate offline retry creates only 1 log; different payload with same key returns 409; negative limit -18°C works."""
    tenant, op_user, ccp, prp = _seed_operator_and_ccp(wave2_db)
    login = wave2_client.post("/api/v1/auth/login", json={"username": "op_w2", "password": "StrongPass@2026"}).json()
    headers = {
        "Authorization": f"Bearer {login['access_token']}",
        "X-Tenant-Id": str(tenant.tenant_id),
    }

    # 1. Submit -17.5°C (> -18.0°C max_val -> CRITICAL!) twice with same Idempotency-Key
    idem_key = str(uuid.uuid4())
    payload = {
        "ccp_id": str(ccp.ccp_id),
        "batch_number": "ME-07",
        "measured_value": -17.5,
        "unit": "°C",
        "source": "OFFLINE",
        "limit_version": 3,
    }
    r1 = wave2_client.post("/api/v1/haccp/ccp-logs", json=payload, headers={**headers, "Idempotency-Key": idem_key})
    assert r1.status_code == 201, r1.text
    d1 = r1.json()
    assert d1["status"] == "CRITICAL"
    assert d1["is_critical_limit_exceeded"] is True
    assert d1["nc_id"] is not None

    # Retry same Idempotency-Key + same payload -> returns same log_id, 0 duplicates
    r2 = wave2_client.post("/api/v1/haccp/ccp-logs", json=payload, headers={**headers, "Idempotency-Key": idem_key})
    assert r2.status_code == 201
    assert r2.json()["log_id"] == d1["log_id"]
    assert wave2_db.query(CCPMonitoringLog).count() == 1

    # Same Idempotency-Key + different payload -> 409 Conflict
    r_conflict = wave2_client.post(
        "/api/v1/haccp/ccp-logs",
        json={**payload, "measured_value": -20.0},
        headers={**headers, "Idempotency-Key": idem_key},
    )
    assert r_conflict.status_code == 409

    # Batch ME-07 must be HOLD
    batch = wave2_db.query(ProductionBatch).filter(ProductionBatch.batch_number == "ME-07").first()
    assert batch is not None and batch.status == "HOLD"

    # 2. Idempotent PRP checklist submission
    prp_key = str(uuid.uuid4())
    prp_payload = {
        "program_id": str(prp.program_id),
        "shift_name": "Ca 1",
        "check_date": date.today().isoformat(),
        "items_checked": [{"item": "Băng tải", "result": "Đạt"}],
        "compliance_rate": 100.0,
        "status": "COMPLIANT",
        "source": "OFFLINE",
    }
    p1 = wave2_client.post("/api/v1/haccp/prp-checklists", json=prp_payload, headers={**headers, "Idempotency-Key": prp_key})
    assert p1.status_code == 201
    p2 = wave2_client.post("/api/v1/haccp/prp-checklists", json=prp_payload, headers={**headers, "Idempotency-Key": prp_key})
    assert p2.status_code == 201
    assert p1.json()["check_id"] == p2.json()["check_id"]
    assert wave2_db.query(PRPChecklistLog).count() == 1


def test_tc_ag_05_openapi_excludes_removed_modules(wave2_client: TestClient):
    """TC-AG-05: OpenAPI schema must not expose any of the 7 removed modules or aliases."""
    openapi = wave2_client.get("/openapi.json").json()
    paths = list(openapi.get("paths", {}).keys())
    forbidden_prefixes = (
        "/api/v1/purchasing",
        "/api/v1/inventory",
        "/api/v1/traceability",
        "/api/v1/equipment",
        "/api/v1/emergency",
        "/api/v1/change-management",
        "/api/v1/changes",
        "/api/v1/builders",
        "/api/v1/builder",
    )
    leaked = [p for p in paths if p.startswith(forbidden_prefixes)]
    assert leaked == [], f"Found removed module paths in OpenAPI: {leaked}"
