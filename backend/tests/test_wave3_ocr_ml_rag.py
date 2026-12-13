"""Wave 3 Tests: TC-AG-06 (OCR & API Adapter), TC-AG-07 (ML Trend Replay), TC-AG-08 (Tenant-Isolated SLM+RAG)."""

import uuid
from datetime import datetime, timedelta, timezone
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
from app.modules.haccp.models import CCPDefinition, CCPMonitoringLog, HACCPPlan, ProcessStep, ProductionBatch, ScheduleOccurrence
from app.modules.capa.models import NonConformance
from app.modules.dashboard.alert_models import SafetyEvent, AlertOutbox, NotificationSubscription
from app.modules.ingestion.models import (
    OcrJob,
    SourceConnector,
    ModelVersion,
    PredictionRecord,
    ApprovedDocumentChunk,
    AISuggestion,
    AIDecision,
)


@compiles(PG_UUID, "sqlite")
def _compile_uuid_sqlite(type_, compiler, **kw):
    return "CHAR(36)"


@compiles(PG_JSONB, "sqlite")
def _compile_jsonb_sqlite(type_, compiler, **kw):
    return "TEXT"


@pytest.fixture
def wave3_db():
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
        CCPDefinition.__table__,
        CCPMonitoringLog.__table__,
        ProductionBatch.__table__,
        ScheduleOccurrence.__table__,
        NonConformance.__table__,
        SafetyEvent.__table__,
        AlertOutbox.__table__,
        NotificationSubscription.__table__,
        OcrJob.__table__,
        SourceConnector.__table__,
        ModelVersion.__table__,
        PredictionRecord.__table__,
        ApprovedDocumentChunk.__table__,
        AISuggestion.__table__,
        AIDecision.__table__,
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
def wave3_client(wave3_db):
    def _override_db():
        try:
            yield wave3_db
        finally:
            pass

    app.dependency_overrides.clear()
    app.dependency_overrides[get_db] = _override_db
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c
    app.dependency_overrides.clear()


def _seed_tenant_qc(db, code: str, username: str):
    t = Tenant(tenant_code=code, tenant_name=f"Tenant {code}")
    db.add(t)
    db.flush()
    u = User(
        username=username,
        password_hash=get_password_hash("StrongPass@2026"),
        full_name=f"QC {username}",
        is_active=True,
        approval_status="APPROVED",
    )
    db.add(u)
    db.flush()
    m = Membership(user_id=u.user_id, tenant_id=t.tenant_id, status="ACTIVE", is_default=True)
    db.add(m)
    db.flush()
    db.add(MembershipRole(membership_id=m.membership_id, role_code="qc"))

    ccp = CCPDefinition(
        tenant_id=t.tenant_id,
        ccp_code=f"CCP-{code}",
        name="Kho cấp đông",
        hazard_description="Vi sinh vật",
        critical_limit={"min_val": -30.0, "max_val": -18.0, "warning_max": -19.5, "unit": "°C"},
        monitoring_frequency="15 phút",
        monitoring_method="Cảm biến",
        corrective_action_plan="Cô lập mẻ",
    )
    db.add(ccp)
    db.commit()
    return t, u, ccp


def test_tc_ag_06_ocr_suspect_and_api_adapter_idempotency(wave3_client: TestClient, wave3_db):
    """TC-AG-06: OCR flags negative/unit-ambiguous fields; QC confirms; API adapter replays same ID without duplicate."""
    t, u, ccp = _seed_tenant_qc(wave3_db, "W3A", "qc_w3a")
    token = wave3_client.post("/api/v1/auth/login", json={"username": "qc_w3a", "password": "StrongPass@2026"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}", "X-Tenant-Id": str(t.tenant_id)}

    # 1. OCR job with blurry negative value and missing unit
    ocr_resp = wave3_client.post(
        "/api/v1/ingestion/ocr-jobs",
        json={"ccp_id": str(ccp.ccp_id), "raw_text": "ME-09 -17.2 ? mờ", "image_url": "uploads/s1.jpg"},
        headers=headers,
    )
    assert ocr_resp.status_code == 202, ocr_resp.text
    job = ocr_resp.json()
    assert "measured_value" in job["suspect_fields"]
    assert "unit" in job["suspect_fields"]

    # QC confirms OCR job
    confirm_resp = wave3_client.post(
        f"/api/v1/ingestion/ocr-jobs/{job['job_id']}/confirm",
        json={"batch_number": "ME-09", "measured_value": -17.2, "unit": "°C", "reason": "QC đã đối chiếu sổ giấy"},
        headers=headers,
    )
    assert confirm_resp.status_code == 200, confirm_resp.text
    assert confirm_resp.json()["status"] == "CRITICAL"
    assert confirm_resp.json()["nc_id"] is not None

    # 2. API Adapter replay with same source_record_id -> 1 record only
    adapter_payload = {
        "source_code": "ERP-AG-01",
        "source_record_id": "EXT-9901",
        "ccp_id": str(ccp.ccp_id),
        "batch_number": "ME-10",
        "measured_value": -20.5,
        "unit": "°C",
    }
    a1 = wave3_client.post("/api/v1/ingestion/measurements", json=adapter_payload, headers=headers)
    assert a1.status_code == 201
    a2 = wave3_client.post("/api/v1/ingestion/measurements", json=adapter_payload, headers=headers)
    assert a2.status_code == 201
    assert a1.json()["log_id"] == a2.json()["log_id"]


def test_tc_ag_07_ml_trend_replay_negative_threshold(wave3_client: TestClient, wave3_db):
    """TC-AG-07: Chronological replay detects rising trend toward negative limit -18.0°C."""
    t, u, ccp = _seed_tenant_qc(wave3_db, "W3B", "qc_w3b")
    token = wave3_client.post("/api/v1/auth/login", json={"username": "qc_w3b", "password": "StrongPass@2026"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}", "X-Tenant-Id": str(t.tenant_id)}

    base_t = datetime(2026, 11, 30, 8, 0, tzinfo=timezone.utc)
    points = [
        {"test_time": (base_t + timedelta(minutes=0)).isoformat(), "measured_value": -22.0, "actual_breach": False},
        {"test_time": (base_t + timedelta(minutes=15)).isoformat(), "measured_value": -21.0, "actual_breach": False},
        {"test_time": (base_t + timedelta(minutes=30)).isoformat(), "measured_value": -20.0, "actual_breach": False},
        {"test_time": (base_t + timedelta(minutes=45)).isoformat(), "measured_value": -19.0, "actual_breach": True},
        {"test_time": (base_t + timedelta(minutes=60)).isoformat(), "measured_value": -18.2, "actual_breach": True},
    ]
    resp = wave3_client.post(f"/api/v1/ingestion/predict-replay/{ccp.ccp_id}", json={"points": points, "horizon_minutes": 60}, headers=headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["true_positives"] >= 1
    assert data["early_warning_rate"] > 0


def test_tc_ag_08_rag_tenant_isolation_and_superseded_removal(wave3_client: TestClient, wave3_db):
    """TC-AG-08: RAG isolates SOPs by tenant, excludes superseded SOPs, and logs user decisions."""
    t1, _, _ = _seed_tenant_qc(wave3_db, "RAG1", "qc_rag1")
    t2, _, _ = _seed_tenant_qc(wave3_db, "RAG2", "qc_rag2")

    h1 = {"Authorization": f"Bearer {wave3_client.post('/api/v1/auth/login', json={'username': 'qc_rag1', 'password': 'StrongPass@2026'}).json()['access_token']}", "X-Tenant-Id": str(t1.tenant_id)}
    h2 = {"Authorization": f"Bearer {wave3_client.post('/api/v1/auth/login', json={'username': 'qc_rag2', 'password': 'StrongPass@2026'}).json()['access_token']}", "X-Tenant-Id": str(t2.tenant_id)}

    doc1_id = str(uuid.uuid4())
    wave3_client.post(
        f"/api/v1/ingestion/documents/{doc1_id}/index",
        json={"doc_code": "SOP-COLD-01", "doc_title": "Kiểm soát kho lạnh", "version": "1.0", "content": "Nhiệt độ kho lạnh phải duy trì dưới -18°C.", "is_effective": True},
        headers=h1,
    )

    # Tenant 1 finds its SOP
    s1 = wave3_client.post("/api/v1/ai/suggestions", json={"prompt": "Nhiệt độ kho lạnh là bao nhiêu?"}, headers=h1).json()
    assert s1["has_sufficient_evidence"] is True
    assert s1["citations"][0]["doc_code"] == "SOP-COLD-01"

    # Tenant 2 does NOT see Tenant 1's SOP
    s2 = wave3_client.post("/api/v1/ai/suggestions", json={"prompt": "Nhiệt độ kho lạnh là bao nhiêu?"}, headers=h2).json()
    assert s2["has_sufficient_evidence"] is False
    assert s2["citations"] == []

    # QC in Tenant 1 rejects suggestion -> logged
    dec = wave3_client.post(
        f"/api/v1/ai/suggestions/{s1['suggestion_id']}/decision",
        json={"decision": "REJECT", "reason": "Cần bổ sung thêm hướng dẫn ca đêm"},
        headers=h1,
    )
    assert dec.status_code == 200
    assert dec.json()["decision"] == "REJECT"

    # Supersede SOP -> no longer retrieved
    wave3_client.post(
        f"/api/v1/ingestion/documents/{doc1_id}/index",
        json={"doc_code": "SOP-COLD-01", "doc_title": "Kiểm soát kho lạnh", "version": "1.0", "content": "Nhiệt độ kho lạnh phải duy trì dưới -18°C.", "is_effective": False},
        headers=h1,
    )
    s1_after = wave3_client.post("/api/v1/ai/suggestions", json={"prompt": "Nhiệt độ kho lạnh là bao nhiêu?"}, headers=h1).json()
    assert s1_after["has_sufficient_evidence"] is False

    # EDIT decision & GET /ai/suggestions audit log (AG-14)
    s1_edit = wave3_client.post(
        f"/api/v1/ai/suggestions/{s1['suggestion_id']}/decision",
        json={"decision": "EDIT", "edited_text": "Nhiệt độ kho lạnh phải <= -18°C, kiểm tra mỗi 2 giờ.", "reason": "Bổ sung tần suất"},
        headers=h1,
    )
    assert s1_edit.status_code == 200
    assert s1_edit.json()["decision"] == "EDIT"

    logs_t1 = wave3_client.get("/api/v1/ai/suggestions", headers=h1)
    assert logs_t1.status_code == 200
    assert any(item["suggestion_id"] == s1["suggestion_id"] and item["decision"]["decision"] == "EDIT" for item in logs_t1.json())

    # Tenant 2 cannot see Tenant 1's AI logs
    logs_t2 = wave3_client.get("/api/v1/ai/suggestions", headers=h2)
    assert logs_t2.status_code == 200
    assert all(item["suggestion_id"] != s1["suggestion_id"] for item in logs_t2.json())
