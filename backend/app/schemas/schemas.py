"""Pydantic v2 request and response schemas with strict validation."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field

UserRole = Literal["Admin", "Project Manager", "Site Engineer", "Public Viewer"]
ProjectType = Literal[
    "Road Construction",
    "Bridge Construction",
    "Railway Projects",
    "Water Supply",
    "Drainage Systems",
    "Government Buildings",
    "Hospital Construction",
    "Educational Buildings",
]
ProjectStatus = Literal["Planned", "In Progress", "Delayed", "Completed", "On Hold"]
ActivityStatus = Literal["Not Started", "In Progress", "Completed", "Delayed", "On Hold"]
MilestoneStatus = Literal["Pending", "In Progress", "Completed", "Delayed"]
EvidenceStatus = Literal["Pending", "Approved", "Rejected"]
ReportType = Literal["risk_explanation", "weekly", "monthly", "executive_summary"]
NotificationChannel = Literal["WhatsApp", "SMS", "In-App"]


# ---- Auth & User Schemas ----

class UserRegister(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    phone: Optional[str] = Field(None, max_length=30)
    password: str = Field(..., min_length=6, max_length=128)
    role: UserRole = "Public Viewer"
    department: Optional[str] = Field(None, max_length=120)


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    reset_token: str = Field(..., min_length=6)
    new_password: str = Field(..., min_length=6, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    phone: Optional[str] = None
    role: str
    department: Optional[str] = None
    is_active: bool
    created_at: datetime


class UserUpdateAdmin(BaseModel):
    role: Optional[UserRole] = None
    is_active: Optional[bool] = None
    department: Optional[str] = Field(None, max_length=120)


class ProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    phone: Optional[str] = Field(None, max_length=30)
    department: Optional[str] = Field(None, max_length=120)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ---- Project Member Schemas ----

class ProjectMemberAssign(BaseModel):
    user_id: int
    assignment_role: Literal["Project Manager", "Site Engineer", "Inspector"]


class ProjectMemberOut(BaseModel):
    id: int
    user_id: int
    full_name: str
    email: str
    role: str
    assignment_role: str
    assigned_at: datetime


# ---- Project Schemas ----

class ProjectCreate(BaseModel):
    name: str = Field(..., min_length=3, max_length=200)
    project_type: ProjectType
    location: str = Field(..., min_length=2, max_length=200)
    state: str = Field(..., min_length=2, max_length=100)
    district: str = Field(..., min_length=2, max_length=100)
    contractor_name: str = Field(..., min_length=2, max_length=180)
    budget: float = Field(..., gt=0)
    budget_utilized: float = Field(0.0, ge=0)
    start_date: date
    expected_completion_date: date
    actual_completion_date: Optional[date] = None
    description: Optional[str] = None
    status: ProjectStatus = "Planned"
    resource_availability_score: int = Field(7, ge=1, le=10)
    weather_impact_score: int = Field(2, ge=0, le=10)
    historical_contractor_delay_days: int = Field(0, ge=0, le=365)
    is_public: bool = True
    member_assignments: list[ProjectMemberAssign] = Field(default_factory=list)


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=3, max_length=200)
    project_type: Optional[ProjectType] = None
    location: Optional[str] = Field(None, min_length=2, max_length=200)
    state: Optional[str] = Field(None, min_length=2, max_length=100)
    district: Optional[str] = Field(None, min_length=2, max_length=100)
    contractor_name: Optional[str] = Field(None, min_length=2, max_length=180)
    budget: Optional[float] = Field(None, gt=0)
    budget_utilized: Optional[float] = Field(None, ge=0)
    start_date: Optional[date] = None
    expected_completion_date: Optional[date] = None
    actual_completion_date: Optional[date] = None
    description: Optional[str] = None
    status: Optional[ProjectStatus] = None
    resource_availability_score: Optional[int] = Field(None, ge=1, le=10)
    weather_impact_score: Optional[int] = Field(None, ge=0, le=10)
    historical_contractor_delay_days: Optional[int] = Field(None, ge=0, le=365)
    is_public: Optional[bool] = None
    member_assignments: Optional[list[ProjectMemberAssign]] = None


class ProjectMetricsSummary(BaseModel):
    overall_progress: float
    planned_progress: float
    schedule_variance: float
    budget_utilization_pct: float
    total_activities: int
    completed_activities: int
    delayed_activities: int
    total_milestones: int
    completed_milestones: int
    remaining_duration_days: int
    planned_duration_days: int
    elapsed_days: int
    latest_delay_risk: Optional[str] = None
    latest_predicted_delay_days: Optional[int] = None
    latest_estimated_completion_date: Optional[date] = None


class ProjectOut(BaseModel):
    id: int
    project_code: str
    name: str
    project_type: str
    location: str
    state: str
    district: str
    contractor_name: str
    budget: float
    budget_utilized: float
    start_date: date
    expected_completion_date: date
    actual_completion_date: Optional[date] = None
    description: Optional[str] = None
    status: str
    resource_availability_score: int
    weather_impact_score: int
    historical_contractor_delay_days: int
    is_public: bool
    created_at: datetime
    updated_at: datetime
    metrics: ProjectMetricsSummary
    members: list[ProjectMemberOut] = Field(default_factory=list)


# ---- Activity & Milestone Schemas ----

class ActivityCreate(BaseModel):
    project_id: int
    name: str = Field(..., min_length=2, max_length=200)
    description: Optional[str] = None
    planned_start_date: date
    planned_end_date: date
    actual_start_date: Optional[date] = None
    actual_end_date: Optional[date] = None
    planned_progress: float = Field(0.0, ge=0, le=100)
    actual_progress: float = Field(0.0, ge=0, le=100)
    weight: float = Field(1.0, gt=0, le=100)
    assigned_engineer_id: Optional[int] = None
    status: ActivityStatus = "Not Started"
    resource_info: Optional[str] = None


class ActivityUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=200)
    description: Optional[str] = None
    planned_start_date: Optional[date] = None
    planned_end_date: Optional[date] = None
    actual_start_date: Optional[date] = None
    actual_end_date: Optional[date] = None
    planned_progress: Optional[float] = Field(None, ge=0, le=100)
    actual_progress: Optional[float] = Field(None, ge=0, le=100)
    weight: Optional[float] = Field(None, gt=0, le=100)
    assigned_engineer_id: Optional[int] = None
    status: Optional[ActivityStatus] = None
    resource_info: Optional[str] = None


class ActivityOut(BaseModel):
    id: int
    activity_code: str
    project_id: int
    project_code: Optional[str] = None
    project_name: Optional[str] = None
    name: str
    description: Optional[str] = None
    planned_start_date: date
    planned_end_date: date
    actual_start_date: Optional[date] = None
    actual_end_date: Optional[date] = None
    planned_progress: float
    actual_progress: float
    computed_planned_progress: float
    weight: float
    assigned_engineer_id: Optional[int] = None
    assigned_engineer_name: Optional[str] = None
    status: str
    resource_info: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class MilestoneCreate(BaseModel):
    project_id: int
    title: str = Field(..., min_length=2, max_length=200)
    description: Optional[str] = None
    target_date: date
    actual_completion_date: Optional[date] = None
    completion_percentage: float = Field(0.0, ge=0, le=100)
    status: MilestoneStatus = "Pending"


class MilestoneUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=200)
    description: Optional[str] = None
    target_date: Optional[date] = None
    actual_completion_date: Optional[date] = None
    completion_percentage: Optional[float] = Field(None, ge=0, le=100)
    status: Optional[MilestoneStatus] = None


class MilestoneOut(BaseModel):
    id: int
    project_id: int
    project_code: Optional[str] = None
    project_name: Optional[str] = None
    title: str
    description: Optional[str] = None
    target_date: date
    actual_completion_date: Optional[date] = None
    completion_percentage: float
    status: str
    created_at: datetime


# ---- Progress Update Schemas ----

class ProgressCreate(BaseModel):
    project_id: int
    activity_id: int
    new_progress: float = Field(..., ge=0, le=100)
    remarks: Optional[str] = None
    resource_availability_score: Optional[int] = Field(None, ge=1, le=10)
    weather_impact_score: Optional[int] = Field(None, ge=0, le=10)
    budget_spent_delta: float = Field(0.0, ge=0)
    update_date: Optional[date] = None
    mark_delayed: bool = False


class ProgressUpdateOut(BaseModel):
    id: int
    project_id: int
    activity_id: int
    activity_name: Optional[str] = None
    updated_by: Optional[int] = None
    updated_by_name: Optional[str] = None
    previous_progress: float
    new_progress: float
    planned_progress_snapshot: float
    remarks: Optional[str] = None
    resource_availability_score: Optional[int] = None
    weather_impact_score: Optional[int] = None
    budget_spent_delta: float
    update_date: date
    created_at: datetime


# ---- Evidence Schemas ----

class EvidenceVerifyRequest(BaseModel):
    status: Literal["Approved", "Rejected"]
    verification_comment: Optional[str] = None


class EvidenceOut(BaseModel):
    id: int
    project_id: int
    project_code: Optional[str] = None
    project_name: Optional[str] = None
    activity_id: Optional[int] = None
    activity_name: Optional[str] = None
    uploaded_by: Optional[int] = None
    uploaded_by_name: Optional[str] = None
    file_name: str
    file_url: str
    mime_type: Optional[str] = None
    description: str
    status: str
    verified_by: Optional[int] = None
    verified_by_name: Optional[str] = None
    verification_comment: Optional[str] = None
    verified_at: Optional[datetime] = None
    created_at: datetime


# ---- ML Prediction Schemas ----

class MLPredictOverrides(BaseModel):
    resource_availability_score: Optional[int] = Field(None, ge=1, le=10)
    weather_impact_score: Optional[int] = Field(None, ge=0, le=10)
    historical_contractor_delay_days: Optional[int] = Field(None, ge=0, le=365)


class MLPredictionOut(BaseModel):
    id: int
    project_id: int
    project_code: Optional[str] = None
    project_name: Optional[str] = None
    delay_risk: str
    predicted_delay_days: int
    estimated_completion_date: date
    confidence_score: float
    prediction_uncertainty_days: int
    model_name: str
    input_features_json: dict[str, Any]
    contributing_factors_json: list[dict[str, Any]]
    created_at: datetime


# ---- Report (Gemini LLM) Schemas ----

class ReportGenerateRequest(BaseModel):
    report_type: ReportType = "risk_explanation"
    custom_focus: Optional[str] = Field(None, max_length=500)


class ProjectReportOut(BaseModel):
    id: int
    project_id: int
    project_code: Optional[str] = None
    project_name: Optional[str] = None
    generated_by: Optional[int] = None
    generated_by_name: Optional[str] = None
    report_type: str
    title: str
    content_markdown: str
    generation_mode: str
    model_used: Optional[str] = None
    metrics_snapshot_json: Optional[dict[str, Any]] = None
    created_at: datetime


# ---- Notification Schemas ----

class NotificationSendRequest(BaseModel):
    project_id: Optional[int] = None
    recipient_user_id: Optional[int] = None
    recipient_phone: Optional[str] = Field(None, max_length=30)
    channel: NotificationChannel = "SMS"
    event_type: str = Field("MANUAL_ALERT", max_length=80)
    title: str = Field(..., min_length=2, max_length=200)
    message: str = Field(..., min_length=2, max_length=1500)


class NotificationOut(BaseModel):
    id: int
    project_id: Optional[int] = None
    project_code: Optional[str] = None
    recipient_user_id: Optional[int] = None
    recipient_phone: Optional[str] = None
    channel: str
    event_type: str
    title: str
    message: str
    delivery_mode: str
    status: str
    provider_sid: Optional[str] = None
    error_message: Optional[str] = None
    is_read: bool
    created_at: datetime


# ---- Public Transparency Schemas (Strictly sanitized) ----

class PublicMilestoneOut(BaseModel):
    title: str
    target_date: date
    status: str
    completion_percentage: float


class PublicProjectOut(BaseModel):
    id: int
    project_code: str
    name: str
    project_type: str
    location: str
    state: str
    district: str
    start_date: date
    expected_completion_date: date
    actual_completion_date: Optional[date] = None
    description: Optional[str] = None
    status: str
    overall_progress: float
    planned_progress: float
    schedule_variance: float
    remaining_duration_days: int
    milestones: list[PublicMilestoneOut] = Field(default_factory=list)
    progress_trend: list[dict[str, Any]] = Field(default_factory=list)
