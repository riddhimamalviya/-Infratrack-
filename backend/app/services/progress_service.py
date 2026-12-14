"""
Dynamic Progress Tracking & Feature Extraction Service.
Computes all project KPIs, schedule variances, and ML feature vectors directly
from real MySQL/SQLAlchemy database records.
"""

from __future__ import annotations

from datetime import date
from typing import Any, Optional

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from ..models.entities import (
    Activity,
    MLPrediction,
    Milestone,
    ProgressUpdate,
    Project,
    ProjectMember,
)


def compute_time_planned_progress(start_d: date, end_d: date, ref_date: Optional[date] = None) -> float:
    today = ref_date or date.today()
    if today <= start_d:
        return 0.0
    if today >= end_d:
        return 100.0
    total_days = max(1, (end_d - start_d).days)
    elapsed = (today - start_d).days
    return round(min(100.0, max(0.0, (elapsed / total_days) * 100.0)), 2)


def is_activity_delayed(activity: Activity, ref_date: Optional[date] = None) -> bool:
    today = ref_date or date.today()
    if activity.status == "Delayed":
        return True
    if activity.status == "Completed" or float(activity.actual_progress) >= 100.0:
        return False
    planned = compute_time_planned_progress(activity.planned_start_date, activity.planned_end_date, today)
    if today > activity.planned_end_date and float(activity.actual_progress) < 100.0:
        return True
    if planned - float(activity.actual_progress) >= 15.0:
        return True
    return False


def compute_project_metrics(db: Session, project: Project, ref_date: Optional[date] = None) -> dict[str, Any]:
    today = ref_date or date.today()

    activities = db.scalars(select(Activity).where(Activity.project_id == project.id)).all()
    milestones = db.scalars(select(Milestone).where(Milestone.project_id == project.id)).all()
    latest_pred = db.scalar(
        select(MLPrediction)
        .where(MLPrediction.project_id == project.id)
        .order_by(desc(MLPrediction.created_at), desc(MLPrediction.id))
        .limit(1)
    )

    total_activities = len(activities)
    if total_activities > 0:
        total_weight = sum(float(a.weight or 1.0) for a in activities)
        weighted_actual = sum(float(a.actual_progress or 0.0) * float(a.weight or 1.0) for a in activities)
        weighted_planned = sum(
            compute_time_planned_progress(a.planned_start_date, a.planned_end_date, today) * float(a.weight or 1.0)
            for a in activities
        )
        overall_progress = round(weighted_actual / total_weight, 2) if total_weight > 0 else 0.0
        planned_progress = round(weighted_planned / total_weight, 2) if total_weight > 0 else 0.0
        completed_activities = sum(
            1 for a in activities if a.status == "Completed" or float(a.actual_progress) >= 100.0
        )
        delayed_activities = sum(1 for a in activities if is_activity_delayed(a, today))
    else:
        overall_progress = 100.0 if project.status == "Completed" else 0.0
        planned_progress = compute_time_planned_progress(
            project.start_date, project.expected_completion_date, today
        )
        completed_activities = 0
        delayed_activities = 0

    if project.status == "Completed" and project.actual_completion_date is not None:
        overall_progress = 100.0

    schedule_variance = round(overall_progress - planned_progress, 2)

    budget = float(project.budget or 0.0)
    utilized = float(project.budget_utilized or 0.0)
    budget_utilization_pct = round((utilized / budget) * 100.0, 2) if budget > 0 else 0.0

    total_milestones = len(milestones)
    completed_milestones = sum(1 for m in milestones if m.status == "Completed")

    planned_duration_days = max(1, (project.expected_completion_date - project.start_date).days)
    if project.actual_completion_date:
        elapsed_days = max(0, (project.actual_completion_date - project.start_date).days)
        remaining_duration_days = 0
    else:
        elapsed_days = max(0, (today - project.start_date).days)
        remaining_duration_days = max(0, (project.expected_completion_date - today).days)

    return {
        "overall_progress": overall_progress,
        "planned_progress": planned_progress,
        "schedule_variance": schedule_variance,
        "budget_utilization_pct": budget_utilization_pct,
        "total_activities": total_activities,
        "completed_activities": completed_activities,
        "delayed_activities": delayed_activities,
        "total_milestones": total_milestones,
        "completed_milestones": completed_milestones,
        "remaining_duration_days": remaining_duration_days,
        "planned_duration_days": planned_duration_days,
        "elapsed_days": elapsed_days,
        "latest_delay_risk": latest_pred.delay_risk if latest_pred else None,
        "latest_predicted_delay_days": latest_pred.predicted_delay_days if latest_pred else None,
        "latest_estimated_completion_date": latest_pred.estimated_completion_date if latest_pred else None,
    }


def build_ml_feature_vector(
    db: Session,
    project: Project,
    overrides: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    """Build leak-free prediction-time feature dictionary from current DB state."""
    metrics = compute_project_metrics(db, project)
    planned_duration = metrics["planned_duration_days"]
    elapsed_days = min(planned_duration * 2, metrics["elapsed_days"])
    elapsed_ratio = round(min(1.5, max(0.05, elapsed_days / max(1, planned_duration))), 4)

    budget_crores = round(float(project.budget) / 10_000_000.0, 2)
    resource_score = int(project.resource_availability_score or 7)
    weather_score = int(project.weather_impact_score or 2)
    hist_delay = int(project.historical_contractor_delay_days or 0)

    if overrides:
        if overrides.get("resource_availability_score") is not None:
            resource_score = int(overrides["resource_availability_score"])
        if overrides.get("weather_impact_score") is not None:
            weather_score = int(overrides["weather_impact_score"])
        if overrides.get("historical_contractor_delay_days") is not None:
            hist_delay = int(overrides["historical_contractor_delay_days"])

    return {
        "project_type": project.project_type,
        "planned_duration_days": planned_duration,
        "elapsed_days": elapsed_days,
        "elapsed_ratio": elapsed_ratio,
        "planned_progress": metrics["planned_progress"],
        "actual_progress": metrics["overall_progress"],
        "schedule_variance": metrics["schedule_variance"],
        "budget_crores": max(0.1, budget_crores),
        "budget_utilization_pct": metrics["budget_utilization_pct"],
        "delayed_activities_count": metrics["delayed_activities"],
        "resource_availability_score": resource_score,
        "weather_impact_score": weather_score,
        "historical_contractor_delay_days": hist_delay,
    }


def get_project_progress_timeline(db: Session, project_id: int) -> list[dict[str, Any]]:
    updates = db.scalars(
        select(ProgressUpdate)
        .where(ProgressUpdate.project_id == project_id)
        .order_by(ProgressUpdate.update_date.asc(), ProgressUpdate.id.asc())
    ).all()

    timeline = []
    for upd in updates:
        timeline.append(
            {
                "id": upd.id,
                "update_date": upd.update_date.isoformat(),
                "activity_id": upd.activity_id,
                "previous_progress": float(upd.previous_progress),
                "new_progress": float(upd.new_progress),
                "planned_progress": float(upd.planned_progress_snapshot),
                "remarks": upd.remarks,
            }
        )
    return timeline


def user_assigned_to_project(db: Session, user_id: int, project_id: int) -> bool:
    member = db.scalar(
        select(ProjectMember.id).where(
            ProjectMember.project_id == project_id,
            ProjectMember.user_id == user_id,
        )
    )
    return member is not None
