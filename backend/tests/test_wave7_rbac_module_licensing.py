"""RBAC, module licensing (allowed_modules), cross-tenant user isolation, and registration policy tests."""

import uuid

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.authorization import AuthContext, get_permissions_for_roles
from app.core.database import Base
from app.modules.auth.models import AuditLog, Role, User, user_roles
from app.modules.auth.schemas import UserRegisterRequest
from app.modules.auth.service import format_user_profile, register_user
from app.modules.organization.models import Membership, MembershipRole, ProductionSector, Tenant
from app.modules.organization.router import create_user, get_users, update_user
from app.modules.organization.schemas import ProductionSectorCreate, TenantCreate, UserCreate, UserUpdate
from app.modules.organization.tenant_router import create_production_sector, create_tenant, list_production_sectors


def _make_db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(
        bind=engine,
        tables=[
            ProductionSector.__table__,
            Tenant.__table__,
            User.__table__,
            Role.__table__,
            user_roles,
            Membership.__table__,
            MembershipRole.__table__,
            AuditLog.__table__,
        ],
    )
    return sessionmaker(bind=engine)()


def test_user_module_licensing_and_tenant_user_isolation():
    db = _make_db()
    t_a = Tenant(tenant_code="DN-A", tenant_name="Doanh Nghiep A", status="ACTIVE")
    t_b = Tenant(tenant_code="DN-B", tenant_name="Doanh Nghiep B", status="ACTIVE")
    db.add_all([t_a, t_b])
    db.commit()
    db.refresh(t_a)
    db.refresh(t_b)

    platform_ctx = AuthContext(
        user=None,
        user_id=str(uuid.uuid4()),
        username="superadmin",
        roles=["platform_admin"],
        permissions=get_permissions_for_roles(["platform_admin"]),
        tenant_id=str(t_a.tenant_id),  # Even if X-Tenant-Id was previously selected
        is_platform_admin=True,
    )

    # Platform admin creates tenant_admin for Tenant A with restricted allowed_modules
    user_a = create_user(
        payload=UserCreate(
            name="Admin DN A",
            username="admin_dn_a",
            password="StrongPass@2026!",
            role_code="tenant_admin",
            tenant_id=str(t_a.tenant_id),
            allowed_modules=["dashboard", "haccp", "forms"],
        ),
        db=db,
        ctx=platform_ctx,
    )
    assert user_a.allowed_modules == ["dashboard", "haccp", "forms"]
    assert user_a.tenant_id == str(t_a.tenant_id)

    # Platform admin creates user for Tenant B
    user_b = create_user(
        payload=UserCreate(
            name="QC DN B",
            username="qc_dn_b",
            password="StrongPass@2026!",
            role_code="qc",
            tenant_id=str(t_b.tenant_id),
        ),
        db=db,
        ctx=platform_ctx,
    )
    assert user_b.allowed_modules is None

    # Platform admin with tenant_id="ALL" sees BOTH Tenant A & Tenant B users despite ctx.tenant_id=t_a
    all_users = get_users(tenant_id="ALL", db=db, ctx=platform_ctx)
    usernames_all = {u.username for u in all_users}
    assert {"admin_dn_a", "qc_dn_b"}.issubset(usernames_all)

    # Tenant A admin only sees Tenant A users (never Tenant B)
    tenant_a_ctx = AuthContext(
        user=None,
        user_id=user_a.id,
        username="admin_dn_a",
        roles=["tenant_admin"],
        permissions=get_permissions_for_roles(["tenant_admin"]),
        tenant_id=str(t_a.tenant_id),
        is_platform_admin=False,
    )
    users_a_only = get_users(tenant_id="ALL", db=db, ctx=tenant_a_ctx)
    usernames_a = {u.username for u in users_a_only}
    assert "admin_dn_a" in usernames_a
    assert "qc_dn_b" not in usernames_a

    # Login/me profile includes allowed_modules
    orm_a = db.query(User).filter(User.username == "admin_dn_a").first()
    profile_a = format_user_profile(orm_a, db=db)
    assert profile_a.allowed_modules == ["dashboard", "haccp", "forms"]

    # Update allowed_modules
    updated_a = update_user(
        user_id=user_a.id,
        payload=UserUpdate(allowed_modules=["dashboard", "organization", "documents"]),
        db=db,
        ctx=platform_ctx,
    )
    assert updated_a.allowed_modules == ["dashboard", "organization", "documents"]


def test_register_requires_strong_password_and_links_pending_tenant():
    db = _make_db()
    t_a = Tenant(tenant_code="DN-A", tenant_name="Doanh Nghiep A", status="ACTIVE")
    db.add(t_a)
    db.commit()
    db.refresh(t_a)

    # Weak password (missing uppercase) must fail with 400
    with pytest.raises(HTTPException) as exc:
        register_user(
            db,
            UserRegisterRequest(
                username="weak_user",
                password="weakuser1",
                full_name="Weak User",
                tenant_id=str(t_a.tenant_id),
            ),
        )
    assert exc.value.status_code == 400

    # Strong password + tenant_id creates PENDING user + PENDING_ASSIGNMENT membership
    resp = register_user(
        db,
        UserRegisterRequest(
            username="new_staff_a",
            password="StrongPass@2026!",
            full_name="Nhan Vien Moi A",
            department="Phòng Sản xuất",
            tenant_id=str(t_a.tenant_id),
        ),
    )
    assert resp.username == "new_staff_a"

    created = db.query(User).filter(User.username == "new_staff_a").first()
    assert created is not None
    assert created.is_active is False
    assert created.approval_status == "PENDING"

    mem = db.query(Membership).filter(Membership.user_id == created.user_id).first()
    assert mem is not None
    assert str(mem.tenant_id) == str(t_a.tenant_id)
    assert mem.status == "PENDING_ASSIGNMENT"


def test_non_admin_roles_lack_user_manage_permission():
    for role in ["management", "qa_lead", "qc", "operator", "internal_auditor", "trainer"]:
        perms = get_permissions_for_roles([role])
        assert "user:manage" not in perms
        assert "tenant:manage" not in perms

    assert "user:manage" in get_permissions_for_roles(["tenant_admin"])
    assert "tenant:manage" in get_permissions_for_roles(["platform_admin"])


def test_production_sector_crud_platform_admin_only_and_tenant_link():
    db = _make_db()
    platform_ctx = AuthContext(
        user=None,
        user_id=str(uuid.uuid4()),
        username="superadmin",
        roles=["platform_admin"],
        permissions=get_permissions_for_roles(["platform_admin"]),
        is_platform_admin=True,
    )
    tenant_admin_ctx = AuthContext(
        user=None,
        user_id=str(uuid.uuid4()),
        username="admin_dn",
        roles=["tenant_admin"],
        permissions=get_permissions_for_roles(["tenant_admin"]),
        is_platform_admin=False,
    )

    # Default 4 sectors seeded dynamically
    sectors = list_production_sectors(include_inactive=False, db=db, ctx=tenant_admin_ctx)
    assert len(sectors) >= 4

    # Tenant admin cannot create new sector
    with pytest.raises(HTTPException) as exc:
        create_production_sector(
            ProductionSectorCreate(sector_code="SECTOR-DAIRY", sector_name="Sữa & Đồ uống"),
            db=db,
            ctx=tenant_admin_ctx,
        )
    assert exc.value.status_code == 403

    # Platform admin creates new sector and links new Tenant to it
    new_sec = create_production_sector(
        ProductionSectorCreate(
            sector_code="SECTOR-DAIRY",
            sector_name="Sữa & Đồ uống",
            default_iso_scope="Sản xuất sữa tiệt trùng",
        ),
        db=db,
        ctx=platform_ctx,
    )
    new_tenant = create_tenant(
        TenantCreate(
            tenant_code="DN-DAIRY-01",
            tenant_name="Công ty Sữa An Giang",
            sector_id=new_sec.sector_id,
            iso_scope="Sản xuất sữa tiệt trùng",
        ),
        db=db,
        ctx=platform_ctx,
    )
    assert new_tenant.sector_id == new_sec.sector_id
    assert new_tenant.sector_name == "Sữa & Đồ uống"
