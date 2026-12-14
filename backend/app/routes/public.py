"""
Public Transparency Dashboard API routes (strictly read-only & sanitized).
Excludes all private user credentials, contractor financials, internal evidence
comments, and management records.
"""

from __future__ import annotations

from collections import defaultdict
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..database.session import get_db
from ..models.entities import Milestone, ProgressUpdate, Project
from ..schemas.schemas import PublicMilestoneOut, PublicProjectOut
from ..services.progress_service import compute_project_metrics

router = APIRouter(prefix="/api/public", tags=["Public Transparency Portal"])


def _serialize_public_project(db: Session, project: Project) -> PublicProjectOut:
    metrics = compute_project_metrics(db, project)
    milestones = db.scalars(
        select(Milestone)
        .where(Milestone.project_id == project.id)
        .order_by(Milestone.target_date.asc())
    ).all()

    updates = db.scalars(
        select(ProgressUpdate)
        .where(ProgressUpdate.project_id == project.id)
        .order_by(ProgressUpdate.update_date.asc())
    ).all()

    monthly: dict[str, dict[str, list[float]]] = defaultdict(lambda: {"planned": [], "actual": []})
    for u in updates:
        ym = u.update_date.strftime("%Y-%m")
        monthly[ym]["planned"].append(float(u.planned_progress_snapshot))
        monthly[ym]["actual"].append(float(u.new_progress))

    trend = [
        {
            "month": ym,
            "planned_progress": round(sum(v["planned"]) / len(v["planned"]), 2),
            "actual_progress": round(sum(v["actual"]) / len(v["actual"]), 2),
        }
        for ym, v in sorted(monthly.items())
    ]

    return PublicProjectOut(
        id=project.id,
        project_code=project.project_code,
        name=project.name,
        project_type=project.project_type,
        location=project.location,
        state=project.state,
        district=project.district,
        start_date=project.start_date,
        expected_completion_date=project.expected_completion_date,
        actual_completion_date=project.actual_completion_date,
        description=project.description,
        status=project.status,
        overall_progress=metrics["overall_progress"],
        planned_progress=metrics["planned_progress"],
        schedule_variance=metrics["schedule_variance"],
        remaining_duration_days=metrics["remaining_duration_days"],
        milestones=[
            PublicMilestoneOut(
                title=m.title,
                target_date=m.target_date,
                status=m.status,
                completion_percentage=float(m.completion_percentage),
            )
            for m in milestones
        ],
        progress_trend=trend,
    )


@router.get("/projects", response_model=list[PublicProjectOut])
def list_public_projects(
    search: Optional[str] = Query(None),
    location: Optional[str] = Query(None),
    project_type: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Project)
        .where(Project.is_public.is_(True))
        .order_by(Project.id.desc())
    )
    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Project.name.ilike(pattern),
                Project.project_code.ilike(pattern),
                Project.location.ilike(pattern),
                Project.state.ilike(pattern),
                Project.district.ilike(pattern),
            )
        )
    if location:
        loc_pat = f"%{location.strip()}%"
        stmt = stmt.where(
            or_(
                Project.location.ilike(loc_pat),
                Project.state.ilike(loc_pat),
                Project.district.ilike(loc_pat),
            )
        )
    if project_type:
        stmt = stmt.where(Project.project_type == project_type)

    projects = db.scalars(stmt).all()
    return [_serialize_public_project(db, p) for p in projects]


@router.get("/projects/{project_id}", response_model=PublicProjectOut)
def get_public_project(project_id: int, db: Session = Depends(get_db)):
    project = db.get(Project, project_id)
    if not project or not project.is_public:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Public project not found.")
    return _serialize_public_project(db, project)
