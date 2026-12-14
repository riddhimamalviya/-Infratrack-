"""Machine Learning Delay Prediction API routes."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from ..auth.security import get_current_user, record_audit_log, require_roles
from ..database.session import get_db
from ..ml.predictor import get_model_metadata, predict_project_delay
from ..models.entities import MLPrediction, Project, User
from ..schemas.schemas import MLPredictOverrides, MLPredictionOut
from ..services.notification_service import notify_project_stakeholders
from ..services.progress_service import build_ml_feature_vector

router = APIRouter(prefix="/api/ml", tags=["Machine Learning - Delay Prediction"])


def _serialize_prediction(db: Session, pred: MLPrediction) -> MLPredictionOut:
    project = db.get(Project, pred.project_id)
    return MLPredictionOut(
        id=pred.id,
        project_id=pred.project_id,
        project_code=project.project_code if project else None,
        project_name=project.name if project else None,
        delay_risk=pred.delay_risk,
        predicted_delay_days=pred.predicted_delay_days,
        estimated_completion_date=pred.estimated_completion_date,
        confidence_score=float(pred.confidence_score),
        prediction_uncertainty_days=pred.prediction_uncertainty_days,
        model_name=pred.model_name,
        input_features_json=pred.input_features_json,
        contributing_factors_json=pred.contributing_factors_json,
        created_at=pred.created_at,
    )


@router.get("/model-info")
def get_ml_model_info(current_user: User = Depends(get_current_user)):
    return get_model_metadata()


@router.post("/predict/{project_id}", response_model=MLPredictionOut, status_code=status.HTTP_201_CREATED)
def run_delay_prediction(
    project_id: int,
    overrides: Optional[MLPredictOverrides] = Body(default=None),
    current_user: User = Depends(require_roles("Admin", "Project Manager", "Site Engineer")),
    db: Session = Depends(get_db),
):
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    override_dict = overrides.model_dump(exclude_none=True) if overrides else None
    features = build_ml_feature_vector(db, project, overrides=override_dict)
    result = predict_project_delay(features, project.expected_completion_date)

    record = MLPrediction(
        project_id=project.id,
        requested_by=current_user.id,
        delay_risk=result["delay_risk"],
        predicted_delay_days=result["predicted_delay_days"],
        estimated_completion_date=result["estimated_completion_date"],
        confidence_score=result["confidence_score"],
        prediction_uncertainty_days=result["prediction_uncertainty_days"],
        model_name=result["model_name"],
        input_features_json=result["input_features"],
        contributing_factors_json=result["contributing_factors"],
    )
    db.add(record)

    if result["delay_risk"] == "High":
        notify_project_stakeholders(
            db,
            project_id=project.id,
            event_type="HIGH_DELAY_RISK",
            title=f"High Delay Risk Detected: {project.project_code}",
            message=(
                f"ML prediction flagged {project.project_code} ({project.name}) as HIGH delay risk. "
                f"Predicted delay: {result['predicted_delay_days']} days (±{result['prediction_uncertainty_days']}d). "
                f"Estimated completion: {result['estimated_completion_date'].isoformat()}."
            ),
            channel="WhatsApp",
        )

    record_audit_log(
        db,
        user_id=current_user.id,
        action="ML_PREDICTION_RUN",
        entity_type="project",
        entity_id=project.project_code,
        details=f"risk={result['delay_risk']}, delay_days={result['predicted_delay_days']}",
    )
    db.commit()
    db.refresh(record)
    return _serialize_prediction(db, record)


@router.get("/history/{project_id}", response_model=list[MLPredictionOut])
def get_prediction_history(
    project_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    preds = db.scalars(
        select(MLPrediction)
        .where(MLPrediction.project_id == project.id)
        .order_by(desc(MLPrediction.created_at), desc(MLPrediction.id))
    ).all()
    return [_serialize_prediction(db, p) for p in preds]
