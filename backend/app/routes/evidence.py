"""Site Progress Evidence Verification API routes."""

from __future__ import annotations

import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from ..auth.security import get_current_user, record_audit_log, require_roles
from ..config import get_settings
from ..database.session import get_db
from ..models.entities import Activity, Evidence, Project, User
from ..schemas.schemas import EvidenceOut, EvidenceVerifyRequest
from ..services.notification_service import dispatch_notification

router = APIRouter(prefix="/api/evidence", tags=["Evidence Verification"])

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}


def _serialize_evidence(db: Session, ev: Evidence) -> EvidenceOut:
    project = db.get(Project, ev.project_id)
    activity = db.get(Activity, ev.activity_id) if ev.activity_id else None
    uploader = db.get(User, ev.uploaded_by) if ev.uploaded_by else None
    verifier = db.get(User, ev.verified_by) if ev.verified_by else None

    rel_name = Path(ev.file_path).name
    return EvidenceOut(
        id=ev.id,
        project_id=ev.project_id,
        project_code=project.project_code if project else None,
        project_name=project.name if project else None,
        activity_id=ev.activity_id,
        activity_name=activity.name if activity else None,
        uploaded_by=ev.uploaded_by,
        uploaded_by_name=uploader.full_name if uploader else None,
        file_name=ev.file_name,
        file_url=f"/uploads/evidence/{rel_name}",
        mime_type=ev.mime_type,
        description=ev.description,
        status=ev.status,
        verified_by=ev.verified_by,
        verified_by_name=verifier.full_name if verifier else None,
        verification_comment=ev.verification_comment,
        verified_at=ev.verified_at,
        created_at=ev.created_at,
    )


@router.post("/upload", response_model=EvidenceOut, status_code=status.HTTP_201_CREATED)
async def upload_evidence(
    project_id: int = Form(...),
    activity_id: Optional[int] = Form(None),
    description: str = Form(...),
    file: UploadFile = File(...),
    current_user: User = Depends(require_roles("Admin", "Project Manager", "Site Engineer")),
    db: Session = Depends(get_db),
):
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    if activity_id is not None:
        activity = db.get(Activity, activity_id)
        if not activity or activity.project_id != project.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Activity does not belong to the selected project.",
            )

    orig_name = file.filename or "site_photo.jpg"
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file format '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    settings = get_settings()
    evidence_dir = settings.UPLOAD_DIR / "evidence"
    evidence_dir.mkdir(parents=True, exist_ok=True)
    unique_name = f"{project.project_code}_{uuid.uuid4().hex[:12]}{ext}"
    dest_path = evidence_dir / unique_name

    contents = await file.read()
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    if len(contents) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File exceeds {settings.MAX_UPLOAD_MB} MB size limit.",
        )

    dest_path.write_bytes(contents)

    ev = Evidence(
        project_id=project.id,
        activity_id=activity_id,
        uploaded_by=current_user.id,
        file_name=orig_name,
        file_path=str(dest_path),
        mime_type=file.content_type,
        description=description.strip(),
        status="Pending",
    )
    db.add(ev)
    db.flush()
    record_audit_log(
        db,
        user_id=current_user.id,
        action="EVIDENCE_UPLOADED",
        entity_type="evidence",
        entity_id=ev.id,
        details=f"Project {project.project_code}: {orig_name}",
    )
    db.commit()
    db.refresh(ev)
    return _serialize_evidence(db, ev)


@router.get("", response_model=list[EvidenceOut])
def list_evidence(
    project_id: Optional[int] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    current_user: User = Depends(require_roles("Admin", "Project Manager", "Site Engineer")),
    db: Session = Depends(get_db),
):
    stmt = select(Evidence).order_by(desc(Evidence.created_at), desc(Evidence.id))
    if project_id is not None:
        stmt = stmt.where(Evidence.project_id == project_id)
    if status_filter:
        stmt = stmt.where(Evidence.status == status_filter)
    items = db.scalars(stmt).all()
    return [_serialize_evidence(db, ev) for ev in items]


@router.put("/{evidence_id}/verify", response_model=EvidenceOut)
def verify_evidence(
    evidence_id: int,
    payload: EvidenceVerifyRequest,
    current_user: User = Depends(require_roles("Admin", "Project Manager")),
    db: Session = Depends(get_db),
):
    ev = db.get(Evidence, evidence_id)
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Evidence record not found.")

    ev.status = payload.status
    ev.verified_by = current_user.id
    ev.verification_comment = payload.verification_comment
    ev.verified_at = datetime.now(timezone.utc).replace(tzinfo=None)

    if ev.uploaded_by:
        project = db.get(Project, ev.project_id)
        dispatch_notification(
            db,
            project_id=ev.project_id,
            recipient_user_id=ev.uploaded_by,
            channel="In-App",
            event_type="EVIDENCE_VERIFIED",
            title=f"Evidence {payload.status}: {project.project_code if project else ev.project_id}",
            message=(
                f"Your site evidence '{ev.file_name}' was marked {payload.status} by {current_user.full_name}. "
                f"Comment: {payload.verification_comment or 'None'}"
            ),
        )

    record_audit_log(
        db,
        user_id=current_user.id,
        action="EVIDENCE_VERIFIED",
        entity_type="evidence",
        entity_id=ev.id,
        details=f"status={ev.status}",
    )
    db.commit()
    db.refresh(ev)
    return _serialize_evidence(db, ev)
