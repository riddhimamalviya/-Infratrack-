"""
WhatsApp / SMS / In-App Notification Service.
Integrates securely with Twilio when credentials are configured in .env;
falls back cleanly to clearly labeled SIMULATION mode otherwise.
"""

from __future__ import annotations

import logging
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models.entities import Notification, ProjectMember, User

logger = logging.getLogger(__name__)


def _send_via_twilio(channel: str, to_phone: str, body: str) -> tuple[str, str, Optional[str], Optional[str]]:
    """
    Returns (delivery_mode, status, provider_sid, error_message).
    Only invokes Twilio when valid credentials exist.
    """
    settings = get_settings()
    has_creds = bool(settings.TWILIO_ACCOUNT_SID and settings.TWILIO_AUTH_TOKEN)
    if not has_creds or channel == "In-App" or not to_phone:
        return ("SIMULATION", "SIMULATED", None, None)

    from_number = (
        settings.TWILIO_WHATSAPP_FROM if channel == "WhatsApp" else settings.TWILIO_FROM_NUMBER
    )
    if not from_number:
        return ("SIMULATION", "SIMULATED", None, "Sender number not configured; logged in simulation mode.")

    try:
        from twilio.rest import Client  # type: ignore

        client = Client(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN)
        formatted_to = (
            to_phone if (channel != "WhatsApp" or to_phone.startswith("whatsapp:")) else f"whatsapp:{to_phone}"
        )
        msg = client.messages.create(body=body, from_=from_number, to=formatted_to)
        return ("LIVE", "SENT", msg.sid, None)
    except Exception as exc:
        logger.warning("Twilio send failed: %s", exc)
        return ("LIVE", "FAILED", None, str(exc))


def dispatch_notification(
    db: Session,
    *,
    title: str,
    message: str,
    event_type: str,
    channel: str = "SMS",
    project_id: Optional[int] = None,
    recipient_user_id: Optional[int] = None,
    recipient_phone: Optional[str] = None,
) -> Notification:
    resolved_phone = recipient_phone
    if not resolved_phone and recipient_user_id:
        user = db.get(User, recipient_user_id)
        if user:
            resolved_phone = user.phone

    delivery_mode, status, sid, error_msg = _send_via_twilio(
        channel, resolved_phone or "", f"[InfraTrack] {title}: {message}"
    )

    notif = Notification(
        project_id=project_id,
        recipient_user_id=recipient_user_id,
        recipient_phone=resolved_phone,
        channel=channel,
        event_type=event_type,
        title=title,
        message=message,
        delivery_mode=delivery_mode,
        status=status,
        provider_sid=sid,
        error_message=error_msg,
        is_read=False,
    )
    db.add(notif)
    return notif


def notify_project_stakeholders(
    db: Session,
    *,
    project_id: int,
    event_type: str,
    title: str,
    message: str,
    channel: str = "SMS",
) -> list[Notification]:
    members = db.scalars(
        select(ProjectMember).where(ProjectMember.project_id == project_id)
    ).all()

    notified_ids: set[int] = set()
    created: list[Notification] = []

    for m in members:
        if m.user_id not in notified_ids:
            notified_ids.add(m.user_id)
            created.append(
                dispatch_notification(
                    db,
                    project_id=project_id,
                    recipient_user_id=m.user_id,
                    channel=channel,
                    event_type=event_type,
                    title=title,
                    message=message,
                )
            )

    if not created:
        admins = db.scalars(select(User).where(User.role == "Admin")).all()
        for admin in admins[:2]:
            created.append(
                dispatch_notification(
                    db,
                    project_id=project_id,
                    recipient_user_id=admin.id,
                    channel=channel,
                    event_type=event_type,
                    title=title,
                    message=message,
                )
            )

    return created
