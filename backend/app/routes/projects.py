"""Project Management API routes."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..auth.security import get_current_user, record_audit_log, require_roles
from ..database.session import get_db
from ..models.entities import Project, ProjectMember, User
from ..schemas.schemas import (
    ProjectCreate,
    ProjectMemberOut,
    ProjectMetricsSummary,
    ProjectOut,
    ProjectUpdate,
)
from ..services.progress_service import compute_project_metrics

router = APIRouter(prefix="/api/projects", tags=["Projects"])


def _generate_unique_project_code(db: Session) -> str:
    existing_codes = db.scalars(select(Project.project_code)).all()
    max_num = 100
    for code in existing_codes:
        if code.startswith("INFRA-"):
            suffix = code.split("-", 1)[1]
            if suffix.isdigit():
                max_num = max(max_num, int(suffix))
    candidate = f"INFRA-{max_num + 1}"
    while db.scalar(select(Project.id).where(Project.project_code == candidate)) is not None:
        max_num += 1
        candidate = f"INFRA-{max_num + 1}"
    return candidate


def _serialize_project(db: Session, project: Project) -> ProjectOut:
    metrics = compute_project_metrics(db, project)
    members_rows = db.execute(
        select(ProjectMember, User)
        .join(User, ProjectMember.user_id == User.id)
        .where(ProjectMember.project_id == project.id)
    ).all()

    members_out = [
        ProjectMemberOut(
            id=pm.id,
            user_id=u.id,
            full_name=u.full_name,
            email=u.email,
            role=u.role,
            assignment_role=pm.assignment_role,
            assigned_at=pm.assigned_at,
        )
        for pm, u in members_rows
    ]

    return ProjectOut(
        id=project.id,
        project_code=project.project_code,
        name=project.name,
        project_type=project.project_type,
        location=project.location,
        state=project.state,
        district=project.district,
        contractor_name=project.contractor_name,
        budget=float(project.budget),
        budget_utilized=float(project.budget_utilized),
        start_date=project.start_date,
        expected_completion_date=project.expected_completion_date,
        actual_completion_date=project.actual_completion_date,
        description=project.description,
        status=project.status,
        resource_availability_score=project.resource_availability_score,
        weather_impact_score=project.weather_impact_score,
        historical_contractor_delay_days=project.historical_contractor_delay_days,
        is_public=project.is_public,
        created_at=project.created_at,
        updated_at=project.updated_at,
        metrics=ProjectMetricsSummary(**metrics),
        members=members_out,
    )


@router.get("", response_model=list[ProjectOut])
def list_projects(
    search: Optional[str] = Query(None),
    project_type: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    state: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Project).order_by(Project.id.desc())

    if current_user.role == "Public Viewer":
        stmt = stmt.where(Project.is_public.is_(True))

    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Project.name.ilike(pattern),
                Project.project_code.ilike(pattern),
                Project.location.ilike(pattern),
                Project.district.ilike(pattern),
                Project.state.ilike(pattern),
            )
        )
    if project_type:
        stmt = stmt.where(Project.project_type == project_type)
    if status_filter:
        stmt = stmt.where(Project.status == status_filter)
    if state:
        stmt = stmt.where(Project.state.ilike(f"%{state.strip()}%"))

    projects = db.scalars(stmt).all()
    return [_serialize_project(db, p) for p in projects]


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    request: Request,
    current_user: User = Depends(require_roles("Admin", "Project Manager")),
    db: Session = Depends(get_db),
):
    if payload.expected_completion_date < payload.start_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Expected completion date cannot be earlier than start date.",
        )

    project_code = _generate_unique_project_code(db)
    project = Project(
        project_code=project_code,
        name=payload.name.strip(),
        project_type=payload.project_type,
        location=payload.location.strip(),
        state=payload.state.strip(),
        district=payload.district.strip(),
        contractor_name=payload.contractor_name.strip(),
        budget=payload.budget,
        budget_utilized=payload.budget_utilized,
        start_date=payload.start_date,
        expected_completion_date=payload.expected_completion_date,
        actual_completion_date=payload.actual_completion_date,
        description=payload.description,
        status=payload.status,
        resource_availability_score=payload.resource_availability_score,
        weather_impact_score=payload.weather_impact_score,
        historical_contractor_delay_days=payload.historical_contractor_delay_days,
        is_public=payload.is_public,
        created_by=current_user.id,
    )
    db.add(project)
    db.flush()

    assigned_user_ids: set[int] = set()
    for member in payload.member_assignments:
        target_user = db.get(User, member.user_id)
        if not target_user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Assigned user ID {member.user_id} does not exist.",
            )
        if member.user_id not in assigned_user_ids:
            db.add(
                ProjectMember(
                    project_id=project.id,
                    user_id=member.user_id,
                    assignment_role=member.assignment_role,
                )
            )
            assigned_user_ids.add(member.user_id)

    if current_user.role == "Project Manager" and current_user.id not in assigned_user_ids:
        db.add(
            ProjectMember(
                project_id=project.id,
                user_id=current_user.id,
                assignment_role="Project Manager",
            )
        )

    record_audit_log(
        db,
        user_id=current_user.id,
        action="PROJECT_CREATED",
        entity_type="project",
        entity_id=project.project_code,
        details=f"Created project {project.name}",
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(project)
    return _serialize_project(db, project)


@router.get("/{project_id}", response_model=ProjectOut)
def get_project(
    project_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    if current_user.role == "Public Viewer" and not project.is_public:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    return _serialize_project(db, project)


@router.put("/{project_id}", response_model=ProjectOut)
def update_project(
    project_id: int,
    payload: ProjectUpdate,
    request: Request,
    current_user: User = Depends(require_roles("Admin", "Project Manager")),
    db: Session = Depends(get_db),
):
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    update_data = payload.model_dump(exclude_unset=True, exclude={"member_assignments"})
    new_start = update_data.get("start_date", project.start_date)
    new_expected = update_data.get("expected_completion_date", project.expected_completion_date)
    if new_expected < new_start:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Expected completion date cannot be earlier than start date.",
        )

    for key, val in update_data.items():
        setattr(project, key, val)

    if payload.member_assignments is not None:
        db.query(ProjectMember).filter(ProjectMember.project_id == project.id).delete()
        seen_users: set[int] = set()
        for m in payload.member_assignments:
            if not db.get(User, m.user_id):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Assigned user ID {m.user_id} does not exist.",
                )
            if m.user_id not in seen_users:
                db.add(
                    ProjectMember(
                        project_id=project.id,
                        user_id=m.user_id,
                        assignment_role=m.assignment_role,
                    )
                )
                seen_users.add(m.user_id)

    record_audit_log(
        db,
        user_id=current_user.id,
        action="PROJECT_UPDATED",
        entity_type="project",
        entity_id=project.project_code,
        details=f"Updated project fields: {', '.join(update_data.keys())}",
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(project)
    return _serialize_project(db, project)


@router.delete("/{project_id}", status_code=status.HTTP_200_OK)
def delete_project(
    project_id: int,
    request: Request,
    current_user: User = Depends(require_roles("Admin", "Project Manager")),
    db: Session = Depends(get_db),
):
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    if current_user.role == "Project Manager" and project.created_by != current_user.id:
        is_pm = db.scalar(
            select(ProjectMember.id).where(
                ProjectMember.project_id == project.id,
                ProjectMember.user_id == current_user.id,
                ProjectMember.assignment_role == "Project Manager",
            )
        )
        if not is_pm:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Project Managers can only delete projects they manage or created.",
            )

    code = project.project_code
    db.delete(project)
    record_audit_log(
        db,
        user_id=current_user.id,
        action="PROJECT_DELETED",
        entity_type="project",
        entity_id=code,
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    return {"message": f"Project {code} deleted successfully."}
