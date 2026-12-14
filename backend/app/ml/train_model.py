"""
InfraTrack ML Training Pipeline
Trains and benchmarks Classification (Delay Risk: Low/Medium/High) and
Regression (Predicted Delay Days) models without target leakage.
"""

from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import (
    GradientBoostingClassifier,
    GradientBoostingRegressor,
    RandomForestClassifier,
    RandomForestRegressor,
)
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

NUMERIC_FEATURES = [
    "planned_duration_days",
    "elapsed_days",
    "elapsed_ratio",
    "planned_progress",
    "actual_progress",
    "schedule_variance",
    "budget_crores",
    "budget_utilization_pct",
    "delayed_activities_count",
    "resource_availability_score",
    "weather_impact_score",
    "historical_contractor_delay_days",
]

CATEGORICAL_FEATURES = ["project_type"]
ALL_FEATURES = NUMERIC_FEATURES + CATEGORICAL_FEATURES


def build_preprocessor() -> ColumnTransformer:
    numeric_transformer = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    categorical_transformer = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ]
    )
    return ColumnTransformer(
        transformers=[
            ("num", numeric_transformer, NUMERIC_FEATURES),
            ("cat", categorical_transformer, CATEGORICAL_FEATURES),
        ]
    )


def train_and_evaluate(dataset_path: Path | None = None, artifacts_dir: Path | None = None) -> dict[str, Any]:
    root_dir = Path(__file__).resolve().parents[3]
    if dataset_path is None:
        dataset_path = root_dir / "ml_dataset" / "training_data.csv"
    if artifacts_dir is None:
        artifacts_dir = Path(__file__).resolve().parent / "artifacts"

    artifacts_dir.mkdir(parents=True, exist_ok=True)

    df = pd.read_csv(dataset_path)
    df = df.dropna(subset=["delay_days", "delay_risk"]).reset_index(drop=True)

    X = df[ALL_FEATURES].copy()
    y_risk = df["delay_risk"].astype(str)
    y_days = df["delay_days"].astype(float)

    X_train, X_test, y_risk_train, y_risk_test, y_days_train, y_days_test = train_test_split(
        X, y_risk, y_days, test_size=0.2, random_state=42, stratify=y_risk
    )

    # ---- Classification model comparison ----
    classifiers = {
        "RandomForestClassifier": RandomForestClassifier(
            n_estimators=220, max_depth=12, min_samples_leaf=3, random_state=42, class_weight="balanced"
        ),
        "GradientBoostingClassifier": GradientBoostingClassifier(
            n_estimators=180, learning_rate=0.06, max_depth=4, random_state=42
        ),
        "LogisticRegression": LogisticRegression(max_iter=1000, random_state=42),
    }

    clf_results: dict[str, dict[str, float]] = {}
    trained_clf_pipelines: dict[str, Pipeline] = {}

    for name, estimator in classifiers.items():
        pipe = Pipeline(steps=[("preprocessor", build_preprocessor()), ("model", estimator)])
        pipe.fit(X_train, y_risk_train)
        preds = pipe.predict(X_test)
        clf_results[name] = {
            "accuracy": round(float(accuracy_score(y_risk_test, preds)), 4),
            "precision_weighted": round(float(precision_score(y_risk_test, preds, average="weighted", zero_division=0)), 4),
            "recall_weighted": round(float(recall_score(y_risk_test, preds, average="weighted", zero_division=0)), 4),
            "f1_macro": round(float(f1_score(y_risk_test, preds, average="macro", zero_division=0)), 4),
        }
        trained_clf_pipelines[name] = pipe

    best_clf_name = max(clf_results, key=lambda k: clf_results[k]["f1_macro"])
    best_clf_pipeline = trained_clf_pipelines[best_clf_name]

    # ---- Regression model comparison ----
    regressors = {
        "RandomForestRegressor": RandomForestRegressor(
            n_estimators=240, max_depth=14, min_samples_leaf=3, random_state=42
        ),
        "GradientBoostingRegressor": GradientBoostingRegressor(
            n_estimators=200, learning_rate=0.06, max_depth=4, random_state=42
        ),
        "Ridge": Ridge(alpha=1.0),
    }

    reg_results: dict[str, dict[str, float]] = {}
    trained_reg_pipelines: dict[str, Pipeline] = {}

    for name, estimator in regressors.items():
        pipe = Pipeline(steps=[("preprocessor", build_preprocessor()), ("model", estimator)])
        pipe.fit(X_train, y_days_train)
        preds = np.clip(pipe.predict(X_test), 0, None)
        rmse = math.sqrt(float(mean_squared_error(y_days_test, preds)))
        reg_results[name] = {
            "mae_days": round(float(mean_absolute_error(y_days_test, preds)), 2),
            "rmse_days": round(rmse, 2),
            "r2_score": round(float(r2_score(y_days_test, preds)), 4),
        }
        trained_reg_pipelines[name] = pipe

    best_reg_name = min(reg_results, key=lambda k: reg_results[k]["rmse_days"])
    best_reg_pipeline = trained_reg_pipelines[best_reg_name]

    # Residual standard deviation on holdout test set for uncertainty interval
    test_preds = np.clip(best_reg_pipeline.predict(X_test), 0, None)
    residual_std = float(np.std(y_days_test.to_numpy() - test_preds))

    # Extract feature importances from best regressor (or fallback RF regressor)
    importance_pipe = best_reg_pipeline
    if not hasattr(importance_pipe.named_steps["model"], "feature_importances_"):
        importance_pipe = trained_reg_pipelines["RandomForestRegressor"]

    pre = importance_pipe.named_steps["preprocessor"]
    encoded_names = list(pre.get_feature_names_out())
    importances = importance_pipe.named_steps["model"].feature_importances_
    feature_importance_map = {
        name.replace("num__", "").replace("cat__", ""): round(float(val), 4)
        for name, val in sorted(zip(encoded_names, importances), key=lambda x: x[1], reverse=True)
    }

    bundle = {
        "classifier_name": best_clf_name,
        "classifier": best_clf_pipeline,
        "regressor_name": best_reg_name,
        "regressor": best_reg_pipeline,
        "rf_uncertainty_regressor": trained_reg_pipelines["RandomForestRegressor"],
        "residual_std_days": round(residual_std, 2),
        "feature_columns": ALL_FEATURES,
        "numeric_features": NUMERIC_FEATURES,
        "categorical_features": CATEGORICAL_FEATURES,
    }

    model_file = artifacts_dir / "delay_model.joblib"
    joblib.dump(bundle, model_file)

    metadata = {
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
        "dataset_path": str(dataset_path.name),
        "dataset_origin": "synthetic_demonstration",
        "dataset_disclaimer": (
            "Model trained on synthetic demonstration infrastructure records. "
            "Evaluation metrics reflect holdout validation on demonstration data and "
            "must be recalibrated on historical agency records before production deployment."
        ),
        "total_samples": int(len(df)),
        "train_samples": int(len(X_train)),
        "test_samples": int(len(X_test)),
        "risk_distribution": {str(k): int(v) for k, v in df["delay_risk"].value_counts().items()},
        "best_classifier": best_clf_name,
        "best_regressor": best_reg_name,
        "residual_std_days": round(residual_std, 2),
        "classification_comparison": clf_results,
        "regression_comparison": reg_results,
        "top_feature_importances": dict(list(feature_importance_map.items())[:12]),
    }

    metadata_file = artifacts_dir / "model_metadata.json"
    metadata_file.write_text(json.dumps(metadata, indent=2), encoding="utf-8")

    print(f"Saved model bundle to {model_file}")
    print(f"Best Classifier: {best_clf_name} -> {clf_results[best_clf_name]}")
    print(f"Best Regressor:  {best_reg_name} -> {reg_results[best_reg_name]}")
    return metadata


if __name__ == "__main__":
    train_and_evaluate()
