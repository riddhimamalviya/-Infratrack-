"""Authentication and User Management API routes."""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth.security import (
    create_access_token,
    get_current_user,
    hash_password,
    record_audit_log,
    require_roles,
    verify_password,
)
from ..database.session import get_db
from ..models.entities import User
from ..schemas.schemas import (
    ForgotPasswordRequest,
    ProfileUpdate,
    ResetPasswordRequest,
    TokenResponse,
    UserLogin,
    UserOut,
    UserRegister,
    UserUpdateAdmin,
)

router = APIRouter(prefix="/api", tags=["Authentication & Users"])


@router.post("/auth/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_user(payload: UserRegister, request: Request, db: Session = Depends(get_db)):
    existing = db.scalar(select(User).where(User.email == payload.email.lower()))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    requested_role = payload.role
    if requested_role == "Admin":
        admin_exists = db.scalar(select(User.id).where(User.role == "Admin"))
        if admin_exists is not None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Admin accounts can only be provisioned by an existing Administrator.",
            )

    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email.lower().strip(),
        phone=payload.phone.strip() if payload.phone else None,
        password_hash=hash_password(payload.password),
        role=requested_role,
        department=payload.department.strip() if payload.department else None,
        is_active=True,
    )
    db.add(user)
    db.flush()
    record_audit_log(
        db,
        user_id=user.id,
        action="USER_REGISTERED",
        entity_type="user",
        entity_id=user.id,
        details=f"Registered with role {user.role}",
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(user)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/auth/login", response_model=TokenResponse)
def login_user(payload: UserLogin, request: Request, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower().strip()))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated. Contact an administrator.",
        )

    record_audit_log(
        db,
        user_id=user.id,
        action="USER_LOGIN",
        entity_type="user",
        entity_id=user.id,
        details=f"User {user.email} signed in",
        ip_address=request.client.host if request.client else None,
    )
    db.commit()

    token = create_access_token(user)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return UserOut.model_validate(current_user)


@router.put("/auth/profile", response_model=UserOut)
def update_profile(
    payload: ProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone.strip() or None
    if payload.department is not None:
        current_user.department = payload.department.strip() or None

    db.commit()
    db.refresh(current_user)
    return UserOut.model_validate(current_user)


@router.post("/auth/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower().strip()))
    if not user:
        return {
            "message": "If an account exists for that email, a password reset code has been generated.",
            "simulation_mode": True,
        }

    raw_token = secrets.token_hex(4).upper()
    user.reset_token_hash = hash_password(raw_token)
    user.reset_token_expires_at = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(minutes=30)
    record_audit_log(
        db,
        user_id=user.id,
        action="PASSWORD_RESET_REQUESTED",
        entity_type="user",
        entity_id=user.id,
        details="Generated time-limited password reset code",
    )
    db.commit()

    return {
        "message": "Password reset code generated (valid for 30 minutes). Email delivery is in local simulation mode.",
        "simulation_mode": True,
        "demo_reset_token": raw_token,
    }


@router.post("/auth/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower().strip()))
    if not user or not user.reset_token_hash or not user.reset_token_expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset request.",
        )

    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    if user.reset_token_expires_at < now_naive:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reset code has expired. Please request a new one.",
        )

    if not verify_password(payload.reset_token.strip().upper(), user.reset_token_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid reset code.",
        )

    user.password_hash = hash_password(payload.new_password)
    user.reset_token_hash = None
    user.reset_token_expires_at = None
    record_audit_log(
        db,
        user_id=user.id,
        action="PASSWORD_RESET_COMPLETED",
        entity_type="user",
        entity_id=user.id,
    )
    db.commit()
    return {"message": "Password updated successfully. You can now sign in with your new password."}


@router.get("/users", response_model=list[UserOut])
def list_users(
    current_user: User = Depends(require_roles("Admin", "Project Manager", "Site Engineer")),
    db: Session = Depends(get_db),
):
    users = db.scalars(select(User).order_by(User.id.asc())).all()
    return [UserOut.model_validate(u) for u in users]


@router.put("/users/{user_id}", response_model=UserOut)
def admin_update_user(
    user_id: int,
    payload: UserUpdateAdmin,
    current_user: User = Depends(require_roles("Admin")),
    db: Session = Depends(get_db),
):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if payload.role is not None:
        target.role = payload.role
    if payload.is_active is not None:
        target.is_active = payload.is_active
    if payload.department is not None:
        target.department = payload.department.strip() or None

    record_audit_log(
        db,
        user_id=current_user.id,
        action="USER_UPDATED_BY_ADMIN",
        entity_type="user",
        entity_id=target.id,
        details=f"role={target.role}, active={target.is_active}",
    )
    db.commit()
    db.refresh(target)
    return UserOut.model_validate(target)
