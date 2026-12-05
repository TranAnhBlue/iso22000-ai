from typing import Optional, List, Dict, Any, Union
from uuid import UUID
from datetime import datetime, date
from pydantic import BaseModel, Field, ConfigDict, model_validator

# ==================== 0. HACCP PLAN SCHEMAS ====================
class HACCPPlanBase(BaseModel):
    plan_code: str = Field(..., max_length=50, description="Mã kế hoạch, ví dụ: HACCP-2026-CB01")
    plan_name: str = Field(..., max_length=255, description="Tên kế hoạch HACCP")
    product_line: str = Field(default="Chế biến Thủy hải sản", max_length=100)
    version: str = Field(default="1.0", max_length=20)
    team_leader: str = Field(default="Trưởng ban HACCP / QA", max_length=100)
    approved_by: Optional[str] = Field(default="Giám đốc Nhà máy", max_length=100)
    effective_date: Optional[date] = None
    scope_description: Optional[str] = None
    status: str = Field(default="ACTIVE", max_length=30)

class HACCPPlanCreate(HACCPPlanBase):
    pass

class HACCPPlanUpdate(BaseModel):
    plan_code: Optional[str] = None
    plan_name: Optional[str] = None
    product_line: Optional[str] = None
    version: Optional[str] = None
    team_leader: Optional[str] = None
    approved_by: Optional[str] = None
    effective_date: Optional[date] = None
    scope_description: Optional[str] = None
    status: Optional[str] = None

class HACCPPlanResponse(HACCPPlanBase):
    plan_id: UUID
    step_count: int = 0
    ccp_count: int = 0
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 1. PROCESS STEP SCHEMAS ====================
class ProcessStepBase(BaseModel):
    plan_id: Optional[UUID] = None
    step_number: int = Field(..., ge=1, description="Số thứ tự công đoạn trong lưu đồ")
    step_name: str = Field(..., max_length=255, description="Tên công đoạn sản xuất")
    product_line: str = Field(default="Chế biến Thủy hải sản", max_length=100)
    description: Optional[str] = None
    is_ccp_or_oprp: bool = Field(default=False, description="Được xác định là CCP hoặc oPRP")

class ProcessStepCreate(ProcessStepBase):
    pass

class ProcessStepUpdate(BaseModel):
    plan_id: Optional[UUID] = None
    step_number: Optional[int] = None
    step_name: Optional[str] = None
    product_line: Optional[str] = None
    description: Optional[str] = None
    is_ccp_or_oprp: Optional[bool] = None

class ProcessStepResponse(ProcessStepBase):
    step_id: UUID
    hazard_count: int = 0
    plan_name: Optional[str] = None
    plan_code: Optional[str] = None
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 2. HAZARD ANALYSIS SCHEMAS ====================
class HazardAnalysisBase(BaseModel):
    step_id: UUID
    hazard_type: str = Field(..., description="BIOLOGICAL (Sinh học) / CHEMICAL (Hóa học) / PHYSICAL (Vật lý) / ALLERGEN (Dị nguyên)")
    hazard_name: str = Field(..., max_length=255, description="Tên tác nhân mối nguy cụ thể")
    potential_consequence: Optional[str] = None
    likelihood: int = Field(default=2, ge=1, le=3, description="Khả năng xảy ra (1: Thấp, 2: Vừa, 3: Cao)")
    severity: int = Field(default=2, ge=1, le=3, description="Mức độ nghiêm trọng (1: Thấp, 2: Vừa, 3: Cao)")
    risk_score: Optional[int] = Field(default=4, ge=1, le=9)
    is_significant: bool = Field(default=True, description="Mối nguy có ý nghĩa an toàn thực phẩm?")
    control_measure: str = Field(..., description="Biện pháp kiểm soát đề xuất")
    
    # Cây quyết định Q1-Q4
    q1: Optional[str] = Field(default="YES", description="Q1: Có biện pháp kiểm soát?")
    q2: Optional[str] = Field(default="NO", description="Q2: Bước này có loại trừ/giảm thiểu mối nguy?")
    q3: Optional[str] = Field(default="YES", description="Q3: Nguy cơ nhiễm bẩn vượt mức chấp nhận?")
    q4: Optional[str] = Field(default="NO", description="Q4: Bước tiếp theo có loại trừ được?")
    
    classification: str = Field(default="PRP", description="Phân loại: CCP, OPRP, PRP, NOT_SIGNIFICANT")
    notes: Optional[str] = None

class HazardAnalysisCreate(HazardAnalysisBase):
    pass

class HazardAnalysisUpdate(BaseModel):
    step_id: Optional[UUID] = None
    hazard_type: Optional[str] = None
    hazard_name: Optional[str] = None
    potential_consequence: Optional[str] = None
    likelihood: Optional[int] = None
    severity: Optional[int] = None
    risk_score: Optional[int] = None
    is_significant: Optional[bool] = None
    control_measure: Optional[str] = None
    q1: Optional[str] = None
    q2: Optional[str] = None
    q3: Optional[str] = None
    q4: Optional[str] = None
    classification: Optional[str] = None
    notes: Optional[str] = None

class HazardAnalysisResponse(HazardAnalysisBase):
    hazard_id: UUID
    step_name: Optional[str] = None
    step_number: Optional[int] = None
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 3. CCP DEFINITION SCHEMAS ====================
class CCPDefinitionBase(BaseModel):
    ccp_code: str = Field(..., max_length=50, description="Mã hiệu CCP (Ví dụ: CCP 1, CCP 2, oPRP 1)")
    name: str = Field(..., max_length=255, description="Tên điểm kiểm soát tới hạn")
    process_step_id: Optional[UUID] = None
    hazard_description: str = Field(..., description="Mô tả mối nguy cần kiểm soát tại điểm này")
    critical_limit: Dict[str, Any] = Field(..., description="Cấu hình giới hạn tới hạn: {param, min, max, unit, condition_text}")
    monitoring_frequency: str = Field(default="Mỗi mẻ", max_length=100)
    monitoring_method: str = Field(..., description="Phương pháp và thiết bị giám sát")
    corrective_action_plan: str = Field(..., description="Kế hoạch hành động khắc phục khi vượt ngưỡng")
    responsible_role: str = Field(default="QC / Trưởng ca Sản xuất", max_length=100)
    status: str = Field(default="ACTIVE", description="ACTIVE, INACTIVE, REVIEWING")

class CCPDefinitionCreate(CCPDefinitionBase):
    pass

class CCPDefinitionUpdate(BaseModel):
    ccp_code: Optional[str] = None
    name: Optional[str] = None
    process_step_id: Optional[UUID] = None
    hazard_description: Optional[str] = None
    critical_limit: Optional[Dict[str, Any]] = None
    monitoring_frequency: Optional[str] = None
    monitoring_method: Optional[str] = None
    corrective_action_plan: Optional[str] = None
    responsible_role: Optional[str] = None
    status: Optional[str] = None

class CCPDefinitionResponse(CCPDefinitionBase):
    ccp_id: UUID
    step_name: Optional[str] = None
    plan_id: Optional[UUID] = None
    plan_code: Optional[str] = None
    last_measured_value: Optional[str] = None
    last_log_status: Optional[str] = "NORMAL"
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 4. CCP MONITORING LOG SCHEMAS ====================
class CCPMonitoringLogBase(BaseModel):
    ccp_id: UUID
    batch_number: str = Field(..., max_length=100, description="Mã số mẻ/lô sản xuất")
    test_time: Optional[datetime] = None
    measured_value: float = Field(..., description="Giá trị đo thực tế (ví dụ: 78.4, 1.4, -21.0)")
    unit: str = Field(default="°C", max_length=20)
    hazard_group: str = Field(default="PHYSICAL", description="Nhóm thông số mối nguy: PHYSICAL (Vật lý), CHEMICAL (Hóa học), BIOLOGICAL (Vi sinh)")
    parameter_name: Optional[str] = Field(default=None, description="Tên chỉ tiêu kỹ thuật đo đạc (ví dụ: Nhiệt độ cấp đông tâm, Nồng độ Chlorine tự do, Tổng vi khuẩn hiếu khí TPC)")
    measured_details: Optional[Dict[str, Any]] = None
    is_critical_limit_exceeded: bool = Field(default=False)
    status: str = Field(default="NORMAL", description="NORMAL, WARNING, CRITICAL")
    deviation_action: Optional[str] = None
    verification_status: str = Field(default="VERIFIED", description="PENDING, VERIFIED, REJECTED")
    notes: Optional[str] = None

class CCPMonitoringLogCreate(CCPMonitoringLogBase):
    checked_by: Optional[UUID] = None
    verified_by: Optional[UUID] = None
    source: str = Field(default="MANUAL", description="MANUAL, OCR, API, OFFLINE")
    limit_version: Optional[int] = None
    schedule_occurrence_id: Optional[UUID] = None
    material_source: Optional[str] = None
    material_lot_code: Optional[str] = None
    device_code: Optional[str] = None
    evidence_urls: Optional[List[str]] = None
    idempotency_key: Optional[str] = None
    dataset_tag: str = Field(default="PRODUCTION", description="PRODUCTION | SIMULATION")

class CCPMonitoringLogUpdate(BaseModel):
    batch_number: Optional[str] = None
    measured_value: Optional[float] = None
    unit: Optional[str] = None
    hazard_group: Optional[str] = None
    parameter_name: Optional[str] = None
    measured_details: Optional[Dict[str, Any]] = None
    is_critical_limit_exceeded: Optional[bool] = None
    status: Optional[str] = None
    deviation_action: Optional[str] = None
    verification_status: Optional[str] = None
    notes: Optional[str] = None

class CCPMonitoringLogResponse(CCPMonitoringLogBase):
    log_id: UUID
    ccp_code: Optional[str] = None
    ccp_name: Optional[str] = None
    critical_limit_text: Optional[str] = None
    inspector_name: Optional[str] = None
    verifier_name: Optional[str] = None
    limit_version: int = 1
    source: str = "MANUAL"
    received_at: Optional[datetime] = None
    event_ids: List[UUID] = Field(default_factory=list)
    nc_id: Optional[UUID] = None
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 5. PRP PROGRAM SCHEMAS ====================
class PRPProgramBase(BaseModel):
    program_code: str = Field(..., max_length=50, description="Mã chương trình (GMP-01, SSOP-01...)")
    program_name: str = Field(..., max_length=255, description="Tên chương trình tiên quyết")
    group: str = Field(default="GMP", max_length=50, description="GMP, SSOP, 5S, PEST_CONTROL, WATER_SAFETY")
    scope: Optional[str] = Field(default="Toàn nhà máy")
    frequency: str = Field(default="Theo ca sản xuất", max_length=50)
    responsible_dept: str = Field(default="Phòng Sản xuất", max_length=100)
    status: str = Field(default="ACTIVE", description="ACTIVE, INACTIVE")
    description: Optional[str] = None

class PRPProgramCreate(PRPProgramBase):
    pass

class PRPProgramUpdate(BaseModel):
    program_code: Optional[str] = None
    program_name: Optional[str] = None
    group: Optional[str] = None
    scope: Optional[str] = None
    frequency: Optional[str] = None
    responsible_dept: Optional[str] = None
    status: Optional[str] = None
    description: Optional[str] = None

class PRPProgramResponse(PRPProgramBase):
    program_id: UUID
    checklist_count: int = 0
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 6. PRP CHECKLIST LOG SCHEMAS ====================
class PRPChecklistLogBase(BaseModel):
    program_id: UUID
    shift_name: str = Field(default="Ca sáng", max_length=50)
    check_date: date = Field(default_factory=date.today)
    check_time: Optional[str] = Field(default="07:30")
    items_checked: List[Dict[str, Any]] = Field(default_factory=list, description="Danh sách câu hỏi & kết quả")
    compliance_rate: float = Field(default=100.0, ge=0.0, le=100.0)
    status: str = Field(default="COMPLIANT", description="COMPLIANT, ACTION_REQUIRED, NON_COMPLIANT")
    finding_notes: Optional[str] = None
    corrective_action: Optional[str] = None

class PRPChecklistLogCreate(PRPChecklistLogBase):
    checked_by: Optional[UUID] = None
    template_version: str = Field(default="1.0")
    source: str = Field(default="MANUAL")
    evidence_urls: Optional[List[str]] = None
    exempt_reason: Optional[str] = None
    idempotency_key: Optional[str] = None

class PRPChecklistLogUpdate(BaseModel):
    shift_name: Optional[str] = None
    check_date: Optional[date] = None
    check_time: Optional[str] = None
    items_checked: Optional[List[Dict[str, Any]]] = None
    compliance_rate: Optional[float] = None
    status: Optional[str] = None
    finding_notes: Optional[str] = None
    corrective_action: Optional[str] = None

class PRPChecklistLogResponse(PRPChecklistLogBase):
    check_id: UUID
    program_code: Optional[str] = None
    program_name: Optional[str] = None
    group: Optional[str] = None
    inspector_name: Optional[str] = None
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 7. KPI STATS SCHEMAS ====================
class HACCPStatsResponse(BaseModel):
    total_steps: int
    total_hazards: int
    total_ccps: int
    active_ccps: int
    total_logs_today: int
    normal_logs_count: int
    warning_logs_count: int
    critical_breaches_count: int
    in_limit_percentage: float
    total_prp_programs: int
    prp_compliance_rate_avg: float


# ==================== 8. AI ASSISTANT SCHEMAS ====================
class AIHazardItem(BaseModel):
    hazard_type: str
    hazard_name: str
    potential_consequence: str
    likelihood: int
    severity: int
    risk_score: int
    is_significant: bool
    control_measure: str
    q1: str
    q2: str
    q3: str
    q4: str
    recommended_classification: str  # CCP, OPRP, PRP

class AIHazardSuggestRequest(BaseModel):
    step_name: str
    product_line: str = "Chế biến Thủy hải sản"
    step_description: Optional[str] = None

class AIHazardSuggestResponse(BaseModel):
    step_name: str
    product_line: str
    identified_hazards: List[AIHazardItem]
    ai_rationale: str
    confidence_score: float = 95.0

class AICCPDeviationRequest(BaseModel):
    ccp_code: str
    measured_value: float
    unit: str
    batch_number: str
    critical_limit_text: str
    deviation_description: Optional[str] = None

class AICCPDeviationResponse(BaseModel):
    severity_level: str  # CRITICAL / WARNING
    immediate_containment: List[str]  # Cách ly lô, dừng chuyền...
    root_cause_hypothesis: List[str]  # Giả định nguyên nhân
    corrective_actions: List[str]  # Hành động khắc phục
    disposition_plan: str  # Kế hoạch xử lý sản phẩm không phù hợp (tái chế / hủy)
    iso_clause_reference: str = "ISO 22000:2018 Điều khoản 8.9.2 (Sự không phù hợp & Hành động khắc phục)"


# ==================== 9. HACCP PLAN REVIEWS (CLAUSE 8.6 & 8.8) ====================
class HACCPPlanReviewBase(BaseModel):
    plan_id: UUID
    review_date: date
    review_type: str = "PERIODIC"  # PERIODIC | TRIGGERED_BY_CHANGE | POST_INCIDENT
    triggered_by_change_id: Optional[UUID] = None
    reviewed_by_name: str
    scope_of_review: str
    findings: str
    changes_required: bool = False
    plan_version_before: str = "1.0"
    plan_version_after: str = "1.0"
    approval_status: str = "APPROVED"  # APPROVED | REVISION_REQUIRED
    approved_by_name: Optional[str] = "Đội trưởng Đội ATTP"

class HACCPPlanReviewCreate(HACCPPlanReviewBase):
    review_code: Optional[str] = None

class HACCPPlanReviewResponse(HACCPPlanReviewBase):
    model_config = ConfigDict(from_attributes=True)

    review_id: UUID
    review_code: str
    plan_name: Optional[str] = None
    created_at: Optional[datetime] = None


# ==================== 10. SYNC FLOW STEPS FROM WORKFLOW BUILDER ====================
class SyncFlowStepItem(BaseModel):
    step_id: Optional[Union[UUID, str]] = None
    step_number: Optional[int] = 1
    step_name: str = Field(..., max_length=255, description="Tên công đoạn sản xuất")
    product_line: Optional[str] = "Chế biến Thủy hải sản"
    description: Optional[str] = None
    is_ccp_or_oprp: Optional[bool] = False

    model_config = ConfigDict(extra="ignore")

class SyncFlowStepsRequest(BaseModel):
    steps: List[SyncFlowStepItem]

    model_config = ConfigDict(extra="ignore")


class FlowchartNode(BaseModel):
    id: str
    label: str
    type: str = "process"
    position: Optional[Dict[str, float]] = None
    is_ccp_or_oprp: bool = False
    model_config = ConfigDict(extra="allow")


class FlowchartEdge(BaseModel):
    id: str
    source: str
    target: str
    label: Optional[str] = None
    model_config = ConfigDict(extra="allow")


def validate_flowchart_structure(nodes: List[FlowchartNode], edges: List[FlowchartEdge]) -> None:
    if not nodes:
        raise ValueError("Lưu đồ công đoạn phải có ít nhất 1 bước.")
    node_ids = {n.id for n in nodes}
    for e in edges:
        if e.source not in node_ids or e.target not in node_ids:
            raise ValueError(f"Liên kết {e.id} trỏ tới công đoạn không tồn tại.")


class SaveWorkflowAndStepsRequest(BaseModel):
    workflow: Dict[str, Any] = Field(..., description="Thông tin Workflow Template (code, title, nodes, edges,...)")
    steps: Optional[List[SyncFlowStepItem]] = Field(default=None, description="Danh sách công đoạn cần đồng bộ (nếu để trống sẽ tự tạo từ workflow.nodes)")

    model_config = ConfigDict(extra="ignore")


class SaveWorkflowAndStepsResponse(BaseModel):
    workflow_id: UUID
    workflow_code: str
    workflow_title: str
    steps: List[ProcessStepResponse]
    message: str

    model_config = ConfigDict(from_attributes=True)


# ==================== 11. METAL DETECTOR LOG SCHEMAS (BM06-KSQT) ====================
class MetalDetectorLogBase(BaseModel):
    machine_code: str = Field(default="MD-01", max_length=50)
    machine_name: str = Field(default="Máy dò kim loại băng tải", max_length=100)
    log_date: date = Field(default_factory=date.today)
    check_time: str = Field(..., max_length=20, description="07:00, 09:00, 11:00...")
    shift_name: str = Field(default="Ca 1", max_length=50)
    batch_number: str = Field(..., max_length=100)
    product_name: str = Field(..., max_length=255)
    fe_standard_mm: float = Field(default=0.50, description="Đường kính thỏi chuẩn Fe (mm)")
    fe_detected: bool = Field(default=True, description="Máy phát hiện thỏi chuẩn Fe")
    sus_standard_mm: float = Field(default=0.80, description="Đường kính thỏi chuẩn SUS 304 (mm)")
    sus_detected: bool = Field(default=True, description="Máy phát hiện thỏi chuẩn SUS 304")
    rejection_mechanism_working: bool = Field(default=True, description="Cơ cấu loại bỏ/còi báo hoạt động tốt")
    metal_detected_count: int = Field(default=0, description="Số sản phẩm chứa kim loại bị loại")
    test_result: str = Field(default="PASSED", description="PASSED, FAILED")
    corrective_action: Optional[str] = None
    checked_by_name: str = Field(..., max_length=100)
    verified_by_name: Optional[str] = None
    notes: Optional[str] = None

class MetalDetectorLogCreate(MetalDetectorLogBase):
    pass

class MetalDetectorLogUpdate(BaseModel):
    machine_code: Optional[str] = None
    machine_name: Optional[str] = None
    log_date: Optional[date] = None
    check_time: Optional[str] = None
    shift_name: Optional[str] = None
    batch_number: Optional[str] = None
    product_name: Optional[str] = None
    fe_standard_mm: Optional[float] = None
    fe_detected: Optional[bool] = None
    sus_standard_mm: Optional[float] = None
    sus_detected: Optional[bool] = None
    rejection_mechanism_working: Optional[bool] = None
    metal_detected_count: Optional[int] = None
    test_result: Optional[str] = None
    corrective_action: Optional[str] = None
    checked_by_name: Optional[str] = None
    verified_by_name: Optional[str] = None
    notes: Optional[str] = None

class MetalDetectorLogResponse(MetalDetectorLogBase):
    log_id: UUID
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 12. IN-PROCESS QC LOG SCHEMAS (BM01-BM05 KSQT) ====================
class InProcessQCLogBase(BaseModel):
    inspection_code: Optional[str] = None
    stage_code: str = Field(..., max_length=50, description="WASH_CUT, DRY_COOL, GRIND_SIEVE, GELATINIZE, FINISHED_PRODUCT")
    stage_name: str = Field(..., max_length=150)
    log_date: date = Field(default_factory=date.today)
    check_time: str = Field(..., max_length=20)
    shift_name: str = Field(default="Ca 1", max_length=50)
    batch_number: str = Field(..., max_length=100)
    product_name: str = Field(..., max_length=255)
    criteria_data: Dict[str, Any] = Field(default_factory=dict, description="Các chỉ tiêu kiểm tra cụ thể theo công đoạn")
    overall_status: str = Field(default="PASS", description="PASS, WARNING, FAIL")
    deviations: Optional[str] = None
    corrective_actions: Optional[str] = None
    inspector_name: str = Field(..., max_length=100)
    supervisor_name: Optional[str] = None
    notes: Optional[str] = None

class InProcessQCLogCreate(InProcessQCLogBase):
    pass

class InProcessQCLogUpdate(BaseModel):
    stage_code: Optional[str] = None
    stage_name: Optional[str] = None
    log_date: Optional[date] = None
    check_time: Optional[str] = None
    shift_name: Optional[str] = None
    batch_number: Optional[str] = None
    product_name: Optional[str] = None
    criteria_data: Optional[Dict[str, Any]] = None
    overall_status: Optional[str] = None
    deviations: Optional[str] = None
    corrective_actions: Optional[str] = None
    inspector_name: Optional[str] = None
    supervisor_name: Optional[str] = None
    notes: Optional[str] = None

class InProcessQCLogResponse(InProcessQCLogBase):
    log_id: UUID
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 10. PEST CONTROL LOG SCHEMAS (BM01-SVGH) ====================
class PestControlLogBase(BaseModel):
    log_code: Optional[str] = None
    check_date: date = Field(default_factory=date.today)
    inspector_name: str = Field(..., max_length=100)
    trap_locations: List[Dict[str, Any]] = Field(default_factory=list)
    total_pests_caught: int = 0
    corrective_actions: Optional[str] = None
    status: str = Field(default="COMPLETED", max_length=30)

class PestControlLogCreate(PestControlLogBase):
    pass

class PestControlLogUpdate(BaseModel):
    check_date: Optional[date] = None
    inspector_name: Optional[str] = None
    trap_locations: Optional[List[Dict[str, Any]]] = None
    total_pests_caught: Optional[int] = None
    corrective_actions: Optional[str] = None
    status: Optional[str] = None

class PestControlLogResponse(PestControlLogBase):
    log_id: UUID
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 11. ALLERGEN CONTROL SCHEMAS (BM01-CGDU) ====================
class AllergenControlBase(BaseModel):
    allergen_code: Optional[str] = None
    material_name: str = Field(..., max_length=255)
    allergen_types: str = Field(..., max_length=255)
    is_contained_in_product: bool = True
    cross_contact_risk_stage: Optional[str] = None
    preventive_measures: str = Field(..., description="Biện pháp kiểm soát & ngăn ngừa lây nhiễm chéo")
    responsible_person: str = Field(..., max_length=100)
    status: str = Field(default="ACTIVE", max_length=30)

class AllergenControlCreate(AllergenControlBase):
    pass

class AllergenControlUpdate(BaseModel):
    material_name: Optional[str] = None
    allergen_types: Optional[str] = None
    is_contained_in_product: Optional[bool] = None
    cross_contact_risk_stage: Optional[str] = None
    preventive_measures: Optional[str] = None
    responsible_person: Optional[str] = None
    status: Optional[str] = None

class AllergenControlResponse(AllergenControlBase):
    allergen_id: UUID
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 12. VISITOR HEALTH SCHEMAS (BM03-KSSK) ====================
class VisitorHealthDeclarationBase(BaseModel):
    declaration_code: Optional[str] = None
    visit_date: date = Field(default_factory=date.today)
    visitor_name: str = Field(..., max_length=100)
    company_name: str = Field(..., max_length=150)
    purpose_of_visit: str = Field(..., max_length=255)
    has_diarrhea: bool = False
    has_fever_cough: bool = False
    has_open_wound: bool = False
    visited_epidemic_area: bool = False
    is_approved_entry: bool = True
    escort_person: Optional[str] = None
    commitment_signed: bool = True
    notes: Optional[str] = None

class VisitorHealthDeclarationCreate(VisitorHealthDeclarationBase):
    pass

class VisitorHealthDeclarationUpdate(BaseModel):
    visitor_name: Optional[str] = None
    company_name: Optional[str] = None
    purpose_of_visit: Optional[str] = None
    has_diarrhea: Optional[bool] = None
    has_fever_cough: Optional[bool] = None
    has_open_wound: Optional[bool] = None
    visited_epidemic_area: Optional[bool] = None
    is_approved_entry: Optional[bool] = None
    escort_person: Optional[str] = None
    commitment_signed: Optional[bool] = None
    notes: Optional[str] = None

class VisitorHealthDeclarationResponse(VisitorHealthDeclarationBase):
    declaration_id: UUID
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 13. FIRST AID SCHEMAS (BM01-KSSK) ====================
class FirstAidLogBase(BaseModel):
    log_code: Optional[str] = None
    issue_date: date = Field(default_factory=date.today)
    recipient_name: str = Field(..., max_length=100)
    department: str = Field(..., max_length=100)
    reason_symptom: str = Field(..., description="Lý do / triệu chứng")
    supplies_provided: str = Field(..., description="Tên thuốc / dụng cụ y tế")
    quantity: int = Field(default=1, ge=1)
    dispenser_name: str = Field(..., max_length=100)
    status_after_aid: str = Field(default="Tiếp tục làm việc")
    notes: Optional[str] = None

class FirstAidLogCreate(FirstAidLogBase):
    pass

class FirstAidLogUpdate(BaseModel):
    issue_date: Optional[date] = None
    recipient_name: Optional[str] = None
    department: Optional[str] = None
    reason_symptom: Optional[str] = None
    supplies_provided: Optional[str] = None
    quantity: Optional[int] = None
    dispenser_name: Optional[str] = None
    status_after_aid: Optional[str] = None
    notes: Optional[str] = None

class FirstAidLogResponse(FirstAidLogBase):
    log_id: UUID
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 14. VEHICLE INSPECTION SCHEMAS (BM01-PTVC) ====================
class VehicleInspectionLogBase(BaseModel):
    inspection_code: Optional[str] = None
    inspection_date: date = Field(default_factory=date.today)
    customer_name: str = Field(..., max_length=255)
    vehicle_type: str = Field(..., max_length=100)
    license_plate: str = Field(..., max_length=50)
    driver_name: str = Field(..., max_length=100)
    check_registration_valid: bool = True
    check_clean_floor: bool = True
    check_no_odor: bool = True
    check_no_pests: bool = True
    check_enclosed_tarp: bool = True
    overall_result: str = Field(default="PASSED", max_length=30)
    inspector_name: str = Field(..., max_length=100)
    corrective_action: Optional[str] = None

class VehicleInspectionLogCreate(VehicleInspectionLogBase):
    pass

class VehicleInspectionLogUpdate(BaseModel):
    customer_name: Optional[str] = None
    vehicle_type: Optional[str] = None
    license_plate: Optional[str] = None
    driver_name: Optional[str] = None
    check_registration_valid: Optional[bool] = None
    check_clean_floor: Optional[bool] = None
    check_no_odor: Optional[bool] = None
    check_no_pests: Optional[bool] = None
    check_enclosed_tarp: Optional[bool] = None
    overall_result: Optional[str] = None
    inspector_name: Optional[str] = None
    corrective_action: Optional[str] = None

class VehicleInspectionLogResponse(VehicleInspectionLogBase):
    inspection_id: UUID
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 15. WATER SAFETY LIMIT PROFILE SCHEMAS (BM01-SSOP-NUOC) ====================
class WaterSafetyLimitProfileBase(BaseModel):
    profile_code: str = Field(..., min_length=3, max_length=50)
    profile_name: str = Field(..., min_length=3, max_length=255)
    ph_min: float
    ph_max: float
    chlorine_min_ppm: float = Field(..., ge=0)
    chlorine_max_ppm: float = Field(..., ge=0)
    turbidity_max_ntu: float = Field(..., ge=0)
    coliform_max_cfu: float = Field(..., ge=0)
    e_coli_max_cfu: float = Field(..., ge=0)
    effective_date: date = Field(default_factory=date.today)
    status: str = Field(default="DRAFT", pattern="^(DRAFT|ACTIVE|RETIRED)$")
    notes: Optional[str] = None

    @model_validator(mode="after")
    def validate_ranges(self):
        if self.ph_min > self.ph_max:
            raise ValueError("Giới hạn pH nhỏ nhất không được lớn hơn giới hạn lớn nhất")
        if self.chlorine_min_ppm > self.chlorine_max_ppm:
            raise ValueError("Giới hạn clo nhỏ nhất không được lớn hơn giới hạn lớn nhất")
        return self


class WaterSafetyLimitProfileCreate(WaterSafetyLimitProfileBase):
    pass


class WaterSafetyLimitProfileResponse(WaterSafetyLimitProfileBase):
    profile_id: UUID
    approved_by_name: Optional[str] = None
    approved_at: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 16. WATER SAFETY RECORD SCHEMAS (BM01-SSOP-NUOC) ====================
class WaterSafetyRecordBase(BaseModel):
    record_code: Optional[str] = None
    sampling_point: str = Field(..., max_length=255, description="Vị trí lấy mẫu nước/đá")
    sampling_date: date = Field(default_factory=date.today)
    sampling_time: str = Field(default="07:00", max_length=20)
    ph_level: float = Field(default=7.2, description="Độ pH đo được")
    chlorine_ppm: float = Field(default=0.5, description="Clo dư đo được (mg/L)")
    turbidity_ntu: float = Field(default=0.5, description="Độ đục đo được (NTU)")
    sensory_result: str = Field(default="Trong suốt, không màu, không mùi vị lạ", max_length=100)
    coliform_cfu: Optional[float] = 0.0
    e_coli_cfu: Optional[float] = 0.0
    overall_status: str = Field(default="PASS", max_length=30)
    tested_by_name: str = Field(default="Kỹ thuật Cơ điện", max_length=100)
    verified_by_name: Optional[str] = None
    corrective_action: Optional[str] = None
    notes: Optional[str] = None

class WaterSafetyRecordCreate(WaterSafetyRecordBase):
    pass

class WaterSafetyRecordResponse(WaterSafetyRecordBase):
    record_id: UUID
    limit_profile_id: Optional[UUID] = None
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 16. CHEMICAL RECORD & MSDS SCHEMAS (BM01-SSOP-HOACHAT) ====================
class ChemicalRecordBase(BaseModel):
    chemical_code: str = Field(..., max_length=50)
    chemical_name: str = Field(..., max_length=255)
    purpose: str = Field(..., max_length=255)
    is_food_grade: bool = True
    supplier_name: str = Field(..., max_length=255)
    msds_document_url: Optional[str] = None
    msds_file_name: Optional[str] = None
    msds_expiry_date: Optional[date] = None
    dilution_ratio: str = Field(default="1:1000", max_length=100)
    storage_location: str = Field(default="Kho hóa chất riêng biệt có khóa", max_length=255)
    approval_status: str = Field(default="APPROVED", max_length=30)
    current_stock_kg: float = Field(default=50.0)
    safety_instructions: Optional[str] = None
    approved_by: Optional[str] = None

class ChemicalRecordCreate(ChemicalRecordBase):
    pass

class ChemicalRecordUpdate(BaseModel):
    chemical_name: Optional[str] = None
    purpose: Optional[str] = None
    is_food_grade: Optional[bool] = None
    supplier_name: Optional[str] = None
    msds_document_url: Optional[str] = None
    msds_file_name: Optional[str] = None
    msds_expiry_date: Optional[date] = None
    dilution_ratio: Optional[str] = None
    storage_location: Optional[str] = None
    approval_status: Optional[str] = None
    current_stock_kg: Optional[float] = None
    safety_instructions: Optional[str] = None
    approved_by: Optional[str] = None

class ChemicalRecordResponse(ChemicalRecordBase):
    chemical_id: UUID
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 17. WASTE MANAGEMENT LOG SCHEMAS (BM01-SSOP-RACTHAI) ====================
class WasteLogBase(BaseModel):
    log_code: Optional[str] = None
    log_date: date = Field(default_factory=date.today)
    waste_type: str = Field(default="ORGANIC_BYPRODUCT", max_length=50)
    description: str = Field(..., max_length=255)
    quantity_kg: float = Field(..., gt=0)
    storage_area: str = Field(default="Nhà chứa phụ phẩm khép kín", max_length=150)
    disposal_contractor: str = Field(default="Nhà máy Bột cá An Giang", max_length=255)
    transfer_note_code: Optional[str] = None
    status: str = Field(default="TRANSFERRED", max_length=30)
    handled_by_name: str = Field(default="Tổ Vệ sinh Môi trường", max_length=100)
    notes: Optional[str] = None

class WasteLogCreate(WasteLogBase):
    pass

class WasteLogResponse(WasteLogBase):
    waste_id: UUID
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==================== 18. ENVIRONMENTAL MONITORING SCHEMAS ====================
class EnvironmentalMonitoringScheduleBase(BaseModel):
    item_code: str = Field(..., max_length=50)
    target_object: str = Field(..., max_length=150)
    parameters: str = Field(..., max_length=255)
    frequency: str = Field(default="1 tháng/lần", max_length=50)
    testing_unit: str = Field(default="Trung tâm Kiểm nghiệm Pasteur / Quatest", max_length=255)
    last_tested_date: Optional[date] = None
    next_due_date: date
    status: str = Field(default="SCHEDULED", max_length=30)
    last_result: Optional[str] = "PASSED"

class EnvironmentalMonitoringScheduleCreate(EnvironmentalMonitoringScheduleBase):
    pass

class EnvironmentalMonitoringScheduleResponse(EnvironmentalMonitoringScheduleBase):
    schedule_id: UUID
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)
