from typing import List, Optional, Dict, Any
import uuid
from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from app.core.security import get_password_hash, verify_password, create_access_token, validate_password_strength
from app.core.authorization import get_permissions_for_roles, map_legacy_role, role_codes
from app.modules.auth.models import User, Role, Department, AuditLog
from app.modules.auth.schemas import (
    AssignmentSummary,
    DepartmentOption,
    MembershipSummary,
    RegistrationRequestResponse,
    TokenResponse,
    UserLoginRequest,
    UserRegisterRequest,
)

def get_department_options(db: Session) -> List[DepartmentOption]:
    try:
        depts = db.query(Department).order_by(Department.dept_name.asc()).all()
        if not depts:
            roles = db.query(Role).filter(
                Role.role_code.notin_(["user", "USER", "staff", "STAFF"])
            ).order_by(Role.role_name.asc()).all()
            return [
                DepartmentOption(
                    role_code=r.role_code,
                    role_name=r.role_name,
                    description=r.description
                ) for r in roles
            ]
        return [
            DepartmentOption(
                role_code=d.dept_code,
                role_name=d.dept_name,
                description=d.description
            ) for d in depts
        ]
    except Exception:
        # Fallback danh sách 7 phòng ban chuẩn khi DB đang kết nối hoặc lỗi DNS
        fallback = [
            ("BGĐ", "Ban Giám đốc"),
            ("QAQC", "Ban QLCL & ATTP"),
            ("PROD", "Phòng Sản xuất"),
            ("SALES", "Phòng Kinh doanh & Kho"),
            ("EQUIP", "Phòng Thiết bị"),
            ("HR_ACC", "Phòng Hành chính - Kế toán"),
            ("SYS_ADMIN", "Quản trị hệ thống"),
        ]
        return [DepartmentOption(role_code=c, role_name=n) for c, n in fallback]

def register_user(db: Session, payload: UserRegisterRequest) -> RegistrationRequestResponse:
    existing_user = db.query(User).filter(User.username == payload.username).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Tên đăng nhập đã tồn tại trong hệ thống.")

    password_error = validate_password_strength(payload.password, role="user")
    if password_error:
        raise HTTPException(status_code=400, detail=password_error)

    role = db.query(Role).filter((Role.role_code == "user") | (Role.role_code == "USER")).first()
    if not role:
        role = Role(role_code="user", role_name="Người dùng chưa phân quyền", description="Tài khoản mới đăng ký")
        db.add(role)
        db.commit()
        db.refresh(role)

    new_user = User(
        username=payload.username,
        password_hash=get_password_hash(payload.password),
        full_name=payload.full_name,
        department=payload.department or "Chờ phân bổ",
        email=payload.email,
        phone=payload.phone,
        is_active=False,
        approval_status="PENDING",
    )
    new_user.roles.append(role)
    db.add(new_user)
    db.flush()

    if payload.tenant_id:
        from app.modules.organization.models import Membership, MembershipRole, Tenant
        try:
            t_uuid = uuid.UUID(str(payload.tenant_id))
        except (ValueError, TypeError):
            raise HTTPException(status_code=400, detail="Mã doanh nghiệp không hợp lệ.")
        tenant = db.query(Tenant).filter(Tenant.tenant_id == t_uuid, Tenant.status == "ACTIVE").first()
        if not tenant:
            raise HTTPException(status_code=400, detail="Doanh nghiệp được chọn không tồn tại hoặc đang bị khóa.")
        mem = Membership(
            user_id=new_user.user_id,
            tenant_id=t_uuid,
            status="PENDING_ASSIGNMENT",
            is_default=True,
        )
        db.add(mem)
        db.flush()
        db.add(MembershipRole(membership_id=mem.membership_id, role_code="user"))

    db.commit()
    db.refresh(new_user)

    create_audit_log(
        db,
        username=new_user.username,
        action="REGISTER_PENDING_APPROVAL",
        entity_type="AUTH",
        user_id=new_user.user_id,
        details={"department": new_user.department},
    )
    db.commit()
    return RegistrationRequestResponse(
        message="Đăng ký thành công. Tài khoản đang chờ Quản trị viên phê duyệt và phân quyền.",
        user_id=str(new_user.user_id),
        username=new_user.username,
    )

def authenticate_user(db: Session, payload: UserLoginRequest) -> TokenResponse:
    try:
        user = db.query(User).filter(User.username == payload.username).first()
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Máy chủ cơ sở dữ liệu Supabase chưa sẵn sàng hoặc sai DATABASE_URL trên Render. Vui lòng kiểm tra lại kết nối database.",
        )

    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=400, detail="Sai tên đăng nhập hoặc mật khẩu.")

    approval_status = str(getattr(user, "approval_status", "APPROVED")).upper()
    if approval_status == "PENDING":
        raise HTTPException(status_code=403, detail="Tài khoản đang chờ Quản trị viên phê duyệt và phân quyền.")
    if approval_status == "REJECTED":
        raise HTTPException(status_code=403, detail="Yêu cầu đăng ký tài khoản đã bị từ chối. Vui lòng liên hệ Quản trị viên.")
    if not user.is_active or approval_status == "SUSPENDED":
        raise HTTPException(status_code=403, detail="Tài khoản đã bị tạm khóa.")

    # Ghi nhận Audit Log đăng nhập thành công
    role_str = user.roles[0].role_code.lower() if user.roles else "user"
    create_audit_log(
        db,
        username=user.username,
        action="LOGIN",
        entity_type="AUTH",
        user_id=user.user_id,
        details={"role": role_str, "status": "SUCCESS"}
    )

    return format_user_profile(user, db=db)

def format_user_profile(
    user: User,
    db: Optional[Session] = None,
    tenant_id: Optional[str] = None,
) -> TokenResponse:
    raw_roles = sorted(role_codes(user))
    mapped_roles = [map_legacy_role(rc) for rc in raw_roles]
    is_platform_admin = "platform_admin" in raw_roles or "platform_admin" in mapped_roles

    memberships_out: List[MembershipSummary] = []
    assignments_out: List[AssignmentSummary] = []
    active_tenant_id: Optional[str] = tenant_id or getattr(user, "_token_tenant_id", None)
    active_roles: List[str] = []

    if db is not None and isinstance(getattr(user, "user_id", None), uuid.UUID):
        try:
            from app.modules.organization.models import Membership, Tenant

            rows = (
                db.query(Membership, Tenant)
                .join(Tenant, Membership.tenant_id == Tenant.tenant_id)
                .filter(Membership.user_id == user.user_id)
                .order_by(Membership.is_default.desc())
                .all()
            )
            active_membership = None
            for m, t in rows:
                m_roles = [str(r.role_code).lower().strip() for r in (m.roles or []) if r.role_code]
                memberships_out.append(
                    MembershipSummary(
                        membership_id=str(m.membership_id),
                        tenant_id=str(m.tenant_id),
                        tenant_code=t.tenant_code,
                        tenant_name=t.tenant_name,
                        status=m.status,
                        is_default=m.is_default,
                        roles=m_roles,
                    )
                )
                if m.status == "ACTIVE":
                    if active_tenant_id and str(m.tenant_id) == str(active_tenant_id):
                        active_membership = m
                    elif not active_tenant_id and active_membership is None:
                        active_membership = m

            if active_membership is not None:
                active_tenant_id = str(active_membership.tenant_id)
                active_roles = [
                    str(r.role_code).lower().strip()
                    for r in (active_membership.roles or [])
                    if r.role_code
                ]
                for a in active_membership.assignments or []:
                    if a.is_active:
                        assignments_out.append(
                            AssignmentSummary(
                                assignment_id=str(a.assignment_id),
                                site_id=str(a.site_id) if a.site_id else None,
                                line_id=str(a.line_id) if a.line_id else None,
                                shift_id=str(a.shift_id) if a.shift_id else None,
                                scope_type=a.scope_type,
                            )
                        )
        except Exception:
            pass

    if not active_roles:
        active_roles = [r for r in mapped_roles if r != "pending_assignment"]
    if is_platform_admin and "platform_admin" not in active_roles:
        active_roles.append("platform_admin")

    active_roles = sorted(set(active_roles)) or ["pending_assignment"]
    permissions = sorted(get_permissions_for_roles(active_roles))
    primary_role = active_roles[0]

    token_payload: Dict[str, Any] = {"sub": str(user.user_id), "role": primary_role}
    if active_tenant_id:
        token_payload["tenant_id"] = active_tenant_id

    token = create_access_token(data=token_payload)
    return TokenResponse(
        access_token=token,
        user_id=str(user.user_id),
        username=user.username,
        full_name=user.full_name,
        role=primary_role,
        roles=active_roles,
        permissions=permissions,
        active_tenant_id=active_tenant_id,
        memberships=memberships_out,
        assignments=assignments_out,
        is_platform_admin=is_platform_admin,
        must_change_password=bool(getattr(user, "must_change_password", False)),
        allowed_modules=getattr(user, "allowed_modules", None),
        department=user.department,
        phone=user.phone,
        email=user.email,
    )

def get_current_user_profile(
    user: User,
    db: Optional[Session] = None,
    tenant_id: Optional[str] = None,
) -> TokenResponse:
    return format_user_profile(user, db=db, tenant_id=tenant_id)


def switch_active_tenant(db: Session, user: User, tenant_id: str) -> TokenResponse:
    from app.modules.organization.models import Membership, Tenant

    try:
        t_uuid = uuid.UUID(str(tenant_id))
    except (ValueError, TypeError):
        raise HTTPException(status_code=400, detail="Mã doanh nghiệp (tenant_id) không hợp lệ.")

    tenant = db.query(Tenant).filter(Tenant.tenant_id == t_uuid).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Không tìm thấy doanh nghiệp trong hệ thống.")
    if tenant.status != "ACTIVE":
        raise HTTPException(status_code=403, detail="Doanh nghiệp này đang bị khóa.")

    raw_roles = role_codes(user)
    is_platform_admin = "platform_admin" in raw_roles or "platform_admin" in [map_legacy_role(r) for r in raw_roles]

    membership = (
        db.query(Membership)
        .filter(
            Membership.user_id == user.user_id,
            Membership.tenant_id == t_uuid,
            Membership.status == "ACTIVE",
        )
        .first()
    )
    if not membership and not is_platform_admin:
        raise HTTPException(
            status_code=403,
            detail="Bạn chưa có tư cách thành viên đang hiệu lực tại doanh nghiệp này.",
        )

    create_audit_log(
        db,
        username=user.username,
        action="SWITCH_TENANT",
        entity_type="AUTH",
        user_id=user.user_id,
        tenant_id=t_uuid,
        entity_id=str(t_uuid),
        details={"tenant_code": tenant.tenant_code},
    )
    return format_user_profile(user, db=db, tenant_id=str(t_uuid))


def create_audit_log(
    db: Session,
    username: Any,
    action: str,
    entity_type: str,
    user_id: Any = None,
    entity_id: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
    ip_address: Optional[str] = "127.0.0.1",
    tenant_id: Any = None,
) -> AuditLog:
    """
    Ghi vết nhật ký an toàn (Audit Trail) cho các thao tác hệ thống FSMS
    """
    uid: Optional[uuid.UUID] = None
    if user_id is not None:
        if isinstance(user_id, uuid.UUID):
            uid = user_id
        else:
            try:
                uid = uuid.UUID(str(user_id))
            except (ValueError, TypeError):
                uid = None

    tid: Optional[uuid.UUID] = None
    if tenant_id is not None:
        if isinstance(tenant_id, uuid.UUID):
            tid = tenant_id
        else:
            try:
                tid = uuid.UUID(str(tenant_id))
            except (ValueError, TypeError):
                tid = None

    log = AuditLog(
        tenant_id=tid,
        user_id=uid,
        username=str(username) if username is not None else "",
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=details,
        ip_address=ip_address,
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return log
