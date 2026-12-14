"""
Automatic database initialization and clearly labeled demonstration data seeder.
Run directly: python -m app.database.init_db
"""

from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth.security import hash_password
from ..ml.predictor import predict_project_delay
from ..models.entities import (
    Activity,
    MLPrediction,
    Milestone,
    Notification,
    ProgressUpdate,
    Project,
    ProjectMember,
    User,
)
from ..services.progress_service import build_ml_feature_vector
from .session import Base, SessionLocal, engine, ensure_mysql_database_exists


def seed_demonstration_data(db: Session) -> bool:
    """Insert initial demonstration records if the database has no users yet."""
    existing_user = db.scalar(select(User.id).limit(1))
    if existing_user is not None:
        return False

    demo_password_hash = hash_password("InfraTrack@123")

    admin = User(
        full_name="Dr. Rajesh Verma",
        email="admin@infratrack.gov.in",
        phone="+919800000001",
        password_hash=demo_password_hash,
        role="Admin",
        department="Directorate of Infrastructure Monitoring",
    )
    pm = User(
        full_name="Priya Sharma",
        email="pm.priya@infratrack.gov.in",
        phone="+919800000002",
        password_hash=demo_password_hash,
        role="Project Manager",
        department="State Highway & Bridge Division",
    )
    eng1 = User(
        full_name="Arjun Mehta",
        email="eng.arjun@infratrack.gov.in",
        phone="+919800000003",
        password_hash=demo_password_hash,
        role="Site Engineer",
        department="Field Execution Unit - Zone A",
    )
    eng2 = User(
        full_name="Sneha Kulkarni",
        email="eng.sneha@infratrack.gov.in",
        phone="+919800000004",
        password_hash=demo_password_hash,
        role="Site Engineer",
        department="Field Execution Unit - Zone B",
    )
    viewer = User(
        full_name="Citizen Demo Viewer",
        email="viewer@infratrack.gov.in",
        phone="+919800000005",
        password_hash=demo_password_hash,
        role="Public Viewer",
        department="Public Transparency Portal",
    )
    db.add_all([admin, pm, eng1, eng2, viewer])
    db.flush()

    today = date.today()

    p1 = Project(
        project_code="INFRA-101",
        name="Indore-Ujjain 6-Lane Expressway Upgrade",
        project_type="Road Construction",
        location="NH-52 Corridor, Sector 4",
        state="Madhya Pradesh",
        district="Indore",
        contractor_name="Apex InfraBuild Ltd.",
        budget=Decimal("420000000.00"),
        budget_utilized=Decimal("215000000.00"),
        start_date=today - timedelta(days=260),
        expected_completion_date=today + timedelta(days=110),
        description="[DEMO] Widening and resurfacing of 42 km arterial corridor with smart drainage culverts.",
        status="In Progress",
        resource_availability_score=7,
        weather_impact_score=3,
        historical_contractor_delay_days=12,
        is_public=True,
        created_by=admin.id,
    )
    p2 = Project(
        project_code="INFRA-102",
        name="Narmada River Cable-Stayed Bridge Phase II",
        project_type="Bridge Construction",
        location="Mandleshwar Crossing",
        state="Madhya Pradesh",
        district="Khargone",
        contractor_name="Bharat Heavy Structures Corp.",
        budget=Decimal("680000000.00"),
        budget_utilized=Decimal("440000000.00"),
        start_date=today - timedelta(days=340),
        expected_completion_date=today + timedelta(days=45),
        description="[DEMO] Four-lane pre-stressed concrete and cable-stayed bridge across Narmada river.",
        status="Delayed",
        resource_availability_score=4,
        weather_impact_score=7,
        historical_contractor_delay_days=38,
        is_public=True,
        created_by=admin.id,
    )
    p3 = Project(
        project_code="INFRA-103",
        name="District General Hospital Trauma & ICU Wing",
        project_type="Hospital Construction",
        location="Civil Lines Medical Campus",
        state="Maharashtra",
        district="Pune",
        contractor_name="Sahyadri MedInfra Pvt. Ltd.",
        budget=Decimal("250000000.00"),
        budget_utilized=Decimal("238000000.00"),
        start_date=today - timedelta(days=420),
        expected_completion_date=today - timedelta(days=10),
        actual_completion_date=today - timedelta(days=14),
        description="[DEMO] 200-bed trauma center, modular OTs, oxygen plant, and emergency ambulance bay.",
        status="Completed",
        resource_availability_score=9,
        weather_impact_score=1,
        historical_contractor_delay_days=0,
        is_public=True,
        created_by=admin.id,
    )
    p4 = Project(
        project_code="INFRA-104",
        name="Smart Storm-Water Drainage Network Zone C",
        project_type="Drainage Systems",
        location="East Industrial Belt",
        state="Gujarat",
        district="Surat",
        contractor_name="Navnirman Civil Works",
        budget=Decimal("185000000.00"),
        budget_utilized=Decimal("78000000.00"),
        start_date=today - timedelta(days=180),
        expected_completion_date=today + timedelta(days=200),
        description="[DEMO] Underground RCC box-culvert storm drainage and pumping station upgrades.",
        status="In Progress",
        resource_availability_score=6,
        weather_impact_score=5,
        historical_contractor_delay_days=18,
        is_public=True,
        created_by=admin.id,
    )
    p5 = Project(
        project_code="INFRA-105",
        name="Regional Polytechnic & Engineering Block",
        project_type="Educational Buildings",
        location="Knowledge Park Phase 1",
        state="Rajasthan",
        district="Jaipur",
        contractor_name="Vanguard Builders LLP",
        budget=Decimal("140000000.00"),
        budget_utilized=Decimal("52000000.00"),
        start_date=today - timedelta(days=120),
        expected_completion_date=today + timedelta(days=240),
        description="[DEMO] Academic classrooms, structural labs, library complex, and solar rooftop array.",
        status="In Progress",
        resource_availability_score=8,
        weather_impact_score=2,
        historical_contractor_delay_days=5,
        is_public=True,
        created_by=admin.id,
    )
    db.add_all([p1, p2, p3, p4, p5])
    db.flush()

    members = [
        ProjectMember(project_id=p1.id, user_id=pm.id, assignment_role="Project Manager"),
        ProjectMember(project_id=p1.id, user_id=eng1.id, assignment_role="Site Engineer"),
        ProjectMember(project_id=p2.id, user_id=pm.id, assignment_role="Project Manager"),
        ProjectMember(project_id=p2.id, user_id=eng1.id, assignment_role="Site Engineer"),
        ProjectMember(project_id=p2.id, user_id=eng2.id, assignment_role="Site Engineer"),
        ProjectMember(project_id=p3.id, user_id=pm.id, assignment_role="Project Manager"),
        ProjectMember(project_id=p3.id, user_id=eng2.id, assignment_role="Site Engineer"),
        ProjectMember(project_id=p4.id, user_id=pm.id, assignment_role="Project Manager"),
        ProjectMember(project_id=p4.id, user_id=eng1.id, assignment_role="Site Engineer"),
        ProjectMember(project_id=p5.id, user_id=pm.id, assignment_role="Project Manager"),
        ProjectMember(project_id=p5.id, user_id=eng2.id, assignment_role="Site Engineer"),
    ]
    db.add_all(members)

    activities = [
        Activity(
            activity_code="ACT-101-01", project_id=p1.id, name="Land Clearing & Earthwork Grading",
            description="Sub-grade preparation along 42 km alignment",
            planned_start_date=today - timedelta(days=260), planned_end_date=today - timedelta(days=130),
            actual_start_date=today - timedelta(days=257), actual_end_date=today - timedelta(days=125),
            planned_progress=Decimal("100"), actual_progress=Decimal("100"), weight=Decimal("1.0"),
            assigned_engineer_id=eng1.id, status="Completed", resource_info="6 Excavators, 14 Tippers, 45 Crew",
        ),
        Activity(
            activity_code="ACT-101-02", project_id=p1.id, name="Granular Sub-Base & Wet Mix Macadam",
            description="Compaction and moisture density testing",
            planned_start_date=today - timedelta(days=130), planned_end_date=today + timedelta(days=20),
            actual_start_date=today - timedelta(days=124),
            planned_progress=Decimal("86"), actual_progress=Decimal("74"), weight=Decimal("1.5"),
            assigned_engineer_id=eng1.id, status="In Progress", resource_info="2 Pavers, 4 Rollers, 38 Crew",
        ),
        Activity(
            activity_code="ACT-101-03", project_id=p1.id, name="Bituminous Concrete & Median Barriers",
            description="Final asphalt wearing course and crash barriers",
            planned_start_date=today - timedelta(days=15), planned_end_date=today + timedelta(days=110),
            actual_start_date=today - timedelta(days=10),
            planned_progress=Decimal("12"), actual_progress=Decimal("10"), weight=Decimal("1.5"),
            assigned_engineer_id=eng1.id, status="In Progress", resource_info="Hot Mix Plant 120 TPH, 30 Crew",
        ),
        Activity(
            activity_code="ACT-102-01", project_id=p2.id, name="Riverbed Piling & Cofferdam Foundation",
            description="Deep bored cast-in-situ piles for piers P1-P8",
            planned_start_date=today - timedelta(days=340), planned_end_date=today - timedelta(days=170),
            actual_start_date=today - timedelta(days=330), actual_end_date=today - timedelta(days=140),
            planned_progress=Decimal("100"), actual_progress=Decimal("100"), weight=Decimal("1.5"),
            assigned_engineer_id=eng1.id, status="Completed", resource_info="3 Hydraulic Piling Rigs, Marine Barge",
        ),
        Activity(
            activity_code="ACT-102-02", project_id=p2.id, name="Pylon Tower Concreting & Pier Caps",
            description="M50 grade concrete lifts up to 48m height",
            planned_start_date=today - timedelta(days=170), planned_end_date=today - timedelta(days=20),
            actual_start_date=today - timedelta(days=135),
            planned_progress=Decimal("100"), actual_progress=Decimal("52"), weight=Decimal("2.0"),
            assigned_engineer_id=eng1.id, status="Delayed", resource_info="2 Tower Cranes (1 under maintenance), 52 Crew",
        ),
        Activity(
            activity_code="ACT-102-03", project_id=p2.id, name="Stay Cable Installation & Deck Segments",
            description="Precast segmental box girder erection",
            planned_start_date=today - timedelta(days=40), planned_end_date=today + timedelta(days=45),
            planned_progress=Decimal("47"), actual_progress=Decimal("12"), weight=Decimal("2.0"),
            assigned_engineer_id=eng2.id, status="Delayed", resource_info="Segment Launcher awaiting high-tensile cables",
        ),
        Activity(
            activity_code="ACT-103-01", project_id=p3.id, name="RCC Superstructure & Masonry",
            description="G+4 hospital building frame and partitions",
            planned_start_date=today - timedelta(days=420), planned_end_date=today - timedelta(days=180),
            actual_start_date=today - timedelta(days=418), actual_end_date=today - timedelta(days=185),
            planned_progress=Decimal("100"), actual_progress=Decimal("100"), weight=Decimal("1.5"),
            assigned_engineer_id=eng2.id, status="Completed", resource_info="Completed and QA signed off",
        ),
        Activity(
            activity_code="ACT-103-02", project_id=p3.id, name="MEP, Medical Gas Pipeline & Commissioning",
            description="HVAC cleanroom, oxygen manifold, fire safety",
            planned_start_date=today - timedelta(days=180), planned_end_date=today - timedelta(days=10),
            actual_start_date=today - timedelta(days=182), actual_end_date=today - timedelta(days=14),
            planned_progress=Decimal("100"), actual_progress=Decimal("100"), weight=Decimal("1.5"),
            assigned_engineer_id=eng2.id, status="Completed", resource_info="Handed over to Health Dept",
        ),
        Activity(
            activity_code="ACT-104-01", project_id=p4.id, name="Trench Excavation & Shoring",
            description="Deep trenching across Zone C industrial roads",
            planned_start_date=today - timedelta(days=180), planned_end_date=today + timedelta(days=20),
            actual_start_date=today - timedelta(days=175),
            planned_progress=Decimal("90"), actual_progress=Decimal("74"), weight=Decimal("1.2"),
            assigned_engineer_id=eng1.id, status="In Progress", resource_info="4 Backhoes, Dewatering Pumps",
        ),
        Activity(
            activity_code="ACT-104-02", project_id=p4.id, name="Precast Box Culvert Laying & Pumping Station",
            description="Joint sealing and electromechanical pumps",
            planned_start_date=today - timedelta(days=30), planned_end_date=today + timedelta(days=200),
            actual_start_date=today - timedelta(days=25),
            planned_progress=Decimal("13"), actual_progress=Decimal("11"), weight=Decimal("1.5"),
            assigned_engineer_id=eng1.id, status="In Progress", resource_info="1 Mobile Crane 50T, 28 Crew",
        ),
        Activity(
            activity_code="ACT-105-01", project_id=p5.id, name="Foundation & Plinth Beam Construction",
            description="Isolated footings and tie beams",
            planned_start_date=today - timedelta(days=120), planned_end_date=today - timedelta(days=25),
            actual_start_date=today - timedelta(days=119), actual_end_date=today - timedelta(days=27),
            planned_progress=Decimal("100"), actual_progress=Decimal("100"), weight=Decimal("1.0"),
            assigned_engineer_id=eng2.id, status="Completed", resource_info="32 Masons, Batching Plant",
        ),
        Activity(
            activity_code="ACT-105-02", project_id=p5.id, name="Academic Block Superstructure",
            description="Columns, slabs, and lab flooring",
            planned_start_date=today - timedelta(days=24), planned_end_date=today + timedelta(days=240),
            actual_start_date=today - timedelta(days=22),
            planned_progress=Decimal("9"), actual_progress=Decimal("11"), weight=Decimal("1.5"),
            assigned_engineer_id=eng2.id, status="In Progress", resource_info="40 Crew, 2 Concrete Mixers",
        ),
    ]
    db.add_all(activities)
    db.flush()

    milestones = [
        Milestone(project_id=p1.id, title="Phase 1 Sub-Grade Clearance", target_date=today - timedelta(days=130), actual_completion_date=today - timedelta(days=125), completion_percentage=Decimal("100"), status="Completed"),
        Milestone(project_id=p1.id, title="25 km Bituminous Carriageway Open", target_date=today + timedelta(days=55), completion_percentage=Decimal("60"), status="In Progress"),
        Milestone(project_id=p2.id, title="River Foundation & Pier Substructure", target_date=today - timedelta(days=170), actual_completion_date=today - timedelta(days=140), completion_percentage=Decimal("100"), status="Completed"),
        Milestone(project_id=p2.id, title="Main Pylon Top-Out", target_date=today - timedelta(days=20), completion_percentage=Decimal("52"), status="Delayed"),
        Milestone(project_id=p3.id, title="Hospital Commissioning & Handover", target_date=today - timedelta(days=10), actual_completion_date=today - timedelta(days=14), completion_percentage=Decimal("100"), status="Completed"),
        Milestone(project_id=p4.id, title="Trunk Culvert Connectivity", target_date=today + timedelta(days=90), completion_percentage=Decimal("45"), status="In Progress"),
        Milestone(project_id=p5.id, title="Plinth & Ground Slab Sign-off", target_date=today - timedelta(days=25), actual_completion_date=today - timedelta(days=27), completion_percentage=Decimal("100"), status="Completed"),
    ]
    db.add_all(milestones)

    updates = [
        ProgressUpdate(project_id=p1.id, activity_id=activities[1].id, updated_by=eng1.id, previous_progress=Decimal("40"), new_progress=Decimal("58"), planned_progress_snapshot=Decimal("65"), remarks="WMM completed up to chainage 24 km.", resource_availability_score=7, weather_impact_score=3, budget_spent_delta=Decimal("18000000"), update_date=today - timedelta(days=45)),
        ProgressUpdate(project_id=p1.id, activity_id=activities[1].id, updated_by=eng1.id, previous_progress=Decimal("58"), new_progress=Decimal("74"), planned_progress_snapshot=Decimal("86"), remarks="Chainage 31 km compacted.", resource_availability_score=7, weather_impact_score=3, budget_spent_delta=Decimal("15000000"), update_date=today - timedelta(days=12)),
        ProgressUpdate(project_id=p2.id, activity_id=activities[4].id, updated_by=eng1.id, previous_progress=Decimal("32"), new_progress=Decimal("44"), planned_progress_snapshot=Decimal("75"), remarks="High river flow & crane repair delayed concrete lift.", resource_availability_score=4, weather_impact_score=7, budget_spent_delta=Decimal("22000000"), update_date=today - timedelta(days=40)),
        ProgressUpdate(project_id=p2.id, activity_id=activities[4].id, updated_by=eng1.id, previous_progress=Decimal("44"), new_progress=Decimal("52"), planned_progress_snapshot=Decimal("100"), remarks="Pier P4 cap cast; awaiting stay-cable batch.", resource_availability_score=4, weather_impact_score=7, budget_spent_delta=Decimal("19000000"), update_date=today - timedelta(days=8)),
        ProgressUpdate(project_id=p4.id, activity_id=activities[8].id, updated_by=eng1.id, previous_progress=Decimal("52"), new_progress=Decimal("74"), planned_progress_snapshot=Decimal("88"), remarks="Dewatering active in Sector 3 trench.", resource_availability_score=6, weather_impact_score=5, budget_spent_delta=Decimal("14000000"), update_date=today - timedelta(days=15)),
        ProgressUpdate(project_id=p5.id, activity_id=activities[11].id, updated_by=eng2.id, previous_progress=Decimal("0"), new_progress=Decimal("11"), planned_progress_snapshot=Decimal("9"), remarks="First floor columns cast ahead of schedule.", resource_availability_score=8, weather_impact_score=2, budget_spent_delta=Decimal("9500000"), update_date=today - timedelta(days=5)),
    ]
    db.add_all(updates)
    db.flush()

    # Generate real ML predictions for active demonstration projects
    for proj in (p1, p2, p4, p5):
        feats = build_ml_feature_vector(db, proj)
        res = predict_project_delay(feats, proj.expected_completion_date)
        db.add(
            MLPrediction(
                project_id=proj.id,
                requested_by=admin.id,
                delay_risk=res["delay_risk"],
                predicted_delay_days=res["predicted_delay_days"],
                estimated_completion_date=res["estimated_completion_date"],
                confidence_score=res["confidence_score"],
                prediction_uncertainty_days=res["prediction_uncertainty_days"],
                model_name=res["model_name"],
                input_features_json=res["input_features"],
                contributing_factors_json=res["contributing_factors"],
            )
        )

    db.add(
        Notification(
            project_id=p2.id,
            recipient_user_id=pm.id,
            recipient_phone=pm.phone,
            channel="WhatsApp",
            event_type="HIGH_DELAY_RISK",
            title="High Delay Risk Detected: INFRA-102",
            message="[DEMO] INFRA-102 (Narmada River Cable-Stayed Bridge) flagged High delay risk during baseline ML scan.",
            delivery_mode="SIMULATION",
            status="SIMULATED",
        )
    )

    db.commit()
    return True


def init_database() -> None:
    ensure_mysql_database_exists()
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seeded = seed_demonstration_data(db)
        print("Database initialized." + (" Demonstration records seeded." if seeded else " Existing data preserved."))


if __name__ == "__main__":
    init_database()
