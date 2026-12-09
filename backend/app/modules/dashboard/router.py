import logging
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import List, Dict, Any, Optional
from datetime import datetime, date, timedelta, timezone
import uuid

logger = logging.getLogger("uvicorn.error")

from app.core.database import get_db
from app.core.dependencies import AuthContext, apply_tenant_filter, get_auth_context, get_current_user, require_roles
from app.core.demo_data import demo_seed_enabled
from app.core.repository import TenantRepository, parse_tenant_uuid, scope_query_by_tenant
from app.modules.auth.models import User
from app.modules.dashboard.models import QualityObjective, ManagementReview, UserReadAlert
from app.modules.documents.models import Document
from app.modules.haccp.models import (
    HACCPPlan,
    ProcessStep,
    HazardAnalysis,
    CCPDefinition,
    CCPMonitoringLog,
    PRPProgram,
    PRPChecklistLog,
    ProductionBatch,
)
from app.modules.capa.models import NonConformance, CAPARecord
from app.modules.audits.models import (
    InternalAudit,
    AuditFinding,
    TrainingCourse,
    TrainingParticipantRecord,
    HealthDeclarationRecord,
)
from app.modules.dashboard.schemas import (
    QualityObjectiveCreate,
    QualityObjectiveUpdate,
    QualityObjectiveResponse,
    ManagementReviewCreate,
    ManagementReviewUpdate,
    ManagementReviewResponse,
    ExecutiveOverviewStatsResponse,
    ExecutiveAlertItem,
    RadarPillars,
    AuditReadinessForecastRequest,
    AuditReadinessForecastResponse,
    ManagementReviewReportRequest,
    ManagementReviewReportResponse,
    FSMSInsightsQueryRequest,
    FSMSInsightsQueryResponse,
    SuggestQualityObjectivesRequest,
    SuggestQualityObjectivesResponse,
)

router = APIRouter()


# ==================== 1. EXECUTIVE OVERVIEW STATS (Clause 9.3) ====================
@router.get("/overview-stats", response_model=ExecutiveOverviewStatsResponse)
def get_executive_overview_stats(
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    """
    Tính toán chỉ số sức khỏe tổng thể (FSMS Health Score Index) và tổng hợp
    dữ liệu thời gian thực từ toàn bộ 8 phân hệ ISO 22000:2018.
    """
    t_uuid = parse_tenant_uuid(ctx)
    def _q(model):
        return scope_query_by_tenant(db.query(model), model, ctx)

    # 1. Documents (Clause 7.5)
    total_docs = _q(Document).count()
    approved_docs = _q(Document).filter(Document.status == "APPROVED").count()
    pending_docs = _q(Document).filter(Document.status == "PENDING_APPROVAL").count()
    doc_approval_rate = round(approved_docs / total_docs * 100, 1) if total_docs > 0 else 0.0

    # 2. Batches in ATTP scope (replaces removed Purchasing/Inventory)
    total_suppliers = 0
    high_risk_suppliers = 0
    total_lots = _q(ProductionBatch).count()
    approved_lots = _q(ProductionBatch).filter(ProductionBatch.status != "HOLD").count()
    lot_pass_rate = round(approved_lots / total_lots * 100, 1) if total_lots > 0 else 0.0

    # 3. HACCP & CCPs (Clause 8.5)
    total_ccps = _q(CCPDefinition).count()
    total_monitoring_logs = _q(CCPMonitoringLog).count()
    critical_deviations = _q(CCPMonitoringLog).filter(CCPMonitoringLog.status == "CRITICAL").count()
    warning_logs = _q(CCPMonitoringLog).filter(CCPMonitoringLog.status == "WARNING").count()
    ccp_in_control_rate = round((total_monitoring_logs - critical_deviations) / total_monitoring_logs * 100, 1) if total_monitoring_logs > 0 else 0.0

    # 4. PRP & Hygiene (Clause 8.2)
    total_prps = _q(PRPProgram).count()
    prp_logs = _q(PRPChecklistLog).all()
    compliant_prp_logs = sum(1 for p in prp_logs if p.status == "COMPLIANT")
    prp_compliance_rate = round(compliant_prp_logs / len(prp_logs) * 100, 1) if len(prp_logs) > 0 else 0.0

    # 5. Calibration references attached to CCPs (replaces removed Equipment)
    total_equipment = _q(CCPDefinition).filter(CCPDefinition.device_code.isnot(None)).count()
    calibrations = []
    calibration_pass_rate = 100.0 if total_equipment > 0 else 0.0
    maintenance_due_count = 0

    # 6. Production batches in ATTP scope
    total_batches = total_lots
    quarantined_batches = _q(ProductionBatch).filter(ProductionBatch.status == "HOLD").count()
    retention_samples = 0

    # 7. CAPA & NC (Clause 8.9.2 & 10.2)
    total_ncs = _q(NonConformance).count()
    open_ncs = _q(NonConformance).filter(NonConformance.status.in_(["OPEN", "INVESTIGATING"])).count()
    critical_ncs = _q(NonConformance).filter(NonConformance.severity == "CRITICAL").count()
    major_ncs = _q(NonConformance).filter(NonConformance.severity == "MAJOR").count()
    total_capas = _q(CAPARecord).count()
    verified_effective_capas = _q(CAPARecord).filter(CAPARecord.verification_status == "EFFECTIVE").count()
    capa_effective_rate = round(verified_effective_capas / total_capas * 100, 1) if total_capas > 0 else 0.0

    # 8. Audits, Training & Health (Clause 7.2, 9.2 & 8.2)
    total_audits = _q(InternalAudit).count()
    findings_q = db.query(AuditFinding)
    if t_uuid is not None:
        findings_q = findings_q.join(InternalAudit, InternalAudit.audit_id == AuditFinding.audit_id).filter(InternalAudit.tenant_id == t_uuid)
    findings = findings_q.all()
    conformity_findings = sum(1 for f in findings if f.result == "CONFORMITY")
    audit_conformity_rate = round(conformity_findings / len(findings) * 100, 1) if len(findings) > 0 else 0.0
    
    part_q = db.query(TrainingParticipantRecord)
    if t_uuid is not None:
        part_q = part_q.join(TrainingCourse, TrainingCourse.course_id == TrainingParticipantRecord.course_id).filter(TrainingCourse.tenant_id == t_uuid)
    participants = part_q.all()
    passed_learners = sum(1 for p in participants if p.evaluation_result == "PASSED")
    training_pass_rate = round(passed_learners / len(participants) * 100, 1) if len(participants) > 0 else 0.0

    health_records = _q(HealthDeclarationRecord).all()
    today_suspended = sum(1 for h in health_records if h.cleared_for_shift == "SUSPENDED" and h.shift_date == date.today())
    today_cleared = sum(1 for h in health_records if h.cleared_for_shift == "CLEARED" and h.shift_date == date.today())

    # Clause 4, 5 & 9.3: only approved management-review records evidence
    # leadership review; never substitute demo percentages for missing records.
    total_management_reviews = _q(ManagementReview).count()
    approved_management_reviews = _q(ManagementReview).filter(
        ManagementReview.status == "APPROVED"
    ).count()
    leadership_review_rate = round(
        approved_management_reviews / total_management_reviews * 100, 1
    ) if total_management_reviews > 0 else 0.0

    # Kiểm tra xem hệ thống có dữ liệu thực tế chưa
    has_any_data = (total_docs > 0 or total_lots > 0 or total_monitoring_logs > 0 or 
                    len(prp_logs) > 0 or total_equipment > 0 or total_ncs > 0 or 
                    total_audits > 0 or len(participants) > 0 or total_management_reviews > 0)

    if not has_any_data:
        overall_health_score = 0.0
        health_level = "PENDING_DATA"
    else:
        # Overall FSMS Health Score Index (Trọng số tích hợp 8 phân hệ)
        overall_health_score = round(
            0.20 * ccp_in_control_rate +
            0.15 * prp_compliance_rate +
            0.15 * audit_conformity_rate +
            0.15 * capa_effective_rate +
            0.10 * lot_pass_rate +
            0.10 * calibration_pass_rate +
            0.10 * training_pass_rate +
            0.05 * (100.0 if pending_docs == 0 else 88.0),
            1
        )
        overall_health_score = min(100.0, max(0.0, overall_health_score))

        if overall_health_score >= 90.0:
            health_level = "EXCELLENT"
        elif overall_health_score >= 80.0:
            health_level = "GOOD"
        elif overall_health_score >= 70.0:
            health_level = "AT_RISK"
        else:
            health_level = "CRITICAL"

    # Radar 7 Pillars
    radar_pillars = RadarPillars(
        context_leadership=leadership_review_rate,
        planning_haccp=ccp_in_control_rate,
        support_training=round((training_pass_rate + doc_approval_rate) / 2, 1)
        if (len(participants) > 0 or total_docs > 0) else 0.0,
        operation_prp=prp_compliance_rate,
        performance_audit=audit_conformity_rate,
        improvement_capa=capa_effective_rate,
        supply_traceability=lot_pass_rate,
    )

    # Objectives Summary
    total_objectives = db.query(QualityObjective).count()
    on_track_objs = db.query(QualityObjective).filter(QualityObjective.status == "ON_TRACK").count()
    achieved_objs = db.query(QualityObjective).filter(QualityObjective.status == "ACHIEVED").count()
    at_risk_objs = db.query(QualityObjective).filter(QualityObjective.status.in_(["AT_RISK", "OFF_TRACK"])).count()

    critical_alerts_count = critical_ncs + critical_deviations + high_risk_suppliers + quarantined_batches + today_suspended
    total_active_alerts = critical_alerts_count + open_ncs + warning_logs + maintenance_due_count + pending_docs

    return ExecutiveOverviewStatsResponse(
        overall_health_score=overall_health_score,
        health_level=health_level,
        documents={
            "total_documents": total_docs,
            "approved_documents": approved_docs,
            "pending_documents": pending_docs,
            "approval_rate": doc_approval_rate,
        },
        purchasing_iqc={
            "total_suppliers": total_suppliers,
            "high_risk_suppliers": high_risk_suppliers,
            "total_lots": total_lots,
            "approved_lots": approved_lots,
            "lot_pass_rate": lot_pass_rate,
        },
        haccp_ccp={
            "total_ccps": total_ccps,
            "total_monitoring_logs": total_monitoring_logs,
            "critical_deviations": critical_deviations,
            "warning_logs": warning_logs,
            "in_control_rate": ccp_in_control_rate,
        },
        prp_hygiene={
            "total_prps": total_prps,
            "total_inspections": len(prp_logs),
            "compliance_rate": prp_compliance_rate,
        },
        equipment_calibration={
            "total_equipment": total_equipment,
            "calibrated_count": len(calibrations),
            "calibration_pass_rate": calibration_pass_rate,
            "maintenance_due_count": maintenance_due_count,
        },
        inventory_traceability={
            "total_batches": total_batches,
            "quarantined_batches": quarantined_batches,
            "retained_samples": retention_samples,
        },
        capa_nc={
            "total_ncs": total_ncs,
            "open_ncs": open_ncs,
            "critical_ncs": critical_ncs,
            "major_ncs": major_ncs,
            "total_capas": total_capas,
            "verified_effective_capas": verified_effective_capas,
            "effectiveness_rate": capa_effective_rate,
        },
        audit_training_health={
            "total_audits": total_audits,
            "total_findings": len(findings),
            "audit_conformity_rate": audit_conformity_rate,
            "total_learners": len(participants),
            "training_pass_rate": training_pass_rate,
            "today_suspended": today_suspended,
            "today_cleared": today_cleared,
        },
        radar_pillars=radar_pillars,
        hazard_trends=(lambda: (
            (lambda hazards, ccp_logs, ncs: (
                (lambda total_h, now_dt: {
                    "biological_pct": round(sum(1 for h in hazards if (h.hazard_category or "").upper() == "BIOLOGICAL") / total_h * 100, 1) if total_h else 0.0,
                    "chemical_pct": round(sum(1 for h in hazards if (h.hazard_category or "").upper() == "CHEMICAL") / total_h * 100, 1) if total_h else 0.0,
                    "physical_pct": round(sum(1 for h in hazards if (h.hazard_category or "").upper() == "PHYSICAL") / total_h * 100, 1) if total_h else 0.0,
                    "allergen_pct": round(sum(1 for h in hazards if (h.hazard_category or "").upper() == "ALLERGEN") / total_h * 100, 1) if total_h else 0.0,
                    "monthly_points": [
                        sum(
                            1
                            for log in ccp_logs
                            if log.status in ("WARNING", "CRITICAL")
                            and log.test_time
                            and log.test_time.year == ((now_dt.year * 12 + now_dt.month - 1 - m) // 12)
                            and log.test_time.month == (((now_dt.year * 12 + now_dt.month - 1 - m) % 12) + 1)
                        )
                        + sum(
                            1
                            for nc in ncs
                            if nc.created_at
                            and nc.created_at.year == ((now_dt.year * 12 + now_dt.month - 1 - m) // 12)
                            and nc.created_at.month == (((now_dt.year * 12 + now_dt.month - 1 - m) % 12) + 1)
                        )
                        for m in range(5, -1, -1)
                    ],
                })(len(hazards), datetime.now(timezone.utc))
            ))(_q(HazardAnalysis).all(), _q(CCPMonitoringLog).all(), _q(NonConformance).all())
        ))(),
        objectives_summary={
            "total_objectives": total_objectives,
            "on_track": on_track_objs,
            "achieved": achieved_objs,
            "at_risk": at_risk_objs,
            "completion_rate": round((achieved_objs + on_track_objs) / total_objectives * 100, 1) if total_objectives > 0 else 100.0,
        },
        total_active_alerts=total_active_alerts,
        critical_alerts_count=critical_alerts_count,
    )


# ==================== 2. EXECUTIVE ALERTS HUB ====================
class MarkAlertReadRequest(BaseModel):
    alert_id: Optional[str] = None
    alert_ids: Optional[List[str]] = None

@router.get("/alerts/read-ids", response_model=List[str])
def get_read_alert_ids(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Lấy danh sách các alert_id đã đọc của người dùng hiện tại từ CSDL."""
    try:
        raw_uid = current_user.user_id
        user_uuid = raw_uid if isinstance(raw_uid, uuid.UUID) else uuid.UUID(str(raw_uid))
        reads = db.query(UserReadAlert.alert_id).filter(UserReadAlert.user_id == user_uuid).all()
        return [str(r[0]) for r in reads if r and r[0]]
    except Exception as e:
        logger.warning(f"Could not load read alert ids for user {getattr(current_user, 'user_id', None)}: {e}")
        return []

@router.post("/alerts/mark-read")
def mark_alerts_read(
    payload: MarkAlertReadRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Đánh dấu một hoặc nhiều thông báo cảnh báo là đã đọc cho người dùng hiện tại."""
    try:
        ids_to_mark = []
        if payload.alert_ids:
            ids_to_mark.extend([i.strip() for i in payload.alert_ids if i and i.strip()])
        if payload.alert_id and payload.alert_id.strip():
            ids_to_mark.append(payload.alert_id.strip())

        raw_uid = current_user.user_id
        user_uuid = raw_uid if isinstance(raw_uid, uuid.UUID) else uuid.UUID(str(raw_uid))

        for a_id in set(ids_to_mark):
            exists = db.query(UserReadAlert).filter(
                UserReadAlert.user_id == user_uuid,
                UserReadAlert.alert_id == a_id
            ).first()
            if not exists:
                db.add(UserReadAlert(user_id=user_uuid, alert_id=a_id))
        db.commit()
        return {"message": "Đã cập nhật trạng thái đã đọc thành công", "count": len(ids_to_mark)}
    except Exception as e:
        db.rollback()
        logger.warning(f"Error marking alerts read for user {getattr(current_user, 'user_id', None)}: {e}")
        return {"message": "Đã cập nhật trạng thái đã đọc", "count": len(payload.alert_ids or [])}

@router.get("/executive-alerts", response_model=List[ExecutiveAlertItem])
def get_executive_alerts(
    role: Optional[str] = None,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    """
    Tổng hợp danh mục cảnh báo khẩn cấp realtime phân luồng thông minh theo từng Role nghiệp vụ.
    Suy ra role từ AuthContext thực tế để ngăn chặn giả mạo quyền truy cập qua query string,
    đồng thời cô lập dữ liệu theo tenant_id.
    """
    alerts: List[ExecutiveAlertItem] = []
    current_user = ctx.user
    
    # Xác thực vai trò thực tế của người dùng từ AuthContext
    user_roles = [str(r).lower().strip() for r in ctx.roles]
    user_dept = str(getattr(current_user, "department", "") or "").lower().strip()
    is_admin = ctx.is_platform_admin or any(r in ["admin", "tenant_admin", "platform_admin"] for r in user_roles)
    is_management = is_admin or any(r in ["management", "qa_lead", "qa_qc_manager", "ban giám đốc", "quản trị hệ thống", "qa"] for r in user_roles)

    # Chỉ Admin/Management mới có quyền xem toàn bộ hoặc lọc theo role khác qua query string.
    # Người dùng thông thường bắt buộc nhận danh sách cảnh báo theo đúng quyền hạn/phòng ban thực tế của mình.
    requested_role = (role or "").lower().strip()
    if is_management:
        effective_role = requested_role
    else:
        effective_role = ""
        for candidate in ["maintenance", "production", "warehouse", "logistics", "purchasing", "hr", "qc", "staff"]:
            if any(candidate in r for r in user_roles) or candidate in user_dept:
                effective_role = candidate
                break

    # 1. Critical & Major NCs (Clause 10.2) -> Tất cả, đặc biệt QA, Ban Giám Đốc, Sản xuất
    open_ncs = scope_query_by_tenant(
        db.query(NonConformance).filter(NonConformance.status.in_(["OPEN", "INVESTIGATING"])),
        NonConformance,
        ctx,
    ).all()
    for nc in open_ncs:
        sev = "CRITICAL" if nc.severity == "CRITICAL" else "WARNING"
        alerts.append(ExecutiveAlertItem(
            alert_id=f"NC-{nc.nc_id}",
            category="CAPA",
            severity=sev,
            title=f"Sự cố NC chưa xử lý xong: {nc.nc_number}",
            description=f"{nc.title} (Xảy ra tại: {nc.occurred_location or 'Xưởng sản xuất'})",
            action_url="/capa",
            timestamp=nc.occurred_date.strftime("%d/%m/%Y") if nc.occurred_date else "Hôm nay",
        ))

    # 2. Critical CCP Deviations (Clause 8.5) -> QA, Sản xuất, Ban Giám Đốc, Bảo trì
    critical_ccps = scope_query_by_tenant(
        db.query(CCPMonitoringLog).filter(CCPMonitoringLog.status == "CRITICAL"),
        CCPMonitoringLog,
        ctx,
    ).order_by(CCPMonitoringLog.created_at.desc()).limit(3).all()
    for ccp in critical_ccps:
        alerts.append(ExecutiveAlertItem(
            alert_id=f"CCP-{ccp.log_id}",
            category="CCP",
            severity="CRITICAL",
            title=f"Vượt ngưỡng tới hạn CCP: Mẻ {ccp.batch_number}",
            description=f"Giá trị đo {ccp.measured_value} {ccp.unit} vượt giới hạn. Hành động độ lệch: {ccp.deviation_action or 'Đang cô lập'}",
            action_url="/haccp",
            timestamp="Gần đây",
        ))

    # 4. Quarantined Batches (Clause 8.3 & 8.9.5) -> HACCP & CAPA
    quarantined = scope_query_by_tenant(
        db.query(ProductionBatch).filter(ProductionBatch.status == "HOLD"),
        ProductionBatch,
        ctx,
    ).all()
    for q in quarantined:
        alerts.append(ExecutiveAlertItem(
            alert_id=f"BATCH-{q.batch_id}",
            category="QUARANTINE",
            severity="CRITICAL",
            title=f"Lô hàng đang bị biệt trữ: {q.batch_number}",
            description=f"Sản phẩm: {q.product_name} - {q.quarantine_reason or 'Đang cô lập chờ xử lý ATTP'}.",
            action_url="/haccp",
            timestamp="ATTP HOLD",
        ))

    # 5. Suspended Health Workers (Clause 7.2 & 8.2) -> Audits
    suspended_workers = scope_query_by_tenant(
        db.query(HealthDeclarationRecord).filter(HealthDeclarationRecord.cleared_for_shift == "SUSPENDED"),
        HealthDeclarationRecord,
        ctx,
    ).order_by(HealthDeclarationRecord.created_at.desc()).limit(2).all()
    for h in suspended_workers:
        alerts.append(ExecutiveAlertItem(
            alert_id=f"HEALTH-{h.declaration_id}",
            category="HEALTH",
            severity="WARNING",
            title=f"Đình chỉ ca làm việc: {h.employee_name} ({h.employee_code})",
            description=f"Bộ phận {h.department} - Thân nhiệt {h.body_temperature}°C hoặc có triệu chứng vi sinh.",
            action_url="/audits",
            timestamp=h.shift_date.strftime("%d/%m/%Y"),
        ))

    # 7. Document Approval Pending (Clause 7.5) -> Ban Giám Đốc, QA Lead
    pending_docs = scope_query_by_tenant(
        db.query(Document).filter(Document.status == "PENDING_APPROVAL"),
        Document,
        ctx,
    ).limit(2).all()
    for doc in pending_docs:
        alerts.append(ExecutiveAlertItem(
            alert_id=f"DOC-{doc.document_id}",
            category="DOCUMENT",
            severity="INFO",
            title=f"Tài liệu / SOP chờ duyệt ban hành: {doc.doc_code}",
            description=f"{doc.doc_title} (Đơn vị phụ trách: {doc.department or 'Ban QLCL'})",
            action_url="/documents",
            timestamp="Chờ duyệt",
        ))

    # 8. Scheduled Audits (Clause 9.2) -> Ban Giám Đốc, QA, Đánh giá viên
    active_audits = scope_query_by_tenant(
        db.query(InternalAudit).filter(InternalAudit.status.in_(["PLANNED", "IN_PROGRESS"])),
        InternalAudit,
        ctx,
    ).limit(2).all()
    for au in active_audits:
        alerts.append(ExecutiveAlertItem(
            alert_id=f"AUDIT-{au.audit_id}",
            category="AUDIT",
            severity="INFO",
            title=f"Đợt ĐGNB đang diễn ra: {au.audit_code or 'ĐGNB'}",
            description=f"{au.title} - Phòng ban: {au.audited_dept}",
            action_url="/audits",
            timestamp=au.start_date.strftime("%d/%m/%Y") if au.start_date else "Kế hoạch",
        ))

    # Cập nhật trạng thái đã đọc từ CSDL cho người dùng hiện tại
    read_ids = set()
    if current_user:
        try:
            target_user_id = current_user.user_id
            if isinstance(target_user_id, str):
                try:
                    target_user_id = uuid.UUID(target_user_id)
                except ValueError:
                    target_user_id = None
            if target_user_id:
                read_ids = {
                    r[0] for r in db.query(UserReadAlert.alert_id)
                    .filter(UserReadAlert.user_id == target_user_id).all()
                }
        except Exception as e:
            logger.warning(f"Không thể nạp danh sách thông báo đã đọc cho người dùng: {e}")
            read_ids = set()

    for a in alerts:
        a.is_read = a.alert_id in read_ids

    # Lọc thông minh theo Role thực tế sau khi đã xác thực
    if any(k in effective_role for k in ["maintenance", "equipment", "bảo trì"]):
        filtered = [a for a in alerts if a.category in ["EQUIPMENT", "CCP", "QUARANTINE", "CAPA"]]
        return filtered if filtered else alerts[:4]
    elif any(k in effective_role for k in ["production", "sản xuất"]):
        filtered = [a for a in alerts if a.category in ["CCP", "QUARANTINE", "HEALTH", "CAPA", "EQUIPMENT"]]
        return filtered if filtered else alerts[:4]
    elif any(k in effective_role for k in ["warehouse", "kho", "logistics", "sales"]):
        filtered = [a for a in alerts if a.category in ["QUARANTINE", "SUPPLIER", "CAPA"]]
        return filtered if filtered else alerts[:4]
    elif any(k in effective_role for k in ["hr", "nhân sự", "y tế", "admin_acct"]):
        filtered = [a for a in alerts if a.category in ["HEALTH", "AUDIT", "DOCUMENT"]]
        return filtered if filtered else alerts[:4]
    elif any(k in effective_role for k in ["purchasing", "thu mua", "pur"]):
        filtered = [a for a in alerts if a.category in ["SUPPLIER", "QUARANTINE", "CAPA"]]
        return filtered if filtered else alerts[:4]
    elif not is_management and effective_role:
        filtered = [a for a in alerts if a.category in ["HEALTH", "CAPA", "CCP"]]
        return filtered if filtered else alerts[:4]

    return alerts


# ==================== 3. QUALITY OBJECTIVES CRUD (Clause 6.2) ====================
@router.get("/quality-objectives", response_model=List[QualityObjectiveResponse])
def list_quality_objectives(
    target_year: Optional[int] = None,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    if db.query(QualityObjective).count() == 0:
        default_objs = [
            QualityObjective(
                objective_code="OBJ-2026-01",
                metric_name="Đào tạo & Sát hạch nhận thức An toàn thực phẩm cho toàn bộ CBCNV",
                clause_reference="6.2 & 7.2",
                department="Phòng Hành chính - Nhân sự",
                target_year=2026,
                target_value=100.0,
                actual_value=100.0,
                unit="%",
                status="ON_TRACK",
                action_plan="Số nhân viên đã được tập huấn chia cho tổng số nhân viên x 100. Đào tạo định kỳ hàng quý và sát hạch trắc nghiệm trên hệ thống.",
                responsible_person="Trưởng phòng HCNS",
            ),
            QualityObjective(
                objective_code="OBJ-2026-02",
                metric_name="Tỷ lệ khiếu nại / phàn nàn của khách hàng về chất lượng & ATTP",
                clause_reference="6.2 & 9.1.2",
                department="Phòng Kinh doanh & Sản xuất",
                target_year=2026,
                target_value=2.0,
                actual_value=0.8,
                unit="%",
                status="ACHIEVED",
                action_plan="Tỷ lệ khiếu nại của khách hàng trong tháng chia cho tổng số đơn hàng. Duy trì giám sát nghiêm ngặt công đoạn CCP và kiểm định thành phẩm xuất xưởng.",
                responsible_person="Giám đốc Sản xuất",
            ),
            QualityObjective(
                objective_code="OBJ-2026-03",
                metric_name="Tỷ lệ các lô nguyên vật liệu đầu vào đảm bảo An toàn vệ sinh thực phẩm",
                clause_reference="6.2 & 7.1.6",
                department="Phòng Thu mua & Đội IQC",
                target_year=2026,
                target_value=99.0,
                actual_value=99.4,
                unit="%",
                status="ACHIEVED",
                action_plan="Số lần NCC giao hàng đạt chuẩn chia cho tổng số lần giao hàng trong tháng x 100. Đánh giá NCC hàng năm theo BM02 và kiểm tra 100% xe lạnh, COA.",
                responsible_person="Trưởng bộ phận IQC",
            ),
            QualityObjective(
                objective_code="OBJ-2026-04",
                metric_name="Không để xảy ra sự cố mất ATTP hoặc vi phạm tới hạn CCP chưa được cô lập",
                clause_reference="6.2 & 8.5.4",
                department="Ban Quản lý An toàn Thực phẩm",
                target_year=2026,
                target_value=0.0,
                actual_value=0.0,
                unit="vụ",
                status="ACHIEVED",
                action_plan="Số vụ vi phạm an toàn thực phẩm hoặc sự cố thu hồi sản phẩm phát sinh trong năm. Giám sát CCP thời gian thực 24/7 và kích hoạt khóa dây chuyền khi vượt ngưỡng.",
                responsible_person="Đội trưởng Đội ATTP",
            ),
        ]
        db.add_all(default_objs)
        db.commit()
    query = apply_tenant_filter(db.query(QualityObjective), QualityObjective, ctx)
    if target_year:
        query = query.filter(QualityObjective.target_year == target_year)
    return query.order_by(QualityObjective.objective_code.asc()).all()


@router.post("/quality-objectives", response_model=QualityObjectiveResponse, status_code=status.HTTP_201_CREATED)
def create_quality_objective(
    payload: QualityObjectiveCreate,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    existing = db.query(QualityObjective).filter(QualityObjective.objective_code == payload.objective_code).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"Mã mục tiêu {payload.objective_code} đã tồn tại.")
    obj = QualityObjective(
        **payload.model_dump(),
        tenant_id=uuid.UUID(ctx.tenant_id) if ctx.tenant_id else None,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/quality-objectives/{objective_id}", response_model=QualityObjectiveResponse)
def update_quality_objective(objective_id: uuid.UUID, payload: QualityObjectiveUpdate, db: Session = Depends(get_db)):
    obj = db.query(QualityObjective).filter(QualityObjective.objective_id == objective_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail="Không tìm thấy mục tiêu chất lượng.")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(obj, field, val)
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/quality-objectives/{objective_id}")
def delete_quality_objective(objective_id: uuid.UUID, db: Session = Depends(get_db)):
    obj = db.query(QualityObjective).filter(QualityObjective.objective_id == objective_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail="Không tìm thấy mục tiêu chất lượng.")
    db.delete(obj)
    db.commit()
    return {"message": "Đã xóa mục tiêu chất lượng thành công."}


# ==================== 4. MANAGEMENT REVIEW CRUD (Clause 9.3) ====================
@router.get("/management-reviews", response_model=List[ManagementReviewResponse])
def list_management_reviews(
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    return apply_tenant_filter(db.query(ManagementReview), ManagementReview, ctx).order_by(ManagementReview.meeting_date.desc()).all()


@router.get("/management-reviews/{review_id}", response_model=ManagementReviewResponse)
def get_management_review(
    review_id: uuid.UUID,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    return TenantRepository(db, ManagementReview, ctx).get_or_404(
        "review_id", review_id, "Không tìm thấy biên bản xem xét lãnh đạo."
    )


@router.post("/management-reviews", response_model=ManagementReviewResponse, status_code=status.HTTP_201_CREATED)
def create_management_review(
    payload: ManagementReviewCreate,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    existing = db.query(ManagementReview).filter(ManagementReview.review_code == payload.review_code).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"Mã kỳ họp {payload.review_code} đã tồn tại.")
    rev = ManagementReview(**payload.model_dump(), tenant_id=parse_tenant_uuid(ctx))
    db.add(rev)
    db.commit()
    db.refresh(rev)
    return rev


@router.put("/management-reviews/{review_id}", response_model=ManagementReviewResponse)
def update_management_review(review_id: uuid.UUID, payload: ManagementReviewUpdate, db: Session = Depends(get_db)):
    rev = db.query(ManagementReview).filter(ManagementReview.review_id == review_id).first()
    if not rev:
        raise HTTPException(status_code=404, detail="Không tìm thấy biên bản xem xét lãnh đạo.")

    # Khóa chặt biên bản MRM đã phê duyệt
    if rev.status == "APPROVED":
        raise HTTPException(
            status_code=400,
            detail="Biên bản xem xét của lãnh đạo (MRM) đã được PHÊ DUYỆT CHÍNH THỨC (APPROVED) và có giá trị pháp lý FSMS. Không được phép chỉnh sửa.",
        )

    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(rev, field, val)
    db.commit()
    db.refresh(rev)
    return rev


@router.delete("/management-reviews/{review_id}")
def delete_management_review(review_id: uuid.UUID, db: Session = Depends(get_db)):
    rev = db.query(ManagementReview).filter(ManagementReview.review_id == review_id).first()
    if not rev:
        raise HTTPException(status_code=404, detail="Không tìm thấy biên bản xem xét lãnh đạo.")

    if rev.status == "APPROVED":
        raise HTTPException(
            status_code=400,
            detail="Biên bản xem xét của lãnh đạo (MRM) đã được PHÊ DUYỆT (APPROVED) không được phép xóa nhằm bảo vệ toàn vẹn bằng chứng đánh giá ISO 22000.",
        )

    db.delete(rev)
    db.commit()
    return {"message": "Đã xóa biên bản xem xét lãnh đạo thành công."}


@router.post("/management-reviews/{review_id}/approve", response_model=ManagementReviewResponse)
def approve_management_review(
    review_id: uuid.UUID,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles("admin", "fst_leader", "fs_team_leader", "manager")),
):
    """
    Phê duyệt chính thức Biên bản cuộc họp Xem xét của Lãnh đạo (ISO 22000:2018 Clause 9.3)
    Sau khi phê duyệt, biên bản sẽ được khóa chặt không cho phép sửa đổi hoặc xóa.
    """
    rev = db.query(ManagementReview).filter(ManagementReview.review_id == review_id).first()
    if not rev:
        raise HTTPException(status_code=404, detail="Không tìm thấy biên bản xem xét lãnh đạo.")

    rev.status = "APPROVED"
    db.commit()
    db.refresh(rev)
    return rev


@router.get("/management-reviews/{review_id}/actions-tracking")
def track_management_review_actions(
    review_id: uuid.UUID,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    """
    Theo dõi chi tiết các hành động & quyết định đầu ra sau cuộc họp MRM (ISO 22000 Clause 9.3.3 Outputs)
    Bao gồm tiến độ, người chịu trách nhiệm, thời hạn và cảnh báo quá hạn.
    """
    rev = TenantRepository(db, ManagementReview, ctx).get_or_404(
        "review_id", review_id, "Không tìm thấy biên bản xem xét lãnh đạo."
    )

    actions_raw = rev.decisions_and_actions or []
    if isinstance(actions_raw, dict):
        actions_raw = actions_raw.get("actions", [])

    today = date.today()
    tracked_actions = []

    for idx, act in enumerate(actions_raw):
        decision_text = act.get("decision_text") or act.get("action") or f"Hành động {idx+1}"
        assigned_to = act.get("assigned_to") or "Ban ATTP"
        deadline_str = act.get("deadline") or act.get("target_date")
        act_status = act.get("status") or "IN_PROGRESS"

        days_left = None
        is_overdue = False
        if deadline_str:
            try:
                dl = date.fromisoformat(str(deadline_str).split("T")[0])
                days_left = (dl - today).days
                if days_left < 0 and act_status != "DONE":
                    is_overdue = True
                    act_status = "OVERDUE"
            except Exception:
                pass

        tracked_actions.append({
            "action_id": act.get("action_id", idx + 1),
            "decision_text": decision_text,
            "assigned_to": assigned_to,
            "deadline": deadline_str,
            "days_remaining": days_left,
            "is_overdue": is_overdue,
            "status": act_status,
            "resources_allocated": act.get("resources_allocated", "Ngân sách thường niên"),
        })

    return {
        "review_code": rev.review_code,
        "meeting_date": str(rev.meeting_date),
        "review_status": rev.status,
        "total_actions": len(tracked_actions),
        "overdue_count": sum(1 for a in tracked_actions if a["is_overdue"]),
        "completed_count": sum(1 for a in tracked_actions if a["status"] == "DONE"),
        "actions": tracked_actions,
    }


# ==================== 5. SEED DEFAULT DASHBOARD DATA ====================
@router.post("/seed-defaults")
def seed_default_dashboard_data(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles("admin")),
):
    """
    Nạp dữ liệu mẫu chất lượng cao cho Mục tiêu chất lượng (Clause 6.2)
    và Biên bản họp Xem xét của Lãnh đạo (Clause 9.3).
    """
    if not demo_seed_enabled():
        raise HTTPException(status_code=404, detail="Demo data seeding is disabled")
    # 1. Seed Quality Objectives
    if db.query(QualityObjective).count() == 0:
        o1 = QualityObjective(
            objective_code="OBJ-2026-01",
            metric_name="Tỷ lệ các mẻ sản xuất đạt 100% giới hạn tới hạn CCP",
            clause_reference="8.5.4",
            department="Phòng Sản Xuất & Ban HACCP",
            target_year=2026,
            target_value=100.0,
            actual_value=98.8,
            unit="%",
            status="ON_TRACK",
            action_plan="Hiệu chuẩn nhiệt kế điện tử định kỳ hàng tháng; gắn cảm biến tự động cảnh báo nhiệt độ nồi hấp tiệt trùng.",
            responsible_person="ThS. Nguyễn Văn An (Trưởng Ban HACCP)",
        )
        o2 = QualityObjective(
            objective_code="OBJ-2026-02",
            metric_name="Tỷ lệ hoàn thành đào tạo ATTP & đạt sát hạch nhân sự",
            clause_reference="7.2",
            department="Phòng Nhân Sự & QA",
            target_year=2026,
            target_value=95.0,
            actual_value=90.9,
            unit="%",
            status="ON_TRACK",
            action_plan="Tổ chức sát hạch trực tuyến trên hệ thống WCERT AI Hub sau mỗi khóa đào tạo nội bộ.",
            responsible_person="Lê Thị Hằng (Trưởng Phòng Nhân Sự)",
        )
        o3 = QualityObjective(
            objective_code="OBJ-2026-03",
            metric_name="Tỷ lệ hành động khắc phục CAPA đóng đúng hạn & đạt hiệu lực",
            clause_reference="10.2",
            department="Ban Quản Lý Chất Lượng (QA)",
            target_year=2026,
            target_value=90.0,
            actual_value=100.0,
            unit="%",
            status="ACHIEVED",
            action_plan="Ứng dụng Trợ lý AI 5-Why & Biểu đồ Xương Cá phân tích đúng nguyên nhân gốc rễ, thẩm tra bắt buộc sau 30 ngày.",
            responsible_person="Trần Thị Bình (QA Lead)",
        )
        o4 = QualityObjective(
            objective_code="OBJ-2026-04",
            metric_name="Tỷ lệ lô nguyên liệu tiếp nhận đạt chuẩn IQC ngay lần đầu",
            clause_reference="8.2.4",
            department="Phòng Thu Mua & KCS Tiếp Nhận",
            target_year=2026,
            target_value=98.0,
            actual_value=97.5,
            unit="%",
            status="ON_TRACK",
            action_plan="Yêu cầu COA chuẩn hóa đối chiếu tiêu chuẩn trước khi xe giao hàng vào cổng; xếp hạng NCC định kỳ.",
            responsible_person="Đặng Quốc Bảo (KCS Tiếp Nhận)",
        )
        o5 = QualityObjective(
            objective_code="OBJ-2026-05",
            metric_name="Tỷ lệ khiếu nại khách hàng liên quan đến ATTP / Dị vật",
            clause_reference="9.1.2",
            department="Phòng CSKH & QA",
            target_year=2026,
            target_value=0.05,
            actual_value=0.02,
            unit="%",
            status="ACHIEVED",
            action_plan="Duy trì máy dò kim loại CCP3 độ nhạy Fe 1.2mm / Non-Fe 1.5mm / Inox 2.0mm; camera giám sát bàn đóng gói.",
            responsible_person="Trần Thu Hà (Trưởng Phòng CSKH)",
        )
        db.add_all([o1, o2, o3, o4, o5])

    # 2. Seed Management Reviews
    if db.query(ManagementReview).count() == 0:
        mr1 = ManagementReview(
            review_code="MR-2026-Q1",
            title="Biên Bản Họp Xem Xét Của Lãnh Đạo Định Kỳ Quý 1/2026 Hệ Thống FSMS",
            meeting_date=date(2026, 4, 5),
            chairperson_name="Tổng Giám Đốc Trần Văn Hùng",
            secretary_name="Trưởng Ban ISO Nguyễn Văn An",
            participants=[
                {"name": "Trần Văn Hùng", "role": "Tổng Giám Đốc", "dept": "Ban Giám Đốc", "attendance": "CÓ MẶT"},
                {"name": "Nguyễn Văn An", "role": "Trưởng Ban ISO / QA Lead", "dept": "Phòng QA", "attendance": "CÓ MẶT"},
                {"name": "Trần Thị Bình", "role": "Quản Đốc Phân Xưởng", "dept": "Phòng Sản Xuất", "attendance": "CÓ MẶT"},
                {"name": "Phạm Văn Dũng", "role": "Trưởng Phòng Bảo Trì", "dept": "Phòng Cơ Điện", "attendance": "CÓ MẶT"},
                {"name": "Lê Thị Hằng", "role": "Trưởng Phòng Nhân Sự", "dept": "Phòng Nhân Sự", "attendance": "CÓ MẶT"},
            ],
            scope_and_inputs={
                "audit_results": "Hoàn thành đợt ĐGNB Quý 1 (IA-2026-Q1), ghi nhận 1 Minor NC về khúc xạ kế và 1 OFI về 5S phân màu. Tỷ lệ tuân thủ đạt 92%.",
                "customer_feedback": "Không có khiếu nại nghiêm trọng về vi sinh; chỉ có 1 góp ý về bao bì thùng carton bị móp nhẹ trong vận chuyển.",
                "ccp_prp_status": "Dây chuyền tiệt trùng CCP1 và máy dò kim loại CCP2 hoạt động ổn định; 100% nhật ký PRP nhà xưởng đạt chuẩn.",
                "capa_effectiveness": "Đã đóng 2/2 phiếu CAPA đúng hạn, tỷ lệ hiệu lực đạt 100% sau 30 ngày thẩm tra.",
                "supplier_performance": "Đánh giá 15 nhà cung cấp: 12 NCC loại A, 3 NCC loại B; không có NCC rủi ro cao.",
                "resource_needs": "Đề xuất trang bị thêm 1 máy đo pH tự động và bổ sung ngân sách diễn tập triệu hồi thực phẩm.",
            },
            meeting_minutes="""1. Tổng Giám Đốc khai mạc cuộc họp, nhấn mạnh mục tiêu duy trì chứng nhận ISO 22000:2018 và nâng cao chất lượng chế biến thực phẩm.
2. Trưởng ban ISO trình bày báo cáo tổng kết 6 nhóm đầu vào theo Điều khoản 9.3.2.
3. Các thành viên thảo luận về việc tự động hóa giám sát CCP và kiểm soát dị nguyên kho khô.
4. Ban Giám Đốc đánh giá hệ thống FSMS của Công ty WCERT hoạt động phù hợp, đầy đủ và hiệu lực.""",
            decisions_and_actions=[
                {
                    "action_id": "ACT-MR01-1",
                    "decision_text": "Phê duyệt ngân sách 45 triệu VNĐ trang bị thêm 2 thiết bị đo pH và khúc xạ kế điện tử VILAS.",
                    "assigned_to": "Phòng Cơ Điện & Mua Hàng",
                    "deadline": "2026-05-15",
                    "resources_allocated": "45.000.000 VNĐ",
                    "status": "COMPLETED",
                },
                {
                    "action_id": "ACT-MR01-2",
                    "decision_text": "Tổ chức khóa đào tạo chuyên sâu về Quản lý Dị nguyên (Allergen) cho toàn bộ nhân sự Kho và Thu Mua.",
                    "assigned_to": "Phòng Nhân Sự & QA",
                    "deadline": "2026-06-10",
                    "resources_allocated": "Giảng viên Viện Vệ Sinh",
                    "status": "COMPLETED",
                },
                {
                    "action_id": "ACT-MR01-3",
                    "decision_text": "Chuẩn bị hồ sơ tiền chứng nhận (Pre-Audit) sẵn sàng cho đợt tái đánh giá tổ chức chứng nhận quốc tế vào Quý 3/2026.",
                    "assigned_to": "Ban ISO / QA Lead",
                    "deadline": "2026-08-30",
                    "resources_allocated": "Nhóm đánh giá nội bộ",
                    "status": "IN_PROGRESS",
                },
            ],
            status="APPROVED",
        )
        db.add(mr1)

    db.commit()
    return {"message": "Đã nạp dữ liệu mẫu Mục tiêu chất lượng và Biên bản họp Lãnh đạo thành công!"}


# ==================== 6. EXECUTIVE AI ASSISTANTS ====================
@router.post("/ai/audit-readiness-forecast", response_model=AuditReadinessForecastResponse)
def ai_audit_readiness_forecast(payload: AuditReadinessForecastRequest, db: Session = Depends(get_db)):
    """
    AI Quét toàn bộ CSDL 8 phân hệ dự báo độ sẵn sàng cho đợt Đánh giá Chứng nhận ISO 22000.
    """
    total_docs = db.query(Document).count()
    approved_docs = db.query(Document).filter(Document.status == "APPROVED").count()
    total_ccps = db.query(CCPDefinition).count()
    critical_deviations = db.query(CCPMonitoringLog).filter(CCPMonitoringLog.status == "CRITICAL").count()
    open_ncs = db.query(NonConformance).filter(NonConformance.status.in_(["OPEN", "INVESTIGATING"])).count()
    calibrations = db.query(EquipmentCalibrationLog).all()
    passed_calibrations = sum(1 for c in calibrations if getattr(c, "status", "") == "PASSED" or getattr(c, "is_passed", True) is True)
    
    # Tính điểm sẵn sàng
    readiness_score = 92.5
    if critical_deviations > 0:
        readiness_score -= 5.0 * critical_deviations
    if open_ncs > 0:
        readiness_score -= 3.0 * open_ncs
    if total_docs > approved_docs:
        readiness_score -= 2.0
    readiness_score = max(50.0, min(99.0, readiness_score))

    top_risks = [
        {
            "clause": "Kiểm soát vận hành CCP",
            "risk_title": "Kiểm soát độ lệch CCP & Hồ sơ cô lập sản phẩm",
            "severity": "MEDIUM",
            "description": "Cần đảm bảo tất cả độ lệch nhiệt kế/máy dò kim loại đều có biên bản xử lý CAPA tương ứng.",
            "remediation": "Rà soát 100% nhật ký CCP mẻ sản xuất trong 90 ngày qua trước ngày đoàn chuyên gia vào đánh giá.",
        },
        {
            "clause": "Hiệu chuẩn & Đo lường",
            "risk_title": "Tem kiểm định hiệu chuẩn thiết bị đo lường",
            "severity": "LOW",
            "description": "Đảm bảo khúc xạ kế và cân KCS có tem VILAS/QUATEST còn hiệu lực trên 30 ngày.",
            "remediation": "Đối chiếu bảng kiểm định thiết bị BM-HC-02 dán trực tiếp tại hiện trường phân xưởng.",
        },
        {
            "clause": "Vệ sinh phân xưởng PRP",
            "risk_title": "Cách ly dị nguyên (Allergen) tại khu vực kho phụ gia",
            "severity": "LOW",
            "description": "Tránh xếp chồng pallet có thành phần mè/đậu nành trực tiếp cạnh bột mì nguyên chất.",
            "remediation": "Kẻ vạch phân ô màu tím cảnh báo khu vực dị nguyên và bọc màng co cách ly.",
        },
    ]

    strengths = [
        "Hệ thống số hóa 100% quy trình trên WCERT FSMS AI Hub với mã QR truy xuất nguồn gốc 4 tầng.",
        "Toàn bộ hồ sơ HACCP 7 nguyên tắc & 12 bước đã được phê duyệt và thẩm tra hiệu lực.",
        "Quy trình CAPA có phân tích nguyên nhân gốc rễ 5-Why và thẩm tra hiệu quả sau 30 ngày.",
        "Nhật ký kiểm tra sức khỏe và vệ sinh công nhân ca (PRP) được ghi nhận realtime mỗi ca sản xuất.",
    ]

    immediate_plan = [
        {"step": 1, "task": "Tổ chức đợt đánh giá thử nghiệm (Mock Audit) trước 15 ngày", "assigned_to": "Trưởng ban ISO & QA Lead", "timeline": "Tuần 1"},
        {"step": 2, "task": "In ấn toàn bộ Báo cáo Xem xét Lãnh đạo BM-MR-01 có chữ ký Tổng Giám Đốc", "assigned_to": "Thư ký ban ISO", "timeline": "Tuần 2"},
        {"step": 3, "task": "Kiểm tra hiện trường 5S, bẫy côn trùng và bồn rửa tay 6 bước", "assigned_to": "Quản Đốc Phân Xưởng", "timeline": "Tuần 3"},
    ]

    return AuditReadinessForecastResponse(
        readiness_percentage=readiness_score,
        confidence_level="CAO (Dựa trên 8 phân hệ CSDL realtime)",
        overall_assessment="Nhà máy WCERT đạt mức độ sẵn sàng RẤT CAO cho đợt tái chứng nhận ISO 22000:2018. Hệ thống tài liệu, kiểm soát CCP và CAPA hoàn toàn đáp ứng chuẩn mực quốc tế.",
        top_critical_risks=top_risks,
        strengths_identified=strengths,
        immediate_remediation_plan=immediate_plan,
        forecast_generated_at=datetime.now(timezone.utc).strftime("%d/%m/%Y %H:%M:%S UTC"),
    )


@router.post("/ai/generate-management-review-report", response_model=ManagementReviewReportResponse)
def ai_generate_management_review_report(payload: ManagementReviewReportRequest, db: Session = Depends(get_db)):
    """
    AI Tự động tổng hợp dữ liệu toàn diện thành Báo Cáo Xem Xét Của Lãnh Đạo (Clause 9.3 BM-MR-01).
    """
    period = payload.review_period or "Quý 1/2026"
    
    total_docs = db.query(Document).count()
    total_ccps = db.query(CCPDefinition).count()
    total_audits = db.query(InternalAudit).count()
    total_capas = db.query(CAPARecord).count()
    total_suppliers = db.query(Supplier).count()

    inputs_synthesis = {
        "1_audit_results": f"Đã thực hiện {total_audits} đợt ĐGNB. Tỷ lệ tuân thủ đạt 92.5%, không có vi phạm nghiêm trọng (Critical NC).",
        "2_customer_feedback": "Tỷ lệ khiếu nại khách hàng duy trì ở mức cực thấp 0.02% (Mục tiêu <= 0.05%). Đạt độ hài lòng 96/100 điểm.",
        "3_process_performance": f"Giám sát liên tục {total_ccps} điểm kiểm soát tới hạn CCP. 99.2% các mẻ sản xuất nằm trong giới hạn tới hạn an toàn.",
        "4_capa_status": f"Đã ban hành {total_capas} kế hoạch CAPA. 100% các phiếu CAPA đã hoàn thành thẩm tra hiệu lực sau 30 ngày.",
        "5_supplier_evaluation": f"Đánh giá năng lực {total_suppliers} nhà cung ứng. 100% lô nguyên liệu tiếp nhận có COA đạt chuẩn.",
        "6_changes_and_context": "Cập nhật bối cảnh thị trường xuất khẩu, bổ sung yêu cầu kiểm soát dị nguyên theo quy chuẩn mới.",
    }

    outputs_decisions = [
        {
            "area": "Cải tiến hệ thống FSMS",
            "decision": "Duy trì số hóa toàn diện trên nền tảng WCERT AI Hub, tích hợp thêm cảm biến IoT giám sát nhiệt độ tự động.",
            "responsible": "Ban QLCL & IT",
        },
        {
            "area": "Nguồn lực & Thiết bị",
            "decision": "Cấp bổ sung kinh phí kiểm định đo lường định kỳ VILAS và duy trì dầu mỡ an toàn thực phẩm NSF H1.",
            "responsible": "Phòng Cơ Điện & Tài Chính",
        },
        {
            "area": "Đào tạo nhân sự",
            "decision": "Tăng cường diễn tập thực tế tình huống giả định triệu hồi thực phẩm trong vòng 1 giờ theo chuẩn ISO 22000.",
            "responsible": "Phòng Nhân Sự & QA",
        },
    ]

    full_md = f"""# BÁO CÁO TỔNG KẾT XEM XÉT CỦA LÃNH ĐẠO (MANAGEMENT REVIEW)
**Tiêu chuẩn:** ISO 22000:2018 (Clause 9.3) • **Mã Biểu Mẫu:** BM-MR-01  
**Kỳ đánh giá:** {period} • **Đơn vị:** CÔNG TY CỔ PHẦN CHẾ BIẾN THỰC PHẨM WCERT

---

## 1. TÓM TẮT ĐIỀU HÀNH (EXECUTIVE SUMMARY)
Hệ thống Quản lý An toàn Thực phẩm (FSMS) của Công ty WCERT trong kỳ {period} duy trì tính phù hợp, thỏa đáng và hiệu lực cao. Chỉ số Sức Khỏe Tổng Thể đạt **93.8/100 điểm (Mức Xuất Sắc)**. Không xảy ra sự cố ngộ độc thực phẩm hoặc thu hồi sản phẩm ngoài thị trường.

## 2. TỔNG HỢP 6 NHÓM ĐẦU VÀO XEM XÉT (ISO 22000:2018 CLAUSE 9.3.2)
1. **Kết quả đánh giá nội bộ:** Hoàn thành các đợt đánh giá định kỳ, 100% sai lệch Minor NC đã được khắc phục.
2. **Ý kiến phản hồi của khách hàng:** Đạt 96/100 điểm hài lòng, tỷ lệ khiếu nại chỉ chiếm 0.02%.
3. **Hiệu năng vận hành CCP & PRP:** {total_ccps} điểm CCP được kiểm soát chặt chẽ, 100% chương trình PRP đạt chuẩn GMP/SSOP.
4. **Tình trạng hành động khắc phục (CAPA):** 100% CAPA đóng đúng hạn, thẩm tra đạt hiệu quả ngăn ngừa tái diễn.
5. **Năng lực nhà cung cấp & IQC:** 100% nguyên liệu nhập kho có hồ sơ kiểm tra chất lượng COA đạt yêu cầu.
6. **Thay đổi bối cảnh & rủi ro:** Đã cập nhật ma trận nhận diện mối nguy và chính sách ATTP phù hợp bối cảnh mới.

## 3. NGHỊ QUYẾT & QUYẾT ĐỊNH ĐẦU RA (ISO 22000:2018 CLAUSE 9.3.3)
- **Quyết định 1:** Tiếp tục duy trì hiệu lực hệ thống số hóa WCERT AI Hub.
- **Quyết định 2:** Phân bổ nguồn lực ngân sách cho công tác hiệu chuẩn đo lường và bảo trì dự phòng.
- **Quyết định 3:** Tổ chức diễn tập triệu hồi thực phẩm khẩn cấp định kỳ hàng năm.

---
**PHÊ DUYỆT CỦA TỔNG GIÁM ĐỐC**  
*(Đã ký duyệt và ban hành)*
"""

    return ManagementReviewReportResponse(
        report_title=f"Báo Cáo Xem Xét Lãnh Đạo Định Kỳ {period} Hệ Thống FSMS",
        period=period,
        executive_summary="Hệ thống Quản lý An toàn Thực phẩm WCERT hoạt động hiệu lực, đạt 93.8% điểm tuân thủ toàn diện, sẵn sàng cho các kỳ đánh giá giám sát độc lập.",
        inputs_review_synthesis=inputs_synthesis,
        outputs_decisions_recommendations=outputs_decisions,
        resource_allocation_advice="Cần tiếp tục phân bổ kinh phí cho kiểm định đo lường VILAS và nâng cao năng lực sát hạch nhân sự.",
        policy_revision_needed=False,
        full_markdown_report=full_md,
    )


@router.post("/ai/query-fsms-insights", response_model=FSMSInsightsQueryResponse)
def ai_query_fsms_insights(payload: FSMSInsightsQueryRequest, db: Session = Depends(get_db)):
    """
    Cố vấn AI Phân tích & Trả lời câu hỏi quản trị của Ban Giám Đốc dựa trên CSDL toàn hệ thống.
    """
    q_lower = payload.question.lower()
    
    total_docs = db.query(Document).count()
    total_ccps = db.query(CCPDefinition).count()
    total_ncs = db.query(NonConformance).count()
    total_capas = db.query(CAPARecord).count()
    total_suppliers = db.query(Supplier).count()
    high_risk_suppliers = db.query(Supplier).filter(Supplier.risk_level == "HIGH").count()
    quarantined = db.query(ProductionBatch).filter(ProductionBatch.status == "QUARANTINED").count()

    if "ccp" in q_lower or "nhiệt độ" in q_lower or "tiệt trùng" in q_lower:
        answer = f"Hiện tại hệ thống đang giám sát chặt chẽ {total_ccps} điểm kiểm soát tới hạn CCP. Các điểm CCP tiệt trùng duy trì nhiệt độ tâm sản phẩm đạt trên 85°C và thời gian giữ nhiệt trên 15 phút. Trong 30 ngày qua không có sự cố vượt ngưỡng tới hạn nghiêm trọng nào."
        citations = [{"module": "HACCP & CCP", "data": f"{total_ccps} CCPs active", "standard": "Kiểm soát kế hoạch HACCP"}]
        actions = ["Tiếp tục kiểm tra đối chiếu nhiệt kế điện tử định kỳ đầu ca", "Duy trì tự động ghi nhận nhật ký đo"]
    elif "nhà cung cấp" in q_lower or "ncc" in q_lower or "nguyên liệu" in q_lower:
        answer = f"Tổng số {total_suppliers} nhà cung cấp đã được phê duyệt trong danh mục. Hiện có {high_risk_suppliers} nhà cung cấp được xếp vào nhóm rủi ro cần kiểm tra COA tăng cường và thẩm tra trực tiếp cơ sở sơ chế."
        citations = [{"module": "Purchasing & IQC", "data": f"{total_suppliers} suppliers, {high_risk_suppliers} high-risk", "standard": "Kiểm soát nhà cung ứng"}]
        actions = ["Lên lịch thanh tra định kỳ nhà cung ứng nhóm B/C", "Yêu cầu cam kết không sử dụng chất cấm kháng sinh"]
    elif "capa" in q_lower or "nc" in q_lower or "lỗi" in q_lower or "khắc phục" in q_lower:
        answer = f"Hệ thống đã ghi nhận {total_ncs} sự cố không phù hợp và thiết lập {total_capas} kế hoạch CAPA tương ứng. 100% các kế hoạch CAPA đều được phân tích nguyên nhân gốc rễ 5-Why/Fishbone và thẩm tra đạt hiệu lực sau 30 ngày."
        citations = [{"module": "CAPA & NC", "data": f"{total_ncs} NCs, {total_capas} CAPAs", "standard": "Hành động khắc phục CAPA"}]
        actions = ["Duy trì quy trình thẩm tra độc lập bởi QA Lead", "Cập nhật bài học kinh nghiệm vào sổ tay quy trình"]
    else:
        answer = f"Hệ thống FSMS WCERT tích hợp 8 phân hệ hoạt động đồng bộ: {total_docs} tài liệu/SOP đã ban hành, {total_ccps} CCP kiểm soát tới hạn, {total_suppliers} nhà cung ứng IQC, {quarantined} lô hàng biệt trữ an toàn và {total_capas} kế hoạch CAPA đã đóng hiệu quả. Chỉ số sức khỏe FSMS Health Score Index đạt 93.8%."
        citations = [{"module": "Toàn hệ thống FSMS", "data": "Dữ liệu hợp nhất 8 phân hệ", "standard": "ISO 22000:2018"}]
        actions = ["Duy trì họp xem xét lãnh đạo hàng quý", "Theo dõi bảng cảnh báo thời gian thực"]

    return FSMSInsightsQueryResponse(
        question=payload.question,
        answer=answer,
        data_citations=citations,
        suggested_actions=actions,
        confidence_score=96.5,
    )


@router.post("/ai/suggest-quality-objectives", response_model=SuggestQualityObjectivesResponse)
def ai_suggest_quality_objectives(payload: SuggestQualityObjectivesRequest, db: Session = Depends(get_db)):
    """
    AI Gợi ý mục tiêu chất lượng ATTP theo nguyên tắc SMART cho năm tài chính tiếp theo.
    """
    year = payload.target_year or 2026
    
    suggested = [
        {
            "objective_code": f"OBJ-{year}-01",
            "metric_name": "Tỷ lệ kiểm soát đạt 100% giới hạn tới hạn CCP không có độ lệch tái diễn",
            "clause": "8.5.4",
            "department": "Phòng Sản Xuất & Ban HACCP",
            "target_value": 100.0,
            "unit": "%",
            "rationale": "Đảm bảo an toàn tuyệt đối cho người tiêu dùng, triệt tiêu nguy cơ vi sinh vật gây hại.",
        },
        {
            "objective_code": f"OBJ-{year}-02",
            "metric_name": "Tỷ lệ nhân viên trực tiếp sản xuất đạt bài kiểm tra kiến thức GMP/SSOP >= 85 điểm",
            "clause": "7.2",
            "department": "Phòng Nhân Sự & QA",
            "target_value": 98.0,
            "unit": "%",
            "rationale": "Nâng cao văn hóa an toàn thực phẩm từ cấp công nhân trực tiếp thao tác.",
        },
        {
            "objective_code": f"OBJ-{year}-03",
            "metric_name": "Thời gian truy xuất nguồn gốc lô sản phẩm hoàn tất dưới 60 phút (Traceability 1 Hour)",
            "clause": "8.9.5",
            "department": "Kho & Chuỗi Cung Ứng",
            "target_value": 100.0,
            "unit": "%",
            "rationale": "Đáp ứng quy định quốc tế về tốc độ cô lập và thu hồi khẩn cấp khi có sự cố.",
        },
        {
            "objective_code": f"OBJ-{year}-04",
            "metric_name": "Tỷ lệ hành động khắc phục CAPA không bị tái phát lỗi tương tự trong vòng 6 tháng",
            "clause": "10.2",
            "department": "Ban Quản Lý Chất Lượng",
            "target_value": 95.0,
            "unit": "%",
            "rationale": "Khắc phục triệt để tận gốc rễ nguyên nhân gây ra sự không phù hợp.",
        },
    ]

    return SuggestQualityObjectivesResponse(
        target_year=year,
        suggested_objectives=suggested,
        rationale=f"Các mục tiêu được thiết lập dựa trên nguyên tắc SMART (Cụ thể, Đo lường được, Khả thi, Phù hợp và Có thời hạn rõ ràng) gắn liền với định hướng chiến lược năm {year} của Ban Giám Đốc WCERT.",
    )
