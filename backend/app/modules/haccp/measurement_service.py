"""Atomic CCP measurement & PRP checklist submission service (BR-CCP-101, BR-SYNC-101)."""

from __future__ import annotations

import hashlib
import json
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.authorization import AuthContext
from app.modules.capa.models import NonConformance
from app.modules.dashboard.alert_models import AlertOutbox, SafetyEvent
from app.modules.haccp.models import (
    CCPDefinition,
    CCPMonitoringLog,
    PRPChecklistLog,
    PRPProgram,
    ProductionBatch,
    ScheduleOccurrence,
)


def compute_payload_hash(payload: Dict[str, Any]) -> str:
    canonical = json.dumps(payload, sort_keys=True, default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def normalize_unit_value(value: float, raw_unit: str, target_unit: str) -> Tuple[float, str]:
    """Normalize measurement units; raise 422 on incompatible unit (ERR-HCP-422-11)."""
    ru = (raw_unit or "").strip()
    tu = (target_unit or "").strip()
    if not ru or ru.lower() == tu.lower():
        return value, tu or ru

    # Temperature conversions
    temp_c = {"°c", "c", "degc"}
    temp_f = {"°f", "f", "degf"}
    if ru.lower() in temp_f and tu.lower() in temp_c:
        return round((value - 32.0) * 5.0 / 9.0, 2), tu
    if ru.lower() in temp_c and tu.lower() in temp_f:
        return round((value * 9.0 / 5.0) + 32.0, 2), tu

    # Mass conversions
    if ru.lower() == "g" and tu.lower() == "kg":
        return round(value / 1000.0, 4), tu
    if ru.lower() == "kg" and tu.lower() == "g":
        return round(value * 1000.0, 2), tu

    # Concentration
    if ru.lower() in {"ppm", "mg/l"} and tu.lower() in {"ppm", "mg/l"}:
        return value, tu

    # Time
    if ru.lower() in {"s", "sec"} and tu.lower() in {"min", "phút"}:
        return round(value / 60.0, 4), tu
    if ru.lower() in {"min", "phút"} and tu.lower() in {"s", "sec"}:
        return round(value * 60.0, 2), tu

    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail=f"Kiểm tra lại điểm đo, đơn vị và thời gian. Đơn vị '{raw_unit}' không tương thích với '{target_unit}'.",
    )


def evaluate_ccp_limits(value: float, critical_limit: Any) -> Tuple[str, bool]:
    """Evaluate two-sided critical and warning limits, including negative thresholds."""
    if not isinstance(critical_limit, dict):
        return "NORMAL", False

    min_val = critical_limit.get("min_val")
    max_val = critical_limit.get("max_val")
    warn_min = critical_limit.get("warning_min")
    warn_max = critical_limit.get("warning_max")

    if min_val is not None and value < float(min_val):
        return "CRITICAL", True
    if max_val is not None and value > float(max_val):
        return "CRITICAL", True
    if warn_min is not None and value < float(warn_min):
        return "WARNING", False
    if warn_max is not None and value > float(warn_max):
        return "WARNING", False
    return "NORMAL", False


def record_ccp_measurement_atomic(
    db: Session,
    *,
    ctx: AuthContext,
    ccp: CCPDefinition,
    batch_number: str,
    measured_value: float,
    unit: str,
    test_time: Optional[datetime] = None,
    source: str = "MANUAL",
    idempotency_key: Optional[str] = None,
    limit_version: Optional[int] = None,
    schedule_occurrence_id: Optional[uuid.UUID] = None,
    material_source: Optional[str] = None,
    material_lot_code: Optional[str] = None,
    device_code: Optional[str] = None,
    evidence_urls: Optional[List[str]] = None,
    measured_details: Optional[Dict[str, Any]] = None,
    deviation_action: Optional[str] = None,
    notes: Optional[str] = None,
    dataset_tag: str = "PRODUCTION",
    verification_status: str = "PENDING",
) -> Tuple[CCPMonitoringLog, Optional[uuid.UUID], List[uuid.UUID]]:
    """
    Record a CCP measurement atomically with idempotency, unit normalization,
    two-sided limit check, batch quarantine, and NC creation.
    """
    tenant_uuid = uuid.UUID(ctx.tenant_id) if ctx.tenant_id else None
    clean_batch = batch_number.strip()
    if not clean_batch:
        raise HTTPException(
            status_code=422,
            detail="Kiểm tra lại điểm đo, đơn vị và thời gian. Thiếu mã lô hoặc mẻ.",
        )

    hash_input = {
        "ccp_id": str(ccp.ccp_id),
        "batch_number": clean_batch,
        "measured_value": float(measured_value),
        "unit": unit,
        "test_time": test_time.isoformat() if test_time else None,
        "source": source,
    }
    p_hash = compute_payload_hash(hash_input)

    if idempotency_key:
        q = db.query(CCPMonitoringLog).filter(
            CCPMonitoringLog.idempotency_key == idempotency_key,
            CCPMonitoringLog.source == source,
        )
        if tenant_uuid:
            q = q.filter(CCPMonitoringLog.tenant_id == tenant_uuid)
        existing = q.first()
        if existing:
            if existing.payload_hash and existing.payload_hash != p_hash:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Bản ghi cần đối chiếu trước khi gửi lại.",
                )
            return existing, None, []

    target_unit = (ccp.critical_limit or {}).get("unit", unit) if isinstance(ccp.critical_limit, dict) else unit
    norm_val, norm_unit = normalize_unit_value(float(measured_value), unit, target_unit)
    eval_status, is_exceeded = evaluate_ccp_limits(norm_val, ccp.critical_limit)

    checked_by_uuid = uuid.UUID(ctx.user_id) if ctx.user_id else None
    now_utc = datetime.now(timezone.utc)

    log = CCPMonitoringLog(
        tenant_id=tenant_uuid,
        ccp_id=ccp.ccp_id,
        batch_number=clean_batch,
        checked_by=checked_by_uuid,
        test_time=test_time or now_utc,
        received_at=now_utc,
        measured_value=norm_val,
        unit=norm_unit,
        raw_value=float(measured_value),
        raw_unit=unit,
        measured_details=measured_details,
        is_critical_limit_exceeded=is_exceeded,
        status=eval_status,
        limit_version=limit_version or getattr(ccp, "limit_version", 1),
        source=source,
        idempotency_key=idempotency_key,
        payload_hash=p_hash,
        schedule_occurrence_id=schedule_occurrence_id,
        material_source=material_source,
        material_lot_code=material_lot_code,
        device_code=device_code or getattr(ccp, "device_code", None),
        evidence_urls=evidence_urls,
        dataset_tag=dataset_tag,
        deviation_action=deviation_action,
        verification_status=verification_status,
        notes=notes,
    )
    db.add(log)
    db.flush()

    if schedule_occurrence_id:
        occ = db.query(ScheduleOccurrence).filter(ScheduleOccurrence.occurrence_id == schedule_occurrence_id).first()
        if occ:
            occ.status = "RECORDED"
            occ.linked_log_id = log.log_id

    nc_id: Optional[uuid.UUID] = None
    event_ids: List[uuid.UUID] = []

    if is_exceeded:
        # Quarantine batch in ATTP scope
        bq = db.query(ProductionBatch).filter(ProductionBatch.batch_number == clean_batch)
        if tenant_uuid:
            bq = bq.filter(ProductionBatch.tenant_id == tenant_uuid)
        batch = bq.first()
        if not batch:
            batch = ProductionBatch(
                tenant_id=tenant_uuid,
                batch_number=clean_batch,
                product_name=ccp.name,
                material_source=material_source,
                material_lot_code=material_lot_code,
                status="HOLD",
                quarantine_reason=f"Vi phạm {ccp.ccp_code}: {norm_val} {norm_unit}",
                quarantined_at=now_utc,
            )
            db.add(batch)
        else:
            batch.status = "HOLD"
            batch.quarantine_reason = f"Vi phạm {ccp.ccp_code}: {norm_val} {norm_unit}"
            batch.quarantined_at = now_utc

        # Create distinct NC for every deviation event
        nc_num = f"NC-CCP-{now_utc.strftime('%Y%m%d%H%M%S')}-{str(log.log_id)[:4].upper()}"
        new_nc = NonConformance(
            nc_number=nc_num,
            title=f"Vượt ngưỡng {ccp.ccp_code} ({norm_val} {norm_unit}) - Mẻ {clean_batch}"[:255],
            source="HACCP_CCP",
            severity="CRITICAL",
            occurred_date=(test_time or now_utc).date(),
            occurred_location=ccp.name,
            description=f"Điểm kiểm soát {ccp.ccp_code} ghi nhận {norm_val} {norm_unit} (vượt giới hạn tới hạn).",
            immediate_action=deviation_action or ccp.corrective_action_plan,
            affected_lot_number=clean_batch,
            reported_by=checked_by_uuid,
            reported_by_name=ctx.username,
            status="NEW",
        )
        if hasattr(new_nc, "tenant_id"):
            new_nc.tenant_id = tenant_uuid
        db.add(new_nc)
        db.flush()
        nc_id = new_nc.nc_id

    if eval_status in {"WARNING", "CRITICAL"}:
        sev_level = 2 if eval_status == "CRITICAL" else 1
        ev = SafetyEvent(
            tenant_id=tenant_uuid,
            ccp_id=ccp.ccp_id,
            log_id=log.log_id,
            nc_id=nc_id,
            batch_number=clean_batch,
            severity_level=sev_level,
            status="OPEN",
            title=f"{'Vi phạm giới hạn tới hạn' if sev_level == 2 else 'Cảnh báo sớm'} {ccp.ccp_code} ({norm_val} {norm_unit})",
            description=f"Mẻ {clean_batch} ghi nhận {norm_val} {norm_unit} (mức {sev_level}).",
            sla_due_at=now_utc + timedelta(minutes=30 if sev_level == 2 else 60),
        )
        db.add(ev)
        db.flush()
        event_ids.append(ev.event_id)
        db.add(
            AlertOutbox(
                tenant_id=tenant_uuid,
                event_id=ev.event_id,
                channel="PUSH",
                status="PENDING",
            )
        )

    db.commit()
    db.refresh(log)
    return log, nc_id, event_ids


def record_prp_checklist_atomic(
    db: Session,
    *,
    ctx: AuthContext,
    program: PRPProgram,
    shift_name: str,
    check_date: date,
    check_time: Optional[str],
    items_checked: List[Dict[str, Any]],
    compliance_rate: float,
    status_val: str,
    template_version: str = "1.0",
    source: str = "MANUAL",
    idempotency_key: Optional[str] = None,
    evidence_urls: Optional[List[str]] = None,
    exempt_reason: Optional[str] = None,
    finding_notes: Optional[str] = None,
    corrective_action: Optional[str] = None,
) -> PRPChecklistLog:
    """Record a PRP checklist atomically with idempotency (FR-PRP-CHK-001)."""
    tenant_uuid = uuid.UUID(ctx.tenant_id) if ctx.tenant_id else None
    p_hash = compute_payload_hash(
        {
            "program_id": str(program.program_id),
            "shift_name": shift_name,
            "check_date": check_date.isoformat(),
            "items_checked": items_checked,
            "status": status_val,
        }
    )

    if idempotency_key:
        q = db.query(PRPChecklistLog).filter(
            PRPChecklistLog.idempotency_key == idempotency_key,
            PRPChecklistLog.source == source,
        )
        if tenant_uuid:
            q = q.filter(PRPChecklistLog.tenant_id == tenant_uuid)
        existing = q.first()
        if existing:
            if existing.payload_hash and existing.payload_hash != p_hash:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Bản ghi cần đối chiếu trước khi gửi lại.",
                )
            return existing

    checked_by_uuid = uuid.UUID(ctx.user_id) if ctx.user_id else None
    log = PRPChecklistLog(
        tenant_id=tenant_uuid,
        program_id=program.program_id,
        shift_name=shift_name,
        check_date=check_date,
        check_time=check_time,
        checked_by=checked_by_uuid,
        items_checked=items_checked,
        compliance_rate=compliance_rate,
        status=status_val,
        template_version=template_version,
        source=source,
        idempotency_key=idempotency_key,
        payload_hash=p_hash,
        evidence_urls=evidence_urls,
        exempt_reason=exempt_reason,
        finding_notes=finding_notes,
        corrective_action=corrective_action,
    )
    db.add(log)
    db.flush()

    if status_val == "NON_COMPLIANT":
        nc_num = f"NC-PRP-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}-{str(log.check_id)[:4].upper()}"
        nc = NonConformance(
            nc_number=nc_num,
            title=f"Sai lỗi PRP {program.program_code} ({shift_name})"[:255],
            source="PRP_CHECKLIST",
            severity="MAJOR",
            occurred_date=check_date,
            occurred_location=program.scope or "Xưởng sản xuất",
            description=finding_notes or f"Không tuân thủ checklist {program.program_name}",
            immediate_action=corrective_action or "Khắc phục ngay tại hiện trường.",
            reported_by=checked_by_uuid,
            reported_by_name=ctx.username,
            status="NEW",
        )
        if hasattr(nc, "tenant_id"):
            nc.tenant_id = tenant_uuid
        db.add(nc)

    db.commit()
    db.refresh(log)
    return log
