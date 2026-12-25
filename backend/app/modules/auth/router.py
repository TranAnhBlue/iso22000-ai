from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session
from sqlalchemy import select, desc
from app.core.database import get_db
from app.core.authorization import AuthContext
from app.core.dependencies import get_auth_context, get_current_user, require_permissions
from app.core.security import verify_password, get_password_hash, validate_password_strength
from app.modules.auth.models import User, AuditLog
from app.modules.auth.schemas import (
    ActiveTenantSwitchRequest,
    UserRegisterRequest,
    UserLoginRequest,
    TokenResponse,
    RegistrationRequestResponse,
    UserProfileUpdateRequest,
    DepartmentOption,
    ChangePasswordRequest,
    ResetPasswordRequest,
    AuditLogResponse,
)
from app.modules.auth import service

router = APIRouter(prefix="/auth", tags=["Authentication"])

@router.get("/departments", response_model=List[DepartmentOption])
def get_departments_from_roles(db: Session = Depends(get_db)):
    """Lấy danh sách các phòng ban chuẩn hóa từ bảng departments trong CSDL"""
    return service.get_department_options(db)

@router.get("/tenants")
def get_public_tenants(db: Session = Depends(get_db)):
    """Lấy danh sách doanh nghiệp đang hoạt động để chọn khi đăng ký tài khoản."""
    from app.modules.organization.models import Tenant
    rows = db.query(Tenant).filter(Tenant.status == "ACTIVE").order_by(Tenant.tenant_code.asc()).all()
    return [
        {
            "tenant_id": str(t.tenant_id),
            "tenant_code": t.tenant_code,
            "tenant_name": t.tenant_name,
        }
        for t in rows
    ]

@router.post("/register", response_model=RegistrationRequestResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegisterRequest, db: Session = Depends(get_db)):
    return service.register_user(db, payload)

@router.post("/login", response_model=TokenResponse)
def login(payload: UserLoginRequest, db: Session = Depends(get_db)):
    return service.authenticate_user(db, payload)

@router.get("/me", response_model=TokenResponse)
def get_me(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    user_id: Optional[str] = None,
):
    """
    Xác thực hồ sơ người dùng hiện tại thông qua Bearer JWT Token.
    Trả về memberships, doanh nghiệp hiện hành và danh sách quyền thực tế.
    """
    if user_id and str(current_user.user_id) != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Không có quyền truy cập hồ sơ của người dùng khác.",
        )
    tenant_hint = request.headers.get("X-Tenant-Id") or getattr(current_user, "_token_tenant_id", None)
    return service.get_current_user_profile(current_user, db=db, tenant_id=tenant_hint)


@router.post("/active-tenant", response_model=TokenResponse)
def set_active_tenant(
    payload: ActiveTenantSwitchRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Chuyển đổi doanh nghiệp đang làm việc sau khi xác thực tư cách thành viên."""
    return service.switch_active_tenant(db, current_user, payload.tenant_id)


@router.patch("/me", response_model=TokenResponse)
def update_my_profile(
    payload: UserProfileUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Cập nhật thông tin liên hệ của chính người dùng đang đăng nhập."""
    current_user.full_name = payload.full_name.strip()
    current_user.email = payload.email.strip() if payload.email and payload.email.strip() else None
    current_user.phone = payload.phone.strip() if payload.phone and payload.phone.strip() else None
    db.commit()
    db.refresh(current_user)
    service.create_audit_log(
        db,
        username=current_user.username,
        action="UPDATE_PROFILE",
        entity_type="AUTH",
        user_id=current_user.user_id,
        details={"fields": ["full_name", "email", "phone"]},
    )
    return service.get_current_user_profile(current_user)


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Đổi mật khẩu tài khoản với chính sách an toàn:
    - Bắt buộc kiểm tra mật khẩu hiện tại
    - Mật khẩu mới tối thiểu 6 ký tự
    - Tự động ghi nhận Sổ lưu vết Audit Log
    """
    if not verify_password(payload.old_password, current_user.password_hash):
        service.create_audit_log(
            db,
            username=current_user.username,
            action="CHANGE_PASSWORD_FAILED",
            entity_type="AUTH",
            user_id=current_user.user_id,
            details={"reason": "Mật khẩu cũ không đúng"}
        )
        raise HTTPException(status_code=400, detail="Mật khẩu cũ không chính xác.")

    current_role = current_user.role.role_code if getattr(current_user, "role", None) else None
    password_error = validate_password_strength(payload.new_password.strip(), role=current_role)
    if password_error:
        raise HTTPException(status_code=400, detail=password_error)

    current_user.password_hash = get_password_hash(payload.new_password.strip())
    current_user.must_change_password = False
    db.commit()
    db.refresh(current_user)

    service.create_audit_log(
        db,
        username=current_user.username,
        action="CHANGE_PASSWORD",
        entity_type="AUTH",
        user_id=current_user.user_id,
        details={"result": "SUCCESS"}
    )
    return {"message": "Đổi mật khẩu thành công. Vui lòng đăng nhập lại với mật khẩu mới."}


@router.post("/reset-password")
def reset_password(
    payload: ResetPasswordRequest,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("user:manage", "tenant:manage")),
):
    """
    Quản trị viên đặt lại mật khẩu tài khoản theo chính sách mật khẩu mạnh.
    """
    target = db.scalar(select(User).where(User.username == payload.username.strip()))
    if not target:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy tài khoản '{payload.username}'")

    target_role = target.role.role_code if getattr(target, "role", None) else None
    password_error = validate_password_strength(payload.new_password.strip(), role=target_role)
    if password_error:
        raise HTTPException(status_code=400, detail=password_error)

    target.password_hash = get_password_hash(payload.new_password.strip())
    db.commit()
    db.refresh(target)

    service.create_audit_log(
        db,
        username=target.username,
        action="RESET_PASSWORD",
        entity_type="AUTH",
        user_id=target.user_id,
        tenant_id=ctx.tenant_id,
        details={"reset_by": ctx.username}
    )
    return {"message": f"Đã khôi phục mật khẩu thành công cho tài khoản '{target.username}'."}


@router.get("/audit-logs", response_model=List[AuditLogResponse])
def get_audit_logs(
    action: Optional[str] = None,
    entity_type: Optional[str] = None,
    username: Optional[str] = None,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("audit_log:read_platform", "audit_log:read_tenant")),
):
    """
    Truy vấn Sổ lưu vết Audit Trail cho các thao tác nhạy cảm hệ thống FSMS (cách ly theo DN).
    """
    import uuid as _uuid

    stmt = select(AuditLog).order_by(desc(AuditLog.created_at))
    if not ctx.is_platform_admin and ctx.tenant_id:
        stmt = stmt.where(AuditLog.tenant_id == _uuid.UUID(ctx.tenant_id))
    if action:
        stmt = stmt.where(AuditLog.action.ilike(f"%{action.strip()}%"))
    if entity_type:
        stmt = stmt.where(AuditLog.entity_type == entity_type.strip())
    if username:
        stmt = stmt.where(AuditLog.username.ilike(f"%{username.strip()}%"))

    stmt = stmt.offset(offset).limit(limit)
    return db.scalars(stmt).all()
