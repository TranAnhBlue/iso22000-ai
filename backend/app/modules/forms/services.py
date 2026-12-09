"""Service layer for Tenant Form Builder: evaluation, snapshot, and Core Data Bridge."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.authorization import AuthContext
from app.core.repository import parse_tenant_uuid
from app.modules.capa.models import NonConformance
from app.modules.forms.models import TenantFormSubmission, TenantFormTemplate
from app.modules.haccp.models import CCPDefinition, CCPMonitoringLog


def _iter_fields(schema_json: Dict[str, Any]) -> List[Dict[str, Any]]:
    fields: List[Dict[str, Any]] = []
    for sec in schema_json.get("sections", []) or []:
        for f in sec.get("fields", []) or []:
            fields.append(f)
    for f in schema_json.get("fields", []) or []:
        fields.append(f)
    return fields


def evaluate_submission_status(
    schema_json: Dict[str, Any],
    values_json: Dict[str, Any],
    explicit_status: Optional[str] = None,
) -> str:
    """Evaluate PASS / WARNING / FAIL from numeric limits and pass/fail flags in values_json."""
    if explicit_status and explicit_status.upper() in {"PASS", "WARNING", "FAIL", "SUBMITTED"}:
        return explicit_status.upper()

    has_fail = False
    has_checks = False

    for field in _iter_fields(schema_json or {}):
        ftype = str(field.get("type", "TEXT")).upper()
        name = field.get("name", "")
        val = values_json.get(name)

        if ftype == "NUMBER" and val not in (None, ""):
            try:
                num = float(val)
                has_checks = True
                min_v = field.get("min_val")
                max_v = field.get("max_val")
                if min_v is not None and num < float(min_v):
                    has_fail = True
                if max_v is not None and num > float(max_v):
                    has_fail = True
            except (TypeError, ValueError):
                pass
        elif ftype == "YESNO" and isinstance(val, bool):
            has_checks = True
            if not val:
                has_fail = True
        elif ftype == "TABLE" and isinstance(val, list):
            columns = field.get("columns", []) or []
            for row in val:
                if not isinstance(row, dict):
                    continue
                for col in columns:
                    ctype = str(col.get("type", "TEXT")).upper()
                    cname = col.get("name", "")
                    cval = row.get(cname)
                    if ctype == "NUMBER" and cval not in (None, ""):
                        try:
                            num = float(cval)
                            has_checks = True
                            min_v = col.get("min_val")
                            max_v = col.get("max_val")
                            if min_v is not None and num < float(min_v):
                                has_fail = True
                            if max_v is not None and num > float(max_v):
                                has_fail = True
                        except (TypeError, ValueError):
                            pass
                    elif ctype == "YESNO" and cval in (False, "Không đạt", "FAIL", "KĐ"):
                        has_checks = True
                        has_fail = True
                    elif ctype in ("SELECT", "TEXT") and str(cval).strip() in ("Không đạt", "FAIL", "KĐ"):
                        has_checks = True
                        has_fail = True

    if has_fail:
        return "FAIL"
    return "PASS" if has_checks else "SUBMITTED"


def _extract_batch_and_numeric(values_json: Dict[str, Any]) -> tuple[str, Optional[float]]:
    batch = "LOT-FORM"
    first_num: Optional[float] = None
    for k, v in values_json.items():
        if isinstance(v, str) and v.strip() and any(w in k.lower() for w in ("batch", "lot", "ma_lo", "lô")):
            batch = v.strip()[:100]
        elif isinstance(v, (int, float)) and first_num is None:
            first_num = float(v)
        elif isinstance(v, list):
            for row in v:
                if isinstance(row, dict):
                    for rk, rv in row.items():
                        if isinstance(rv, str) and rv.strip() and any(w in rk.lower() for w in ("batch", "lot", "ma_lo", "me")):
                            batch = rv.strip()[:100]
                        elif first_num is None and rv not in (None, ""):
                            try:
                                first_num = float(rv)
                            except (TypeError, ValueError):
                                pass
    return batch, first_num


def bridge_submission_to_core(
    db: Session,
    ctx: AuthContext,
    template: TenantFormTemplate,
    submission: TenantFormSubmission,
) -> Optional[str]:
    """
    Phase 3 Data Bridge:
    Syncs critical dynamic form submissions into core CCPMonitoringLog or NonConformance
    so Dashboard KPIs, 7-pillar Radar, and real-time alerts stay accurate.
    """
    tid = parse_tenant_uuid(ctx) or template.tenant_id
    target = (template.bridge_target or "NONE").upper()
    batch_code, first_num = _extract_batch_and_numeric(submission.values_json or {})

    bridged_id: Optional[str] = None

    if target == "CCP_LOG":
        ccp_q = db.query(CCPDefinition.ccp_id)
        if tid is not None:
            ccp_q = ccp_q.filter(CCPDefinition.tenant_id == tid)
        ccp_row = ccp_q.first()
        if ccp_row is not None:
            log_status = "CRITICAL" if submission.overall_status == "FAIL" else "NORMAL"
            log = CCPMonitoringLog(
                tenant_id=tid,
                ccp_id=ccp_row[0],
                batch_number=batch_code,
                checked_by=submission.submitted_by_id,
                measured_value=first_num if first_num is not None else 0.0,
                unit="",
                status=log_status,
                is_critical_limit_exceeded=(submission.overall_status == "FAIL"),
                source="FORM_BUILDER",
                test_time=datetime.now(timezone.utc),
            )
            db.add(log)
            db.flush()
            bridged_id = str(log.log_id)

    if target == "NC_CAPA" or (target == "CCP_LOG" and submission.overall_status == "FAIL"):
        if submission.overall_status == "FAIL" or target == "NC_CAPA":
            nc_code = f"NC-FM-{uuid.uuid4().hex[:6].upper()}"
            nc = NonConformance(
                tenant_id=tid,
                nc_number=nc_code,
                source="HACCP_CCP" if target == "CCP_LOG" else "PRP_GMP",
                title=f"[{template.form_code}] {template.title} ({submission.overall_status})",
                description=submission.notes or f"Tạo tự động từ biểu mẫu {template.form_code} (Lô: {batch_code})",
                severity="CRITICAL" if submission.overall_status == "FAIL" else "MINOR",
                occurred_date=datetime.now(timezone.utc).date(),
                affected_lot_number=batch_code,
                status="NEW",
                reported_by=submission.submitted_by_id,
                reported_by_name=submission.submitted_by_name or "Hệ thống Form",
            )
            db.add(nc)
            db.flush()
            bridged_id = bridged_id or str(nc.nc_id)

    return bridged_id


def get_submission_counts_by_template(
    db: Session, template_ids: List[uuid.UUID]
) -> Dict[uuid.UUID, int]:
    if not template_ids:
        return {}
    rows = (
        db.query(TenantFormSubmission.template_id, func.count(TenantFormSubmission.submission_id))
        .filter(TenantFormSubmission.template_id.in_(template_ids))
        .group_by(TenantFormSubmission.template_id)
        .all()
    )
    return {tid: int(cnt) for tid, cnt in rows}
