"""Wave 1 Tests: TC-AG-01 (Tenant Isolation) & TC-AG-02 (Action-based RBAC & Independence)."""

import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from sqlalchemy.dialects.postgresql import UUID as PG_UUID, JSONB as PG_JSONB
from sqlalchemy.ext.compiler import compiles

from app.core.database import Base, get_db
from app.core.security import get_password_hash
from app.core.authorization import ensure_independent, map_legacy_role, get_permissions_for_roles
from app.main import app
from app.modules.auth.models import User, Role
from app.modules.organization.models import Tenant, Membership, MembershipRole


@compiles(PG_UUID, "sqlite")
def _compile_uuid_sqlite(type_, compiler, **kw):
    return "CHAR(36)"


@compiles(PG_JSONB, "sqlite")
def _compile_jsonb_sqlite(type_, compiler, **kw):
    return "TEXT"


@pytest.fixture
def db_session():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    # Create only the Wave 1 tables needed for RBAC & tenant isolation tests
    tables = [
        User.__table__,
        Role.__table__,
        Tenant.__table__,
        Membership.__table__,
        MembershipRole.__table__,
    ]
    from app.modules.auth.models import user_roles, AuditLog
    from app.modules.organization.models import Site, ProductionLine, Shift, Assignment, RolePermission

    tables.extend(
        [
            user_roles,
            AuditLog.__table__,
            Site.__table__,
            ProductionLine.__table__,
            Shift.__table__,
            Assignment.__table__,
            RolePermission.__table__,
        ]
    )
    Base.metadata.create_all(bind=engine, tables=tables)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine, tables=tables)


@pytest.fixture
def live_client(db_session):
    def _override_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides.clear()
    app.dependency_overrides[get_db] = _override_db
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c
    app.dependency_overrides.clear()


def _create_user(db, username: str, role_code: str = "user") -> User:
    role = db.query(Role).filter(Role.role_code == role_code).first()
    if not role:
        role = Role(role_code=role_code, role_name=role_code)
        db.add(role)
        db.flush()
    user = User(
        username=username,
        password_hash=get_password_hash("StrongPass@2026"),
        full_name=f"User {username}",
        is_active=True,
        approval_status="APPROVED",
    )
    user.roles.append(role)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _login(client: TestClient, username: str) -> dict:
    resp = client.post("/api/v1/auth/login", json={"username": username, "password": "StrongPass@2026"})
    assert resp.status_code == 200, resp.text
    return resp.json()


def test_tc_ag_01_tenant_isolation_and_switch(live_client: TestClient, db_session):
    """TC-AG-01: Two tenants can share identical site/line codes; user in Tenant A cannot access Tenant B."""
    plat_admin = _create_user(db_session, "plat_admin", "platform_admin")
    plat_token = _login(live_client, "plat_admin")["access_token"]
    plat_headers = {"Authorization": f"Bearer {plat_token}"}

    # Platform admin creates Tenant A and Tenant B
    t_a = live_client.post(
        "/api/v1/organization/tenants",
        json={"tenant_code": "DN-AG-01", "tenant_name": "Công ty Thủy sản A"},
        headers=plat_headers,
    ).json()
    t_b = live_client.post(
        "/api/v1/organization/tenants",
        json={"tenant_code": "DN-AG-02", "tenant_name": "Công ty Thủy sản B"},
        headers=plat_headers,
    ).json()

    # Create tenant_admin_a for Tenant A and tenant_admin_b for Tenant B
    ta_user = _create_user(db_session, "admin_a", "user")
    tb_user = _create_user(db_session, "admin_b", "user")
    r1 = live_client.post(
        f"/api/v1/organization/tenants/{t_a['tenant_id']}/admin",
        json={"user_id": str(ta_user.user_id)},
        headers=plat_headers,
    )
    assert r1.status_code == 200
    r2 = live_client.post(
        f"/api/v1/organization/tenants/{t_b['tenant_id']}/admin",
        json={"user_id": str(tb_user.user_id)},
        headers=plat_headers,
    )
    assert r2.status_code == 200

    # Admin A logs in and creates line "LINE-01" in Tenant A
    login_a = _login(live_client, "admin_a")
    assert login_a["active_tenant_id"] == t_a["tenant_id"]
    headers_a = {"Authorization": f"Bearer {login_a['access_token']}", "X-Tenant-Id": t_a["tenant_id"]}
    line_a = live_client.post(
        "/api/v1/organization/lines",
        json={"line_code": "LINE-01", "line_name": "Dây chuyền Đông lạnh A"},
        headers=headers_a,
    )
    assert line_a.status_code == 201

    # Admin B logs in and creates same line_code "LINE-01" in Tenant B (allowed per tenant!)
    login_b = _login(live_client, "admin_b")
    headers_b = {"Authorization": f"Bearer {login_b['access_token']}", "X-Tenant-Id": t_b["tenant_id"]}
    line_b = live_client.post(
        "/api/v1/organization/lines",
        json={"line_code": "LINE-01", "line_name": "Dây chuyền Đông lạnh B"},
        headers=headers_b,
    )
    assert line_b.status_code == 201

    # Admin A tries to access Tenant B via X-Tenant-Id or switch active-tenant -> 403 Forbidden
    cross_switch = live_client.post(
        "/api/v1/auth/active-tenant",
        json={"tenant_id": t_b["tenant_id"]},
        headers={"Authorization": f"Bearer {login_a['access_token']}"},
    )
    assert cross_switch.status_code == 403

    cross_read = live_client.get(
        "/api/v1/organization/lines",
        headers={"Authorization": f"Bearer {login_a['access_token']}", "X-Tenant-Id": t_b["tenant_id"]},
    )
    assert cross_read.status_code == 403


def test_tc_ag_02_rbac_separation_and_no_self_approval(live_client: TestClient, db_session):
    """TC-AG-02: Platform admin manages full modules; tenant admin cannot create tenants or escalate to platform_admin."""
    plat_user = _create_user(db_session, "plat_only", "platform_admin")
    plat_login = _login(live_client, "plat_only")
    assert "tenant:create" in plat_login["permissions"]
    assert "org:manage" in plat_login["permissions"]
    assert "user:manage" in plat_login["permissions"]
    assert "dashboard:read" in plat_login["permissions"]

    # Create tenant and tenant_admin
    t = live_client.post(
        "/api/v1/organization/tenants",
        json={"tenant_code": "DN-RBAC", "tenant_name": "DN Kiểm thử Quyền"},
        headers={"Authorization": f"Bearer {plat_login['access_token']}"},
    ).json()

    ta_user = _create_user(db_session, "ta_only", "user")
    live_client.post(
        f"/api/v1/organization/tenants/{t['tenant_id']}/admin",
        json={"user_id": str(ta_user.user_id)},
        headers={"Authorization": f"Bearer {plat_login['access_token']}"},
    )
    ta_login = _login(live_client, "ta_only")
    ta_headers = {"Authorization": f"Bearer {ta_login['access_token']}", "X-Tenant-Id": t["tenant_id"]}

    # Tenant admin cannot create another tenant
    deny_tenant_create = live_client.post(
        "/api/v1/organization/tenants",
        json={"tenant_code": "DN-ILLEGAL", "tenant_name": "Illegal"},
        headers=ta_headers,
    )
    assert deny_tenant_create.status_code == 403

    # Tenant admin cannot assign platform_admin role to a user
    other_user = _create_user(db_session, "worker_1", "user")
    deny_plat_assign = live_client.post(
        "/api/v1/organization/memberships",
        json={"user_id": str(other_user.user_id), "roles": ["platform_admin"]},
        headers=ta_headers,
    )
    assert deny_plat_assign.status_code == 403

    # Independence check: author cannot approve their own record
    with pytest.raises(Exception) as exc:
        ensure_independent(other_user.user_id, other_user.user_id)
    assert "403" in str(exc.value) or "không được tự phê duyệt" in str(exc.value)


def test_legacy_role_mapping_and_pending_assignment():
    assert map_legacy_role("qa_qc_manager") == "qa_lead"
    assert map_legacy_role("production") == "operator"
    assert map_legacy_role("purchasing") == "pending_assignment"
    assert map_legacy_role("warehouse") == "pending_assignment"
    assert map_legacy_role("equipment") == "pending_assignment"
    assert get_permissions_for_roles(["pending_assignment"]) == set()


def test_seed_all_8_canonical_role_accounts(live_client: TestClient, db_session):
    """Verify all 8 seeded canonical role accounts can log in with exact isolated permissions."""
    from scripts.seed_role_accounts import seed_all_role_accounts, DEFAULT_DEMO_PASSWORD

    seeded = seed_all_role_accounts(db_session)
    assert len(seeded) == 9

    for username, expected_role in seeded.items():
        resp = live_client.post(
            "/api/v1/auth/login",
            json={"username": username, "password": DEFAULT_DEMO_PASSWORD},
        )
        assert resp.status_code == 200, f"{username} failed login: {resp.text}"
        data = resp.json()
        assert expected_role in data["roles"], f"{username} missing role {expected_role}"

    # Superadmin has tenant:create + full module access; admin_dn1 does NOT
    sup_login = live_client.post("/api/v1/auth/login", json={"username": "superadmin", "password": DEFAULT_DEMO_PASSWORD}).json()
    dn1_login = live_client.post("/api/v1/auth/login", json={"username": "admin_dn1", "password": DEFAULT_DEMO_PASSWORD}).json()
    assert "tenant:create" in sup_login["permissions"]
    assert "haccp:draft" in sup_login["permissions"]
    assert "tenant:create" not in dn1_login["permissions"]
    assert "haccp:draft" in dn1_login["permissions"]

    # Verify GET /organization/users works for both superadmin (all) and admin_dn1 (scoped to DN-AG-01)
    sup_users = live_client.get(
        "/api/v1/organization/users",
        headers={"Authorization": f"Bearer {sup_login['access_token']}"},
    )
    dn1_users = live_client.get(
        "/api/v1/organization/users",
        headers={"Authorization": f"Bearer {dn1_login['access_token']}"},
    )
    assert sup_users.status_code == 200
    assert dn1_users.status_code == 200
    dn1_usernames = {u["username"] for u in dn1_users.json()}
    assert "admin_dn1" in dn1_usernames
    assert "admin_dn2" not in dn1_usernames


def test_cross_tenant_data_isolation_across_modules(live_client: TestClient, db_session):
    """Verify tenant_admin can edit modules in their own enterprise and zero data leaks between DN-AG-01 and DN-AG-02."""
    from scripts.seed_role_accounts import seed_all_role_accounts, DEFAULT_DEMO_PASSWORD

    Base.metadata.create_all(bind=db_session.get_bind())
    seed_all_role_accounts(db_session)
    dn1_login = live_client.post("/api/v1/auth/login", json={"username": "admin_dn1", "password": DEFAULT_DEMO_PASSWORD}).json()
    dn2_login = live_client.post("/api/v1/auth/login", json={"username": "admin_dn2", "password": DEFAULT_DEMO_PASSWORD}).json()

    h1 = {"Authorization": f"Bearer {dn1_login['access_token']}"}
    h2 = {"Authorization": f"Bearer {dn2_login['access_token']}"}

    # 1. tenant_admin has module permissions and CANNOT spoof X-Tenant-Id into another tenant
    assert "haccp:draft" in dn1_login["permissions"]
    assert "sop:draft" in dn1_login["permissions"]
    spoof = live_client.get(
        "/api/v1/documents",
        headers={"Authorization": f"Bearer {dn1_login['access_token']}", "X-Tenant-Id": dn2_login["active_tenant_id"]},
    )
    assert spoof.status_code == 403

    # 2. Documents isolation
    r_doc1 = live_client.post("/api/v1/documents", json={"doc_code": "SOP-DN1-01", "doc_title": "SOP Rieng DN1", "doc_type": "SOP"}, headers=h1)
    r_doc2 = live_client.post("/api/v1/documents", json={"doc_code": "SOP-DN2-01", "doc_title": "SOP Rieng DN2", "doc_type": "SOP"}, headers=h2)
    assert r_doc1.status_code == 201 and r_doc1.json()["doc_code"] == "SOP-DN1-01"
    assert r_doc2.status_code == 201 and r_doc2.json()["doc_code"] == "SOP-DN2-01"
    docs1 = {d["doc_code"] for d in live_client.get("/api/v1/documents", headers=h1).json()}
    docs2 = {d["doc_code"] for d in live_client.get("/api/v1/documents", headers=h2).json()}
    assert "SOP-DN1-01" in docs1 and "SOP-DN2-01" not in docs1
    assert "SOP-DN2-01" in docs2 and "SOP-DN1-01" not in docs2

    # 3. PRP & HACCP isolation
    r_prp1 = live_client.post("/api/v1/haccp/prp-programs", json={"program_code": "PRP-DN1-01", "program_name": "Ve sinh DN1", "group": "GMP"}, headers=h1)
    r_prp2 = live_client.post("/api/v1/haccp/prp-programs", json={"program_code": "PRP-DN2-01", "program_name": "Ve sinh DN2", "group": "GMP"}, headers=h2)
    assert r_prp1.status_code == 201 and r_prp2.status_code == 201
    prps1 = {p["program_code"] for p in live_client.get("/api/v1/haccp/prp-programs", headers=h1).json()}
    prps2 = {p["program_code"] for p in live_client.get("/api/v1/haccp/prp-programs", headers=h2).json()}
    assert "PRP-DN1-01" in prps1 and "PRP-DN2-01" not in prps1
    assert "PRP-DN2-01" in prps2 and "PRP-DN1-01" not in prps2

    r_plan1 = live_client.post("/api/v1/haccp/plans", json={"plan_code": "HACCP-DN1-01", "plan_name": "Ke hoach DN1", "product_line": "Ca tra"}, headers=h1)
    r_plan2 = live_client.post("/api/v1/haccp/plans", json={"plan_code": "HACCP-DN2-01", "plan_name": "Ke hoach DN2", "product_line": "Tom"}, headers=h2)
    assert r_plan1.status_code == 201 and r_plan2.status_code == 201
    plans1 = {p["plan_code"] for p in live_client.get("/api/v1/haccp/plans", headers=h1).json()}
    plans2 = {p["plan_code"] for p in live_client.get("/api/v1/haccp/plans", headers=h2).json()}
    assert "HACCP-DN1-01" in plans1 and "HACCP-DN2-01" not in plans1
    assert "HACCP-DN2-01" in plans2 and "HACCP-DN1-01" not in plans2

    # 4. CAPA (NC) isolation
    r_nc1 = live_client.post("/api/v1/capa/ncs", json={"nc_number": "NC-DN1-01", "title": "Su co DN1", "source": "PRP_GMP", "severity": "MINOR", "occurred_date": "2026-12-06", "description": "Mo ta DN1"}, headers=h1)
    r_nc2 = live_client.post("/api/v1/capa/ncs", json={"nc_number": "NC-DN2-01", "title": "Su co DN2", "source": "PRP_GMP", "severity": "MINOR", "occurred_date": "2026-12-06", "description": "Mo ta DN2"}, headers=h2)
    assert r_nc1.status_code == 201 and r_nc2.status_code == 201
    ncs1 = {n["nc_number"] for n in live_client.get("/api/v1/capa/ncs", headers=h1).json()}
    ncs2 = {n["nc_number"] for n in live_client.get("/api/v1/capa/ncs", headers=h2).json()}
    assert "NC-DN1-01" in ncs1 and "NC-DN2-01" not in ncs1
    assert "NC-DN2-01" in ncs2 and "NC-DN1-01" not in ncs2

    # 5. Audits isolation
    r_aud1 = live_client.post("/api/v1/audits/audits", json={"audit_code": "AUD-DN1-01", "title": "Audit DN1", "audit_type": "PERIODIC", "start_date": "2026-12-06", "end_date": "2026-12-07", "audited_dept": "San xuat", "scope": "ISO 22000"}, headers=h1)
    r_aud2 = live_client.post("/api/v1/audits/audits", json={"audit_code": "AUD-DN2-01", "title": "Audit DN2", "audit_type": "PERIODIC", "start_date": "2026-12-06", "end_date": "2026-12-07", "audited_dept": "San xuat", "scope": "ISO 22000"}, headers=h2)
    assert r_aud1.status_code == 200 and r_aud2.status_code == 200
    auds1 = {a["audit_code"] for a in live_client.get("/api/v1/audits/audits", headers=h1).json()}
    auds2 = {a["audit_code"] for a in live_client.get("/api/v1/audits/audits", headers=h2).json()}
    assert "AUD-DN1-01" in auds1 and "AUD-DN2-01" not in auds1
    assert "AUD-DN2-01" in auds2 and "AUD-DN1-01" not in auds2

    # 6. Dashboard Quality Objectives isolation (no 500 error)
    r_obj1 = live_client.post("/api/v1/dashboard/quality-objectives", json={"objective_code": "OBJ-DN1-01", "metric_name": "KPI DN1", "target_value": 100.0}, headers=h1)
    r_obj2 = live_client.post("/api/v1/dashboard/quality-objectives", json={"objective_code": "OBJ-DN2-01", "metric_name": "KPI DN2", "target_value": 100.0}, headers=h2)
    assert r_obj1.status_code == 201 and r_obj2.status_code == 201
    objs1 = {o["objective_code"] for o in live_client.get("/api/v1/dashboard/quality-objectives", headers=h1).json()}
    objs2 = {o["objective_code"] for o in live_client.get("/api/v1/dashboard/quality-objectives", headers=h2).json()}
    assert "OBJ-DN1-01" in objs1 and "OBJ-DN2-01" not in objs1
    assert "OBJ-DN2-01" in objs2 and "OBJ-DN1-01" not in objs2

