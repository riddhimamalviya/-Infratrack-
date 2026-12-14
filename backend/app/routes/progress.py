"""Progress Tracking & Dashboard Analytics API routes (100% real DB queries)."""

from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from ..auth.security import get_current_user, record_audit_log, require_roles
from ..database.session import get_db
from ..models.entities import (
    Activity,
    Evidence,
    MLPrediction,
    Milestone,
    ProgressUpdate,
    Project,
    User,
)
from ..schemas.schemas import ProgressCreate, ProgressUpdateOut
from ..services.notification_service import notify_project_stakeholders
from ..services.progress_service import (
    compute_project_metrics,
    compute_time_planned_progress,
    is_activity_delayed,
)

router = APIRouter(prefix="/api", tags=["Progress Tracking & Dashboard"])


@router.post("/progress", response_model=ProgressUpdateOut, status_code=status.HTTP_201_CREATED)
def submit_progress_update(
    payload: ProgressCreate,
    current_user: User = Depends(require_roles("Admin", "Project Manager", "Site Engineer")),
    db: Session = Depends(get_db),
):
    project = db.get(Project, payload.project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    activity = db.get(Activity, payload.activity_id)
    if not activity or activity.project_id != project.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Activity not found for the specified project.",
        )

    update_day = payload.update_date or date.today()
    prev_progress = float(activity.actual_progress)
    planned_snapshot = compute_time_planned_progress(
        activity.planned_start_date, activity.planned_end_date, update_day
    )

    progress_record = ProgressUpdate(
        project_id=project.id,
        activity_id=activity.id,
        updated_by=current_user.id,
        previous_progress=Decimal(str(prev_progress)),
        new_progress=Decimal(str(payload.new_progress)),
        planned_progress_snapshot=Decimal(str(planned_snapshot)),
        remarks=payload.remarks,
        resource_availability_score=payload.resource_availability_score,
        weather_impact_score=payload.weather_impact_score,
        budget_spent_delta=Decimal(str(payload.budget_spent_delta)),
        update_date=update_day,
    )
    db.add(progress_record)

    # Update activity state
    activity.actual_progress = Decimal(str(payload.new_progress))
    activity.planned_progress = Decimal(str(planned_snapshot))
    if activity.actual_start_date is None and payload.new_progress > 0:
        activity.actual_start_date = update_day

    if payload.new_progress >= 100.0:
        activity.status = "Completed"
        activity.actual_end_date = update_day
    elif payload.mark_delayed or (planned_snapshot - payload.new_progress >= 15.0):
        activity.status = "Delayed"
    elif payload.new_progress > 0:
        activity.status = "In Progress"

    # Update project running metrics
    if payload.budget_spent_delta > 0:
        project.budget_utilized = Decimal(str(float(project.budget_utilized) + payload.budget_spent_delta))
    if payload.resource_availability_score is not None:
        project.resource_availability_score = payload.resource_availability_score
    if payload.weather_impact_score is not None:
        project.weather_impact_score = payload.weather_impact_score

    # Recompute project status automatically if active
    db.flush()
    metrics = compute_project_metrics(db, project)
    if metrics["overall_progress"] >= 100.0 and metrics["total_activities"] > 0:
        project.status = "Completed"
        if project.actual_completion_date is None:
            project.actual_completion_date = update_day
    elif metrics["delayed_activities"] > 0 or metrics["schedule_variance"] <= -15.0:
        project.status = "Delayed"
    elif metrics["overall_progress"] > 0 and project.status == "Planned":
        project.status = "In Progress"

    # Trigger alerts for significant progress updates or delayed transitions
    delta_progress = payload.new_progress - prev_progress
    if activity.status == "Delayed":
        notify_project_stakeholders(
            db,
            project_id=project.id,
            event_type="ACTIVITY_DELAYED",
            title=f"Delay Alert: {project.project_code} - {activity.name}",
            message=(
                f"Progress updated to {payload.new_progress:.1f}% vs planned {planned_snapshot:.1f}%. "
                f"Activity marked Delayed by {current_user.full_name}."
            ),
            channel="SMS",
        )
    elif abs(delta_progress) >= 15.0 or payload.new_progress >= 100.0:
        notify_project_stakeholders(
            db,
            project_id=project.id,
            event_type="PROGRESS_MILESTONE_UPDATE",
            title=f"Progress Update: {project.project_code}",
            message=(
                f"{current_user.full_name} updated '{activity.name}' from {prev_progress:.1f}% "
                f"to {payload.new_progress:.1f}% (Project overall: {metrics['overall_progress']:.1f}%)."
            ),
            channel="SMS",
        )

    record_audit_log(
        db,
        user_id=current_user.id,
        action="PROGRESS_UPDATED",
        entity_type="activity",
        entity_id=activity.activity_code,
        details=f"{prev_progress:.1f}% -> {payload.new_progress:.1f}%",
    )
    db.commit()
    db.refresh(progress_record)

    return ProgressUpdateOut(
        id=progress_record.id,
        project_id=progress_record.project_id,
        activity_id=progress_record.activity_id,
        activity_name=activity.name,
        updated_by=progress_record.updated_by,
        updated_by_name=current_user.full_name,
        previous_progress=float(progress_record.previous_progress),
        new_progress=float(progress_record.new_progress),
        planned_progress_snapshot=float(progress_record.planned_progress_snapshot),
        remarks=progress_record.remarks,
        resource_availability_score=progress_record.resource_availability_score,
        weather_impact_score=progress_record.weather_impact_score,
        budget_spent_delta=float(progress_record.budget_spent_delta),
        update_date=progress_record.update_date,
        created_at=progress_record.created_at,
    )


@router.get("/progress/{project_id}")
def get_project_progress(
    project_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    metrics = compute_project_metrics(db, project)
    activities = db.scalars(
        select(Activity).where(Activity.project_id == project.id).order_by(Activity.planned_start_date.asc())
    ).all()
    milestones = db.scalars(
        select(Milestone).where(Milestone.project_id == project.id).order_by(Milestone.target_date.asc())
    ).all()
    history_rows = db.execute(
        select(ProgressUpdate, Activity, User)
        .join(Activity, ProgressUpdate.activity_id == Activity.id)
        .outerjoin(User, ProgressUpdate.updated_by == User.id)
        .where(ProgressUpdate.project_id == project.id)
        .order_by(desc(ProgressUpdate.update_date), desc(ProgressUpdate.id))
    ).all()

    activity_breakdown = []
    for a in activities:
        planned = compute_time_planned_progress(a.planned_start_date, a.planned_end_date)
        actual = float(a.actual_progress)
        activity_breakdown.append(
            {
                "id": a.id,
                "activity_code": a.activity_code,
                "name": a.name,
                "planned_progress": planned,
                "actual_progress": actual,
                "variance": round(actual - planned, 2),
                "status": a.status,
                "is_delayed": is_activity_delayed(a),
                "planned_start_date": a.planned_start_date.isoformat(),
                "planned_end_date": a.planned_end_date.isoformat(),
            }
        )

    history = [
        {
            "id": upd.id,
            "activity_id": upd.activity_id,
            "activity_name": act.name,
            "updated_by_name": usr.full_name if usr else "System",
            "previous_progress": float(upd.previous_progress),
            "new_progress": float(upd.new_progress),
            "planned_progress_snapshot": float(upd.planned_progress_snapshot),
            "remarks": upd.remarks,
            "budget_spent_delta": float(upd.budget_spent_delta),
            "update_date": upd.update_date.isoformat(),
            "created_at": upd.created_at.isoformat(),
        }
        for upd, act, usr in history_rows
    ]

    return {
        "project": {
            "id": project.id,
            "project_code": project.project_code,
            "name": project.name,
            "status": project.status,
            "start_date": project.start_date.isoformat(),
            "expected_completion_date": project.expected_completion_date.isoformat(),
        },
        "metrics": metrics,
        "activity_breakdown": activity_breakdown,
        "milestones": [
            {
                "id": m.id,
                "title": m.title,
                "target_date": m.target_date.isoformat(),
                "status": m.status,
                "completion_percentage": float(m.completion_percentage),
            }
            for m in milestones
        ],
        "history": history,
    }


@router.get("/dashboard/summary")
def get_dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Project).order_by(Project.id.asc())
    if current_user.role == "Public Viewer":
        stmt = stmt.where(Project.is_public.is_(True))
    projects = db.scalars(stmt).all()

    total_projects = len(projects)
    active_projects = sum(1 for p in projects if p.status in ("Planned", "In Progress", "Delayed"))
    completed_projects = sum(1 for p in projects if p.status == "Completed")

    project_progress_chart = []
    status_counts: dict[str, int] = defaultdict(int)
    delay_analysis = []
    high_risk_alerts = []
    delayed_projects = 0
    high_risk_projects = 0
    progress_sum = 0.0

    for p in projects:
        status_counts[p.status] += 1
        m = compute_project_metrics(db, p)
        progress_sum += m["overall_progress"]

        if p.status == "Delayed" or m["delayed_activities"] > 0 or m["schedule_variance"] <= -15.0:
            delayed_projects += 1

        if m["latest_delay_risk"] == "High":
            high_risk_projects += 1
            high_risk_alerts.append(
                {
                    "project_id": p.id,
                    "project_code": p.project_code,
                    "project_name": p.name,
                    "delay_risk": m["latest_delay_risk"],
                    "predicted_delay_days": m["latest_predicted_delay_days"],
                    "estimated_completion_date": (
                        m["latest_estimated_completion_date"].isoformat()
                        if m["latest_estimated_completion_date"]
                        else None
                    ),
                    "schedule_variance": m["schedule_variance"],
                }
            )

        project_progress_chart.append(
            {
                "project_code": p.project_code,
                "name": p.name[:24] + ("..." if len(p.name) > 24 else ""),
                "planned_progress": m["planned_progress"],
                "actual_progress": m["overall_progress"],
                "schedule_variance": m["schedule_variance"],
            }
        )

        delay_analysis.append(
            {
                "project_code": p.project_code,
                "name": p.name[:22] + ("..." if len(p.name) > 22 else ""),
                "delayed_activities": m["delayed_activities"],
                "predicted_delay_days": m["latest_predicted_delay_days"] or 0,
                "risk": m["latest_delay_risk"] or "Not Run",
            }
        )

    avg_progress = round(progress_sum / total_projects, 2) if total_projects > 0 else 0.0

    status_distribution = [{"status": k, "count": v} for k, v in status_counts.items()]

    # Monthly progress trends derived directly from progress_updates table
    all_updates = db.scalars(
        select(ProgressUpdate).order_by(ProgressUpdate.update_date.asc())
    ).all()
    monthly_buckets: dict[str, dict[str, list[float]]] = defaultdict(
        lambda: {"planned": [], "actual": []}
    )
    for upd in all_updates:
        ym = upd.update_date.strftime("%Y-%m")
        monthly_buckets[ym]["planned"].append(float(upd.planned_progress_snapshot))
        monthly_buckets[ym]["actual"].append(float(upd.new_progress))

    monthly_trends = [
        {
            "month": ym,
            "avg_planned": round(sum(vals["planned"]) / len(vals["planned"]), 2),
            "avg_actual": round(sum(vals["actual"]) / len(vals["actual"]), 2),
            "updates_count": len(vals["actual"]),
        }
        for ym, vals in sorted(monthly_buckets.items())
    ]

    # Recent progress updates
    recent_updates_rows = db.execute(
        select(ProgressUpdate, Project, Activity, User)
        .join(Project, ProgressUpdate.project_id == Project.id)
        .join(Activity, ProgressUpdate.activity_id == Activity.id)
        .outerjoin(User, ProgressUpdate.updated_by == User.id)
        .order_by(desc(ProgressUpdate.created_at), desc(ProgressUpdate.id))
        .limit(6)
    ).all()
    recent_updates = [
        {
            "id": upd.id,
            "project_code": proj.project_code,
            "project_name": proj.name,
            "activity_name": act.name,
            "updated_by": usr.full_name if usr else "System",
            "new_progress": float(upd.new_progress),
            "update_date": upd.update_date.isoformat(),
            "remarks": upd.remarks,
        }
        for upd, proj, act, usr in recent_updates_rows
    ]

    # Recent evidence submissions
    recent_evidence_rows = db.execute(
        select(Evidence, Project, User)
        .join(Project, Evidence.project_id == Project.id)
        .outerjoin(User, Evidence.uploaded_by == User.id)
        .order_by(desc(Evidence.created_at), desc(Evidence.id))
        .limit(5)
    ).all()
    recent_evidence = [
        {
            "id": ev.id,
            "project_code": proj.project_code,
            "project_name": proj.name,
            "uploaded_by": usr.full_name if usr else "Field Engineer",
            "status": ev.status,
            "description": ev.description,
            "created_at": ev.created_at.isoformat(),
        }
        for ev, proj, usr in recent_evidence_rows
    ]

    # Upcoming milestones (next 90 days or pending)
    today = date.today()
    upcoming_ms_rows = db.execute(
        select(Milestone, Project)
        .join(Project, Milestone.project_id == Project.id)
        .where(Milestone.status != "Completed")
        .order_by(Milestone.target_date.asc())
        .limit(6)
    ).all()
    upcoming_milestones = [
        {
            "id": ms.id,
            "project_code": proj.project_code,
            "project_name": proj.name,
            "title": ms.title,
            "target_date": ms.target_date.isoformat(),
            "status": ms.status,
            "completion_percentage": float(ms.completion_percentage),
            "days_remaining": (ms.target_date - today).days,
        }
        for ms, proj in upcoming_ms_rows
    ]

    return {
        "cards": {
            "total_projects": total_projects,
            "active_projects": active_projects,
            "completed_projects": completed_projects,
            "delayed_projects": delayed_projects,
            "high_risk_projects": high_risk_projects,
            "average_progress": avg_progress,
        },
        "charts": {
            "planned_vs_actual": project_progress_chart,
            "status_distribution": status_distribution,
            "delay_analysis": delay_analysis,
            "monthly_trends": monthly_trends,
        },
        "recent_updates": recent_updates,
        "recent_evidence": recent_evidence,
        "upcoming_milestones": upcoming_milestones,
        "high_risk_alerts": high_risk_alerts,
    }
