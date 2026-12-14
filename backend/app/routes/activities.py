"""Activities and Milestones API routes."""

from __future__ import annotations

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth.security import get_current_user, record_audit_log, require_roles
from ..database.session import get_db
from ..models.entities import Activity, Milestone, Project, User
from ..schemas.schemas import (
    ActivityCreate,
    ActivityOut,
    ActivityUpdate,
    MilestoneCreate,
    MilestoneOut,
    MilestoneUpdate,
)
from ..services.notification_service import notify_project_stakeholders
from ..services.progress_service import compute_time_planned_progress

router = APIRouter(prefix="/api", tags=["Activities & Milestones"])


def _generate_activity_code(db: Session, project: Project) -> str:
    proj_num = project.project_code.split("-")[-1]
    existing = db.scalars(
        select(Activity.activity_code).where(Activity.project_id == project.id)
    ).all()
    seq = len(existing) + 1
    candidate = f"ACT-{proj_num}-{seq:02d}"
    while db.scalar(select(Activity.id).where(Activity.activity_code == candidate)) is not None:
        seq += 1
        candidate = f"ACT-{proj_num}-{seq:02d}"
    return candidate


def _serialize_activity(db: Session, act: Activity) -> ActivityOut:
    project = db.get(Project, act.project_id)
    engineer = db.get(User, act.assigned_engineer_id) if act.assigned_engineer_id else None
    computed_planned = compute_time_planned_progress(act.planned_start_date, act.planned_end_date)
    return ActivityOut(
        id=act.id,
        activity_code=act.activity_code,
        project_id=act.project_id,
        project_code=project.project_code if project else None,
        project_name=project.name if project else None,
        name=act.name,
        description=act.description,
        planned_start_date=act.planned_start_date,
        planned_end_date=act.planned_end_date,
        actual_start_date=act.actual_start_date,
        actual_end_date=act.actual_end_date,
        planned_progress=float(act.planned_progress),
        actual_progress=float(act.actual_progress),
        computed_planned_progress=computed_planned,
        weight=float(act.weight),
        assigned_engineer_id=act.assigned_engineer_id,
        assigned_engineer_name=engineer.full_name if engineer else None,
        status=act.status,
        resource_info=act.resource_info,
        created_at=act.created_at,
        updated_at=act.updated_at,
    )


def _serialize_milestone(db: Session, ms: Milestone) -> MilestoneOut:
    project = db.get(Project, ms.project_id)
    return MilestoneOut(
        id=ms.id,
        project_id=ms.project_id,
        project_code=project.project_code if project else None,
        project_name=project.name if project else None,
        title=ms.title,
        description=ms.description,
        target_date=ms.target_date,
        actual_completion_date=ms.actual_completion_date,
        completion_percentage=float(ms.completion_percentage),
        status=ms.status,
        created_at=ms.created_at,
    )


# ---- Activities ----

@router.get("/activities", response_model=list[ActivityOut])
def list_activities(
    project_id: Optional[int] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Activity).order_by(Activity.project_id.asc(), Activity.planned_start_date.asc())
    if project_id is not None:
        stmt = stmt.where(Activity.project_id == project_id)
    if status_filter:
        stmt = stmt.where(Activity.status == status_filter)
    activities = db.scalars(stmt).all()
    return [_serialize_activity(db, a) for a in activities]


@router.post("/activities", response_model=ActivityOut, status_code=status.HTTP_201_CREATED)
def create_activity(
    payload: ActivityCreate,
    current_user: User = Depends(require_roles("Admin", "Project Manager")),
    db: Session = Depends(get_db),
):
    project = db.get(Project, payload.project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    if payload.planned_end_date < payload.planned_start_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Planned end date cannot be earlier than planned start date.",
        )
    if payload.assigned_engineer_id and not db.get(User, payload.assigned_engineer_id):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Assigned engineer not found.")

    computed_planned = compute_time_planned_progress(payload.planned_start_date, payload.planned_end_date)
    activity = Activity(
        activity_code=_generate_activity_code(db, project),
        project_id=project.id,
        name=payload.name.strip(),
        description=payload.description,
        planned_start_date=payload.planned_start_date,
        planned_end_date=payload.planned_end_date,
        actual_start_date=payload.actual_start_date,
        actual_end_date=payload.actual_end_date,
        planned_progress=payload.planned_progress if payload.planned_progress > 0 else computed_planned,
        actual_progress=payload.actual_progress,
        weight=payload.weight,
        assigned_engineer_id=payload.assigned_engineer_id,
        status=payload.status,
        resource_info=payload.resource_info,
    )
    db.add(activity)
    db.flush()
    record_audit_log(
        db,
        user_id=current_user.id,
        action="ACTIVITY_CREATED",
        entity_type="activity",
        entity_id=activity.activity_code,
        details=f"Project {project.project_code}: {activity.name}",
    )
    db.commit()
    db.refresh(activity)
    return _serialize_activity(db, activity)


@router.put("/activities/{activity_id}", response_model=ActivityOut)
def update_activity(
    activity_id: int,
    payload: ActivityUpdate,
    current_user: User = Depends(require_roles("Admin", "Project Manager", "Site Engineer")),
    db: Session = Depends(get_db),
):
    activity = db.get(Activity, activity_id)
    if not activity:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Activity not found.")

    prev_status = activity.status
    data = payload.model_dump(exclude_unset=True)

    new_start = data.get("planned_start_date", activity.planned_start_date)
    new_end = data.get("planned_end_date", activity.planned_end_date)
    if new_end < new_start:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Planned end date cannot be earlier than planned start date.",
        )

    for k, v in data.items():
        setattr(activity, k, v)

    if float(activity.actual_progress) >= 100.0 and activity.status != "Completed":
        activity.status = "Completed"
        if activity.actual_end_date is None:
            activity.actual_end_date = date.today()

    if activity.status == "Delayed" and prev_status != "Delayed":
        project = db.get(Project, activity.project_id)
        notify_project_stakeholders(
            db,
            project_id=activity.project_id,
            event_type="ACTIVITY_DELAYED",
            title=f"Activity Delayed: {activity.activity_code}",
            message=(
                f"Activity '{activity.name}' in project {project.project_code if project else activity.project_id} "
                f"has been marked Delayed (Actual Progress: {float(activity.actual_progress):.1f}%)."
            ),
            channel="SMS",
        )

    record_audit_log(
        db,
        user_id=current_user.id,
        action="ACTIVITY_UPDATED",
        entity_type="activity",
        entity_id=activity.activity_code,
        details=f"Updated fields: {', '.join(data.keys())}",
    )
    db.commit()
    db.refresh(activity)
    return _serialize_activity(db, activity)


@router.delete("/activities/{activity_id}")
def delete_activity(
    activity_id: int,
    current_user: User = Depends(require_roles("Admin", "Project Manager")),
    db: Session = Depends(get_db),
):
    activity = db.get(Activity, activity_id)
    if not activity:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Activity not found.")
    code = activity.activity_code
    db.delete(activity)
    record_audit_log(
        db, user_id=current_user.id, action="ACTIVITY_DELETED", entity_type="activity", entity_id=code
    )
    db.commit()
    return {"message": f"Activity {code} deleted."}


# ---- Milestones ----

@router.get("/milestones", response_model=list[MilestoneOut])
def list_milestones(
    project_id: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Milestone).order_by(Milestone.target_date.asc())
    if project_id is not None:
        stmt = stmt.where(Milestone.project_id == project_id)
    milestones = db.scalars(stmt).all()
    return [_serialize_milestone(db, m) for m in milestones]


@router.post("/milestones", response_model=MilestoneOut, status_code=status.HTTP_201_CREATED)
def create_milestone(
    payload: MilestoneCreate,
    current_user: User = Depends(require_roles("Admin", "Project Manager")),
    db: Session = Depends(get_db),
):
    project = db.get(Project, payload.project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    ms = Milestone(
        project_id=project.id,
        title=payload.title.strip(),
        description=payload.description,
        target_date=payload.target_date,
        actual_completion_date=payload.actual_completion_date,
        completion_percentage=payload.completion_percentage,
        status=payload.status,
    )
    db.add(ms)
    db.flush()
    record_audit_log(
        db,
        user_id=current_user.id,
        action="MILESTONE_CREATED",
        entity_type="milestone",
        entity_id=ms.id,
        details=f"{project.project_code}: {ms.title}",
    )
    db.commit()
    db.refresh(ms)
    return _serialize_milestone(db, ms)


@router.put("/milestones/{milestone_id}", response_model=MilestoneOut)
def update_milestone(
    milestone_id: int,
    payload: MilestoneUpdate,
    current_user: User = Depends(require_roles("Admin", "Project Manager", "Site Engineer")),
    db: Session = Depends(get_db),
):
    ms = db.get(Milestone, milestone_id)
    if not ms:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Milestone not found.")

    prev_status = ms.status
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(ms, k, v)

    if ms.status == "Completed":
        ms.completion_percentage = 100.0
        if ms.actual_completion_date is None:
            ms.actual_completion_date = date.today()
        if prev_status != "Completed":
            project = db.get(Project, ms.project_id)
            notify_project_stakeholders(
                db,
                project_id=ms.project_id,
                event_type="MILESTONE_COMPLETED",
                title=f"Milestone Completed: {ms.title}",
                message=(
                    f"Milestone '{ms.title}' for project {project.project_code if project else ms.project_id} "
                    f"was completed on {ms.actual_completion_date.isoformat()}."
                ),
                channel="WhatsApp",
            )

    db.commit()
    db.refresh(ms)
    return _serialize_milestone(db, ms)


@router.delete("/milestones/{milestone_id}")
def delete_milestone(
    milestone_id: int,
    current_user: User = Depends(require_roles("Admin", "Project Manager")),
    db: Session = Depends(get_db),
):
    ms = db.get(Milestone, milestone_id)
    if not ms:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Milestone not found.")
    db.delete(ms)
    db.commit()
    return {"message": "Milestone deleted."}
