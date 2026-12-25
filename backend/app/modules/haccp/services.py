"""Domain service layer for HACCP statistics & batched queries (Service Layer Pattern)."""

from __future__ import annotations

from typing import Callable, List, Optional
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.authorization import AuthContext
from app.core.repository import parse_tenant_uuid, scope_stmt_by_tenant
from app.modules.haccp.models import (
    CCPDefinition,
    CCPMonitoringLog,
    HACCPPlan,
    HazardAnalysis,
    PRPChecklistLog,
    PRPProgram,
    ProcessStep,
)
from app.modules.haccp.schemas import CCPDefinitionResponse, HACCPStatsResponse


def compute_haccp_stats(db: Session, ctx: AuthContext) -> HACCPStatsResponse:
    """Compute tenant-scoped HACCP & PRP overview KPIs."""
    t_uuid = parse_tenant_uuid(ctx)

    step_q = select(func.count(ProcessStep.step_id))
    hazard_q = select(func.count(HazardAnalysis.hazard_id))
    ccp_q = scope_stmt_by_tenant(select(func.count(CCPDefinition.ccp_id)), CCPDefinition, ctx)
    active_ccp_q = scope_stmt_by_tenant(
        select(func.count(CCPDefinition.ccp_id)).where(CCPDefinition.status == "ACTIVE"),
        CCPDefinition,
        ctx,
    )
    log_q = scope_stmt_by_tenant(select(func.count(CCPMonitoringLog.log_id)), CCPMonitoringLog, ctx)
    normal_log_q = scope_stmt_by_tenant(
        select(func.count(CCPMonitoringLog.log_id)).where(CCPMonitoringLog.status == "NORMAL"),
        CCPMonitoringLog,
        ctx,
    )
    warning_log_q = scope_stmt_by_tenant(
        select(func.count(CCPMonitoringLog.log_id)).where(CCPMonitoringLog.status == "WARNING"),
        CCPMonitoringLog,
        ctx,
    )
    crit_log_q = scope_stmt_by_tenant(
        select(func.count(CCPMonitoringLog.log_id)).where(
            or_(CCPMonitoringLog.status == "CRITICAL", CCPMonitoringLog.is_critical_limit_exceeded == True)
        ),
        CCPMonitoringLog,
        ctx,
    )
    prp_q = scope_stmt_by_tenant(select(func.count(PRPProgram.program_id)), PRPProgram, ctx)
    prp_avg_q = scope_stmt_by_tenant(select(func.avg(PRPChecklistLog.compliance_rate)), PRPChecklistLog, ctx)

    if t_uuid is not None:
        step_q = step_q.join(HACCPPlan, HACCPPlan.plan_id == ProcessStep.plan_id).where(HACCPPlan.tenant_id == t_uuid)
        hazard_q = (
            hazard_q.join(ProcessStep, ProcessStep.step_id == HazardAnalysis.step_id)
            .join(HACCPPlan, HACCPPlan.plan_id == ProcessStep.plan_id)
            .where(HACCPPlan.tenant_id == t_uuid)
        )

    total_steps = db.scalar(step_q) or 0
    total_hazards = db.scalar(hazard_q) or 0
    total_ccps = db.scalar(ccp_q) or 0
    active_ccps = db.scalar(active_ccp_q) or 0

    total_logs = db.scalar(log_q) or 0
    normal_logs = db.scalar(normal_log_q) or 0
    warning_logs = db.scalar(warning_log_q) or 0
    critical_breaches = db.scalar(crit_log_q) or 0

    in_limit_rate = round((normal_logs + warning_logs) / total_logs * 100, 1) if total_logs > 0 else 100.0

    total_prp = db.scalar(prp_q) or 0
    avg_compliance = db.scalar(prp_avg_q) or 100.0

    return HACCPStatsResponse(
        total_steps=total_steps,
        total_hazards=total_hazards,
        total_ccps=total_ccps,
        active_ccps=active_ccps,
        total_logs_today=total_logs,
        normal_logs_count=normal_logs,
        warning_logs_count=warning_logs,
        critical_breaches_count=critical_breaches,
        in_limit_percentage=in_limit_rate,
        total_prp_programs=total_prp,
        prp_compliance_rate_avg=round(float(avg_compliance), 1),
    )


def list_ccp_definitions_with_latest(
    db: Session,
    ctx: AuthContext,
    formatter: Callable[[CCPDefinition, Optional[CCPMonitoringLog]], CCPDefinitionResponse],
    status_filter: Optional[str] = None,
    q: Optional[str] = None,
) -> List[CCPDefinitionResponse]:
    """Fetch tenant-scoped CCP definitions and batch-attach each CCP's latest monitoring log."""
    stmt = scope_stmt_by_tenant(
        select(CCPDefinition).order_by(CCPDefinition.ccp_code.asc()),
        CCPDefinition,
        ctx,
    )
    if status_filter:
        stmt = stmt.where(CCPDefinition.status == status_filter)
    if q:
        stmt = stmt.where(
            or_(
                CCPDefinition.ccp_code.ilike(f"%{q.strip()}%"),
                CCPDefinition.name.ilike(f"%{q.strip()}%"),
            )
        )

    ccps = db.scalars(stmt).unique().all()
    if not ccps:
        return []

    ccp_ids = [c.ccp_id for c in ccps]
    all_logs = db.scalars(
        select(CCPMonitoringLog)
        .where(CCPMonitoringLog.ccp_id.in_(ccp_ids))
        .order_by(CCPMonitoringLog.test_time.desc())
    ).unique().all()
    last_log_map: dict[UUID, CCPMonitoringLog] = {}
    for lg in all_logs:
        if lg.ccp_id not in last_log_map:
            last_log_map[lg.ccp_id] = lg

    return [formatter(c, last_log_map.get(c.ccp_id)) for c in ccps]
