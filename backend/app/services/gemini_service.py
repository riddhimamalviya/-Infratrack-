"""
Google Gemini LLM Integration Service for InfraTrack.
Generates grounded delay-risk explanations, manager recommendations,
and weekly/monthly reports strictly from real database & ML records.
"""

from __future__ import annotations

import json
import logging
from datetime import date
from typing import Any, Optional

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models.entities import Activity, MLPrediction, Milestone, Project
from .progress_service import compute_project_metrics, compute_time_planned_progress

logger = logging.getLogger(__name__)


def build_grounded_project_context(db: Session, project: Project) -> dict[str, Any]:
    metrics = compute_project_metrics(db, project)
    activities = db.scalars(
        select(Activity).where(Activity.project_id == project.id).order_by(Activity.planned_start_date.asc())
    ).all()
    milestones = db.scalars(
        select(Milestone).where(Milestone.project_id == project.id).order_by(Milestone.target_date.asc())
    ).all()
    latest_pred = db.scalar(
        select(MLPrediction)
        .where(MLPrediction.project_id == project.id)
        .order_by(desc(MLPrediction.created_at), desc(MLPrediction.id))
        .limit(1)
    )

    return {
        "as_of_date": date.today().isoformat(),
        "project": {
            "project_code": project.project_code,
            "name": project.name,
            "project_type": project.project_type,
            "location": f"{project.location}, {project.district}, {project.state}",
            "contractor_name": project.contractor_name,
            "status": project.status,
            "start_date": project.start_date.isoformat(),
            "expected_completion_date": project.expected_completion_date.isoformat(),
            "actual_completion_date": project.actual_completion_date.isoformat()
            if project.actual_completion_date
            else None,
            "budget_inr": float(project.budget),
            "budget_utilized_inr": float(project.budget_utilized),
            "resource_availability_score_out_of_10": project.resource_availability_score,
            "weather_impact_score_out_of_10": project.weather_impact_score,
        },
        "progress_metrics": {
            "overall_actual_progress_pct": metrics["overall_progress"],
            "planned_progress_pct": metrics["planned_progress"],
            "schedule_variance_pct": metrics["schedule_variance"],
            "budget_utilization_pct": metrics["budget_utilization_pct"],
            "total_activities": metrics["total_activities"],
            "completed_activities": metrics["completed_activities"],
            "delayed_activities": metrics["delayed_activities"],
            "total_milestones": metrics["total_milestones"],
            "completed_milestones": metrics["completed_milestones"],
            "remaining_duration_days": metrics["remaining_duration_days"],
        },
        "activities": [
            {
                "activity_code": a.activity_code,
                "name": a.name,
                "status": a.status,
                "planned_progress_pct": compute_time_planned_progress(a.planned_start_date, a.planned_end_date),
                "actual_progress_pct": float(a.actual_progress),
                "planned_end_date": a.planned_end_date.isoformat(),
                "resource_info": a.resource_info,
            }
            for a in activities
        ],
        "milestones": [
            {
                "title": m.title,
                "target_date": m.target_date.isoformat(),
                "status": m.status,
                "completion_pct": float(m.completion_percentage),
            }
            for m in milestones
        ],
        "latest_ml_prediction": (
            {
                "delay_risk": latest_pred.delay_risk,
                "predicted_delay_days": latest_pred.predicted_delay_days,
                "estimated_completion_date": latest_pred.estimated_completion_date.isoformat(),
                "confidence_score": float(latest_pred.confidence_score),
                "uncertainty_plus_minus_days": latest_pred.prediction_uncertainty_days,
                "model_name": latest_pred.model_name,
                "contributing_factors": latest_pred.contributing_factors_json,
            }
            if latest_pred
            else None
        ),
    }


def _build_deterministic_report(
    context: dict[str, Any], report_type: str, custom_focus: Optional[str] = None
) -> str:
    p = context["project"]
    m = context["progress_metrics"]
    ml = context["latest_ml_prediction"]
    delayed_acts = [a for a in context["activities"] if a["status"] == "Delayed"]

    risk_line = (
        f"**{ml['delay_risk']}** (predicted delay: **{ml['predicted_delay_days']} days** "
        f"±{ml['uncertainty_plus_minus_days']} days; estimated completion: **{ml['estimated_completion_date']}**, "
        f"model confidence: {ml['confidence_score'] * 100:.1f}%)"
        if ml
        else "ML delay prediction has not been run yet for this project."
    )

    factors_md = ""
    if ml and ml.get("contributing_factors"):
        factors_md = "\n".join(
            f"- **{f['factor']}** ({f['observed_value']} — {f['impact']}): {f['explanation']}"
            for f in ml["contributing_factors"]
        )
    else:
        factors_md = "- Run the ML Delay Prediction module to compute ranked contributing risk factors."

    delayed_md = (
        "\n".join(
            f"- `{a['activity_code']}` **{a['name']}**: Actual {a['actual_progress_pct']:.1f}% vs Planned {a['planned_progress_pct']:.1f}% (Due {a['planned_end_date']})"
            for a in delayed_acts
        )
        if delayed_acts
        else "- No activities are currently flagged as Delayed."
    )

    header_map = {
        "risk_explanation": "AI Delay Risk Explanation",
        "weekly": "Weekly Project Status Report",
        "monthly": "Monthly Executive Progress Report",
        "executive_summary": "Executive Infrastructure Summary",
    }
    heading = header_map.get(report_type, "Project Report")

    recs = []
    if m["schedule_variance_pct"] < -10:
        recs.append("Prioritize recovery scheduling and double-shift resourcing on lagging critical-path activities.")
    if p["resource_availability_score_out_of_10"] <= 5:
        recs.append("Address site resource bottlenecks (equipment/crew deployment) with the contractor immediately.")
    if p["weather_impact_score_out_of_10"] >= 6:
        recs.append("Activate weather-mitigation SOPs (dewatering, covered precast yards, and indoor/MEP sequencing).")
    if m["budget_utilization_pct"] - m["overall_actual_progress_pct"] > 12:
        recs.append("Audit cost burn rate against physical bill-of-quantities progress before releasing the next milestone tranche.")
    if not recs:
        recs.append("Maintain current execution cadence and continue periodic photographic evidence verification.")

    recs_md = "\n".join(f"- {r}" for r in recs)
    focus_note = f"\n> **Requested Focus:** {custom_focus}\n" if custom_focus else ""

    return f"""## {heading}: {p['project_code']} — {p['name']}
*Generated from live database records as of {context['as_of_date']} (Deterministic Structured Analysis — configure `GEMINI_API_KEY` in backend `.env` to enable live Gemini narrative synthesis).*
{focus_note}
### 1. Executive Summary
Project **{p['project_code']}** ({p['project_type']}, {p['location']}) is currently **{p['status']}**. Overall actual progress stands at **{m['overall_actual_progress_pct']:.1f}%** against planned progress of **{m['planned_progress_pct']:.1f}%**, yielding a schedule variance of **{m['schedule_variance_pct']:+.1f}%**. Budget utilization is **{m['budget_utilization_pct']:.1f}%** with **{m['remaining_duration_days']} days** remaining until the scheduled completion date ({p['expected_completion_date']}).

### 2. ML Delay Risk Assessment
- **Prediction:** {risk_line}

### 3. Primary Factors Driving Delay Risk
{factors_md}

### 4. Delayed Activities Snapshot
{delayed_md}

### 5. Actionable Recommendations for Project Manager
{recs_md}
"""


def generate_project_report(
    db: Session,
    project: Project,
    report_type: str = "risk_explanation",
    custom_focus: Optional[str] = None,
) -> tuple[str, str, str, str, dict[str, Any]]:
    """
    Returns (title, content_markdown, generation_mode, model_used, context_snapshot).
    """
    settings = get_settings()
    context = build_grounded_project_context(db, project)

    title_map = {
        "risk_explanation": f"Delay Risk Explanation — {project.project_code}",
        "weekly": f"Weekly Progress Report — {project.project_code} ({date.today().isoformat()})",
        "monthly": f"Monthly Progress Report — {project.project_code} ({date.today().strftime('%Y-%m')})",
        "executive_summary": f"Executive Summary — {project.project_code}",
    }
    title = title_map.get(report_type, f"Project Report — {project.project_code}")

    if not settings.GEMINI_API_KEY:
        content = _build_deterministic_report(context, report_type, custom_focus)
        return (title, content, "deterministic_fallback", "rule-grounded-v1", context)

    prompt = f"""You are a senior infrastructure program analyst for InfraTrack.
Generate a clear, accurate, professional **{report_type.replace('_', ' ').title()}** in Markdown for the project described in the JSON below.

STRICT GROUNDING RULES:
1. Use ONLY facts, numbers, dates, statuses, and ML outputs explicitly present in the JSON context.
2. NEVER invent contractor incidents, costs, percentages, or dates not in the JSON.
3. Explain the ML delay prediction clearly in plain language for engineers and decision-makers.
4. Include:
   - Concise executive summary with actual vs planned progress and schedule variance
   - Clear explanation of why the project has its predicted delay risk (referencing the actual ML contributing factors)
   - Summary of delayed activities and milestone health
   - Concrete, practical recommendations for the Project Manager grounded in the observed bottlenecks
{f'5. Address this user focus if relevant to the data: {custom_focus}' if custom_focus else ''}

PROJECT & ML JSON CONTEXT:
```json
{json.dumps(context, indent=2)}
```"""

    try:
        from google import genai  # type: ignore

        client = genai.Client(api_key=settings.GEMINI_API_KEY)
        response = client.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=prompt,
        )
        text = (response.text or "").strip()
        if not text:
            raise ValueError("Gemini returned an empty response.")
        return (title, text, "gemini", settings.GEMINI_MODEL, context)
    except Exception as exc:
        logger.warning("Gemini API call failed, using grounded fallback: %s", exc)
        fallback = _build_deterministic_report(context, report_type, custom_focus)
        fallback += f"\n\n> *Note: Gemini API unavailable ({exc}); generated grounded deterministic report instead.*"
        return (title, fallback, "deterministic_fallback", "rule-grounded-v1", context)
