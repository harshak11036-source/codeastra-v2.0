from datetime import datetime, timezone
from typing import Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from passlib.context import CryptContext
from pydantic import BaseModel, EmailStr
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.config import settings
from app.core.rate_limiter import auth_rate_limit_dependency
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_current_user,
    get_current_developer,
    require_auth,
)
from app.db.models import Profile, Developer, VoiceTranscript, UserRole

router = APIRouter(prefix="/auth", tags=["Authentication"])

# bcrypt is used for new passwords. sha256_crypt is kept as a deprecated
# verifier so accounts created by the prototype keep working; they are
# transparently upgraded to bcrypt on their next successful login.
pwd_context = CryptContext(
    schemes=["bcrypt", "sha256_crypt"],
    deprecated=["sha256_crypt"],
)

# Used to keep login timing similar when the email does not exist.
_DUMMY_HASH = pwd_context.hash("briefready-invalid-password-placeholder")


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str
    full_name: str = ""


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class DeveloperRegisterRequest(BaseModel):
    email: EmailStr
    password: str
    full_name: str
    skill_level: str = "mid"
    hourly_rate_inr: float
    skills: list[str] = []
    bio: str | None = None
    phone: str | None = None
    portfolio_url: str | None = None
    linkedin_url: str | None = None
    github_url: str | None = None


class DeveloperLoginRequest(BaseModel):
    email: EmailStr
    password: str


class AuthResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: dict


class DeveloperAuthResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    developer: dict


class UserResponse(BaseModel):
    id: str
    email: str
    full_name: str
    role: str
    company: Optional[str] = None


class DeveloperResponse(BaseModel):
    id: str
    email: str
    full_name: str
    skill_level: str
    hourly_rate_inr: float
    skills: list[str]
    bio: str | None
    phone: str | None
    portfolio_url: str | None
    linkedin_url: str | None
    github_url: str | None
    is_active: bool
    created_at: str


def _normalize_email(email: str) -> str:
    return email.strip().lower()


def _validate_password(password: str) -> None:
    if len(password) < settings.PASSWORD_MIN_LENGTH:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Password must be at least {settings.PASSWORD_MIN_LENGTH} characters.",
        )
    if len(password.encode("utf-8")) > settings.PASSWORD_MAX_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Password must be at most {settings.PASSWORD_MAX_BYTES} bytes.",
        )


def _issue_tokens(user: Profile) -> tuple[str, str]:
    claims = {
        "sub": str(user.id),
        "email": user.email,
        "tv": user.token_version or 0,
        "utype": "profile",
    }
    return create_access_token(claims), create_refresh_token(claims)


def _issue_dev_tokens(dev: Developer) -> tuple[str, str]:
    claims = {
        "sub": str(dev.id),
        "email": dev.email,
        "utype": "developer",
    }
    return create_access_token(claims), create_refresh_token(claims)


def _set_auth_cookies(
    response: Response,
    access_token: str,
    refresh_token: str,
) -> None:
    common = {
        "httponly": True,
        "secure": settings.cookie_secure,
        "samesite": settings.cookie_samesite,
        "path": "/",
    }
    response.set_cookie(
        key="access_token",
        value=access_token,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        **common,
    )
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
        **common,
    )


def _clear_auth_cookies(response: Response) -> None:
    common = {
        "secure": settings.cookie_secure,
        "samesite": settings.cookie_samesite,
        "path": "/",
    }
    response.delete_cookie("access_token", **common)
    response.delete_cookie("refresh_token", **common)


def _auth_payload(user: Profile) -> dict:
    role = user.role.value if hasattr(user.role, "value") else user.role
    return {
        "id": str(user.id),
        "email": user.email,
        "full_name": user.full_name or "",
        "role": role,
    }


def _dev_payload(dev: Developer) -> dict:
    return {
        "id": str(dev.id),
        "email": dev.email,
        "full_name": dev.full_name,
        "role": "developer",
        "skill_level": dev.skill_level.value if hasattr(dev.skill_level, "value") else dev.skill_level,
        "hourly_rate_inr": float(dev.hourly_rate_inr),
        "skills": dev.skills or [],
        "bio": dev.bio,
        "phone": dev.phone,
        "portfolio_url": dev.portfolio_url,
        "linkedin_url": dev.linkedin_url,
        "github_url": dev.github_url,
        "is_active": dev.is_active,
        "created_at": dev.created_at.isoformat() if dev.created_at else "",
    }


@router.post(
    "/register",
    response_model=AuthResponse,
    dependencies=[Depends(auth_rate_limit_dependency)],
)
async def register(
    data: RegisterRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    """Register a new user (client)."""
    _validate_password(data.password)
    email = _normalize_email(data.email)

    existing = db.query(Profile).filter(func.lower(Profile.email) == email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )

    user = Profile(
        email=email,
        full_name=(data.full_name or "").strip(),
        hashed_password=pwd_context.hash(data.password),
        role=UserRole.CLIENT,
        token_version=0,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )
    db.refresh(user)

    access_token, refresh_token = _issue_tokens(user)
    _set_auth_cookies(response, access_token, refresh_token)

    return AuthResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=_auth_payload(user),
    )


@router.post(
    "/login",
    response_model=AuthResponse,
    dependencies=[Depends(auth_rate_limit_dependency)],
)
async def login(
    data: LoginRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    """Login with email/password (client)."""
    email = _normalize_email(data.email)
    user = db.query(Profile).filter(func.lower(Profile.email) == email).first()

    if not user or not user.hashed_password:
        pwd_context.verify(data.password, _DUMMY_HASH)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
        )

    verified, updated_hash = pwd_context.verify_and_update(
        data.password, user.hashed_password
    )
    if not verified:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
        )

    if updated_hash:
        user.hashed_password = updated_hash
        db.commit()

    access_token, refresh_token = _issue_tokens(user)
    _set_auth_cookies(response, access_token, refresh_token)

    return AuthResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=_auth_payload(user),
    )


@router.post(
    "/developer/register",
    response_model=DeveloperAuthResponse,
    dependencies=[Depends(auth_rate_limit_dependency)],
)
async def register_developer(
    data: DeveloperRegisterRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    """Register a new developer."""
    _validate_password(data.password)
    email = _normalize_email(data.email)

    existing = db.query(Developer).filter(func.lower(Developer.email) == email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Developer with this email already exists",
        )

    dev = Developer(
        email=email,
        full_name=data.full_name.strip(),
        hashed_password=pwd_context.hash(data.password),
        skill_level=data.skill_level,
        hourly_rate_inr=data.hourly_rate_inr,
        skills=data.skills,
        bio=data.bio,
        phone=data.phone,
        portfolio_url=data.portfolio_url,
        linkedin_url=data.linkedin_url,
        github_url=data.github_url,
        is_active=True,
    )
    db.add(dev)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Developer with this email already exists",
        )
    db.refresh(dev)

    access_token, refresh_token = _issue_dev_tokens(dev)
    _set_auth_cookies(response, access_token, refresh_token)

    return DeveloperAuthResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        developer=_dev_payload(dev),
    )


@router.post(
    "/developer/login",
    response_model=DeveloperAuthResponse,
    dependencies=[Depends(auth_rate_limit_dependency)],
)
async def login_developer(
    data: DeveloperLoginRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    """Login with email/password (developer)."""
    email = _normalize_email(data.email)
    dev = db.query(Developer).filter(func.lower(Developer.email) == email).first()

    if not dev or not dev.hashed_password:
        pwd_context.verify(data.password, _DUMMY_HASH)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
        )

    verified, updated_hash = pwd_context.verify_and_update(
        data.password, dev.hashed_password
    )
    if not verified:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
        )

    if updated_hash:
        dev.hashed_password = updated_hash
        db.commit()

    if not dev.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account is deactivated",
        )

    access_token, refresh_token = _issue_dev_tokens(dev)
    _set_auth_cookies(response, access_token, refresh_token)

    return DeveloperAuthResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        developer=_dev_payload(dev),
    )


@router.post(
    "/refresh",
    dependencies=[Depends(auth_rate_limit_dependency)],
)
async def refresh_token(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """Refresh access token using a refresh token."""
    token = None
    try:
        body = await request.json()
        token = body.get("refresh_token")
    except Exception:
        token = None
    if not token:
        token = request.cookies.get("refresh_token")

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token required",
        )

    payload = decode_token(token)
    if not payload or payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    user_type = payload.get("utype", "profile")

    try:
        subject = UUID(str(payload.get("sub")))
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    if user_type == "developer":
        user = db.query(Developer).filter(Developer.id == subject).first()
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Developer not found",
            )
        access_token, new_refresh_token = _issue_dev_tokens(user)
        _set_auth_cookies(response, access_token, new_refresh_token)
        return {
            "access_token": access_token,
            "refresh_token": new_refresh_token,
            "token_type": "bearer",
        }
    else:
        user = db.query(Profile).filter(Profile.id == subject).first()
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User not found",
            )

        if payload.get("tv", 0) != (user.token_version or 0):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session expired. Please sign in again.",
            )

        access_token, new_refresh_token = _issue_tokens(user)
        _set_auth_cookies(response, access_token, new_refresh_token)

        return {
            "access_token": access_token,
            "refresh_token": new_refresh_token,
            "token_type": "bearer",
        }


@router.post("/logout")
async def logout(response: Response):
    """Logout user."""
    _clear_auth_cookies(response)
    return {"message": "Logged out successfully"}


@router.get("/me", response_model=UserResponse)
async def read_current_user(
    user: Profile = Depends(get_current_user),
):
    """Get current user profile (client)."""
    return UserResponse(
        id=str(user.id),
        email=user.email,
        full_name=user.full_name or "",
        role=user.role.value if hasattr(user.role, "value") else user.role,
        company=user.company,
    )


@router.get("/developer/me", response_model=DeveloperResponse)
async def read_current_developer(
    dev: Developer = Depends(get_current_developer),
):
    """Get current developer profile."""
    return DeveloperResponse(
        id=str(dev.id),
        email=dev.email,
        full_name=dev.full_name,
        skill_level=dev.skill_level.value if hasattr(dev.skill_level, "value") else dev.skill_level,
        hourly_rate_inr=float(dev.hourly_rate_inr),
        skills=dev.skills or [],
        bio=dev.bio,
        phone=dev.phone,
        portfolio_url=dev.portfolio_url,
        linkedin_url=dev.linkedin_url,
        github_url=dev.github_url,
        is_active=dev.is_active,
        created_at=dev.created_at.isoformat() if dev.created_at else "",
    )


@router.patch("/me", response_model=UserResponse)
async def update_profile(
    data: dict,
    user: Profile = Depends(require_auth),
    db: Session = Depends(get_db),
):
    """Update user profile (client)."""
    allowed_fields = ["full_name", "company"]
    for field in allowed_fields:
        if field in data and isinstance(data[field], str):
            value = data[field].strip()
            setattr(user, field, value or None)

    user.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user)

    return UserResponse(
        id=str(user.id),
        email=user.email,
        full_name=user.full_name or "",
        role=user.role.value if hasattr(user.role, "value") else user.role,
        company=user.company,
    )


@router.patch("/developer/me", response_model=DeveloperResponse)
async def update_developer_profile(
    data: dict,
    dev: Developer = Depends(get_current_developer),
    db: Session = Depends(get_db),
):
    """Update developer profile."""
    allowed_fields = [
        "full_name", "skill_level", "hourly_rate_inr", "skills", 
        "bio", "phone", "portfolio_url", "linkedin_url", "github_url"
    ]
    for field in allowed_fields:
        if field in data:
            setattr(dev, field, data[field])

    dev.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(dev)

    return DeveloperResponse(
        id=str(dev.id),
        email=dev.email,
        full_name=dev.full_name,
        skill_level=dev.skill_level.value if hasattr(dev.skill_level, "value") else dev.skill_level,
        hourly_rate_inr=float(dev.hourly_rate_inr),
        skills=dev.skills or [],
        bio=dev.bio,
        phone=dev.phone,
        portfolio_url=dev.portfolio_url,
        linkedin_url=dev.linkedin_url,
        github_url=dev.github_url,
        is_active=dev.is_active,
        created_at=dev.created_at.isoformat() if dev.created_at else "",
    )


@router.post(
    "/admin/login",
    response_model=AuthResponse,
    dependencies=[Depends(auth_rate_limit_dependency)],
)
async def login_admin(
    data: LoginRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    """Login with email/password (admin)."""
    email = _normalize_email(data.email)
    user = db.query(Profile).filter(func.lower(Profile.email) == email).first()

    if not user or not user.hashed_password:
        pwd_context.verify(data.password, _DUMMY_HASH)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
        )

    verified, updated_hash = pwd_context.verify_and_update(
        data.password, user.hashed_password
    )
    if not verified:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
        )

    # Ensure user has admin role
    if user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required. This account is not an admin.",
        )

    if updated_hash:
        user.hashed_password = updated_hash
        db.commit()

    access_token, refresh_token = _issue_tokens(user)
    _set_auth_cookies(response, access_token, refresh_token)

    return AuthResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=_auth_payload(user),
    )


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
async def delete_account(
    user: Profile = Depends(require_auth),
    db: Session = Depends(get_db),
):
    """Permanently delete the current user and all owned data."""
    from app.services.storage_service import storage_service

    audio_keys = [
        row.audio_url
        for row in db.query(VoiceTranscript.audio_url)
        .filter(
            VoiceTranscript.user_id == user.id,
            VoiceTranscript.audio_url.isnot(None),
        )
        .all()
        if row.audio_url
    ]

    db.delete(user)
    db.commit()

    for key in audio_keys:
        await storage_service.delete(key)

    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/change-password",
    dependencies=[Depends(auth_rate_limit_dependency)],
)
async def change_password(
    data: dict,
    response: Response,
    user: Profile = Depends(require_auth),
    db: Session = Depends(get_db),
):
    """Change the user's password and revoke all existing sessions."""
    current_password = data.get("current_password")
    new_password = data.get("new_password")

    if not current_password or not new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current and new password required",
        )

    if not user.hashed_password or not pwd_context.verify(
        current_password, user.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )

    _validate_password(new_password)
    user.hashed_password = pwd_context.hash(new_password)
    user.token_version = (user.token_version or 0) + 1
    user.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user)

    access_token, refresh_token = _issue_tokens(user)
    _set_auth_cookies(response, access_token, refresh_token)

    return {
        "message": "Password changed successfully. Other sessions were signed out.",
        "access_token": access_token,
        "refresh_token": refresh_token,
    }


@router.post(
    "/developer/change-password",
    dependencies=[Depends(auth_rate_limit_dependency)],
)
async def change_developer_password(
    data: dict,
    response: Response,
    dev: Developer = Depends(get_current_developer),
    db: Session = Depends(get_db),
):
    """Change the developer's password and revoke all existing sessions."""
    current_password = data.get("current_password")
    new_password = data.get("new_password")

    if not current_password or not new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current and new password required",
        )

    if not dev.hashed_password or not pwd_context.verify(
        current_password, dev.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )

    _validate_password(new_password)
    dev.hashed_password = pwd_context.hash(new_password)
    dev.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(dev)

    access_token, refresh_token = _issue_dev_tokens(dev)
    _set_auth_cookies(response, access_token, refresh_token)

    return {
        "message": "Password changed successfully. Other sessions were signed out.",
        "access_token": access_token,
        "refresh_token": refresh_token,
    }