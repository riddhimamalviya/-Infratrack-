"""
End-to-End Integration Test Suite for InfraTrack.
Tests auth, RBAC, project management, activities, milestones, progress tracking,
ML delay prediction, Gemini/grounded report generation, evidence verification,
notifications, and public transparency endpoints.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Ensure backend root is on path
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Use isolated temporary SQLite DB for automated CI test verification without touching production MySQL
TEST_DB = BACKEND_DIR / "tests" / "test_infratrack.db"
if TEST_DB.exists():
    TEST_DB.unlink()
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"

from app.database.init_db import init_database  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    init_database()
    with TestClient(app) as c:
        yield c
    if TEST_DB.exists():
        try:
            TEST_DB.unlink()
        except OSError:
            pass


def test_full_infratrack_workflow(client: TestClient):
    # 1. Register a new Project Manager & Site Engineer
    pm_reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Test Manager",
            "email": "test.pm@infratrack.test",
            "phone": "+919900112233",
            "password": "Password@123",
            "role": "Project Manager",
            "department": "Highway Division",
        },
    )
    assert pm_reg.status_code == 201, pm_reg.text

    eng_reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Test Engineer",
            "email": "test.eng@infratrack.test",
            "phone": "+919900112244",
            "password": "Password@123",
            "role": "Site Engineer",
        },
    )
    assert eng_reg.status_code == 201, eng_reg.text
    eng_token = eng_reg.json()["access_token"]
    eng_headers = {"Authorization": f"Bearer {eng_token}"}

    # 2. Login as PM
    pm_login = client.post(
        "/api/auth/login",
        json={"email": "test.pm@infratrack.test", "password": "Password@123"},
    )
    assert pm_login.status_code == 200
    pm_token = pm_login.json()["access_token"]
    pm_headers = {"Authorization": f"Bearer {pm_token}"}

    me_res = client.get("/api/auth/me", headers=pm_headers)
    assert me_res.status_code == 200
    assert me_res.json()["role"] == "Project Manager"

    # 3 & 4. Create a new project & verify unique auto-generated Project ID
    proj_res = client.post(
        "/api/projects",
        headers=pm_headers,
        json={
            "name": "Bhopal Metro Feeder Bridge",
            "project_type": "Bridge Construction",
            "location": "Habibganj Corridor",
            "state": "Madhya Pradesh",
            "district": "Bhopal",
            "contractor_name": "MetroBuild Infra Pvt Ltd",
            "budget": 320000000,
            "budget_utilized": 90000000,
            "start_date": "2026-06-01",
            "expected_completion_date": "2027-06-01",
            "description": "Elevated corridor connector",
            "status": "In Progress",
            "resource_availability_score": 5,
            "weather_impact_score": 6,
            "is_public": True,
        },
    )
    assert proj_res.status_code == 201, proj_res.text
    project = proj_res.json()
    assert project["project_code"].startswith("INFRA-")
    pid = project["id"]

    # RBAC check: Site Engineer cannot create project
    forbidden_proj = client.post(
        "/api/projects",
        headers=eng_headers,
        json={
            "name": "Unauthorized Road",
            "project_type": "Road Construction",
            "location": "X",
            "state": "MP",
            "district": "Bhopal",
            "contractor_name": "ABC",
            "budget": 1000000,
            "start_date": "2026-06-01",
            "expected_completion_date": "2026-12-01",
        },
    )
    assert forbidden_proj.status_code == 403

    # 5. Add activities & milestones
    act_res = client.post(
        "/api/activities",
        headers=pm_headers,
        json={
            "project_id": pid,
            "name": "Pier Foundation & Pile Caps",
            "planned_start_date": "2026-06-01",
            "planned_end_date": "2026-11-30",
            "actual_progress": 20,
            "weight": 2.0,
            "status": "In Progress",
            "resource_info": "2 Piling Rigs",
        },
    )
    assert act_res.status_code == 201, act_res.text
    aid = act_res.json()["id"]

    ms_res = client.post(
        "/api/milestones",
        headers=pm_headers,
        json={
            "project_id": pid,
            "title": "Substructure Complete",
            "target_date": "2026-12-15",
            "status": "In Progress",
        },
    )
    assert ms_res.status_code == 201, ms_res.text
    ms_id = ms_res.json()["id"]

    # 6 & 7. Update actual progress & save history
    prog_post = client.post(
        "/api/progress",
        headers=eng_headers,
        json={
            "project_id": pid,
            "activity_id": aid,
            "new_progress": 35,
            "remarks": "Pile caps P1-P3 poured",
            "resource_availability_score": 4,
            "weather_impact_score": 7,
            "budget_spent_delta": 12000000,
            "mark_delayed": True,
        },
    )
    assert prog_post.status_code == 201, prog_post.text
    assert prog_post.json()["new_progress"] == 35.0

    # 8. Compare planned and actual progress
    prog_get = client.get(f"/api/progress/{pid}", headers=pm_headers)
    assert prog_get.status_code == 200
    assert len(prog_get.json()["history"]) == 1
    assert prog_get.json()["metrics"]["overall_progress"] == 35.0

    # 9 & 10. Run ML delay prediction
    ml_res = client.post(f"/api/ml/predict/{pid}", headers=pm_headers, json={})
    assert ml_res.status_code == 201, ml_res.text
    pred = ml_res.json()
    assert pred["delay_risk"] in ("Low", "Medium", "High")
    assert pred["predicted_delay_days"] >= 0
    assert len(pred["contributing_factors_json"]) >= 1

    ml_hist = client.get(f"/api/ml/history/{pid}", headers=pm_headers)
    assert ml_hist.status_code == 200
    assert len(ml_hist.json()) >= 1

    # 11 & 13. Generate LLM / grounded explanation & weekly report
    rep_res = client.post(
        f"/api/reports/generate/{pid}",
        headers=pm_headers,
        json={"report_type": "risk_explanation"},
    )
    assert rep_res.status_code == 201, rep_res.text
    assert project["project_code"] in rep_res.json()["content_markdown"]

    # 12. Upload & verify site evidence
    tiny_png = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc`\x00\x00"
        b"\x00\x02\x00\x01H\xaf\xa4q\x00\x00\x00\x00IEND\xaeB`\x82"
    )
    ev_up = client.post(
        "/api/evidence/upload",
        headers=eng_headers,
        data={"project_id": str(pid), "activity_id": str(aid), "description": "Pile cap reinforcement"},
        files={"file": ("site.png", tiny_png, "image/png")},
    )
    assert ev_up.status_code == 201, ev_up.text
    ev_id = ev_up.json()["id"]
    assert ev_up.json()["status"] == "Pending"

    # Engineer cannot verify evidence
    ev_forbid = client.put(
        f"/api/evidence/{ev_id}/verify",
        headers=eng_headers,
        json={"status": "Approved", "verification_comment": "Self"},
    )
    assert ev_forbid.status_code == 403

    # PM approves evidence
    ev_verify = client.put(
        f"/api/evidence/{ev_id}/verify",
        headers=pm_headers,
        json={"status": "Approved", "verification_comment": "Rebar verified on site"},
    )
    assert ev_verify.status_code == 200
    assert ev_verify.json()["status"] == "Approved"

    # 14. Complete milestone & verify notifications log
    ms_done = client.put(
        f"/api/milestones/{ms_id}",
        headers=pm_headers,
        json={"status": "Completed"},
    )
    assert ms_done.status_code == 200
    notif_res = client.get("/api/notifications", headers=pm_headers)
    assert notif_res.status_code == 200
    assert len(notif_res.json()["items"]) >= 1

    # 15. Public transparency dashboard (no auth, sanitized fields)
    pub_res = client.get("/api/public/projects")
    assert pub_res.status_code == 200
    pub_items = pub_res.json()
    assert any(p["project_code"] == project["project_code"] for p in pub_items)
    sample_pub = pub_items[0]
    assert "contractor_name" not in sample_pub
    assert "budget" not in sample_pub
    assert "password_hash" not in sample_pub

    # Dashboard summary
    dash_res = client.get("/api/dashboard/summary", headers=pm_headers)
    assert dash_res.status_code == 200
    assert dash_res.json()["cards"]["total_projects"] >= 1
