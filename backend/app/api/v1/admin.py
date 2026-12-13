"""Admin / owner console API.

Every endpoint in this router is restricted to profiles whose role is
``admin``. The console provides company-wide visibility: accounts,
developers, projects, and consultations.
"""
from datetime import datetime
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import desc, func, or_
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.security import require_admin
from app.db.models import (
    ChecklistItem,
    Consultation,
    ConsultationStatus,
    Constraint,
    Developer,
    ExtractedItem,
    Feedback,
    FeedbackStatus,
    Profile,
    Project,
    Question,
    UserRole,
)
from app.services.notification_service import (
    notify_developer,
    notify_profile,
)

router = APIRouter(prefix="/admin", tags=["Admin"])


def _enum_value(value) -> Optional[str]:
    if value is None:
        return None
    return value.value if hasattr(value, "value") else str(value)


def _iso(value: Optional[datetime]) -> Optional[str]:
    return value.isoformat() if value else None


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------

class AdminUserResponse(BaseModel):
    id: str
    email: str
    full_name: str
    role: str
    company: Optional[str] = None
    created_at: Optional[str] = None


class AdminUserUpdate(BaseModel):
    role: str


class AdminDeveloperResponse(BaseModel):
    id: str
    email: str
    full_name: str
    skill_level: Optional[str] = None
    hourly_rate_inr: float
    skills: List[str] = []
    is_active: bool
    created_at: Optional[str] = None
    assigned_items: int = 0
    consultations: int = 0


class AdminDeveloperUpdate(BaseModel):
    is_active: Optional[bool] = None
    skill_level: Optional[str] = None
    hourly_rate_inr: Optional[float] = None


class AdminProjectResponse(BaseModel):
    id: str
    title: str
    status: str
    owner_name: str
    owner_email: str
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class AdminConsultationResponse(BaseModel):
    id: str
    project_id: str
    project_title: str
    client_name: str
    client_email: str
    developer_name: Optional[str] = None
    developer_email: Optional[str] = None
    preferred_date: Optional[str] = None
    preferred_time: str
    status: str
    meeting_link: Optional[str] = None
    created_at: Optional[str] = None


class AdminConsultationUpdate(BaseModel):
    """Approve (confirmed) or reject (declined) a meeting request, or cancel."""
    status: Optional[str] = None  # requested | confirmed | declined | completed | cancelled
    meeting_link: Optional[str] = None


class AdminAssignmentUpdate(BaseModel):
    """Assign (or reassign) a checklist task to a developer."""
    assigned_dev_id: UUID


class AdminStatsResponse(BaseModel):
    users: dict
    developers: dict
    projects: dict
    consultations: dict
    feedback: dict


# ---------------------------------------------------------------------------
# Overview
# ---------------------------------------------------------------------------

@router.get("/stats", response_model=AdminStatsResponse)
async def admin_stats(
    _: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    role_counts = dict(
        db.query(Profile.role, func.count(Profile.id)).group_by(Profile.role).all()
    )
    status_counts = dict(
        db.query(Project.status, func.count(Project.id)).group_by(Project.status).all()
    )
    return {
        "users": {
            "total": db.query(Profile).count(),
            "clients": role_counts.get(UserRole.CLIENT, 0),
            "admins": role_counts.get(UserRole.ADMIN, 0),
        },
        "developers": {
            "total": db.query(Developer).count(),
            "active": db.query(Developer).filter(Developer.is_active.is_(True)).count(),
        },
        "projects": {
            "total": db.query(Project).count(),
            "by_status": {_enum_value(k): v for k, v in status_counts.items()},
        },
        "consultations": {
            "total": db.query(Consultation).count(),
            "open": db.query(Consultation)
            .filter(Consultation.status.in_(["requested", "confirmed"]))
            .count(),
        },
        "feedback": {
            "total": db.query(Feedback).count(),
            "open": db.query(Feedback)
            .filter(Feedback.status == FeedbackStatus.OPEN)
            .count(),
        },
    }


# ---------------------------------------------------------------------------
# Users
# ---------------------------------------------------------------------------

@router.get("/users", response_model=List[AdminUserResponse])
async def list_users(
    role: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    _: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = db.query(Profile)
    if role:
        query = query.filter(Profile.role == role)
    if search:
        pattern = f"%{search.strip().lower()}%"
        query = query.filter(
            or_(
                func.lower(Profile.email).like(pattern),
                func.lower(Profile.full_name).like(pattern),
            )
        )

    users = query.order_by(desc(Profile.created_at)).all()
    return [
        AdminUserResponse(
            id=str(user.id),
            email=user.email,
            full_name=user.full_name or "",
            role=_enum_value(user.role) or "client",
            company=user.company,
            created_at=_iso(user.created_at),
        )
        for user in users
    ]


@router.patch("/users/{user_id}", response_model=AdminUserResponse)
async def update_user_role(
    user_id: UUID,
    data: AdminUserUpdate,
    admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = db.query(Profile).filter(Profile.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="User not found"
        )

    if data.role not in ("client", "admin"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Role must be 'client' or 'admin'",
        )

    if user.id == admin.id and data.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot remove your own admin access",
        )

    user.role = UserRole(data.role)
    notify_profile(
        db,
        user.id,
        "Account role updated",
        f"An admin changed your account role to {data.role}. "
        "Your workspace and access now follow that role.",
        "/settings",
    )
    db.commit()
    db.refresh(user)

    return AdminUserResponse(
        id=str(user.id),
        email=user.email,
        full_name=user.full_name or "",
        role=_enum_value(user.role) or "client",
        company=user.company,
        created_at=_iso(user.created_at),
    )


# ---------------------------------------------------------------------------
# Developers
# ---------------------------------------------------------------------------

def _admin_developer(db: Session, dev: Developer) -> AdminDeveloperResponse:
    return AdminDeveloperResponse(
        id=str(dev.id),
        email=dev.email,
        full_name=dev.full_name,
        skill_level=_enum_value(dev.skill_level),
        hourly_rate_inr=float(dev.hourly_rate_inr or 0),
        skills=dev.skills or [],
        is_active=bool(dev.is_active),
        created_at=_iso(dev.created_at),
        assigned_items=db.query(ChecklistItem)
        .filter(ChecklistItem.assigned_dev_id == dev.id)
        .count(),
        consultations=db.query(Consultation)
        .filter(Consultation.developer_id == dev.id)
        .count(),
    )


@router.get("/developers", response_model=List[AdminDeveloperResponse])
async def list_developers(
    _: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    developers = db.query(Developer).order_by(desc(Developer.created_at)).all()
    return [_admin_developer(db, dev) for dev in developers]


@router.patch("/developers/{developer_id}", response_model=AdminDeveloperResponse)
async def update_developer(
    developer_id: UUID,
    data: AdminDeveloperUpdate,
    _: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    dev = db.query(Developer).filter(Developer.id == developer_id).first()
    if not dev:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Developer not found"
        )

    if data.is_active is not None:
        dev.is_active = data.is_active
    if data.skill_level is not None:
        dev.skill_level = data.skill_level
    if data.hourly_rate_inr is not None:
        dev.hourly_rate_inr = data.hourly_rate_inr

    details = []
    if data.is_active is not None:
        details.append(f"account {'activated' if data.is_active else 'deactivated'}")
    if data.skill_level is not None:
        details.append(f"skill level set to {data.skill_level}")
    if data.hourly_rate_inr is not None:
        details.append(f"hourly rate set to ₹{data.hourly_rate_inr}")
    if details:
        notify_developer(
            db,
            dev.id,
            "Profile updated by admin",
            "An admin updated your developer profile: " + ", ".join(details) + ".",
            "/settings",
        )

    db.commit()
    db.refresh(dev)
    return _admin_developer(db, dev)


# ---------------------------------------------------------------------------
# Projects
# ---------------------------------------------------------------------------

@router.get("/projects", response_model=List[AdminProjectResponse])
async def list_projects(
    status_filter: Optional[str] = Query(None, alias="status"),
    _: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = db.query(Project)
    if status_filter:
        query = query.filter(Project.status == status_filter)

    projects = query.order_by(desc(Project.updated_at)).all()
    return [
        AdminProjectResponse(
            id=str(project.id),
            title=project.title,
            status=_enum_value(project.status) or "",
            owner_name=(project.owner.full_name if project.owner else "") or "",
            owner_email=(project.owner.email if project.owner else "") or "",
            created_at=_iso(project.created_at),
            updated_at=_iso(project.updated_at),
        )
        for project in projects
    ]


@router.get("/projects/{project_id}")
async def get_project_detail(
    project_id: UUID,
    _: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Project not found"
        )

    extracted = (
        db.query(ExtractedItem)
        .filter(ExtractedItem.project_id == project.id)
        .order_by(ExtractedItem.position)
        .all()
    )
    questions = (
        db.query(Question)
        .filter(Question.project_id == project.id)
        .order_by(Question.created_at)
        .all()
    )
    checklist = (
        db.query(ChecklistItem)
        .filter(ChecklistItem.project_id == project.id)
        .order_by(desc(ChecklistItem.priority))
        .all()
    )
    constraints = (
        db.query(Constraint).filter(Constraint.project_id == project.id).all()
    )

    return {
        "id": str(project.id),
        "title": project.title,
        "original_request": project.original_request,
        "status": _enum_value(project.status),
        "owner": {
            "id": str(project.owner.id) if project.owner else None,
            "name": (project.owner.full_name if project.owner else "") or "",
            "email": (project.owner.email if project.owner else "") or "",
        },
        "created_at": _iso(project.created_at),
        "updated_at": _iso(project.updated_at),
        "extracted_items": [
            {
                "id": str(item.id),
                "category": _enum_value(item.category),
                "label": _enum_value(item.label),
                "content": item.content,
            }
            for item in extracted
        ],
        "questions": [
            {
                "id": str(q.id),
                "question_text": q.question_text,
                "question_type": _enum_value(q.question_type),
                "answer": q.answer,
            }
            for q in questions
        ],
        "checklist_items": [
            {
                "id": str(item.id),
                "title": item.title,
                "description": item.description,
                "status": _enum_value(item.status),
                "priority": item.priority,
                "estimated_hours": float(item.estimated_hours)
                if item.estimated_hours is not None
                else None,
                "assigned_dev_id": str(item.assigned_dev_id) if item.assigned_dev_id else None,
                "assigned_developer_name": item.assigned_developer.full_name
                if item.assigned_developer
                else None,
            }
            for item in checklist
        ],
        "constraints": [
            {
                "id": str(c.id),
                "constraint_text": c.constraint_text,
                "type": _enum_value(c.type),
                "severity": _enum_value(c.severity),
            }
            for c in constraints
        ],
    }


# ---------------------------------------------------------------------------
# Consultations
# ---------------------------------------------------------------------------

@router.get("/consultations", response_model=List[AdminConsultationResponse])
async def list_consultations(
    _: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    consultations = (
        db.query(Consultation).order_by(desc(Consultation.created_at)).all()
    )
    result = []
    for consultation in consultations:
        project = consultation.project
        developer = consultation.developer
        client = consultation.client
        result.append(
            AdminConsultationResponse(
                id=str(consultation.id),
                project_id=str(consultation.project_id),
                project_title=project.title if project else "Unknown",
                client_name=(client.full_name if client else "") or "",
                client_email=(client.email if client else "") or "",
                developer_name=developer.full_name if developer else None,
                developer_email=developer.email if developer else None,
                preferred_date=_iso(consultation.preferred_date),
                preferred_time=consultation.preferred_time,
                status=_enum_value(consultation.status) or "",
                meeting_link=consultation.meeting_link,
                created_at=_iso(consultation.created_at),
            )
        )
    return result


@router.patch("/consultations/{consultation_id}", response_model=AdminConsultationResponse)
async def update_consultation(
    consultation_id: UUID,
    data: AdminConsultationUpdate,
    _: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin approves/rejects a meeting request or edits its link.

    Both the client and the developer are notified, so their dashboards and
    notification feeds reflect the admin's decision without a refresh.
    """
    consultation = db.query(Consultation).filter(Consultation.id == consultation_id).first()
    if not consultation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Consultation not found"
        )

    allowed = {"requested", "confirmed", "declined", "completed", "cancelled"}
    if data.status is not None and data.status not in allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Status must be one of: {', '.join(sorted(allowed))}",
        )

    changed = False
    if data.status is not None and _enum_value(consultation.status) != data.status:
        consultation.status = ConsultationStatus(data.status)
        changed = True
    if data.meeting_link is not None and data.meeting_link != consultation.meeting_link:
        consultation.meeting_link = data.meeting_link.strip() or None
        changed = True

    project = consultation.project
    developer = consultation.developer
    client = consultation.client
    project_title = project.title if project else "Unknown"

    if changed:
        if data.status == "confirmed":
            title = "Meeting approved by admin"
        elif data.status == "declined":
            title = "Meeting rejected by admin"
        else:
            title = "Meeting updated by admin"
        status_text = _enum_value(consultation.status) or "updated"
        message = (
            f"An admin set the meeting for \"{project_title}\" "
            f"({client.full_name if client else 'client'} ↔ "
            f"{developer.full_name if developer else 'developer'}) to {status_text}."
        )
        link = f"/consultation/{consultation.project_id}"
        if consultation.client_id:
            notify_profile(db, consultation.client_id, title, message, link)
        if consultation.developer_id:
            notify_developer(db, consultation.developer_id, title, message, link)

    db.commit()
    db.refresh(consultation)

    return AdminConsultationResponse(
        id=str(consultation.id),
        project_id=str(consultation.project_id),
        project_title=project_title,
        client_name=(client.full_name if client else "") or "",
        client_email=(client.email if client else "") or "",
        developer_name=developer.full_name if developer else None,
        developer_email=developer.email if developer else None,
        preferred_date=_iso(consultation.preferred_date),
        preferred_time=consultation.preferred_time,
        status=_enum_value(consultation.status) or "",
        meeting_link=consultation.meeting_link,
        created_at=_iso(consultation.created_at),
    )


@router.patch("/assignments/{item_id}")
async def assign_checklist_item(
    item_id: UUID,
    data: AdminAssignmentUpdate,
    _: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Assign a checklist task to a developer.

    The developer sees the new task in their workspace and both the developer
    and the project owner (client) get a notification.
    """
    item = db.query(ChecklistItem).filter(ChecklistItem.id == item_id).first()
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Checklist item not found"
        )

    developer = db.query(Developer).filter(Developer.id == data.assigned_dev_id).first()
    if not developer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Developer not found"
        )

    item.assigned_dev_id = developer.id
    project = db.query(Project).filter(Project.id == item.project_id).first()
    project_title = project.title if project else "Unknown"

    link = f"/checklist/{item.project_id}"
    notify_developer(
        db,
        developer.id,
        "New task assigned",
        f"An admin assigned you \"{item.title}\" in \"{project_title}\".",
        link,
    )
    if project:
        notify_profile(
            db,
            project.user_id,
            "Developer assigned to task",
            f"An admin assigned {developer.full_name} to \"{item.title}\" "
            f"in \"{project_title}\".",
            link,
        )

    db.commit()
    db.refresh(item)

    return {
        "id": str(item.id),
        "title": item.title,
        "status": _enum_value(item.status),
        "assigned_dev_id": str(item.assigned_dev_id),
        "assigned_developer_name": developer.full_name,
    }
