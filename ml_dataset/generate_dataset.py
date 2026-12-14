"""
Generate a structured synthetic demonstration dataset for InfraTrack delay prediction.

IMPORTANT TRANSPARENCY NOTE:
This script generates synthetic infrastructure project monitoring records for
demonstration, academic evaluation, and initial model training when proprietary
historical government/enterprise datasets are not yet connected.

STRICT NO-LEAKAGE DESIGN:
Only features observable AT PREDICTION TIME (mid-project monitoring snapshot)
are included as inputs. Future outcomes (final actual duration, post-hoc
completion dates) are NEVER used as input features.
"""

from __future__ import annotations

import csv
from pathlib import Path
import numpy as np

PROJECT_TYPES = [
    "Road Construction",
    "Bridge Construction",
    "Railway Projects",
    "Water Supply",
    "Drainage Systems",
    "Government Buildings",
    "Hospital Construction",
    "Educational Buildings",
]

TYPE_COMPLEXITY_FACTOR = {
    "Road Construction": 1.05,
    "Bridge Construction": 1.35,
    "Railway Projects": 1.40,
    "Water Supply": 1.10,
    "Drainage Systems": 1.15,
    "Government Buildings": 0.95,
    "Hospital Construction": 1.20,
    "Educational Buildings": 0.90,
}


def generate_dataset(output_path: Path, n_samples: int = 1800, seed: int = 42) -> None:
    rng = np.random.default_rng(seed)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    fieldnames = [
        "sample_id",
        "project_type",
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
        "delay_days",
        "delay_risk",
        "data_origin",
    ]

    rows = []
    for idx in range(1, n_samples + 1):
        ptype = str(rng.choice(PROJECT_TYPES))
        complexity = TYPE_COMPLEXITY_FACTOR[ptype]

        planned_duration = int(rng.integers(180, 950))
        elapsed_ratio = float(np.round(rng.uniform(0.15, 0.95), 4))
        elapsed_days = int(round(planned_duration * elapsed_ratio))

        # S-curve approximation of planned progress from elapsed ratio
        planned_progress = float(
            np.clip(100.0 * (3 * elapsed_ratio**2 - 2 * elapsed_ratio**3) + rng.normal(0, 2.0), 5.0, 99.0)
        )

        resource_score = int(rng.integers(1, 11))      # 1 (critical shortage) .. 10 (ample)
        weather_score = int(rng.integers(0, 11))       # 0 (clear) .. 10 (severe monsoon/flood)
        hist_delay = int(np.clip(rng.gamma(shape=1.8, scale=10.0) - 4, 0, 90))
        budget_crores = float(np.round(rng.uniform(5.0, 180.0), 2))

        # Execution drag based on observable site conditions
        execution_penalty = (
            (10 - resource_score) * 2.1
            + weather_score * 1.9
            + (hist_delay / 90.0) * 14.0
            + (complexity - 1.0) * 15.0
            + rng.normal(0, 5.5)
        )

        actual_progress = float(
            np.clip(planned_progress - execution_penalty * elapsed_ratio, 1.0, 100.0)
        )
        schedule_variance = float(np.round(actual_progress - planned_progress, 2))

        # Budget utilization tends to outpace actual progress when inefficient/delayed
        cost_overrun_pressure = max(0.0, -schedule_variance) * 0.45 + rng.normal(0, 5.0)
        budget_util_pct = float(
            np.clip(actual_progress * 0.95 + cost_overrun_pressure + 4.0, 2.0, 130.0)
        )

        # Delayed activities observed at inspection time
        base_delayed = max(0.0, (-schedule_variance) / 6.0 + (10 - resource_score) * 0.25 + weather_score * 0.2)
        delayed_activities = int(np.clip(rng.poisson(lam=max(0.2, base_delayed)), 0, 18))

        # Future delay days (target) driven by structural progress deficit + risk drivers + noise
        progress_deficit = max(0.0, planned_progress - actual_progress)
        remaining_share = max(0.05, 1.0 - actual_progress / 100.0)
        raw_delay = (
            progress_deficit * 1.65 * complexity
            + delayed_activities * 4.2
            + max(0, 6 - resource_score) * 4.8
            + max(0, weather_score - 3) * 3.5
            + hist_delay * 0.35
            + max(0.0, budget_util_pct - actual_progress - 12.0) * 0.55
            + (planned_duration * 0.03 * remaining_share)
            - 14.0
            + rng.normal(0, 7.0)
        )
        delay_days = int(max(0, round(raw_delay)))

        if delay_days <= 12:
            risk = "Low"
        elif delay_days <= 45:
            risk = "Medium"
        else:
            risk = "High"

        rows.append(
            {
                "sample_id": f"DEMO-{idx:04d}",
                "project_type": ptype,
                "planned_duration_days": planned_duration,
                "elapsed_days": elapsed_days,
                "elapsed_ratio": round(elapsed_ratio, 4),
                "planned_progress": round(planned_progress, 2),
                "actual_progress": round(actual_progress, 2),
                "schedule_variance": schedule_variance,
                "budget_crores": budget_crores,
                "budget_utilization_pct": round(budget_util_pct, 2),
                "delayed_activities_count": delayed_activities,
                "resource_availability_score": resource_score,
                "weather_impact_score": weather_score,
                "historical_contractor_delay_days": hist_delay,
                "delay_days": delay_days,
                "delay_risk": risk,
                "data_origin": "synthetic_demonstration",
            }
        )

    with output_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)

    print(f"Generated {len(rows)} demonstration ML rows at {output_path}")


if __name__ == "__main__":
    default_out = Path(__file__).resolve().parent / "training_data.csv"
    generate_dataset(default_out)
