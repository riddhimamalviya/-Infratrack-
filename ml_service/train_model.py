
import os
import pandas as pd
import joblib

from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor

# Locate the dataset
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_PATH = os.path.join(BASE_DIR, "..", "ml_dataset", "training_data.csv")

# Load dataset
df = pd.read_csv(DATA_PATH)

# Use only features available or derivable from the backend
FEATURES = [
    "project_type",
    "elapsed_ratio",
    "planned_progress",
    "actual_progress",
    "schedule_variance",
    "budget_utilization_pct",
    "delayed_activities_count",
    "weather_impact_score"
]

X = df[FEATURES]
y_risk = df["delay_risk"]
y_delay = df["delay_days"]

categorical_features = ["project_type"]
numeric_features = [col for col in FEATURES if col not in categorical_features]

preprocessor = ColumnTransformer([
    ("category", OneHotEncoder(handle_unknown="ignore"), categorical_features),
    ("numeric", Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", StandardScaler())
    ]), numeric_features)
])

# Train risk classification model
risk_model = Pipeline([
    ("preprocessor", preprocessor),
    ("model", RandomForestClassifier(
        n_estimators=200,
        random_state=42,
        class_weight="balanced"
    ))
])

# Train delay regression model
delay_model = Pipeline([
    ("preprocessor", preprocessor),
    ("model", RandomForestRegressor(
        n_estimators=200,
        random_state=42
    ))
])

risk_model.fit(X, y_risk)
delay_model.fit(X, y_delay)

# Save trained models
joblib.dump(risk_model, os.path.join(BASE_DIR, "risk_model.pkl"))
joblib.dump(delay_model, os.path.join(BASE_DIR, "delay_model.pkl"))

print("ML models trained successfully!")
print("Dataset records:", len(df))
print("Risk classes:", list(risk_model.classes_))
