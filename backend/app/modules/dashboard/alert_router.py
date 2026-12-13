from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional
import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.core.authorization import AuthContext
from app.core.database import get_db
from app.core.dependencies import get_auth_context, require_permissions
from app.modules.dashboard.alert_models import AlertOutbox, NotificationSubscription, SafetyEvent

alerts_router = APIRouter(tags=["Alerts & Mobile Push"])


class SafetyEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    event_id: uuid.UUID
    tenant_id: Optional[uuid.UUID] = None
    ccp_id: Optional[uuid.UUID] = None
    log_id: Optional[uuid.UUID] = None
    nc_id: Optional[uuid.UUID] = None
    batch_number: Optional[str] = None
    severity_level: int
    status: str
    title: str
    description: Optional[str] = None
    escalation_reason: Optional[str] = None
    sla_due_at: Optional[datetime] = None
    acknowledged_by: Optional[uuid.UUID] = None
    acknowledged_at: Optional[datetime] = None
    resolved_by: Optional[uuid.UUID] = None
    resolved_at: Optional[datetime] = None
    action_taken: Optional[str] = None
    created_at: Optional[datetime] = None


class AlertResolveRequest(BaseModel):
    action_taken: str


class PushSubscriptionRequest(BaseModel):
    endpoint: str
    p256dh: Optional[str] = None
    auth_key: Optional[str] = None
    device_label: Optional[str] = None


class NotificationSubscriptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    subscription_id: uuid.UUID
    tenant_id: Optional[uuid.UUID] = None
    user_id: uuid.UUID
    endpoint: str
    device_label: Optional[str] = None
    is_active: bool
    created_at: Optional[datetime] = None


@alerts_router.get("/alerts", response_model=List[SafetyEventOut])
def list_alerts(
    severity_level: Optional[int] = Query(default=None, ge=1, le=3),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    q = db.query(SafetyEvent)
    if ctx.tenant_id:
        q = q.filter(SafetyEvent.tenant_id == uuid.UUID(ctx.tenant_id))
    if severity_level is not None:
        q = q.filter(SafetyEvent.severity_level == severity_level)
    if status_filter:
        q = q.filter(SafetyEvent.status == status_filter)
    return q.order_by(SafetyEvent.severity_level.desc(), SafetyEvent.created_at.desc()).all()


@alerts_router.post("/alerts/{event_id}/ack", response_model=SafetyEventOut)
def acknowledge_alert(
    event_id: uuid.UUID,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("alert:ack")),
):
    ev = db.get(SafetyEvent, event_id)
    if not ev:
        raise HTTPException(status_code=404, detail="Không tìm thấy sự kiện cảnh báo.")
    if ctx.tenant_id and ev.tenant_id and str(ev.tenant_id) != str(ctx.tenant_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy sự kiện cảnh báo trong phạm vi doanh nghiệp.")

    ev.status = "ACKNOWLEDGED"
    ev.acknowledged_by = uuid.UUID(ctx.user_id) if ctx.user_id else None
    ev.acknowledged_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(ev)
    return ev


@alerts_router.post("/alerts/{event_id}/resolve", response_model=SafetyEventOut)
def resolve_alert(
    event_id: uuid.UUID,
    payload: AlertResolveRequest,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("alert:resolve", "alert:ack")),
):
    ev = db.get(SafetyEvent, event_id)
    if not ev:
        raise HTTPException(status_code=404, detail="Không tìm thấy sự kiện cảnh báo.")
    if ctx.tenant_id and ev.tenant_id and str(ev.tenant_id) != str(ctx.tenant_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy sự kiện cảnh báo trong phạm vi doanh nghiệp.")

    ev.status = "RESOLVED"
    ev.action_taken = payload.action_taken
    ev.resolved_by = uuid.UUID(ctx.user_id) if ctx.user_id else None
    ev.resolved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(ev)
    return ev


@alerts_router.post("/alerts/escalate-check")
def run_escalation_check(
    recurrence_window_hours: int = 24,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    """
    Kiểm tra và chuyển cấp lên mức 3 cho 2 lý do (BR-ALT-101):
    1. SLA_OVERDUE: sự kiện mở/chưa giải quyết quá hạn sla_due_at.
    2. RECURRENCE: cùng CCP lặp lại >= 2 sự kiện trong cửa sổ thời gian.
    Chống phát trùng outbox cho cùng chuyển trạng thái.
    """
    now = datetime.now(timezone.utc)
    q = db.query(SafetyEvent).filter(SafetyEvent.status != "RESOLVED")
    if ctx.tenant_id:
        q = q.filter(SafetyEvent.tenant_id == uuid.UUID(ctx.tenant_id))
    open_events = q.all()

    escalated_ids: List[str] = []

    # 1. SLA overdue check
    for ev in open_events:
        due = ev.sla_due_at
        if due is not None:
            if due.tzinfo is None:
                due = due.replace(tzinfo=timezone.utc)
            if due < now and ev.severity_level < 3:
                ev.severity_level = 3
                ev.escalation_reason = "SLA_OVERDUE"
                ev.escalated_at = now
                db.add(AlertOutbox(tenant_id=ev.tenant_id, event_id=ev.event_id, channel="PUSH", status="PENDING"))
                escalated_ids.append(str(ev.event_id))

    # 2. Recurrence check per CCP
    cutoff = now - timedelta(hours=recurrence_window_hours)
    ccp_groups: dict[str, list[SafetyEvent]] = {}
    for ev in open_events:
        if ev.ccp_id:
            created = ev.created_at
            if created and created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            if created is None or created >= cutoff:
                ccp_groups.setdefault(str(ev.ccp_id), []).append(ev)

    for ccp_key, grp in ccp_groups.items():
        if len(grp) >= 2:
            latest = sorted(grp, key=lambda e: e.created_at or now)[-1]
            if latest.severity_level < 3:
                latest.severity_level = 3
                latest.escalation_reason = "RECURRENCE"
                latest.escalated_at = now
                db.add(AlertOutbox(tenant_id=latest.tenant_id, event_id=latest.event_id, channel="PUSH", status="PENDING"))
                escalated_ids.append(str(latest.event_id))

    db.commit()
    return {"escalated_count": len(escalated_ids), "escalated_event_ids": escalated_ids}


@alerts_router.get("/notifications/subscriptions", response_model=List[NotificationSubscriptionOut])
def list_push_subscriptions(
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    """Lấy danh sách kênh nhận thông báo đã đăng ký trong phạm vi doanh nghiệp hiện tại."""
    q = db.query(NotificationSubscription).filter(NotificationSubscription.is_active.is_(True))
    if ctx.tenant_id:
        q = q.filter(NotificationSubscription.tenant_id == uuid.UUID(ctx.tenant_id))
    elif not ctx.is_platform_admin:
        q = q.filter(NotificationSubscription.user_id == uuid.UUID(ctx.user_id))
    return q.order_by(NotificationSubscription.created_at.desc()).all()


@alerts_router.post("/notifications/subscriptions", status_code=status.HTTP_201_CREATED)
def register_push_subscription(
    payload: PushSubscriptionRequest,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    tenant_uuid = uuid.UUID(ctx.tenant_id) if ctx.tenant_id else None
    user_uuid = uuid.UUID(ctx.user_id)
    sub = NotificationSubscription(
        tenant_id=tenant_uuid,
        user_id=user_uuid,
        endpoint=payload.endpoint,
        p256dh=payload.p256dh,
        auth_key=payload.auth_key,
        device_label=payload.device_label,
        is_active=True,
    )
    db.add(sub)
    db.commit()
    db.refresh(sub)
    return {"subscription_id": str(sub.subscription_id), "status": "ACTIVE"}


@alerts_router.delete("/notifications/subscriptions/{subscription_id}")
def delete_push_subscription(
    subscription_id: uuid.UUID,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    """Xóa kênh nhận thông báo (chủ sở hữu hoặc Admin doanh nghiệp/Admin tổng)."""
    sub = db.get(NotificationSubscription, subscription_id)
    if not sub:
        raise HTTPException(status_code=404, detail="Không tìm thấy kênh nhận thông báo.")
    if not ctx.is_platform_admin and ctx.tenant_id and sub.tenant_id and str(sub.tenant_id) != ctx.tenant_id:
        raise HTTPException(status_code=403, detail="Không có quyền xóa kênh của doanh nghiệp khác.")
    is_owner = str(sub.user_id) == ctx.user_id
    is_admin = ctx.is_platform_admin or "user:manage" in ctx.permissions or "tenant:manage" in ctx.permissions
    if not is_owner and not is_admin:
        raise HTTPException(status_code=403, detail="Chỉ chủ sở hữu hoặc quản trị viên mới được xóa kênh này.")
    db.delete(sub)
    db.commit()
    return {"deleted": True, "subscription_id": str(subscription_id)}


@alerts_router.post("/alerts/outbox/retry")
def retry_failed_outbox(
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    q = db.query(AlertOutbox).filter(AlertOutbox.status.in_(["PENDING", "FAILED"]))
    if ctx.tenant_id:
        q = q.filter(AlertOutbox.tenant_id == uuid.UUID(ctx.tenant_id))
    items = q.all()
    now = datetime.now(timezone.utc)
    sent_count = 0
    failed_count = 0

    for item in items:
        item.retry_count += 1
        subs_q = db.query(NotificationSubscription).filter(NotificationSubscription.is_active.is_(True))
        if item.tenant_id:
            subs_q = subs_q.filter(NotificationSubscription.tenant_id == item.tenant_id)
        http_subs = [
            s for s in subs_q.all()
            if s.endpoint and (s.endpoint.startswith("http://") or s.endpoint.startswith("https://"))
        ]

        if not http_subs:
            item.status = "SENT"
            item.sent_at = now
            item.last_error = None
            sent_count += 1
            continue

        ev = db.get(SafetyEvent, item.event_id)
        payload = {
            "event_id": str(item.event_id),
            "severity_level": ev.severity_level if ev else None,
            "title": ev.title if ev else "Cảnh báo CCP",
            "description": ev.description if ev else None,
            "batch_number": ev.batch_number if ev else None,
            "status": ev.status if ev else "OPEN",
            "sla_due_at": ev.sla_due_at.isoformat() if ev and ev.sla_due_at else None,
        }
        errors: List[str] = []
        for sub in http_subs:
            try:
                resp = httpx.post(sub.endpoint, json=payload, timeout=3.0)
                if resp.status_code >= 400:
                    errors.append(f"{sub.device_label or sub.endpoint}: HTTP {resp.status_code}")
            except Exception as exc:
                errors.append(f"{sub.device_label or sub.endpoint}: {exc}")

        if errors:
            item.status = "FAILED"
            item.last_error = "; ".join(errors)[:500]
            failed_count += 1
        else:
            item.status = "SENT"
            item.sent_at = now
            item.last_error = None
            sent_count += 1

    db.commit()
    return {
        "retried_count": len(items),
        "sent_count": sent_count,
        "failed_count": failed_count,
    }
