
import os
import joblib
import pandas as pd

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

risk_model = joblib.load(os.path.join(BASE_DIR, "risk_model.pkl"))
delay_model = joblib.load(os.path.join(BASE_DIR, "delay_model.pkl"))

app = FastAPI(title="InfraTrack ML Prediction Service")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class PredictionInput(BaseModel):
    project_id: str = ""
    project_code: str = ""
    sector: str = "Other"

    planned_progress_pct: float = 0
    actual_progress_pct: float = 0
    schedule_deviation_days: float = 0

    total_activities: int = 0
    delayed_activities: int = 0
    blocked_activities: int = 0

    milestones_completed: int = 0
    milestones_total: int = 0

    budget_utilization_pct: float = 0
    days_remaining: float = 0
    total_duration_days: float = 1

    recent_progress_velocity_pct: float = 0
    weather_issue_count_30d: int = 0
    pending_evidence_count: int = 0


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "InfraTrack ML Service"
    }


@app.post("/predict/delay-risk")
def predict_delay(data: PredictionInput):
    try:
        duration = max(float(data.total_duration_days), 1)
        elapsed = max(duration - float(data.days_remaining), 0)
        elapsed_ratio = min(elapsed / duration, 1)

        project_type = str(data.sector).strip().lower()

        project_types = {
            "road": "Road",
            "roads": "Road",
            "building": "Building",
            "buildings": "Building",
            "school": "Building",
            "bridge": "Bridge",
            "water": "Water",
            "water supply": "Water",
            "electricity": "Other",
            "other": "Other"
        }

        project_type = project_types.get(project_type, "Other")

        features = pd.DataFrame([{
            "project_type": project_type,
            "elapsed_ratio": elapsed_ratio,
            "planned_progress": data.planned_progress_pct,
            "actual_progress": data.actual_progress_pct,
            "schedule_variance": (
                data.actual_progress_pct - data.planned_progress_pct
            ),
            "budget_utilization_pct": data.budget_utilization_pct,
            "delayed_activities_count": data.delayed_activities,
            "weather_impact_score": min(
                max(data.weather_issue_count_30d, 0) * 2, 10
            )
        }])

        risk = str(risk_model.predict(features)[0])
        predicted_days = max(
            0, float(delay_model.predict(features)[0])
        )

        probabilities = risk_model.predict_proba(features)[0]
        classes = list(risk_model.classes_)

        delay_probability = float(
            probabilities[classes.index("High")]
            + probabilities[classes.index("Medium")]
        )

        confidence = float(max(probabilities))

        recommendations = {
            "High": [
                "Review delayed activities immediately.",
                "Prepare a recovery schedule.",
                "Check resource availability."
            ],
            "Medium": [
                "Monitor project progress regularly.",
                "Review upcoming milestones.",
                "Address pending activities."
            ],
            "Low": [
                "Continue the current project schedule.",
                "Maintain regular progress monitoring."
            ]
        }

        # Generate meaningful contributing factors.
        # Impact is an indicative 0-to-1 signal, not a
        # model-calculated feature importance value.
        contributing_factors = []

        progress_gap = max(
            0,
            data.planned_progress_pct - data.actual_progress_pct
        )

        if progress_gap > 0:
            contributing_factors.append({
                "factor": "Progress Gap",
                "impact": round(min(progress_gap / 100, 1), 2),
                "detail": (
                    f"Actual progress is {data.actual_progress_pct}% "
                    f"against planned progress of "
                    f"{data.planned_progress_pct}%, "
                    f"a gap of {round(progress_gap, 2)} percentage points."
                )
            })

        if data.delayed_activities > 0:
            contributing_factors.append({
                "factor": "Delayed Activities",
                "impact": round(
                    min(
                        data.delayed_activities /
                        max(data.total_activities, 1),
                        1
                    ),
                    2
                ),
                "detail": (
                    f"{data.delayed_activities} out of "
                    f"{data.total_activities} activities "
                    f"are currently delayed."
                )
            })

        if data.blocked_activities > 0:
            contributing_factors.append({
                "factor": "Blocked Activities",
                "impact": round(
                    min(
                        data.blocked_activities /
                        max(data.total_activities, 1),
                        1
                    ),
                    2
                ),
                "detail": (
                    f"{data.blocked_activities} activities "
                    "are currently blocked and may need "
                    "dependency or resource resolution."
                )
            })

        if data.budget_utilization_pct > 90:
            contributing_factors.append({
                "factor": "High Budget Utilization",
                "impact": round(
                    min(
                        (data.budget_utilization_pct - 90) / 10,
                        1
                    ),
                    2
                ),
                "detail": (
                    f"{data.budget_utilization_pct}% of the "
                    "planned project budget has been used."
                )
            })

        if data.weather_issue_count_30d > 0:
            contributing_factors.append({
                "factor": "Weather-Related Issues",
                "impact": round(
                    min(data.weather_issue_count_30d / 5, 1),
                    2
                ),
                "detail": (
                    f"{data.weather_issue_count_30d} weather or "
                    "site-condition issues were reported in "
                    "the last 30 days."
                )
            })

        if data.pending_evidence_count > 0:
            contributing_factors.append({
                "factor": "Pending Evidence Verification",
                "impact": 0,
                "detail": (
                    f"{data.pending_evidence_count} evidence "
                    "submission(s) are awaiting verification."
                )
            })

        return {
            "delay_risk_score": round(delay_probability * 100, 2),
            "delay_probability": round(delay_probability, 4),
            "predicted_delay_days": round(predicted_days, 2),
            "risk_level": risk,
            "confidence_score": round(confidence, 4),
            "model_version": "InfraTrack-RF-1.0",
            "contributing_factors": contributing_factors,
            "recommendations": recommendations[risk]
        }

    except Exception as error:
        raise HTTPException(status_code=500, detail=str(error))


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port)

