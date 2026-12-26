"""Multi-channel alert dispatcher & automatic SLA escalation service (AG-10)."""

from __future__ import annotations

import logging
import os
import smtplib
import uuid
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from typing import Any, Dict, List, Optional

import httpx
from sqlalchemy.orm import Session

from app.modules.dashboard.alert_models import (
    AlertOutbox,
    NotificationSubscription,
    SafetyEvent,
)

logger = logging.getLogger("uvicorn.error")


def _format_alert_text(ev: Optional[SafetyEvent], event_id: uuid.UUID) -> str:
    level = ev.severity_level if ev else 2
    title = ev.title if ev else "Cảnh báo an toàn thực phẩm"
    batch = ev.batch_number if ev and ev.batch_number else "—"
    status = ev.status if ev else "OPEN"
    desc = ev.description if ev and ev.description else ""
    reason = f" | Lý do leo thang: {ev.escalation_reason}" if ev and ev.escalation_reason else ""
    return (
        f"[WCERT FSMS - CẢNH BÁO MỨC {level}]\n"
        f"Tiêu đề: {title}\n"
        f"Mã lô: {batch} | Trạng thái: {status}{reason}\n"
        f"Chi tiết: {desc}\n"
        f"Mã sự kiện: {event_id}"
    )


def _send_telegram(endpoint: str, text: str) -> None:
    """Support `telegram://<chat_id>` (uses TELEGRAM_BOT_TOKEN) or `telegram://<bot_token>@<chat_id>`."""
    raw = endpoint[len("telegram://") :].strip()
    if "@" in raw:
        bot_token, chat_id = raw.split("@", 1)
    else:
        bot_token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
        chat_id = raw
    if not bot_token or not chat_id:
        raise ValueError("Thiếu TELEGRAM_BOT_TOKEN hoặc chat_id.")
    url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
    resp = httpx.post(url, json={"chat_id": chat_id, "text": text}, timeout=5.0)
    if resp.status_code >= 400:
        raise RuntimeError(f"Telegram HTTP {resp.status_code}: {resp.text[:160]}")


def _send_email(endpoint: str, subject: str, body: str) -> None:
    """Support `mailto:user@domain` or `email://user@domain` via SMTP env configuration."""
    if endpoint.startswith("mailto:"):
        to_addr = endpoint[len("mailto:") :].strip()
    else:
        to_addr = endpoint[len("email://") :].strip()
    host = os.getenv("SMTP_HOST", "").strip()
    port = int(os.getenv("SMTP_PORT", "587"))
    user = os.getenv("SMTP_USER", "").strip()
    password = os.getenv("SMTP_PASSWORD", "").strip()
    sender = os.getenv("SMTP_FROM", user or "noreply@wcert-fsms.local").strip()

    if not host or not to_addr:
        raise ValueError("Thiếu cấu hình SMTP_HOST hoặc địa chỉ email nhận.")

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = sender
    msg["To"] = to_addr
    msg.set_content(body)

    if port == 465:
        with smtplib.SMTP_SSL(host, port, timeout=8) as server:
            if user and password:
                server.login(user, password)
            server.send_message(msg)
    else:
        with smtplib.SMTP(host, port, timeout=8) as server:
            server.ehlo()
            if server.has_extn("starttls"):
                server.starttls()
                server.ehlo()
            if user and password:
                server.login(user, password)
            server.send_message(msg)


def _send_sms(endpoint: str, text: str, payload: Dict[str, Any]) -> None:
    """Support `sms://<phone>` via configurable SMS_WEBHOOK_URL."""
    phone = endpoint[len("sms://") :].strip()
    sms_gateway = os.getenv("SMS_WEBHOOK_URL", "").strip()
    if not sms_gateway or not phone:
        raise ValueError("Thiếu SMS_WEBHOOK_URL hoặc số điện thoại nhận.")
    headers: Dict[str, str] = {}
    api_key = os.getenv("SMS_API_KEY", "").strip()
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    resp = httpx.post(
        sms_gateway,
        json={"to": phone, "message": text, **payload},
        headers=headers,
        timeout=5.0,
    )
    if resp.status_code >= 400:
        raise RuntimeError(f"SMS Gateway HTTP {resp.status_code}")


def _dispatch_to_endpoint(
    endpoint: str,
    payload: Dict[str, Any],
    text: str,
    subject: str,
) -> None:
    if endpoint.startswith("http://") or endpoint.startswith("https://"):
        resp = httpx.post(endpoint, json=payload, timeout=5.0)
        if resp.status_code >= 400:
            raise RuntimeError(f"HTTP {resp.status_code}")
    elif endpoint.startswith("telegram://"):
        _send_telegram(endpoint, text)
    elif endpoint.startswith("mailto:") or endpoint.startswith("email://"):
        _send_email(endpoint, subject, text)
    elif endpoint.startswith("sms://"):
        _send_sms(endpoint, text, payload)


def run_sla_escalation_pass(
    db: Session,
    *,
    tenant_id: Optional[uuid.UUID] = None,
    recurrence_window_hours: int = 24,
) -> Dict[str, Any]:
    """Scan open safety events and promote overdue or recurring alerts to Level 3."""
    now = datetime.now(timezone.utc)
    q = db.query(SafetyEvent).filter(SafetyEvent.status != "RESOLVED")
    if tenant_id is not None:
        q = q.filter(SafetyEvent.tenant_id == tenant_id)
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
                db.add(
                    AlertOutbox(
                        tenant_id=ev.tenant_id,
                        event_id=ev.event_id,
                        channel="MULTI_CHANNEL",
                        status="PENDING",
                    )
                )
                escalated_ids.append(str(ev.event_id))

    # 2. Recurrence check per (tenant_id, ccp_id)
    cutoff = now - timedelta(hours=recurrence_window_hours)
    ccp_groups: Dict[str, List[SafetyEvent]] = {}
    for ev in open_events:
        if ev.ccp_id:
            created = ev.created_at
            if created and created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            if created is None or created >= cutoff:
                key = f"{ev.tenant_id}:{ev.ccp_id}"
                ccp_groups.setdefault(key, []).append(ev)

    for grp in ccp_groups.values():
        if len(grp) >= 2:
            latest = sorted(grp, key=lambda e: e.created_at or now)[-1]
            if latest.severity_level < 3:
                latest.severity_level = 3
                latest.escalation_reason = "RECURRENCE"
                latest.escalated_at = now
                db.add(
                    AlertOutbox(
                        tenant_id=latest.tenant_id,
                        event_id=latest.event_id,
                        channel="MULTI_CHANNEL",
                        status="PENDING",
                    )
                )
                escalated_ids.append(str(latest.event_id))

    db.commit()
    return {"escalated_count": len(escalated_ids), "escalated_event_ids": escalated_ids}


def dispatch_outbox_items(
    db: Session,
    *,
    tenant_id: Optional[uuid.UUID] = None,
    max_retries: int = 10,
) -> Dict[str, int]:
    """Dispatch pending/failed outbox items across Webhook, Telegram, Email, and SMS."""
    q = db.query(AlertOutbox).filter(
        AlertOutbox.status.in_(["PENDING", "FAILED"]),
        AlertOutbox.retry_count < max_retries,
    )
    if tenant_id is not None:
        q = q.filter(AlertOutbox.tenant_id == tenant_id)
    items = q.all()

    now = datetime.now(timezone.utc)
    sent_count = 0
    failed_count = 0

    env_tg_token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    env_tg_chat = os.getenv("TELEGRAM_CHAT_ID", "").strip()
    env_email_to = os.getenv("ALERT_EMAIL_TO", "").strip()

    for item in items:
        item.retry_count += 1
        subs_q = db.query(NotificationSubscription).filter(NotificationSubscription.is_active.is_(True))
        if item.tenant_id:
            subs_q = subs_q.filter(NotificationSubscription.tenant_id == item.tenant_id)
        targets: List[tuple[str, str]] = [
            (s.device_label or s.endpoint, s.endpoint)
            for s in subs_q.all()
            if s.endpoint
            and s.endpoint.startswith(("http://", "https://", "telegram://", "mailto:", "email://", "sms://"))
        ]

        if env_tg_token and env_tg_chat:
            targets.append(("Telegram Env", f"telegram://{env_tg_chat}"))
        if env_email_to and os.getenv("SMTP_HOST", "").strip():
            for addr in [x.strip() for x in env_email_to.split(",") if x.strip()]:
                targets.append((f"Email {addr}", f"mailto:{addr}"))

        if not targets:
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
        text = _format_alert_text(ev, item.event_id)
        subject = f"[WCERT FSMS] Cảnh báo Mức {ev.severity_level if ev else 2}: {payload['title']}"

        errors: List[str] = []
        for label, endpoint in targets:
            try:
                _dispatch_to_endpoint(endpoint, payload, text, subject)
            except Exception as exc:
                errors.append(f"{label}: {exc}")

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
