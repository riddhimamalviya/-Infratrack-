"""Notifications (WhatsApp / SMS / In-App Alert Log) API routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from ..auth.security import get_current_user, record_audit_log, require_roles
from ..config import get_settings
from ..database.session import get_db
from ..models.entities import Notification, Project, User
from ..schemas.schemas import NotificationOut, NotificationSendRequest
from ..services.notification_service import dispatch_notification

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


def _serialize_notification(db: Session, notif: Notification) -> NotificationOut:
    project = db.get(Project, notif.project_id) if notif.project_id else None
    return NotificationOut(
        id=notif.id,
        project_id=notif.project_id,
        project_code=project.project_code if project else None,
        recipient_user_id=notif.recipient_user_id,
        recipient_phone=notif.recipient_phone,
        channel=notif.channel,
        event_type=notif.event_type,
        title=notif.title,
        message=notif.message,
        delivery_mode=notif.delivery_mode,
        status=notif.status,
        provider_sid=notif.provider_sid,
        error_message=notif.error_message,
        is_read=notif.is_read,
        created_at=notif.created_at,
    )


@router.get("")
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    twilio_configured = bool(settings.TWILIO_ACCOUNT_SID and settings.TWILIO_AUTH_TOKEN)

    stmt = select(Notification).order_by(desc(Notification.created_at), desc(Notification.id)).limit(100)
    if current_user.role not in ("Admin", "Project Manager"):
        stmt = stmt.where(Notification.recipient_user_id == current_user.id)

    rows = db.scalars(stmt).all()
    return {
        "twilio_configured": twilio_configured,
        "mode_label": "LIVE_TWILIO" if twilio_configured else "SIMULATION_MODE",
        "items": [_serialize_notification(db, n) for n in rows],
    }


@router.post("/send", response_model=NotificationOut, status_code=status.HTTP_201_CREATED)
def send_notification(
    payload: NotificationSendRequest,
    current_user: User = Depends(require_roles("Admin", "Project Manager")),
    db: Session = Depends(get_db),
):
    if payload.project_id and not db.get(Project, payload.project_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    notif = dispatch_notification(
        db,
        project_id=payload.project_id,
        recipient_user_id=payload.recipient_user_id,
        recipient_phone=payload.recipient_phone,
        channel=payload.channel,
        event_type=payload.event_type,
        title=payload.title.strip(),
        message=payload.message.strip(),
    )
    db.flush()
    record_audit_log(
        db,
        user_id=current_user.id,
        action="NOTIFICATION_SENT",
        entity_type="notification",
        entity_id=notif.id,
        details=f"channel={notif.channel}, mode={notif.delivery_mode}, status={notif.status}",
    )
    db.commit()
    db.refresh(notif)
    return _serialize_notification(db, notif)


@router.put("/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif = db.get(Notification, notification_id)
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    if current_user.role not in ("Admin", "Project Manager") and notif.recipient_user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    notif.is_read = True
    db.commit()
    return {"message": "Notification marked as read."}
