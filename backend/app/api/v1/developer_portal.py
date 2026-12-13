"""Developer portal API.

Endpoints here are authenticated with a developer token (issued by
``/auth/developer/login``) and only ever expose work assigned to that
developer.
"""
from datetime import datetime, timezone
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.security import get_current_developer
from app.db.models import (
    ChecklistItem,
    ChecklistStatus,
    Consultation,
    ConsultationStatus,
    Developer,
    Project,
)
from app.services.notification_service import notify_admins, notify_profile

router = APIRouter(prefix="/developer", tags=["Developer Portal"])

_ALLOWED_STATUSES = {item.value for item in ChecklistStatus}


def _enum_value(value) -> Optional[str]:
    if value is None:
        return None
    return value.value if hasattr(value, "value") else str(value)


def _iso(value: Optional[datetime]) -> Optional[str]:
    return value.isoformat() if value else None


class AssignmentResponse(BaseModel):
    id: str
    project_id: str
    project_title: str
    title: str
    description: Optional[str] = None
    status: str
    priority: int
    estimated_hours: Optional[float] = None


class DeveloperConsultationResponse(BaseModel):
    id: str
    project_id: str
    project_title: str
    client_name: str
    client_email: str
    preferred_date: Optional[str] = None
    preferred_time: str
    timezone: str
    status: str
    meeting_link: Optional[str] = None
    notes: Optional[str] = None


class DeveloperOverviewResponse(BaseModel):
    profile: dict
    stats: dict
    assignments: List[AssignmentResponse]
    consultations: List[DeveloperConsultationResponse]


class AssignmentUpdate(BaseModel):
    status: str


class DeveloperConsultationUpdate(BaseModel):
    """Accept/decline, reschedule, or attach a meeting link to a consultation."""
    status: Optional[str] = None  # confirmed | declined | completed | cancelled
    preferred_date: Optional[str] = None  # YYYY-MM-DD
    preferred_time: Optional[str] = None  # HH:MM
    meeting_link: Optional[str] = None
    notes: Optional[str] = None


_ALLOWED_CONSULTATION_STATUSES = {"confirmed", "declined", "completed", "cancelled"}


@router.get("/overview", response_model=DeveloperOverviewResponse)
async def developer_overview(
    dev: Developer = Depends(get_current_developer),
    db: Session = Depends(get_db),
):
    items = (
        db.query(ChecklistItem)
        .filter(ChecklistItem.assigned_dev_id == dev.id)
        .order_by(ChecklistItem.priority.desc(), ChecklistItem.created_at)
        .all()
    )

    assignments = [
        AssignmentResponse(
            id=str(item.id),
            project_id=str(item.project_id),
            project_title=item.project.title if item.project else "",
            title=item.title,
            description=item.description,
            status=_enum_value(item.status) or ChecklistStatus.PENDING.value,
            priority=item.priority or 0,
            estimated_hours=float(item.estimated_hours)
            if item.estimated_hours is not None
            else None,
        )
        for item in items
    ]

    now = datetime.now(timezone.utc)
    consultations = (
        db.query(Consultation)
        .filter(Consultation.developer_id == dev.id)
        .order_by(Consultation.preferred_date)
        .all()
    )

    def _is_upcoming(c: Consultation) -> bool:
        if not c.preferred_date or _enum_value(c.status) in ("cancelled", "declined"):
            return False
        # SQLite returns naive datetimes while PostgreSQL returns aware ones;
        # compare against a matching "now" so either backend works.
        reference = now if c.preferred_date.tzinfo is not None else now.replace(tzinfo=None)
        return c.preferred_date >= reference

    upcoming = [c for c in consultations if _is_upcoming(c)]

    return {
        "profile": {
            "id": str(dev.id),
            "email": dev.email,
            "full_name": dev.full_name,
            "role": "developer",
            "skill_level": _enum_value(dev.skill_level),
            "hourly_rate_inr": float(dev.hourly_rate_inr or 0),
            "skills": dev.skills or [],
            "bio": dev.bio,
            "phone": dev.phone,
            "portfolio_url": dev.portfolio_url,
            "linkedin_url": dev.linkedin_url,
            "github_url": dev.github_url,
            "is_active": bool(dev.is_active),
            "created_at": _iso(dev.created_at),
        },
        "stats": {
            "assignments": len(assignments),
            "pending": sum(1 for a in assignments if a.status == "pending"),
            "in_progress": sum(1 for a in assignments if a.status == "in_progress"),
            "done": sum(1 for a in assignments if a.status == "done"),
            "consultations": len(consultations),
            "upcoming_consultations": len(upcoming),
        },
        "assignments": assignments,
        "consultations": [
            DeveloperConsultationResponse(
                id=str(c.id),
                project_id=str(c.project_id),
                project_title=c.project.title if c.project else "",
                client_name=(c.client.full_name if c.client else "") or "",
                client_email=(c.client.email if c.client else "") or "",
                preferred_date=_iso(c.preferred_date),
                preferred_time=c.preferred_time,
                timezone=c.timezone or "Asia/Kolkata",
                status=_enum_value(c.status) or "",
                meeting_link=c.meeting_link,
                notes=c.notes,
            )
            for c in consultations
        ],
    }


@router.patch("/assignments/{item_id}", response_model=AssignmentResponse)
async def update_assignment_status(
    item_id: UUID,
    data: AssignmentUpdate,
    dev: Developer = Depends(get_current_developer),
    db: Session = Depends(get_db),
):
    if data.status not in _ALLOWED_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Status must be one of: {', '.join(sorted(_ALLOWED_STATUSES))}",
        )

    item = (
        db.query(ChecklistItem)
        .filter(
            ChecklistItem.id == item_id,
            ChecklistItem.assigned_dev_id == dev.id,
        )
        .first()
    )
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assignment not found",
        )

    item.status = ChecklistStatus(data.status)

    # The client watching this project and the admins see the task update.
    project = db.query(Project).filter(Project.id == item.project_id).first()
    if project:
        message = (
            f"{dev.full_name} moved task \"{item.title}\" to "
            f"{data.status.replace('_', ' ')} in \"{project.title}\"."
        )
        link = f"/checklist/{project.id}"
        notify_profile(db, project.user_id, "Task updated by developer", message, link)
        notify_admins(db, "Task updated by developer", message, link)

    db.commit()
    db.refresh(item)

    return AssignmentResponse(
        id=str(item.id),
        project_id=str(item.project_id),
        project_title=project.title if project else "",
        title=item.title,
        description=item.description,
        status=_enum_value(item.status) or "",
        priority=item.priority or 0,
        estimated_hours=float(item.estimated_hours)
        if item.estimated_hours is not None
        else None,
    )


@router.patch("/consultations/{consultation_id}", response_model=DeveloperConsultationResponse)
async def update_developer_consultation(
    consultation_id: UUID,
    data: DeveloperConsultationUpdate,
    dev: Developer = Depends(get_current_developer),
    db: Session = Depends(get_db),
):
    """Developer responds to a meeting request.

    Supports accept (confirmed), decline, complete/cancel, rescheduling
    (preferred_date/preferred_time) and attaching a Meet/Zoom link. The client
    and admins are notified about every change.
    """
    consultation = (
        db.query(Consultation)
        .filter(
            Consultation.id == consultation_id,
            Consultation.developer_id == dev.id,
        )
        .first()
    )
    if not consultation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Consultation not found",
        )

    if data.status is not None and data.status not in _ALLOWED_CONSULTATION_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Status must be one of: {', '.join(sorted(_ALLOWED_CONSULTATION_STATUSES))}",
        )
    if data.preferred_time is not None:
        import re
        if not re.fullmatch(r"([01]\d|2[0-3]):([0-5]\d)", data.preferred_time):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="preferred_time must be HH:MM (24h)",
            )
    parsed_date = None
    if data.preferred_date is not None:
        try:
            parsed_date = datetime.strptime(data.preferred_date, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="preferred_date must be YYYY-MM-DD",
            )

    changes = []
    if data.status is not None and _enum_value(consultation.status) != data.status:
        consultation.status = ConsultationStatus(data.status)
        changes.append("status")
    if parsed_date is not None:
        consultation.preferred_date = parsed_date
        changes.append("date")
    if data.preferred_time is not None and data.preferred_time != consultation.preferred_time:
        consultation.preferred_time = data.preferred_time
        changes.append("time")
    if data.meeting_link is not None and data.meeting_link != consultation.meeting_link:
        consultation.meeting_link = data.meeting_link.strip() or None
        changes.append("link")
    if data.notes is not None and data.notes != consultation.notes:
        consultation.notes = data.notes
        changes.append("notes")

    project = db.query(Project).filter(Project.id == consultation.project_id).first()
    project_title = project.title if project else "your project"
    client_id = consultation.client_id
    link = f"/consultation/{consultation.project_id}"

    if changes:
        if "status" in changes and data.status == "confirmed":
            title = "Meeting accepted"
            summary = f"{dev.full_name} accepted your meeting request for \"{project_title}\""
        elif "status" in changes and data.status == "declined":
            title = "Meeting declined"
            summary = f"{dev.full_name} declined your meeting request for \"{project_title}\""
        elif "status" in changes:
            title = "Meeting updated"
            summary = f"{dev.full_name} marked the meeting for \"{project_title}\" as {data.status}"
        else:
            title = "Meeting updated"
            summary = f"{dev.full_name} updated the meeting for \"{project_title}\""

        details = []
        if "date" in changes or "time" in changes:
            details.append(f"new time: {consultation.preferred_date:%Y-%m-%d} {consultation.preferred_time}")
        if "link" in changes and consultation.meeting_link:
            details.append(f"meeting link: {consultation.meeting_link}")
        message = summary + (" (" + "; ".join(details) + ")." if details else ".")

        if client_id:
            notify_profile(db, client_id, title, message, link)
        notify_admins(db, title, message, link)

    db.commit()
    db.refresh(consultation)

    return DeveloperConsultationResponse(
        id=str(consultation.id),
        project_id=str(consultation.project_id),
        project_title=project_title,
        client_name=(consultation.client.full_name if consultation.client else "") or "",
        client_email=(consultation.client.email if consultation.client else "") or "",
        preferred_date=_iso(consultation.preferred_date),
        preferred_time=consultation.preferred_time,
        timezone=consultation.timezone or "Asia/Kolkata",
        status=_enum_value(consultation.status) or "",
        meeting_link=consultation.meeting_link,
        notes=consultation.notes,
    )
