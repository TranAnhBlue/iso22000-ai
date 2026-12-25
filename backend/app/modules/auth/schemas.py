from pydantic import BaseModel, ConfigDict, Field
from typing import List, Optional


class MembershipSummary(BaseModel):
    membership_id: str
    tenant_id: str
    tenant_code: str
    tenant_name: str
    status: str
    is_default: bool = False
    roles: List[str] = Field(default_factory=list)


class AssignmentSummary(BaseModel):
    assignment_id: str
    site_id: Optional[str] = None
    line_id: Optional[str] = None
    shift_id: Optional[str] = None
    scope_type: str = "TENANT"


class ActiveTenantSwitchRequest(BaseModel):
    tenant_id: str

class UserRegisterRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=6, max_length=100, description="Mật khẩu tối thiểu 6 ký tự")
    full_name: str = Field(..., min_length=2, max_length=100)
    email: Optional[str] = None
    phone: Optional[str] = None
    department: Optional[str] = None
    tenant_id: Optional[str] = None

class UserLoginRequest(BaseModel):
    username: str = Field(..., min_length=2)
    password: str = Field(..., min_length=1)

class UserRoleAssignRequest(BaseModel):
    user_id: str
    role_code: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str
    username: str
    full_name: str
    role: str
    roles: List[str] = Field(default_factory=list)
    permissions: List[str] = Field(default_factory=list)
    active_tenant_id: Optional[str] = None
    memberships: List[MembershipSummary] = Field(default_factory=list)
    assignments: List[AssignmentSummary] = Field(default_factory=list)
    is_platform_admin: bool = False
    must_change_password: bool = False
    allowed_modules: Optional[List[str]] = None
    department: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None


class RegistrationRequestResponse(BaseModel):
    """Returned for public registration. Never includes a JWT."""
    message: str
    user_id: str
    username: str
    approval_status: str = "PENDING"


class UserProfileUpdateRequest(BaseModel):
    """Các trường người dùng được phép tự cập nhật cho chính mình.

    Vai trò và phòng ban thuộc phạm vi phân quyền của quản trị viên, không nhận
    từ API hồ sơ cá nhân để tránh tự ý nâng quyền hoặc chuyển phòng ban.
    """

    full_name: str = Field(..., min_length=2, max_length=100)
    email: Optional[str] = Field(default=None, max_length=100)
    phone: Optional[str] = Field(default=None, max_length=20)

class DepartmentOption(BaseModel):
    role_code: str
    role_name: str
    description: Optional[str] = None


class ChangePasswordRequest(BaseModel):
    old_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=6, description="Mật khẩu mới tối thiểu 6 ký tự (10+ ký tự với Admin)")


class ResetPasswordRequest(BaseModel):
    username: str = Field(..., min_length=2)
    new_password: str = Field(..., min_length=6, description="Mật khẩu mới cho tài khoản")


from datetime import datetime
from uuid import UUID

class AuditLogResponse(BaseModel):
    log_id: UUID
    user_id: Optional[UUID] = None
    username: str
    action: str
    entity_type: str
    entity_id: Optional[str] = None
    details: Optional[dict] = None
    ip_address: Optional[str] = None
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)
