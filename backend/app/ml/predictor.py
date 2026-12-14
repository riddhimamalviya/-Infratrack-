"""
InfraTrack ML Predictor Service
Loads the Joblib model bundle and produces delay risk, delay days,
estimated completion date, contributing factors, and uncertainty metrics.
"""

from __future__ import annotations

import json
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from .train_model import ALL_FEATURES, train_and_evaluate

ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_PATH = ARTIFACTS_DIR / "delay_model.joblib"
METADATA_PATH = ARTIFACTS_DIR / "model_metadata.json"

_CACHED_BUNDLE: dict[str, Any] | None = None
_CACHED_METADATA: dict[str, Any] | None = None


def load_model_bundle(force_reload: bool = False) -> tuple[dict[str, Any], dict[str, Any]]:
    global _CACHED_BUNDLE, _CACHED_METADATA
    if not force_reload and _CACHED_BUNDLE is not None and _CACHED_METADATA is not None:
        return _CACHED_BUNDLE, _CACHED_METADATA

    if not MODEL_PATH.exists() or not METADATA_PATH.exists():
        train_and_evaluate(artifacts_dir=ARTIFACTS_DIR)

    _CACHED_BUNDLE = joblib.load(MODEL_PATH)
    _CACHED_METADATA = json.loads(METADATA_PATH.read_text(encoding="utf-8"))
    return _CACHED_BUNDLE, _CACHED_METADATA


def get_model_metadata() -> dict[str, Any]:
    _, metadata = load_model_bundle()
    return metadata


def _derive_contributing_factors(features: dict[str, Any], global_importances: dict[str, float]) -> list[dict[str, Any]]:
    """
    Explain which observed project features are driving delay risk for this specific project,
    combining domain thresholds with model feature importances.
    """
    factors: list[dict[str, Any]] = []

    sv = float(features["schedule_variance"])
    if sv < -5:
        factors.append(
            {
                "factor": "Schedule Variance",
                "observed_value": f"{sv:+.1f}%",
                "impact": "High Negative" if sv < -15 else "Moderate Negative",
                "importance_weight": global_importances.get("schedule_variance", 0.25),
                "explanation": f"Actual progress ({features['actual_progress']}%) lags planned progress ({features['planned_progress']}%) by {abs(sv):.1f} percentage points.",
            }
        )
    elif sv >= 0:
        factors.append(
            {
                "factor": "Schedule Variance",
                "observed_value": f"{sv:+.1f}%",
                "impact": "Favorable",
                "importance_weight": global_importances.get("schedule_variance", 0.25),
                "explanation": "Project execution is currently on or ahead of planned schedule.",
            }
        )

    delayed_cnt = int(features["delayed_activities_count"])
    if delayed_cnt > 0:
        factors.append(
            {
                "factor": "Delayed Activities",
                "observed_value": str(delayed_cnt),
                "impact": "High Negative" if delayed_cnt >= 3 else "Moderate Negative",
                "importance_weight": global_importances.get("delayed_activities_count", 0.18),
                "explanation": f"{delayed_cnt} project activit{'y is' if delayed_cnt == 1 else 'ies are'} currently marked delayed or behind schedule.",
            }
        )

    res_score = int(features["resource_availability_score"])
    if res_score <= 6:
        factors.append(
            {
                "factor": "Resource Availability",
                "observed_value": f"{res_score}/10",
                "impact": "High Negative" if res_score <= 4 else "Moderate Negative",
                "importance_weight": global_importances.get("resource_availability_score", 0.14),
                "explanation": "Constrained manpower, machinery, or material availability is slowing execution velocity.",
            }
        )

    weather = int(features["weather_impact_score"])
    if weather >= 4:
        factors.append(
            {
                "factor": "Weather Impact",
                "observed_value": f"{weather}/10",
                "impact": "High Negative" if weather >= 7 else "Moderate Negative",
                "importance_weight": global_importances.get("weather_impact_score", 0.10),
                "explanation": "Adverse site weather conditions are disrupting civil and outdoor work.",
            }
        )

    budget_gap = float(features["budget_utilization_pct"]) - float(features["actual_progress"])
    if budget_gap > 12:
        factors.append(
            {
                "factor": "Budget Burn vs Progress",
                "observed_value": f"{features['budget_utilization_pct']:.1f}% spent vs {features['actual_progress']:.1f}% done",
                "impact": "Moderate Negative",
                "importance_weight": global_importances.get("budget_utilization_pct", 0.08),
                "explanation": "Budget utilization is outpacing physical progress, indicating cost/efficiency pressure.",
            }
        )

    hist_delay = int(features["historical_contractor_delay_days"])
    if hist_delay >= 15:
        factors.append(
            {
                "factor": "Contractor Historical Delay Profile",
                "observed_value": f"{hist_delay} avg days",
                "impact": "Moderate Negative",
                "importance_weight": global_importances.get("historical_contractor_delay_days", 0.07),
                "explanation": "Historical contractor baseline shows prior schedule slippages on comparable works.",
            }
        )

    if not factors:
        factors.append(
            {
                "factor": "Overall Execution Health",
                "observed_value": f"{features['actual_progress']}% complete",
                "impact": "Favorable",
                "importance_weight": 0.2,
                "explanation": "Resource levels, weather, and schedule alignment remain within normal bounds.",
            }
        )

    factors.sort(key=lambda item: item["importance_weight"], reverse=True)
    return factors[:5]


def predict_project_delay(features: dict[str, Any], expected_completion_date: date) -> dict[str, Any]:
    bundle, metadata = load_model_bundle()

    row = {col: features[col] for col in ALL_FEATURES}
    df_input = pd.DataFrame([row])

    clf = bundle["classifier"]
    reg = bundle["regressor"]
    rf_uncertainty = bundle["rf_uncertainty_regressor"]

    risk_label = str(clf.predict(df_input)[0])
    if hasattr(clf, "predict_proba"):
        probs = clf.predict_proba(df_input)[0]
        classes = [str(c) for c in clf.classes_]
        prob_map = {cls: round(float(p), 4) for cls, p in zip(classes, probs)}
        confidence = float(max(probs))
    else:
        prob_map = {risk_label: 0.75}
        confidence = 0.75

    raw_days = float(reg.predict(df_input)[0])
    predicted_delay_days = max(0, int(round(raw_days)))

    # Keep risk label and day count mutually coherent while respecting model output
    if predicted_delay_days > 45 and risk_label == "Low":
        risk_label = "Medium"

    # Prediction uncertainty from RandomForest tree spread + holdout residual std
    pre = rf_uncertainty.named_steps["preprocessor"]
    rf_model = rf_uncertainty.named_steps["model"]
    transformed = pre.transform(df_input)
    tree_preds = np.array([tree.predict(transformed)[0] for tree in rf_model.estimators_])
    tree_std = float(np.std(tree_preds))
    residual_std = float(bundle.get("residual_std_days", 7.0))
    uncertainty_days = max(3, int(round(0.5 * tree_std + 0.5 * residual_std)))

    estimated_completion = expected_completion_date + timedelta(days=predicted_delay_days)
    global_importances = metadata.get("top_feature_importances", {})
    contributing_factors = _derive_contributing_factors(features, global_importances)

    return {
        "delay_risk": risk_label,
        "predicted_delay_days": predicted_delay_days,
        "estimated_completion_date": estimated_completion,
        "confidence_score": round(confidence, 4),
        "class_probabilities": prob_map,
        "prediction_uncertainty_days": uncertainty_days,
        "model_name": f"{bundle['classifier_name']} + {bundle['regressor_name']}",
        "contributing_factors": contributing_factors,
        "input_features": row,
        "dataset_origin": metadata.get("dataset_origin", "synthetic_demonstration"),
    }
