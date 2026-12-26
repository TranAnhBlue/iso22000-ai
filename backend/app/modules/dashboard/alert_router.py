from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.core.authorization import AuthContext
from app.core.database import get_db
from app.core.dependencies import get_auth_context, require_permissions
from app.modules.dashboard.alert_dispatcher import (
    _dispatch_to_endpoint,
    dispatch_outbox_items,
    run_sla_escalation_pass,
)
from app.modules.dashboard.alert_models import NotificationSubscription, SafetyEvent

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
    tenant_uuid = uuid.UUID(ctx.tenant_id) if ctx.tenant_id else None
    return run_sla_escalation_pass(
        db,
        tenant_id=tenant_uuid,
        recurrence_window_hours=recurrence_window_hours,
    )


@alerts_router.get("/notifications/subscriptions", response_model=List[NotificationSubscriptionOut])
def list_push_subscriptions(
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    """Admin tổng / Admin DN (IT) xem full kênh trong phạm vi DN; user thường chỉ xem kênh của chính mình."""
    q = db.query(NotificationSubscription).filter(NotificationSubscription.is_active.is_(True))
    is_admin_viewer = ctx.is_platform_admin or ctx.role == "tenant_admin"

    if not is_admin_viewer:
        q = q.filter(NotificationSubscription.user_id == uuid.UUID(ctx.user_id))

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


@alerts_router.post("/notifications/subscriptions/{subscription_id}/test")
def test_push_subscription(
    subscription_id: uuid.UUID,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    """Gửi một thông báo thử nghiệm tới kênh đã đăng ký để kiểm tra kết nối thực tế."""
    sub = db.get(NotificationSubscription, subscription_id)
    if not sub:
        raise HTTPException(status_code=404, detail="Không tìm thấy kênh nhận thông báo.")
    if not ctx.is_platform_admin and ctx.tenant_id and sub.tenant_id and str(sub.tenant_id) != ctx.tenant_id:
        raise HTTPException(status_code=403, detail="Không có quyền kiểm tra kênh của doanh nghiệp khác.")

    now = datetime.now(timezone.utc)
    payload = {
        "event_id": "test-notification",
        "severity_level": 1,
        "title": "Kiểm tra kết nối kênh cảnh báo WCERT FSMS",
        "description": "Đây là tin nhắn thử nghiệm từ Trung tâm Cảnh báo 3 Cấp (AG-10).",
        "batch_number": "TEST-001",
        "status": "TEST",
        "sla_due_at": now.isoformat(),
    }
    text = (
        "[WCERT FSMS - THÔNG BÁO THỬ NGHIỆM]\n"
        "Kênh nhận cảnh báo 3 cấp đã kết nối thành công!\n"
        f"Nhãn kênh: {sub.device_label or sub.endpoint}\n"
        f"Thời gian: {now.strftime('%d/%m/%Y %H:%M:%S UTC')}"
    )
    subject = "[WCERT FSMS] Kiểm tra kết nối kênh cảnh báo 3 cấp"
    try:
        _dispatch_to_endpoint(sub.endpoint, payload, text, subject)
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Không thể gửi thử tới {sub.device_label or sub.endpoint}: {exc}",
        )
    return {
        "ok": True,
        "subscription_id": str(subscription_id),
        "message": f"Đã gửi thông báo thử nghiệm thành công tới {sub.device_label or sub.endpoint}.",
    }


@alerts_router.post("/alerts/outbox/retry")
def retry_failed_outbox(
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    tenant_uuid = uuid.UUID(ctx.tenant_id) if ctx.tenant_id else None
    return dispatch_outbox_items(db, tenant_id=tenant_uuid)
