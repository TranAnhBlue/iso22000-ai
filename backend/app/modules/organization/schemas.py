import re
from pydantic import BaseModel, ConfigDict, Field, field_validator
from typing import Optional, List, Dict, Any, Union
from datetime import date, datetime
import uuid

# Schema Người dùng
class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    username: str
    dept: str
    role_code: str
    role: str
    email: Optional[str] = None
    phone: Optional[str] = None
    status: str
    must_change_password: bool = False
    temporary_password: Optional[str] = None
    allowed_modules: Optional[List[str]] = None
    tenant_id: Optional[str] = None
    tenant_code: Optional[str] = None
    tenant_name: Optional[str] = None

class UserCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    username: str = Field(..., min_length=3, max_length=50)
    password: Optional[str] = Field(default=None, description="Để trống để hệ thống tự sinh mật khẩu tạm và bắt buộc đổi ở lần đăng nhập đầu")
    dept: Optional[str] = "Chưa phân bổ"
    role_code: str = Field(default="operator")
    email: Optional[str] = None
    phone: Optional[str] = None
    status: str = "Hoạt động"
    tenant_id: Optional[str] = None
    allowed_modules: Optional[List[str]] = None

    @field_validator("username")
    @classmethod
    def validate_username_format(cls, v: str) -> str:
        clean = v.strip()
        if not re.match(r"^[a-zA-Z0-9_.-]{3,50}$", clean):
            raise ValueError("Tên đăng nhập chỉ gồm chữ, số, dấu chấm, gạch dưới hoặc gạch ngang (3-50 ký tự).")
        return clean

    @field_validator("email")
    @classmethod
    def validate_email_format(cls, v: Optional[str]) -> Optional[str]:
        if v is None or not v.strip():
            return None
        clean = v.strip()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", clean):
            raise ValueError("Địa chỉ email không hợp lệ.")
        return clean

    @field_validator("phone")
    @classmethod
    def validate_phone_format(cls, v: Optional[str]) -> Optional[str]:
        if v is None or not v.strip():
            return None
        clean = v.strip()
        if not re.match(r"^[0-9+\-\s]{8,20}$", clean):
            raise ValueError("Số điện thoại không hợp lệ (8-20 ký tự số).")
        return clean

class UserUpdate(BaseModel):
    name: Optional[str] = None
    dept: Optional[str] = None
    role_code: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    status: Optional[str] = None
    allowed_modules: Optional[List[str]] = None

# Schema Phòng ban
class DepartmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    role_code: str
    count: int = 0
    head: str = ""
    description: Optional[str] = None

class DepartmentCreate(BaseModel):
    name: str
    head: Optional[str] = "Chưa bổ nhiệm"
    role_code: Optional[str] = None
    description: Optional[str] = None

class DepartmentUpdate(BaseModel):
    name: Optional[str] = None
    head: Optional[str] = None
    description: Optional[str] = None

# ==================== CÁC BÊN QUAN TÂM (CLAUSE 4.2) ====================
class InterestedPartyBase(BaseModel):
    party_name: str
    party_type: str = "EXTERNAL"  # INTERNAL | EXTERNAL
    needs_and_expectations: str
    statutory_requirements: Optional[str] = None
    monitoring_method: Optional[str] = None
    review_frequency: Optional[str] = "Hàng năm"
    responsible_role: Optional[str] = "Ban QLCL & ATTP"
    status: Optional[str] = "ACTIVE"

class InterestedPartyCreate(InterestedPartyBase):
    pass

class InterestedPartyUpdate(BaseModel):
    party_name: Optional[str] = None
    party_type: Optional[str] = None
    needs_and_expectations: Optional[str] = None
    statutory_requirements: Optional[str] = None
    monitoring_method: Optional[str] = None
    review_frequency: Optional[str] = None
    responsible_role: Optional[str] = None
    status: Optional[str] = None

class InterestedPartyResponse(InterestedPartyBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

# ==================== RỦI RO & CƠ HỘI BỐI CẢNH (CLAUSE 4.1 & 6.1) ====================
class ContextRiskBase(BaseModel):
    code: str
    issue_category: str = "EXTERNAL"  # INTERNAL | EXTERNAL
    issue_description: str
    interested_party_id: Optional[int] = None
    risk_description: str
    opportunity_description: Optional[str] = None
    likelihood: int = 2
    severity: int = 3
    treatment_strategy: str = "MITIGATE"  # MITIGATE | ACCEPT | AVOID | TRANSFER
    action_plan: str
    responsible_role: Optional[str] = "Ban QLCL & ATTP"
    target_date: Optional[str] = None
    status: Optional[str] = "TREATING"  # IDENTIFIED | TREATING | CONTROLLED | CLOSED
    residual_likelihood: Optional[int] = None
    residual_severity: Optional[int] = None

class ContextRiskCreate(ContextRiskBase):
    pass

class ContextRiskUpdate(BaseModel):
    code: Optional[str] = None
    issue_category: Optional[str] = None
    issue_description: Optional[str] = None
    interested_party_id: Optional[int] = None
    risk_description: Optional[str] = None
    opportunity_description: Optional[str] = None
    likelihood: Optional[int] = None
    severity: Optional[int] = None
    treatment_strategy: Optional[str] = None
    action_plan: Optional[str] = None
    responsible_role: Optional[str] = None
    target_date: Optional[str] = None
    status: Optional[str] = None
    residual_likelihood: Optional[int] = None
    residual_severity: Optional[int] = None

class ContextRiskResponse(ContextRiskBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    risk_id: Optional[int] = None
    risk_score: int
    residual_risk_score: Optional[int] = None
    party_name: Optional[str] = None
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

class ContextStatsResponse(BaseModel):
    total_parties: int
    internal_parties: int
    external_parties: int
    total_risks: int
    high_risks: int
    controlled_risks: int

# ==================== TRAO ĐỔI THÔNG TIN (CLAUSE 7.4) ====================
class CommunicationLogBase(BaseModel):
    direction: str = "EXTERNAL"  # INTERNAL | EXTERNAL
    party_type: str = "GOVERNMENT"  # GOVERNMENT | CUSTOMER | SUPPLIER | EMPLOYEE | MEDIA | OTHER
    party_name: str
    subject: str
    content: str
    communication_date: date
    method: str = "EMAIL"  # EMAIL | PHONE | MEETING | LETTER | OFFICIAL_DISPATCH | OTHER
    responsible_person: str
    related_nc_id: Optional[uuid.UUID] = None
    attachment_url: Optional[str] = None
    status: str = "SENT"  # SENT | RECEIVED | ACKNOWLEDGED

class CommunicationLogCreate(CommunicationLogBase):
    comm_code: Optional[str] = None

class CommunicationLogUpdate(BaseModel):
    direction: Optional[str] = None
    party_type: Optional[str] = None
    party_name: Optional[str] = None
    subject: Optional[str] = None
    content: Optional[str] = None
    communication_date: Optional[date] = None
    method: Optional[str] = None
    responsible_person: Optional[str] = None
    related_nc_id: Optional[uuid.UUID] = None
    attachment_url: Optional[str] = None
    status: Optional[str] = None

class CommunicationLogResponse(CommunicationLogBase):
    model_config = ConfigDict(from_attributes=True)

    comm_id: uuid.UUID
    comm_code: str
    created_at: Optional[datetime] = None

# ==================== ĐỘI AN TOÀN THỰC PHẨM (CLAUSE 5.3 & QĐ 02) ====================
class FoodSafetyTeamMemberBase(BaseModel):
    member_name: Optional[str] = None
    role_in_team: Optional[str] = "MEMBER"  # TEAM_LEADER | VICE_LEADER | SECRETARY | MEMBER
    department: Optional[str] = None
    current_position: Optional[str] = None
    qualification_and_training: Optional[str] = None
    responsibility_description: Optional[str] = None
    appointment_decision_code: Optional[str] = "02/QĐ-ATTP-2026"
    appointment_date: Optional[Union[date, str]] = None
    status: Optional[str] = "ACTIVE"
    user_id: Optional[uuid.UUID] = None

    # Alternate fields mapped for frontend convenience
    full_name: Optional[str] = None
    role: Optional[str] = None
    job_title: Optional[str] = None
    qualification: Optional[str] = None
    responsibilities: Optional[str] = None
    decision_number: Optional[str] = None
    decision_date: Optional[Union[date, str]] = None
    phone: Optional[str] = None
    email: Optional[str] = None

class FoodSafetyTeamMemberCreate(FoodSafetyTeamMemberBase):
    pass

class FoodSafetyTeamMemberUpdate(BaseModel):
    member_name: Optional[str] = None
    role_in_team: Optional[str] = None
    department: Optional[str] = None
    current_position: Optional[str] = None
    qualification_and_training: Optional[str] = None
    responsibility_description: Optional[str] = None
    appointment_decision_code: Optional[str] = None
    appointment_date: Optional[Union[date, str]] = None
    status: Optional[str] = None
    user_id: Optional[uuid.UUID] = None

    full_name: Optional[str] = None
    role: Optional[str] = None
    job_title: Optional[str] = None
    qualification: Optional[str] = None
    responsibilities: Optional[str] = None
    decision_number: Optional[str] = None
    decision_date: Optional[Union[date, str]] = None
    phone: Optional[str] = None
    email: Optional[str] = None

class FoodSafetyTeamMemberResponse(FoodSafetyTeamMemberBase):
    model_config = ConfigDict(from_attributes=True)

    member_id: uuid.UUID
    id: Optional[uuid.UUID] = None
    created_at: Optional[datetime] = None


# ==================== WAVE 1: TENANTS, SITES, LINES, SHIFTS & MEMBERSHIPS ====================

class ProductionSectorCreate(BaseModel):
    sector_code: str = Field(..., min_length=2, max_length=50)
    sector_name: str = Field(..., min_length=2, max_length=255)
    description: Optional[str] = None
    default_iso_scope: Optional[str] = None
    is_active: bool = True


class ProductionSectorUpdate(BaseModel):
    sector_name: Optional[str] = None
    description: Optional[str] = None
    default_iso_scope: Optional[str] = None
    is_active: Optional[bool] = None


class ProductionSectorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    sector_id: uuid.UUID
    sector_code: str
    sector_name: str
    description: Optional[str] = None
    default_iso_scope: Optional[str] = None
    is_active: bool
    created_at: Optional[datetime] = None


class TenantCreate(BaseModel):
    tenant_code: str = Field(..., min_length=2, max_length=50)
    tenant_name: str = Field(..., min_length=2, max_length=255)
    sector_id: Optional[uuid.UUID] = None
    sector_name: Optional[str] = None
    tax_code: Optional[str] = None
    address: Optional[str] = None
    iso_scope: Optional[str] = None


class TenantUpdate(BaseModel):
    tenant_name: Optional[str] = None
    sector_id: Optional[uuid.UUID] = None
    sector_name: Optional[str] = None
    tax_code: Optional[str] = None
    address: Optional[str] = None
    iso_scope: Optional[str] = None
    status: Optional[str] = None  # ACTIVE | LOCKED


class TenantOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    tenant_id: uuid.UUID
    tenant_code: str
    tenant_name: str
    sector_id: Optional[uuid.UUID] = None
    sector_name: Optional[str] = None
    tax_code: Optional[str] = None
    address: Optional[str] = None
    iso_scope: Optional[str] = None
    status: str
    created_at: Optional[datetime] = None


class TenantAdminAssignRequest(BaseModel):
    user_id: uuid.UUID


class SiteCreate(BaseModel):
    site_code: str = Field(..., min_length=1, max_length=50)
    site_name: str = Field(..., min_length=2, max_length=255)
    address: Optional[str] = None


class SiteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    site_id: uuid.UUID
    tenant_id: uuid.UUID
    site_code: str
    site_name: str
    address: Optional[str] = None
    status: str


class ProductionLineCreate(BaseModel):
    site_id: Optional[uuid.UUID] = None
    line_code: str = Field(..., min_length=1, max_length=50)
    line_name: str = Field(..., min_length=2, max_length=255)


class ProductionLineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    line_id: uuid.UUID
    tenant_id: uuid.UUID
    site_id: Optional[uuid.UUID] = None
    line_code: str
    line_name: str
    status: str


class ShiftCreate(BaseModel):
    site_id: Optional[uuid.UUID] = None
    shift_code: str = Field(..., min_length=1, max_length=50)
    shift_name: str = Field(..., min_length=2, max_length=100)
    start_time: Optional[str] = None
    end_time: Optional[str] = None


class ShiftOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    shift_id: uuid.UUID
    tenant_id: uuid.UUID
    site_id: Optional[uuid.UUID] = None
    shift_code: str
    shift_name: str
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    status: str


class MembershipCreate(BaseModel):
    user_id: uuid.UUID
    roles: List[str] = Field(default_factory=list)
    site_id: Optional[uuid.UUID] = None
    line_id: Optional[uuid.UUID] = None
    shift_id: Optional[uuid.UUID] = None
    scope_type: str = "TENANT"
    status: str = "ACTIVE"
    is_default: bool = False


class MembershipUpdate(BaseModel):
    roles: Optional[List[str]] = None
    status: Optional[str] = None
    site_id: Optional[uuid.UUID] = None
    line_id: Optional[uuid.UUID] = None
    shift_id: Optional[uuid.UUID] = None
    scope_type: Optional[str] = None


class MembershipOut(BaseModel):
    membership_id: uuid.UUID
    user_id: uuid.UUID
    username: str
    full_name: str
    tenant_id: uuid.UUID
    status: str
    is_default: bool
    roles: List[str] = Field(default_factory=list)
    site_ids: List[uuid.UUID] = Field(default_factory=list)
    line_ids: List[uuid.UUID] = Field(default_factory=list)
    shift_ids: List[uuid.UUID] = Field(default_factory=list)


class RoleMigrationReportItem(BaseModel):
    user_id: uuid.UUID
    username: str
    full_name: str
    legacy_roles: List[str]
    mapped_roles: List[str]
    requires_review: bool
    reason: str

