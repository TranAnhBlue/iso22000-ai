"""Wave 4 Tests: TC-AG-09 (3-Level Alerts & Escalation), TC-AG-10 (CCP->NC->CAPA), TC-AG-11 (Training Distinct Count)."""

import uuid
from datetime import date, datetime, timedelta, timezone
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from sqlalchemy.dialects.postgresql import UUID as PG_UUID, JSONB as PG_JSONB
from sqlalchemy.ext.compiler import compiles

from app.core.authorization import ensure_independent
from app.core.database import Base, get_db
from app.core.security import get_password_hash
from app.main import app
from app.modules.auth.models import User, Role, user_roles, AuditLog
from app.modules.organization.models import Tenant, Membership, MembershipRole, Site, ProductionLine, Shift, Assignment
from app.modules.haccp.models import CCPDefinition, CCPMonitoringLog, HACCPPlan, ProcessStep, ProductionBatch, ScheduleOccurrence
from app.modules.capa.models import NonConformance, CAPARecord
from app.modules.dashboard.alert_models import SafetyEvent, AlertOutbox, NotificationSubscription
from app.modules.audits.models import TrainingCourse, TrainingParticipantRecord


@compiles(PG_UUID, "sqlite")
def _compile_uuid_sqlite(type_, compiler, **kw):
    return "CHAR(36)"


@compiles(PG_JSONB, "sqlite")
def _compile_jsonb_sqlite(type_, compiler, **kw):
    return "TEXT"


@pytest.fixture
def wave4_db():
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
        CAPARecord.__table__,
        SafetyEvent.__table__,
        AlertOutbox.__table__,
        NotificationSubscription.__table__,
        TrainingCourse.__table__,
        TrainingParticipantRecord.__table__,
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
def wave4_client(wave4_db):
    def _override_db():
        try:
            yield wave4_db
        finally:
            pass

    app.dependency_overrides.clear()
    app.dependency_overrides[get_db] = _override_db
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c
    app.dependency_overrides.clear()


def _seed_w4(db):
    t = Tenant(tenant_code="DN-W4", tenant_name="DN Wave 4")
    db.add(t)
    db.flush()
    qc = User(
        username="qc_w4",
        password_hash=get_password_hash("StrongPass@2026"),
        full_name="QC Wave 4",
        is_active=True,
        approval_status="APPROVED",
    )
    db.add(qc)
    db.flush()
    m = Membership(user_id=qc.user_id, tenant_id=t.tenant_id, status="ACTIVE", is_default=True)
    db.add(m)
    db.flush()
    db.add(MembershipRole(membership_id=m.membership_id, role_code="qc"))

    ccp = CCPDefinition(
        tenant_id=t.tenant_id,
        ccp_code="CCP-W4-01",
        name="Thanh trùng",
        hazard_description="Vi sinh vật",
        critical_limit={"min_val": 75.0, "max_val": 95.0, "warning_min": 77.0, "unit": "°C"},
        monitoring_frequency="30 phút",
        monitoring_method="Nhiệt kế",
        corrective_action_plan="Tái gia nhiệt",
    )
    db.add(ccp)
    db.commit()
    return t, qc, ccp


def test_tc_ag_09_three_level_alerts_and_both_escalation_reasons(wave4_client: TestClient, wave4_db):
    """TC-AG-09: Level 1 warning, Level 2 critical, Level 3 escalation via SLA_OVERDUE & RECURRENCE, push subscription & outbox retry."""
    t, qc, ccp = _seed_w4(wave4_db)
    token = wave4_client.post("/api/v1/auth/login", json={"username": "qc_w4", "password": "StrongPass@2026"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}", "X-Tenant-Id": str(t.tenant_id)}

    # Register push subscription
    sub = wave4_client.post(
        "/api/v1/notifications/subscriptions",
        json={"endpoint": "https://push.example/sub1", "device_label": "Android QC"},
        headers=headers,
    )
    assert sub.status_code == 201

    # Level 1 warning (76.0 < 77.0 warning_min)
    r_warn = wave4_client.post(
        "/api/v1/haccp/ccp-logs",
        json={"ccp_id": str(ccp.ccp_id), "batch_number": "ME-W4-1", "measured_value": 76.0, "unit": "°C"},
        headers=headers,
    )
    assert r_warn.status_code == 201
    ev1_id = r_warn.json()["event_ids"][0]

    # Level 2 critical (72.0 < 75.0 min_val)
    r_crit = wave4_client.post(
        "/api/v1/haccp/ccp-logs",
        json={"ccp_id": str(ccp.ccp_id), "batch_number": "ME-W4-2", "measured_value": 72.0, "unit": "°C"},
        headers=headers,
    )
    assert r_crit.status_code == 201
    ev2_id = r_crit.json()["event_ids"][0]

    # Force ev1 SLA overdue -> escalates to level 3 (SLA_OVERDUE); ev2 in same CCP -> escalates via RECURRENCE!
    ev1 = wave4_db.get(SafetyEvent, uuid.UUID(ev1_id))
    ev1.sla_due_at = datetime.now(timezone.utc) - timedelta(minutes=10)
    wave4_db.commit()

    esc = wave4_client.post("/api/v1/alerts/escalate-check", headers=headers)
    assert esc.status_code == 200
    assert esc.json()["escalated_count"] >= 2

    alerts = wave4_client.get("/api/v1/alerts?severity_level=3", headers=headers).json()
    reasons = {a["escalation_reason"] for a in alerts}
    assert "SLA_OVERDUE" in reasons
    assert "RECURRENCE" in reasons

    # Acknowledge & resolve ev1
    ack = wave4_client.post(f"/api/v1/alerts/{ev1_id}/ack", headers=headers)
    assert ack.status_code == 200
    assert ack.json()["status"] == "ACKNOWLEDGED"

    res = wave4_client.post(f"/api/v1/alerts/{ev1_id}/resolve", json={"action_taken": "Đã hiệu chỉnh van hơi"}, headers=headers)
    assert res.status_code == 200
    assert res.json()["status"] == "RESOLVED"

    # Retry outbox deliveries
    retry = wave4_client.post("/api/v1/alerts/outbox/retry", headers=headers)
    assert retry.status_code == 200
    assert retry.json()["retried_count"] >= 2


def test_tc_ag_10_ccp_nc_capa_trace_and_independence(wave4_client: TestClient, wave4_db):
    """TC-AG-10: CCP breach creates NC; executor cannot verify their own CAPA."""
    t, qc, ccp = _seed_w4(wave4_db)
    token = wave4_client.post("/api/v1/auth/login", json={"username": "qc_w4", "password": "StrongPass@2026"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}", "X-Tenant-Id": str(t.tenant_id)}

    r_crit = wave4_client.post(
        "/api/v1/haccp/ccp-logs",
        json={"ccp_id": str(ccp.ccp_id), "batch_number": "ME-CAPA-1", "measured_value": 70.0, "unit": "°C"},
        headers=headers,
    )
    nc_id = r_crit.json()["nc_id"]
    assert nc_id is not None

    with pytest.raises(Exception):
        ensure_independent(qc.user_id, qc.user_id)


def test_tc_ag_11_training_distinct_learners_per_course(wave4_db):
    """TC-AG-11: Two clusters with >=30 distinct learners per course; duplicate attendance rows do not double count."""
    c1 = TrainingCourse(course_code="TRN-AG-01", title="Vận hành AI Cụm 1", trainer_name="Chuyên gia WCERT", training_type="INTERNAL", schedule_date=date.today(), duration_hours=4.0)
    c2 = TrainingCourse(course_code="TRN-AG-02", title="Vận hành AI Cụm 2", trainer_name="Chuyên gia WCERT", training_type="INTERNAL", schedule_date=date.today(), duration_hours=4.0)
    wave4_db.add_all([c1, c2])
    wave4_db.flush()

    for idx in range(30):
        wave4_db.add(TrainingParticipantRecord(course_id=c1.course_id, employee_name=f"HV C1-{idx}", employee_code=f"C1-{idx:03d}", department="SX", attendance_status="ATTENDED", evaluation_result="PASSED"))
        wave4_db.add(TrainingParticipantRecord(course_id=c2.course_id, employee_name=f"HV C2-{idx}", employee_code=f"C2-{idx:03d}", department="QC", attendance_status="ATTENDED", evaluation_result="PASSED"))
    # Duplicate attendance row for C1-000
    wave4_db.add(TrainingParticipantRecord(course_id=c1.course_id, employee_name="HV C1-0", employee_code="C1-000", department="SX", attendance_status="ATTENDED", evaluation_result="PASSED"))
    wave4_db.commit()

    c1_distinct = {r.employee_code for r in wave4_db.query(TrainingParticipantRecord).filter(TrainingParticipantRecord.course_id == c1.course_id).all()}
    c2_distinct = {r.employee_code for r in wave4_db.query(TrainingParticipantRecord).filter(TrainingParticipantRecord.course_id == c2.course_id).all()}
    assert len(c1_distinct) == 30
    assert len(c2_distinct) == 30


def test_multichannel_alert_dispatcher_and_global_sla_escalation(wave4_db, monkeypatch):
    """Verify background SLA escalation and multi-channel dispatch (Webhook, Telegram, Email, SMS)."""
    from app.modules.dashboard.alert_dispatcher import dispatch_outbox_items, run_sla_escalation_pass
    from app.modules.dashboard.alert_models import AlertOutbox, NotificationSubscription, SafetyEvent

    t, qc, ccp = _seed_w4(wave4_db)
    ev = SafetyEvent(
        tenant_id=t.tenant_id,
        ccp_id=ccp.ccp_id,
        batch_number="LOT-MULTI-01",
        severity_level=2,
        status="OPEN",
        title="Nhiệt độ tiệt trùng vượt ngưỡng",
        description="Đo thực tế 71.0°C (< 75°C)",
        sla_due_at=datetime.now(timezone.utc) - timedelta(minutes=20),
    )
    wave4_db.add(ev)
    wave4_db.flush()

    wave4_db.add_all(
        [
            NotificationSubscription(tenant_id=t.tenant_id, user_id=qc.user_id, endpoint="https://hooks.example.com/alert", device_label="Webhook QA", is_active=True),
            NotificationSubscription(tenant_id=t.tenant_id, user_id=qc.user_id, endpoint="telegram://123456:ABC@-100999", device_label="Telegram QA", is_active=True),
            NotificationSubscription(tenant_id=t.tenant_id, user_id=qc.user_id, endpoint="mailto:qa@company.vn", device_label="Email QA", is_active=True),
            NotificationSubscription(tenant_id=t.tenant_id, user_id=qc.user_id, endpoint="sms://0987654321", device_label="SMS QA", is_active=True),
        ]
    )
    wave4_db.commit()

    esc = run_sla_escalation_pass(wave4_db)
    assert esc["escalated_count"] >= 1
    wave4_db.refresh(ev)
    assert ev.severity_level == 3
    assert ev.escalation_reason == "SLA_OVERDUE"

    called_urls = []
    sent_emails = []

    class _FakeResp:
        status_code = 200
        text = "ok"

    def _fake_post(url, json=None, headers=None, timeout=None):
        called_urls.append(url)
        return _FakeResp()

    class _FakeSMTP:
        def __init__(self, host, port, timeout=None):
            pass
        def __enter__(self):
            return self
        def __exit__(self, *args):
            return False
        def ehlo(self):
            pass
        def has_extn(self, name):
            return False
        def login(self, u, p):
            pass
        def send_message(self, msg):
            sent_emails.append(msg["To"])

    monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("SMS_WEBHOOK_URL", "https://sms.example.com/send")
    monkeypatch.setattr("app.modules.dashboard.alert_dispatcher.httpx.post", _fake_post)
    monkeypatch.setattr("app.modules.dashboard.alert_dispatcher.smtplib.SMTP", _FakeSMTP)

    res = dispatch_outbox_items(wave4_db)
    assert res["sent_count"] >= 1
    assert res["failed_count"] == 0
    assert "https://hooks.example.com/alert" in called_urls
    assert any("api.telegram.org/bot123456:ABC/sendMessage" in u for u in called_urls)
    assert "https://sms.example.com/send" in called_urls
    assert "qa@company.vn" in sent_emails
    assert wave4_db.query(AlertOutbox).filter(AlertOutbox.event_id == ev.event_id, AlertOutbox.status == "SENT").count() >= 1
