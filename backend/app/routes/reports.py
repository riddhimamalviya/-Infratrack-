"""Gemini LLM Project Reports API routes."""

from __future__ import annotations

from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from ..auth.security import get_current_user, record_audit_log, require_roles
from ..database.session import get_db
from ..models.entities import Project, ProjectReport, User
from ..schemas.schemas import ProjectReportOut, ReportGenerateRequest
from ..services.gemini_service import generate_project_report

router = APIRouter(prefix="/api/reports", tags=["Reports & Gemini AI"])


def _serialize_report(db: Session, rep: ProjectReport) -> ProjectReportOut:
    project = db.get(Project, rep.project_id)
    author = db.get(User, rep.generated_by) if rep.generated_by else None
    return ProjectReportOut(
        id=rep.id,
        project_id=rep.project_id,
        project_code=project.project_code if project else None,
        project_name=project.name if project else None,
        generated_by=rep.generated_by,
        generated_by_name=author.full_name if author else "System",
        report_type=rep.report_type,
        title=rep.title,
        content_markdown=rep.content_markdown,
        generation_mode=rep.generation_mode,
        model_used=rep.model_used,
        metrics_snapshot_json=rep.metrics_snapshot_json,
        created_at=rep.created_at,
    )


@router.get("", response_model=list[ProjectReportOut])
def list_all_reports(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reports = db.scalars(
        select(ProjectReport).order_by(desc(ProjectReport.created_at), desc(ProjectReport.id)).limit(40)
    ).all()
    return [_serialize_report(db, r) for r in reports]


@router.post("/generate/{project_id}", response_model=ProjectReportOut, status_code=status.HTTP_201_CREATED)
def create_project_report(
    project_id: int,
    payload: ReportGenerateRequest = Body(default=ReportGenerateRequest()),
    current_user: User = Depends(require_roles("Admin", "Project Manager", "Site Engineer")),
    db: Session = Depends(get_db),
):
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    title, content, gen_mode, model_used, snapshot = generate_project_report(
        db,
        project,
        report_type=payload.report_type,
        custom_focus=payload.custom_focus,
    )

    rep = ProjectReport(
        project_id=project.id,
        generated_by=current_user.id,
        report_type=payload.report_type,
        title=title,
        content_markdown=content,
        generation_mode=gen_mode,
        model_used=model_used,
        metrics_snapshot_json=snapshot,
    )
    db.add(rep)
    db.flush()
    record_audit_log(
        db,
        user_id=current_user.id,
        action="REPORT_GENERATED",
        entity_type="project_report",
        entity_id=rep.id,
        details=f"{project.project_code} type={payload.report_type} mode={gen_mode}",
    )
    db.commit()
    db.refresh(rep)
    return _serialize_report(db, rep)


@router.get("/{project_id}", response_model=list[ProjectReportOut])
def get_project_reports(
    project_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    reports = db.scalars(
        select(ProjectReport)
        .where(ProjectReport.project_id == project.id)
        .order_by(desc(ProjectReport.created_at), desc(ProjectReport.id))
    ).all()
    return [_serialize_report(db, r) for r in reports]
