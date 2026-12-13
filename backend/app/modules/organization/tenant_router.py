from __future__ import annotations

import uuid
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.authorization import AuthContext, CANONICAL_ROLES, map_legacy_role
from app.core.database import get_db
from app.core.dependencies import get_auth_context, require_permissions
from app.modules.auth.models import User
from app.modules.auth.service import create_audit_log
from app.modules.organization.models import (
    Assignment,
    Membership,
    MembershipRole,
    ProductionLine,
    ProductionSector,
    Shift,
    Site,
    Tenant,
)
from app.modules.organization.schemas import (
    MembershipCreate,
    MembershipOut,
    MembershipUpdate,
    ProductionLineCreate,
    ProductionLineOut,
    ProductionSectorCreate,
    ProductionSectorOut,
    ProductionSectorUpdate,
    RoleMigrationReportItem,
    ShiftCreate,
    ShiftOut,
    SiteCreate,
    SiteOut,
    TenantAdminAssignRequest,
    TenantCreate,
    TenantOut,
    TenantUpdate,
)

tenant_router = APIRouter(tags=["Organization & Tenants"])


def _require_tenant_id(ctx: AuthContext) -> uuid.UUID:
    if not ctx.tenant_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vui lòng chọn doanh nghiệp (X-Tenant-Id) trước khi thao tác.",
        )
    return uuid.UUID(str(ctx.tenant_id))


def _format_membership(m: Membership, user: User) -> MembershipOut:
    return MembershipOut(
        membership_id=m.membership_id,
        user_id=m.user_id,
        username=user.username,
        full_name=user.full_name,
        tenant_id=m.tenant_id,
        status=m.status,
        is_default=m.is_default,
        roles=[r.role_code for r in (m.roles or [])],
        site_ids=[a.site_id for a in (m.assignments or []) if a.is_active and a.site_id],
        line_ids=[a.line_id for a in (m.assignments or []) if a.is_active and a.line_id],
        shift_ids=[a.shift_id for a in (m.assignments or []) if a.is_active and a.shift_id],
    )


# ==================== PLATFORM ADMIN: TENANTS ====================


DEFAULT_SECTORS = [
    ("SECTOR-SEAFOOD", "Thủy sản", "Chế biến, bảo quản thủy sản và các sản phẩm từ thủy sản", "Chế biến & đóng gói thủy sản đông lạnh"),
    ("SECTOR-GRAIN", "Lương thực", "Xay xát, chế biến và đóng gói gạo, ngũ cốc, lương thực", "Chế biến & đóng gói lương thực, ngũ cốc"),
    ("SECTOR-PRODUCE", "Rau củ quả", "Sơ chế, chế biến rau củ quả, trà thảo mộc, nông sản", "Sơ chế, chế biến nông sản & rau củ quả"),
    ("SECTOR-RTE", "Thực phẩm ăn liền / Đồ hộp", "Chế biến thực phẩm ăn liền, nước yến, đồ hộp, gia vị", "Sản xuất & đóng gói thực phẩm ăn liền"),
]


def _ensure_default_sectors(db: Session) -> None:
    if db.query(ProductionSector).count() == 0:
        for code, name, desc, scope in DEFAULT_SECTORS:
            db.add(
                ProductionSector(
                    sector_code=code,
                    sector_name=name,
                    description=desc,
                    default_iso_scope=scope,
                    is_active=True,
                )
            )
        db.commit()


@tenant_router.get("/sectors", response_model=List[ProductionSectorOut])
def list_production_sectors(
    include_inactive: bool = False,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    """Danh sách Lĩnh vực sản xuất (Admin Tổng quản lý, mọi tài khoản có thể tra cứu)."""
    _ensure_default_sectors(db)
    q = db.query(ProductionSector)
    if not include_inactive or not ctx.is_platform_admin:
        q = q.filter(ProductionSector.is_active.is_(True))
    return q.order_by(ProductionSector.sector_name.asc()).all()


@tenant_router.post("/sectors", response_model=ProductionSectorOut, status_code=status.HTTP_201_CREATED)
def create_production_sector(
    payload: ProductionSectorCreate,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("tenant:create", "tenant:manage")),
):
    if not ctx.is_platform_admin:
        raise HTTPException(status_code=403, detail="Chỉ Admin Tổng mới được thêm lĩnh vực sản xuất mới.")
    code = payload.sector_code.strip().upper()
    if db.query(ProductionSector).filter(ProductionSector.sector_code == code).first():
        raise HTTPException(status_code=409, detail="Mã lĩnh vực sản xuất đã tồn tại.")
    sector = ProductionSector(
        sector_code=code,
        sector_name=payload.sector_name.strip(),
        description=payload.description,
        default_iso_scope=payload.default_iso_scope,
        is_active=payload.is_active,
    )
    db.add(sector)
    db.commit()
    db.refresh(sector)
    return sector


@tenant_router.put("/sectors/{sector_id}", response_model=ProductionSectorOut)
def update_production_sector(
    sector_id: uuid.UUID,
    payload: ProductionSectorUpdate,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("tenant:manage")),
):
    if not ctx.is_platform_admin:
        raise HTTPException(status_code=403, detail="Chỉ Admin Tổng mới được chỉnh sửa lĩnh vực sản xuất.")
    sector = db.query(ProductionSector).filter(ProductionSector.sector_id == sector_id).first()
    if not sector:
        raise HTTPException(status_code=404, detail="Không tìm thấy lĩnh vực sản xuất.")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(sector, field, value)
    db.commit()
    db.refresh(sector)
    return sector


@tenant_router.delete("/sectors/{sector_id}")
def delete_production_sector(
    sector_id: uuid.UUID,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("tenant:manage")),
):
    if not ctx.is_platform_admin:
        raise HTTPException(status_code=403, detail="Chỉ Admin Tổng mới được xóa lĩnh vực sản xuất.")
    sector = db.query(ProductionSector).filter(ProductionSector.sector_id == sector_id).first()
    if not sector:
        raise HTTPException(status_code=404, detail="Không tìm thấy lĩnh vực sản xuất.")
    db.delete(sector)
    db.commit()
    return {"deleted": True, "sector_id": str(sector_id)}


@tenant_router.get("/tenants", response_model=List[TenantOut])
def list_tenants(
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("tenant:create", "tenant:manage")),
):
    return db.query(Tenant).order_by(Tenant.created_at.desc()).all()


@tenant_router.get("/tenants/module-stats")
def get_tenants_module_stats(
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("tenant:create", "tenant:manage")),
):
    """Thống kê số liệu từng module theo từng doanh nghiệp cho Admin Tổng."""
    from sqlalchemy import func
    from app.modules.documents.models import Document
    from app.modules.haccp.models import HACCPPlan, PRPProgram
    from app.modules.capa.models import NonConformance, CAPARecord
    from app.modules.audits.models import InternalAudit
    from app.modules.dashboard.models import QualityObjective
    from app.modules.forms.models import TenantFormTemplate

    def _counts(model, col_name="tenant_id"):
        col = getattr(model, col_name)
        rows = db.query(col, func.count()).filter(col.isnot(None)).group_by(col).all()
        return {str(k): int(v) for k, v in rows}

    users_map = _counts(Membership)
    docs_map = _counts(Document)
    prp_map = _counts(PRPProgram)
    haccp_map = _counts(HACCPPlan)
    nc_map = _counts(NonConformance)
    capa_map = _counts(CAPARecord)
    audit_map = _counts(InternalAudit)
    obj_map = _counts(QualityObjective)
    forms_map = _counts(TenantFormTemplate)

    tenants = db.query(Tenant).order_by(Tenant.tenant_code.asc()).all()
    return [
        {
            "tenant_id": str(t.tenant_id),
            "tenant_code": t.tenant_code,
            "tenant_name": t.tenant_name,
            "sector_id": str(t.sector_id) if t.sector_id else None,
            "sector_name": t.sector_name,
            "status": t.status,
            "users_count": users_map.get(str(t.tenant_id), 0),
            "documents_count": docs_map.get(str(t.tenant_id), 0),
            "prp_count": prp_map.get(str(t.tenant_id), 0),
            "haccp_plans_count": haccp_map.get(str(t.tenant_id), 0),
            "ncs_count": nc_map.get(str(t.tenant_id), 0),
            "capas_count": capa_map.get(str(t.tenant_id), 0),
            "audits_count": audit_map.get(str(t.tenant_id), 0),
            "objectives_count": obj_map.get(str(t.tenant_id), 0),
            "forms_count": forms_map.get(str(t.tenant_id), 0),
        }
        for t in tenants
    ]


@tenant_router.post("/tenants", response_model=TenantOut, status_code=status.HTTP_201_CREATED)
def create_tenant(
    payload: TenantCreate,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("tenant:create")),
):
    existing = db.query(Tenant).filter(Tenant.tenant_code == payload.tenant_code.strip()).first()
    if existing:
        raise HTTPException(status_code=409, detail="Mã doanh nghiệp đã tồn tại.")

    resolved_sector_name = payload.sector_name
    if payload.sector_id and not resolved_sector_name:
        sec = db.query(ProductionSector).filter(ProductionSector.sector_id == payload.sector_id).first()
        if sec:
            resolved_sector_name = sec.sector_name

    tenant = Tenant(
        tenant_code=payload.tenant_code.strip().upper(),
        tenant_name=payload.tenant_name.strip(),
        sector_id=payload.sector_id,
        sector_name=resolved_sector_name,
        tax_code=payload.tax_code,
        address=payload.address,
        iso_scope=payload.iso_scope,
        status="ACTIVE",
    )
    db.add(tenant)
    db.commit()
    db.refresh(tenant)

    create_audit_log(
        db,
        username=ctx.username,
        action="CREATE_TENANT",
        entity_type="TENANT",
        user_id=ctx.user_id,
        tenant_id=tenant.tenant_id,
        entity_id=str(tenant.tenant_id),
        details={"tenant_code": tenant.tenant_code, "tenant_name": tenant.tenant_name},
    )
    return tenant


@tenant_router.patch("/tenants/{tenant_id}", response_model=TenantOut)
def update_tenant(
    tenant_id: uuid.UUID,
    payload: TenantUpdate,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("tenant:manage")),
):
    tenant = db.query(Tenant).filter(Tenant.tenant_id == tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Không tìm thấy doanh nghiệp.")

    updates = payload.model_dump(exclude_unset=True)
    if "sector_id" in updates and updates["sector_id"] and not updates.get("sector_name"):
        sec = db.query(ProductionSector).filter(ProductionSector.sector_id == updates["sector_id"]).first()
        if sec:
            updates["sector_name"] = sec.sector_name
    for field, value in updates.items():
        setattr(tenant, field, value)
    db.commit()
    db.refresh(tenant)

    create_audit_log(
        db,
        username=ctx.username,
        action="UPDATE_TENANT",
        entity_type="TENANT",
        user_id=ctx.user_id,
        tenant_id=tenant.tenant_id,
        entity_id=str(tenant.tenant_id),
        details=payload.model_dump(exclude_unset=True),
    )
    return tenant


@tenant_router.post("/tenants/{tenant_id}/admin", response_model=MembershipOut)
def assign_tenant_admin(
    tenant_id: uuid.UUID,
    payload: TenantAdminAssignRequest,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("tenant_admin:assign")),
):
    tenant = db.query(Tenant).filter(Tenant.tenant_id == tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Không tìm thấy doanh nghiệp.")
    target_user = db.query(User).filter(User.user_id == payload.user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng.")

    membership = (
        db.query(Membership)
        .filter(Membership.user_id == target_user.user_id, Membership.tenant_id == tenant_id)
        .first()
    )
    if not membership:
        membership = Membership(
            user_id=target_user.user_id,
            tenant_id=tenant_id,
            status="ACTIVE",
            is_default=True,
        )
        db.add(membership)
        db.flush()
    else:
        membership.status = "ACTIVE"

    has_role = any(r.role_code == "tenant_admin" for r in (membership.roles or []))
    if not has_role:
        db.add(
            MembershipRole(
                membership_id=membership.membership_id,
                role_code="tenant_admin",
                delegated_by=uuid.UUID(ctx.user_id) if ctx.user_id else None,
            )
        )
    db.commit()
    db.refresh(membership)

    create_audit_log(
        db,
        username=ctx.username,
        action="ASSIGN_TENANT_ADMIN",
        entity_type="TENANT",
        user_id=ctx.user_id,
        tenant_id=tenant_id,
        entity_id=str(target_user.user_id),
        details={"target_username": target_user.username},
    )
    return _format_membership(membership, target_user)


# ==================== TENANT ADMIN: SITES, LINES, SHIFTS ====================


@tenant_router.get("/sites", response_model=List[SiteOut])
def list_sites(
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    tid = _require_tenant_id(ctx)
    return db.query(Site).filter(Site.tenant_id == tid).order_by(Site.site_code.asc()).all()


@tenant_router.post("/sites", response_model=SiteOut, status_code=status.HTTP_201_CREATED)
def create_site(
    payload: SiteCreate,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("org:manage")),
):
    tid = _require_tenant_id(ctx)
    existing = (
        db.query(Site)
        .filter(Site.tenant_id == tid, Site.site_code == payload.site_code.strip())
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="Mã cơ sở đã tồn tại trong doanh nghiệp.")
    site = Site(
        tenant_id=tid,
        site_code=payload.site_code.strip().upper(),
        site_name=payload.site_name.strip(),
        address=payload.address,
    )
    db.add(site)
    db.commit()
    db.refresh(site)
    return site


@tenant_router.get("/lines", response_model=List[ProductionLineOut])
def list_lines(
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    tid = _require_tenant_id(ctx)
    return (
        db.query(ProductionLine)
        .filter(ProductionLine.tenant_id == tid)
        .order_by(ProductionLine.line_code.asc())
        .all()
    )


@tenant_router.post("/lines", response_model=ProductionLineOut, status_code=status.HTTP_201_CREATED)
def create_line(
    payload: ProductionLineCreate,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("org:manage", "line:manage")),
):
    tid = _require_tenant_id(ctx)
    existing = (
        db.query(ProductionLine)
        .filter(ProductionLine.tenant_id == tid, ProductionLine.line_code == payload.line_code.strip())
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="Mã dây chuyền đã tồn tại trong doanh nghiệp.")
    if payload.site_id:
        site = db.query(Site).filter(Site.site_id == payload.site_id, Site.tenant_id == tid).first()
        if not site:
            raise HTTPException(status_code=404, detail="Cơ sở không thuộc doanh nghiệp hiện hành.")
    line = ProductionLine(
        tenant_id=tid,
        site_id=payload.site_id,
        line_code=payload.line_code.strip().upper(),
        line_name=payload.line_name.strip(),
    )
    db.add(line)
    db.commit()
    db.refresh(line)
    return line


@tenant_router.get("/shifts", response_model=List[ShiftOut])
def list_shifts(
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    tid = _require_tenant_id(ctx)
    return db.query(Shift).filter(Shift.tenant_id == tid).order_by(Shift.shift_code.asc()).all()


@tenant_router.post("/shifts", response_model=ShiftOut, status_code=status.HTTP_201_CREATED)
def create_shift(
    payload: ShiftCreate,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("org:manage", "shift:manage")),
):
    tid = _require_tenant_id(ctx)
    existing = (
        db.query(Shift)
        .filter(Shift.tenant_id == tid, Shift.shift_code == payload.shift_code.strip())
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="Mã ca đã tồn tại trong doanh nghiệp.")
    shift = Shift(
        tenant_id=tid,
        site_id=payload.site_id,
        shift_code=payload.shift_code.strip().upper(),
        shift_name=payload.shift_name.strip(),
        start_time=payload.start_time,
        end_time=payload.end_time,
    )
    db.add(shift)
    db.commit()
    db.refresh(shift)
    return shift


# ==================== TENANT ADMIN: MEMBERSHIPS & ROLE MIGRATION ====================


def _validate_assignable_roles(roles: List[str], ctx: AuthContext, target_user_id: uuid.UUID) -> List[str]:
    normalized = [r.lower().strip() for r in roles if r and r.strip()]
    for r in normalized:
        if r not in CANONICAL_ROLES and r != "pending_assignment":
            raise HTTPException(status_code=422, detail=f"Vai trò '{r}' không thuộc danh mục 8 vai trò chuẩn.")
        if r == "platform_admin" and not ctx.is_platform_admin:
            raise HTTPException(
                status_code=403,
                detail="Quản trị DN không được phép cấp quyền Quản trị nền tảng (platform_admin).",
            )
    if not ctx.is_platform_admin and str(target_user_id) == str(ctx.user_id):
        raise HTTPException(
            status_code=403,
            detail="Không được tự nâng hoặc thay đổi vai trò của chính mình.",
        )
    return sorted(set(normalized))


@tenant_router.get("/memberships", response_model=List[MembershipOut])
def list_memberships(
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("user:manage", "org:manage")),
):
    tid = _require_tenant_id(ctx)
    rows = (
        db.query(Membership, User)
        .join(User, Membership.user_id == User.user_id)
        .filter(Membership.tenant_id == tid)
        .all()
    )
    return [_format_membership(m, u) for m, u in rows]


@tenant_router.post("/memberships", response_model=MembershipOut, status_code=status.HTTP_201_CREATED)
def create_membership(
    payload: MembershipCreate,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("user:manage")),
):
    tid = _require_tenant_id(ctx)
    target_user = db.query(User).filter(User.user_id == payload.user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng.")

    clean_roles = _validate_assignable_roles(payload.roles, ctx, payload.user_id)

    existing = (
        db.query(Membership)
        .filter(Membership.user_id == payload.user_id, Membership.tenant_id == tid)
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="Người dùng đã có tư cách thành viên tại doanh nghiệp này.")

    membership = Membership(
        user_id=payload.user_id,
        tenant_id=tid,
        status=payload.status,
        is_default=payload.is_default,
    )
    db.add(membership)
    db.flush()

    for rc in clean_roles:
        db.add(
            MembershipRole(
                membership_id=membership.membership_id,
                role_code=rc,
                delegated_by=uuid.UUID(ctx.user_id) if ctx.user_id else None,
            )
        )

    if payload.site_id or payload.line_id or payload.shift_id or payload.scope_type != "TENANT":
        db.add(
            Assignment(
                membership_id=membership.membership_id,
                tenant_id=tid,
                site_id=payload.site_id,
                line_id=payload.line_id,
                shift_id=payload.shift_id,
                scope_type=payload.scope_type,
                is_active=True,
            )
        )

    db.commit()
    db.refresh(membership)

    create_audit_log(
        db,
        username=ctx.username,
        action="CREATE_MEMBERSHIP",
        entity_type="MEMBERSHIP",
        user_id=ctx.user_id,
        tenant_id=tid,
        entity_id=str(membership.membership_id),
        details={"target_user": target_user.username, "roles": clean_roles},
    )
    return _format_membership(membership, target_user)


@tenant_router.patch("/memberships/{membership_id}", response_model=MembershipOut)
def update_membership(
    membership_id: uuid.UUID,
    payload: MembershipUpdate,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("user:manage")),
):
    tid = _require_tenant_id(ctx)
    membership = (
        db.query(Membership)
        .filter(Membership.membership_id == membership_id, Membership.tenant_id == tid)
        .first()
    )
    if not membership:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ thành viên trong doanh nghiệp.")

    target_user = db.query(User).filter(User.user_id == membership.user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng.")

    if payload.roles is not None:
        clean_roles = _validate_assignable_roles(payload.roles, ctx, membership.user_id)
        db.query(MembershipRole).filter(MembershipRole.membership_id == membership.membership_id).delete()
        for rc in clean_roles:
            db.add(
                MembershipRole(
                    membership_id=membership.membership_id,
                    role_code=rc,
                    delegated_by=uuid.UUID(ctx.user_id) if ctx.user_id else None,
                )
            )

    if payload.status is not None:
        membership.status = payload.status

    if any(x is not None for x in (payload.site_id, payload.line_id, payload.shift_id)):
        db.add(
            Assignment(
                membership_id=membership.membership_id,
                tenant_id=tid,
                site_id=payload.site_id,
                line_id=payload.line_id,
                shift_id=payload.shift_id,
                scope_type=payload.scope_type or "LINE",
                is_active=True,
            )
        )

    db.commit()
    db.refresh(membership)

    create_audit_log(
        db,
        username=ctx.username,
        action="UPDATE_MEMBERSHIP",
        entity_type="MEMBERSHIP",
        user_id=ctx.user_id,
        tenant_id=tid,
        entity_id=str(membership.membership_id),
        details=payload.model_dump(exclude_unset=True, mode="json"),
    )
    return _format_membership(membership, target_user)


@tenant_router.get("/role-migration/report", response_model=List[RoleMigrationReportItem])
def get_role_migration_report(
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("user:manage", "tenant:manage")),
):
    """Đối soát các tài khoản cũ và báo cáo tài khoản chưa ánh xạ hoặc cần xác nhận quyền ký."""
    users = db.query(User).all()
    report: List[RoleMigrationReportItem] = []
    review_needed_legacy = {"qa", "qa_qc_manager", "iso_manager", "fst_leader", "fs_team_leader"}

    for u in users:
        legacy = [r.role_code.lower().strip() for r in (u.roles or []) if r.role_code]
        mapped = [map_legacy_role(rc) for rc in legacy] or ["pending_assignment"]
        needs_review = any(rc in review_needed_legacy for rc in legacy) or "pending_assignment" in mapped
        if "pending_assignment" in mapped:
            reason = "Vai trò cũ thuộc phân hệ đã gỡ hoặc chưa phân công; giữ trạng thái chờ phân công."
        elif needs_review:
            reason = "Cần đối chiếu nhiệm vụ thực tế trước khi cấp quyền ký/phê duyệt."
        else:
            reason = "Ánh xạ trực tiếp sang vai trò chuẩn."
        report.append(
            RoleMigrationReportItem(
                user_id=u.user_id,
                username=u.username,
                full_name=u.full_name,
                legacy_roles=legacy,
                mapped_roles=sorted(set(mapped)),
                requires_review=needs_review,
                reason=reason,
            )
        )
    return report
