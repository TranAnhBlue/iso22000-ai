"""Wave 5 Tests: TC-AG-12 (Pilot KPIs & Export Snapshot Isolation) & TC-AG-14 (Clean Schema Bootstrap)."""

import uuid
from datetime import date, datetime, timedelta, timezone
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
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
from app.modules.dashboard.pilot_router import PilotPeriod, ReportSnapshot


@compiles(PG_UUID, "sqlite")
def _compile_uuid_sqlite(type_, compiler, **kw):
    return "CHAR(36)"


@compiles(PG_JSONB, "sqlite")
def _compile_jsonb_sqlite(type_, compiler, **kw):
    return "TEXT"


@pytest.fixture
def wave5_db():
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
        PilotPeriod.__table__,
        ReportSnapshot.__table__,
    ]
    Base.metadata.create_all(bind=engine, tables=tables)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionLocal()
    try:
        yield db, engine
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine, tables=tables)


@pytest.fixture
def wave5_client(wave5_db):
    db, _ = wave5_db

    def _override_db():
        try:
            yield db
        finally:
            pass

    app.dependency_overrides.clear()
    app.dependency_overrides[get_db] = _override_db
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c
    app.dependency_overrides.clear()


def test_tc_ag_12_pilot_kpi_and_export_tenant_isolation(wave5_client: TestClient, wave5_db):
    """TC-AG-12: Computes digitization, handling reduction, early warning from raw records; blocks cross-tenant export access."""
    db, _ = wave5_db

    t1 = Tenant(tenant_code="DN-P1", tenant_name="DN Pilot 1")
    t2 = Tenant(tenant_code="DN-P2", tenant_name="DN Pilot 2")
    db.add_all([t1, t2])
    db.flush()

    m1 = User(username="mgr_1", password_hash=get_password_hash("StrongPass@2026"), full_name="Director 1", is_active=True, approval_status="APPROVED")
    m2 = User(username="mgr_2", password_hash=get_password_hash("StrongPass@2026"), full_name="Director 2", is_active=True, approval_status="APPROVED")
    db.add_all([m1, m2])
    db.flush()

    mem1 = Membership(user_id=m1.user_id, tenant_id=t1.tenant_id, status="ACTIVE", is_default=True)
    mem2 = Membership(user_id=m2.user_id, tenant_id=t2.tenant_id, status="ACTIVE", is_default=True)
    db.add_all([mem1, mem2])
    db.flush()
    db.add_all([
        MembershipRole(membership_id=mem1.membership_id, role_code="management"),
        MembershipRole(membership_id=mem2.membership_id, role_code="management"),
    ])

    ccp = CCPDefinition(
        tenant_id=t1.tenant_id,
        ccp_code="CCP-P1",
        name="Cấp đông",
        hazard_description="Vi sinh",
        critical_limit={"min_val": -30.0, "max_val": -18.0, "unit": "°C"},
        monitoring_frequency="Mỗi ca",
        monitoring_method="Cảm biến",
        corrective_action_plan="Cách ly",
    )
    db.add(ccp)
    db.flush()

    # Baseline period: 2026-10-01..2026-10-31 (1 event taking 60 mins)
    base_dt = datetime(2026, 10, 15, 8, 0, tzinfo=timezone.utc)
    db.add(SafetyEvent(
        tenant_id=t1.tenant_id,
        ccp_id=ccp.ccp_id,
        severity_level=2,
        status="RESOLVED",
        title="Baseline breach",
        created_at=base_dt,
        acknowledged_at=base_dt + timedelta(minutes=60),
    ))

    # Pilot period: 2026-11-01..2026-11-30 (10 scheduled, 9 logs = 90%, 1 event taking 30 mins = 50% reduction, 1 early warning)
    pilot_dt = datetime(2026, 11, 15, 8, 0, tzinfo=timezone.utc)
    for i in range(10):
        db.add(ScheduleOccurrence(tenant_id=t1.tenant_id, target_type="CCP", target_id=ccp.ccp_id, due_at=pilot_dt + timedelta(hours=i), status="RECORDED" if i < 9 else "MISSED"))
    for i in range(9):
        db.add(CCPMonitoringLog(tenant_id=t1.tenant_id, ccp_id=ccp.ccp_id, batch_number=f"B-{i}", test_time=pilot_dt + timedelta(hours=i), measured_value=-20.0, unit="°C", dataset_tag="PRODUCTION"))
    # Simulation log must NOT be counted in PRODUCTION KPI
    db.add(CCPMonitoringLog(tenant_id=t1.tenant_id, ccp_id=ccp.ccp_id, batch_number="SIM-1", test_time=pilot_dt, measured_value=-20.0, unit="°C", dataset_tag="SIMULATION"))

    db.add(SafetyEvent(tenant_id=t1.tenant_id, ccp_id=ccp.ccp_id, severity_level=1, status="OPEN", title="Early warn", created_at=pilot_dt))
    db.add(SafetyEvent(tenant_id=t1.tenant_id, ccp_id=ccp.ccp_id, severity_level=2, status="RESOLVED", title="Pilot breach", created_at=pilot_dt, acknowledged_at=pilot_dt + timedelta(minutes=30)))
    db.commit()

    tok1 = wave5_client.post("/api/v1/auth/login", json={"username": "mgr_1", "password": "StrongPass@2026"}).json()["access_token"]
    tok2 = wave5_client.post("/api/v1/auth/login", json={"username": "mgr_2", "password": "StrongPass@2026"}).json()["access_token"]
    h1 = {"Authorization": f"Bearer {tok1}", "X-Tenant-Id": str(t1.tenant_id)}
    h2 = {"Authorization": f"Bearer {tok2}", "X-Tenant-Id": str(t2.tenant_id)}

    rep = wave5_client.get(
        "/api/v1/reports/pilot?baseline_start=2026-10-01&baseline_end=2026-10-31&pilot_start=2026-11-01&pilot_end=2026-11-30",
        headers=h1,
    )
    assert rep.status_code == 200, rep.text
    kpis = rep.json()["kpis"]
    assert kpis["digitization_rate"]["numerator"] == 9
    assert kpis["digitization_rate"]["denominator"] == 10
    assert kpis["digitization_rate"]["rate_percent"] == 90.0
    assert kpis["deviation_handling_reduction"]["reduction_percent"] == 50.0
    assert kpis["early_warning_rate"]["rate_percent"] == 100.0

    # Export snapshot in Tenant 1
    exp = wave5_client.post(
        "/api/v1/reports/exports",
        json={"period_start": "2026-11-01", "period_end": "2026-11-30", "baseline_start": "2026-10-01", "baseline_end": "2026-10-31"},
        headers=h1,
    )
    assert exp.status_code == 201
    snap_id = exp.json()["snapshot_id"]

    # Tenant 1 can read snapshot; Tenant 2 gets 404
    assert wave5_client.get(f"/api/v1/reports/exports/{snap_id}", headers=h1).status_code == 200
    assert wave5_client.get(f"/api/v1/reports/exports/{snap_id}", headers=h2).status_code == 404

    # Tenant 2 with no data returns INSUFFICIENT_DATA ("chưa đủ dữ liệu")
    rep2 = wave5_client.get(
        "/api/v1/reports/pilot?baseline_start=2026-10-01&baseline_end=2026-10-31&pilot_start=2026-11-01&pilot_end=2026-11-30",
        headers=h2,
    ).json()
    assert rep2["kpis"]["digitization_rate"]["status"] == "INSUFFICIENT_DATA"


def test_tc_ag_14_clean_schema_has_required_tables(wave5_db):
    """TC-AG-14: Clean schema bootstrap contains all core tables for the 8 kept modules."""
    _, engine = wave5_db
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    required = {"tenants", "memberships", "ccp_definitions", "ccp_monitoring_logs", "events", "alert_outbox", "report_snapshots"}
    assert required.issubset(tables)
