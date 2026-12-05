from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import Boolean, Date, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, Session, mapped_column
from sqlalchemy.sql import func

from app.core.authorization import AuthContext
from app.core.database import Base, get_db
from app.core.dependencies import get_auth_context, require_permissions
from app.modules.dashboard.alert_models import SafetyEvent
from app.modules.haccp.models import CCPMonitoringLog, ScheduleOccurrence

pilot_router = APIRouter(prefix="/reports", tags=["Pilot KPI & Exports"])


class PilotPeriod(Base):
    __tablename__ = "pilot_periods"

    period_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), index=True, nullable=True)
    period_name: Mapped[str] = mapped_column(String(100), nullable=False)
    period_type: Mapped[str] = mapped_column(String(20), nullable=False)  # BASELINE | PILOT
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    created_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ReportSnapshot(Base):
    __tablename__ = "report_snapshots"

    snapshot_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), index=True, nullable=True)
    requested_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    period_start: Mapped[date] = mapped_column(Date, nullable=False)
    period_end: Mapped[date] = mapped_column(Date, nullable=False)
    formula_version: Mapped[str] = mapped_column(String(20), default="v1.0", nullable=False)
    snapshot_data: Mapped[Any] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ExportRequest(BaseModel):
    period_start: date
    period_end: date
    baseline_start: Optional[date] = None
    baseline_end: Optional[date] = None
    dataset_tag: str = "PRODUCTION"


def _compute_pilot_kpis(
    db: Session,
    *,
    tenant_uuid: Optional[uuid.UUID],
    baseline_start: date,
    baseline_end: date,
    pilot_start: date,
    pilot_end: date,
    ccp_id: Optional[uuid.UUID] = None,
    dataset_tag: str = "PRODUCTION",
) -> Dict[str, Any]:
    # 1. Digitization rate (numerator = valid logs in pilot, denominator = scheduled occurrences)
    log_q = db.query(CCPMonitoringLog).filter(CCPMonitoringLog.dataset_tag == dataset_tag)
    occ_q = db.query(ScheduleOccurrence).filter(ScheduleOccurrence.target_type == "CCP")
    if tenant_uuid:
        log_q = log_q.filter(CCPMonitoringLog.tenant_id == tenant_uuid)
        occ_q = occ_q.filter(ScheduleOccurrence.tenant_id == tenant_uuid)
    if ccp_id:
        log_q = log_q.filter(CCPMonitoringLog.ccp_id == ccp_id)
        occ_q = occ_q.filter(ScheduleOccurrence.target_id == ccp_id)

    pilot_logs = [
        l for l in log_q.all()
        if l.test_time and pilot_start <= l.test_time.date() <= pilot_end
    ]
    pilot_occs = [
        o for o in occ_q.all()
        if o.due_at and pilot_start <= o.due_at.date() <= pilot_end and o.status != "EXEMPTED"
    ]
    dig_num = len(pilot_logs)
    dig_den = len(pilot_occs)
    if dig_den == 0:
        digitization = {"status": "INSUFFICIENT_DATA", "label": "chưa đủ dữ liệu", "numerator": dig_num, "denominator": 0, "rate_percent": None, "unit": "%"}
    else:
        digitization = {"status": "OK", "numerator": dig_num, "denominator": dig_den, "rate_percent": round(dig_num / dig_den * 100.0, 1), "unit": "%"}

    # 2. Deviation handling time reduction (baseline vs pilot)
    ev_q = db.query(SafetyEvent)
    if tenant_uuid:
        ev_q = ev_q.filter(SafetyEvent.tenant_id == tenant_uuid)
    if ccp_id:
        ev_q = ev_q.filter(SafetyEvent.ccp_id == ccp_id)
    events = ev_q.all()

    def _handling_minutes(ev: SafetyEvent) -> Optional[float]:
        end_dt = ev.resolved_at or ev.acknowledged_at
        if not end_dt or not ev.created_at:
            return None
        s = ev.created_at.replace(tzinfo=timezone.utc) if ev.created_at.tzinfo is None else ev.created_at
        e = end_dt.replace(tzinfo=timezone.utc) if end_dt.tzinfo is None else end_dt
        return max(0.0, (e - s).total_seconds() / 60.0)

    before_mins = [m for ev in events if ev.created_at and baseline_start <= ev.created_at.date() <= baseline_end and (m := _handling_minutes(ev)) is not None]
    after_mins = [m for ev in events if ev.created_at and pilot_start <= ev.created_at.date() <= pilot_end and (m := _handling_minutes(ev)) is not None]

    if not before_mins or not after_mins:
        handling = {
            "status": "INSUFFICIENT_DATA",
            "label": "chưa đủ dữ liệu",
            "before_count": len(before_mins),
            "after_count": len(after_mins),
            "before_avg_minutes": round(sum(before_mins) / len(before_mins), 2) if before_mins else None,
            "after_avg_minutes": round(sum(after_mins) / len(after_mins), 2) if after_mins else None,
            "reduction_percent": None,
            "unit": "%",
        }
    else:
        b_avg = sum(before_mins) / len(before_mins)
        a_avg = sum(after_mins) / len(after_mins)
        red = round(((b_avg - a_avg) / b_avg) * 100.0, 1) if b_avg > 0 else 0.0
        handling = {
            "status": "OK",
            "before_count": len(before_mins),
            "after_count": len(after_mins),
            "before_avg_minutes": round(b_avg, 2),
            "after_avg_minutes": round(a_avg, 2),
            "reduction_percent": red,
            "unit": "%",
        }

    # 3. Early warning rate (level 1 warnings vs total critical breaches in pilot)
    pilot_events = [ev for ev in events if ev.created_at and pilot_start <= ev.created_at.date() <= pilot_end]
    early_count = sum(1 for ev in pilot_events if ev.severity_level == 1)
    crit_count = sum(1 for ev in pilot_events if ev.severity_level >= 2)
    if crit_count == 0:
        early_warning = {"status": "INSUFFICIENT_DATA", "label": "chưa đủ dữ liệu", "numerator": early_count, "denominator": 0, "rate_percent": None, "unit": "%"}
    else:
        early_warning = {"status": "OK", "numerator": early_count, "denominator": crit_count, "rate_percent": round(min(early_count, crit_count) / crit_count * 100.0, 1), "unit": "%"}

    return {
        "tenant_id": str(tenant_uuid) if tenant_uuid else None,
        "dataset_tag": dataset_tag,
        "formula_version": "v1.0",
        "baseline_period": {"start": baseline_start.isoformat(), "end": baseline_end.isoformat()},
        "pilot_period": {"start": pilot_start.isoformat(), "end": pilot_end.isoformat()},
        "kpis": {
            "digitization_rate": digitization,
            "deviation_handling_reduction": handling,
            "early_warning_rate": early_warning,
        },
    }


@pilot_router.get("/pilot")
def get_pilot_kpi_report(
    baseline_start: date = Query(...),
    baseline_end: date = Query(...),
    pilot_start: date = Query(...),
    pilot_end: date = Query(...),
    ccp_id: Optional[uuid.UUID] = Query(default=None),
    dataset_tag: str = Query(default="PRODUCTION"),
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("kpi:read", "kpi:read_scope", "kpi:read_audit", "dashboard:read")),
):
    tenant_uuid = uuid.UUID(ctx.tenant_id) if ctx.tenant_id else None
    return _compute_pilot_kpis(
        db,
        tenant_uuid=tenant_uuid,
        baseline_start=baseline_start,
        baseline_end=baseline_end,
        pilot_start=pilot_start,
        pilot_end=pilot_end,
        ccp_id=ccp_id,
        dataset_tag=dataset_tag,
    )


@pilot_router.post("/exports", status_code=status.HTTP_201_CREATED)
def create_report_export(
    payload: ExportRequest,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("report:export_approve", "kpi:read")),
):
    tenant_uuid = uuid.UUID(ctx.tenant_id) if ctx.tenant_id else None
    data = _compute_pilot_kpis(
        db,
        tenant_uuid=tenant_uuid,
        baseline_start=payload.baseline_start or payload.period_start,
        baseline_end=payload.baseline_end or payload.period_end,
        pilot_start=payload.period_start,
        pilot_end=payload.period_end,
        dataset_tag=payload.dataset_tag,
    )
    snap = ReportSnapshot(
        tenant_id=tenant_uuid,
        requested_by=uuid.UUID(ctx.user_id),
        period_start=payload.period_start,
        period_end=payload.period_end,
        formula_version="v1.0",
        snapshot_data=data,
    )
    db.add(snap)
    db.commit()
    db.refresh(snap)
    return {
        "snapshot_id": str(snap.snapshot_id),
        "download_url": f"/api/v1/reports/exports/{snap.snapshot_id}",
        "formula_version": snap.formula_version,
        "created_at": snap.created_at,
    }


@pilot_router.get("/exports/{snapshot_id}")
def get_report_export(
    snapshot_id: uuid.UUID,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("report:export_approve", "kpi:read", "kpi:read_audit")),
):
    snap = db.get(ReportSnapshot, snapshot_id)
    if not snap:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ trong phạm vi truy cập.")
    if ctx.tenant_id and snap.tenant_id and str(snap.tenant_id) != str(ctx.tenant_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ trong phạm vi truy cập.")
    return {
        "snapshot_id": str(snap.snapshot_id),
        "tenant_id": str(snap.tenant_id) if snap.tenant_id else None,
        "formula_version": snap.formula_version,
        "snapshot_data": snap.snapshot_data,
        "created_at": snap.created_at,
    }
