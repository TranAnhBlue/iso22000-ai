"""Idempotent seed script creating accounts for all 8 canonical roles across 2 pilot tenants.

Usage (from repo root):
    PYTHONPATH=backend backend/venv/bin/python backend/scripts/seed_role_accounts.py
"""

from __future__ import annotations

from typing import Dict, List, Tuple
from sqlalchemy.orm import Session

from app.core.authorization import ROLE_PERMISSIONS
from app.core.security import get_password_hash
from app.modules.auth.models import Role, User
from app.modules.organization.models import (
    Membership,
    MembershipRole,
    ProductionLine,
    RolePermission,
    Shift,
    Site,
    Tenant,
)

DEFAULT_DEMO_PASSWORD = "AnGiang@2026!"

ROLE_ACCOUNTS: List[Tuple[str, str, str, str, str]] = [
    # (username, full_name, canonical_role, department, tenant_code_or_platform)
    ("superadmin", "Quản trị Nền tảng (Admin Tổng)", "platform_admin", "Quản trị nền tảng", "__PLATFORM__"),
    ("admin_dn1", "Quản trị DN An Giang 1", "tenant_admin", "Quản trị DN", "DN-AG-01"),
    ("giamdoc_dn1", "Giám đốc DN An Giang 1", "management", "Ban Giám đốc", "DN-AG-01"),
    ("qalead_dn1", "Trưởng đội ATTP DN 1", "qa_lead", "Ban QLCL & ATTP", "DN-AG-01"),
    ("qc_dn1", "Cán bộ QA/QC DN 1", "qc", "Ban QLCL & ATTP", "DN-AG-01"),
    ("operator_dn1", "Công nhân Vận hành DN 1", "operator", "Phòng Sản xuất", "DN-AG-01"),
    ("auditor_dn1", "Đánh giá viên Nội bộ DN 1", "internal_auditor", "Đánh giá nội bộ", "DN-AG-01"),
    ("trainer_dn1", "Phụ trách Đào tạo DN 1", "trainer", "Đào tạo", "DN-AG-01"),
    ("admin_dn2", "Quản trị DN An Giang 2", "tenant_admin", "Quản trị DN", "DN-AG-02"),
]


def _get_or_create_role(db: Session, role_code: str) -> Role:
    role = db.query(Role).filter(Role.role_code == role_code).first()
    if not role:
        role = Role(role_code=role_code, role_name=role_code)
        db.add(role)
        db.flush()
    return role


def _get_or_create_tenant(db: Session, code: str, name: str) -> Tenant:
    t = db.query(Tenant).filter(Tenant.tenant_code == code).first()
    if not t:
        t = Tenant(
            tenant_code=code,
            tenant_name=name,
            iso_scope="Chế biến thủy hải sản đông lạnh ISO 22000:2018",
            status="ACTIVE",
        )
        db.add(t)
        db.flush()

        site = Site(tenant_id=t.tenant_id, site_code=f"{code}-S1", site_name=f"Nhà máy chính {code}")
        db.add(site)
        db.flush()
        db.add(ProductionLine(tenant_id=t.tenant_id, site_id=site.site_id, line_code="LINE-01", line_name="Dây chuyền Đông lạnh 01"))
        db.add(Shift(tenant_id=t.tenant_id, site_id=site.site_id, shift_code="CA-1", shift_name="Ca 1 (06:00-14:00)"))
    return t


def seed_all_role_accounts(db: Session, password: str = DEFAULT_DEMO_PASSWORD) -> Dict[str, str]:
    """Seed role_permissions, 2 pilot tenants, and 9 accounts covering all 8 canonical roles."""
    for rc, perms in ROLE_PERMISSIONS.items():
        for perm in perms:
            exists = (
                db.query(RolePermission)
                .filter(RolePermission.role_code == rc, RolePermission.permission_code == perm)
                .first()
            )
            if not exists:
                db.add(RolePermission(role_code=rc, permission_code=perm, module_code=perm.split(":")[0].upper()))

    tenants = {
        "DN-AG-01": _get_or_create_tenant(db, "DN-AG-01", "Công ty Thủy sản An Giang 1"),
        "DN-AG-02": _get_or_create_tenant(db, "DN-AG-02", "Công ty Thực phẩm An Giang 2"),
    }

    created_map: Dict[str, str] = {}
    pwd_hash = get_password_hash(password)

    for username, full_name, role_code, dept, scope_code in ROLE_ACCOUNTS:
        role = _get_or_create_role(db, role_code)
        user = db.query(User).filter(User.username == username).first()
        if not user:
            user = User(
                username=username,
                password_hash=pwd_hash,
                full_name=full_name,
                department=dept,
                is_active=True,
                must_change_password=False,
                approval_status="APPROVED",
            )
            user.roles.append(role)
            db.add(user)
            db.flush()

        if scope_code != "__PLATFORM__":
            tenant = tenants[scope_code]
            mem = (
                db.query(Membership)
                .filter(Membership.user_id == user.user_id, Membership.tenant_id == tenant.tenant_id)
                .first()
            )
            if not mem:
                mem = Membership(
                    user_id=user.user_id,
                    tenant_id=tenant.tenant_id,
                    status="ACTIVE",
                    is_default=True,
                )
                db.add(mem)
                db.flush()
            has_mr = (
                db.query(MembershipRole)
                .filter(MembershipRole.membership_id == mem.membership_id, MembershipRole.role_code == role_code)
                .first()
            )
            if not has_mr:
                db.add(MembershipRole(membership_id=mem.membership_id, role_code=role_code))

        created_map[username] = role_code

    db.commit()
    return created_map


if __name__ == "__main__":
    from app.core.database import SessionLocal
    from app.core.migrations import run_migrations

    run_migrations()
    with SessionLocal() as session:
        result = seed_all_role_accounts(session)
        print("Seeded accounts:", result)
