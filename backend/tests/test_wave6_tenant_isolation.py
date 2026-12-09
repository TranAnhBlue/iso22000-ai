"""Cross-tenant data isolation, user-level privacy, and 8-role RBAC verification tests."""

import uuid
from datetime import date

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.authorization import AuthContext, get_permissions_for_roles
from app.core.database import Base
from app.core.repository import TenantRepository, scope_query_by_tenant
from app.modules.audits.models import HealthDeclarationRecord, InternalAudit
from app.modules.audits.router import list_health_declarations
from app.modules.auth.models import Role, User, user_roles
from app.modules.capa.models import CAPARecord, NonConformance
from app.modules.capa.router import get_capa_stats, get_non_conformance_by_id
from app.modules.documents.models import Document
from app.modules.documents.router import get_document_by_id


class _UserStub:
    def __init__(self, uid: str, username: str, full_name: str):
        self.user_id = uid
        self.username = username
        self.full_name = full_name


def _make_db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(
        bind=engine,
        tables=[
            User.__table__,
            Role.__table__,
            user_roles,
            NonConformance.__table__,
            CAPARecord.__table__,
            Document.__table__,
            InternalAudit.__table__,
            HealthDeclarationRecord.__table__,
        ],
    )
    return sessionmaker(bind=engine)()


def test_cross_tenant_isolation_platform_vs_tenant_admin():
    db = _make_db()
    tid_a = uuid.uuid4()
    tid_b = uuid.uuid4()

    nc_a = NonConformance(
        tenant_id=tid_a,
        nc_number="NC-A-01",
        title="Sự cố DN A",
        source="HACCP_CCP",
        severity="CRITICAL",
        occurred_date=date.today(),
        description="Chi tiết A",
        status="OPEN",
    )
    nc_b = NonConformance(
        tenant_id=tid_b,
        nc_number="NC-B-01",
        title="Sự cố DN B",
        source="PRP_GMP",
        severity="MINOR",
        occurred_date=date.today(),
        description="Chi tiết B",
        status="OPEN",
    )
    db.add_all([nc_a, nc_b])
    db.commit()

    # 1. Platform Admin without X-Tenant-Id sees ALL enterprises
    ctx_platform_all = AuthContext(
        user=_UserStub(str(uuid.uuid4()), "superadmin", "Admin Tổng"),
        user_id="1",
        username="superadmin",
        tenant_id=None,
        roles=["platform_admin"],
        permissions=get_permissions_for_roles(["platform_admin"]),
        is_platform_admin=True,
    )
    stats_all = get_capa_stats(db=db, ctx=ctx_platform_all)
    assert stats_all.total_ncs == 2

    # 2. Platform Admin scoped to Tenant A sees ONLY Tenant A
    ctx_platform_a = AuthContext(
        user=ctx_platform_all.user,
        user_id="1",
        username="superadmin",
        tenant_id=str(tid_a),
        roles=["platform_admin"],
        permissions=ctx_platform_all.permissions,
        is_platform_admin=True,
    )
    stats_a = get_capa_stats(db=db, ctx=ctx_platform_a)
    assert stats_a.total_ncs == 1

    # 3. Tenant Admin of Tenant A sees ONLY Tenant A & gets 404 on Tenant B record
    ctx_admin_a = AuthContext(
        user=_UserStub(str(uuid.uuid4()), "admin_dn1", "Admin DN 1"),
        user_id="2",
        username="admin_dn1",
        tenant_id=str(tid_a),
        roles=["tenant_admin"],
        permissions=get_permissions_for_roles(["tenant_admin"]),
        is_platform_admin=False,
    )
    assert get_capa_stats(db=db, ctx=ctx_admin_a).total_ncs == 1
    assert get_non_conformance_by_id(nc_id=nc_a.nc_id, db=db, ctx=ctx_admin_a).nc_number == "NC-A-01"
    with pytest.raises(HTTPException) as exc:
        get_non_conformance_by_id(nc_id=nc_b.nc_id, db=db, ctx=ctx_admin_a)
    assert exc.value.status_code == 404


def test_user_level_privacy_health_declarations():
    db = _make_db()
    tid_a = uuid.uuid4()
    tid_b = uuid.uuid4()

    h1 = HealthDeclarationRecord(
        tenant_id=tid_a,
        employee_code="op_a1",
        employee_name="Công nhân A1",
        department="Sản xuất",
        shift_date=date.today(),
        shift_name="Ca 1",
        symptoms={},
        body_temperature=36.5,
        personal_hygiene_check={},
        cleared_for_shift="CLEARED",
    )
    h2 = HealthDeclarationRecord(
        tenant_id=tid_a,
        employee_code="op_a2",
        employee_name="Công nhân A2",
        department="Sản xuất",
        shift_date=date.today(),
        shift_name="Ca 1",
        symptoms={},
        body_temperature=36.7,
        personal_hygiene_check={},
        cleared_for_shift="CLEARED",
    )
    h_b = HealthDeclarationRecord(
        tenant_id=tid_b,
        employee_code="op_b1",
        employee_name="Công nhân B1",
        department="Sản xuất",
        shift_date=date.today(),
        shift_name="Ca 1",
        symptoms={},
        body_temperature=36.6,
        personal_hygiene_check={},
        cleared_for_shift="CLEARED",
    )
    db.add_all([h1, h2, h_b])
    db.commit()

    # Standard operator in Tenant A sees ONLY their own declaration
    ctx_op1 = AuthContext(
        user=_UserStub(str(uuid.uuid4()), "op_a1", "Công nhân A1"),
        user_id="10",
        username="op_a1",
        tenant_id=str(tid_a),
        roles=["operator"],
        permissions=get_permissions_for_roles(["operator"]),
        is_platform_admin=False,
    )
    res_op1 = list_health_declarations(db=db, ctx=ctx_op1)
    assert len(res_op1) == 1
    assert res_op1[0].employee_code == "op_a1"

    # QA Lead in Tenant A sees all Tenant A declarations (2), never Tenant B's
    ctx_qa_a = AuthContext(
        user=_UserStub(str(uuid.uuid4()), "qalead_a", "QA Lead A"),
        user_id="11",
        username="qalead_a",
        tenant_id=str(tid_a),
        roles=["qa_lead"],
        permissions=get_permissions_for_roles(["qa_lead"]),
        is_platform_admin=False,
    )
    res_qa = list_health_declarations(db=db, ctx=ctx_qa_a)
    assert len(res_qa) == 2
    assert all(r.employee_code != "op_b1" for r in res_qa)


def test_document_isolation_across_tenants():
    db = _make_db()
    tid_a = uuid.uuid4()
    tid_b = uuid.uuid4()

    doc_b = Document(
        tenant_id=tid_b,
        doc_code="SOP-B-01",
        doc_title="Tài liệu bí mật DN B",
        doc_type="SOP",
        current_version="1.0",
        status="APPROVED",
    )
    db.add(doc_b)
    db.commit()

    ctx_a = AuthContext(
        user=_UserStub(str(uuid.uuid4()), "admin_dn1", "Admin DN 1"),
        user_id="2",
        username="admin_dn1",
        tenant_id=str(tid_a),
        roles=["tenant_admin"],
        permissions=get_permissions_for_roles(["tenant_admin"]),
        is_platform_admin=False,
    )
    with pytest.raises(HTTPException) as exc:
        get_document_by_id(document_id=doc_b.document_id, db=db, ctx=ctx_a)
    assert exc.value.status_code == 404
