from typing import List, Optional
from uuid import UUID
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user_id
from app.db.models import Project, Consultation, Developer, Profile, ConsultationStatus
from app.schemas.consultation import (
    ConsultationCreate, ConsultationUpdate, ConsultationResponse, ConsultationWithDetails
)
from app.services.notification_service import notify_admins, notify_developer


def _enum_value(e):
    return e.value if hasattr(e, "value") else str(e)


def _date_str(value: Optional[datetime]) -> Optional[str]:
    return value.strftime("%Y-%m-%d") if value else None


def _parse_date(value: str) -> datetime:
    """Parse YYYY-MM-DD string to datetime at midnight."""
    return datetime.strptime(value, "%Y-%m-%d")

router = APIRouter(prefix="/consultations", tags=["Consultations"])


@router.post("", response_model=ConsultationResponse, status_code=status.HTTP_201_CREATED)
async def create_consultation(
    data: ConsultationCreate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Book a consultation with a developer."""
    # Verify project ownership
    project = db.query(Project).filter(
        Project.id == data.project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    # Verify developer exists
    developer = db.query(Developer).filter(Developer.id == data.developer_id).first()
    if not developer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Developer not found"
        )

    # Create consultation
    consultation = Consultation(
        project_id=data.project_id,
        developer_id=data.developer_id,
        client_id=UUID(user_id),
        preferred_date=_parse_date(data.preferred_date),
        preferred_time=data.preferred_time,
        timezone=data.timezone,
        notes=data.notes,
        meeting_link=data.meeting_link,
        status=ConsultationStatus.REQUESTED,
    )
    db.add(consultation)
    db.flush()

    # Cross-role fan-out: the assigned developer and every admin see the new
    # pending request immediately (their dashboards poll for it).
    client = db.query(Profile).filter(Profile.id == UUID(user_id)).first()
    client_name = (client.full_name if client else None) or "A client"
    when = f"{consultation.preferred_date:%Y-%m-%d} {consultation.preferred_time}"
    link = f"/consultation/{project.id}"
    notify_developer(
        db,
        developer.id,
        "New meeting request",
        f"{client_name} requested a meeting for \"{project.title}\" on {when} "
        f"({consultation.timezone}). Status: pending your response.",
        link,
    )
    notify_admins(
        db,
        "New meeting request",
        f"{client_name} requested {developer.full_name} for \"{project.title}\" "
        f"on {when}. Status: pending.",
        link,
    )

    db.commit()
    db.refresh(consultation)

    return ConsultationResponse(
        id=consultation.id,
        project_id=consultation.project_id,
        developer_id=consultation.developer_id,
        client_id=consultation.client_id,
        preferred_date=_date_str(consultation.preferred_date),
        preferred_time=consultation.preferred_time,
        timezone=consultation.timezone,
        status=_enum_value(consultation.status) or "",
        meeting_link=consultation.meeting_link,
        notes=consultation.notes,
        created_at=consultation.created_at,
        updated_at=consultation.updated_at,
    )


@router.get("", response_model=List[ConsultationResponse])
async def list_consultations(
    project_id: Optional[UUID] = None,
    status_filter: Optional[str] = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """List user's consultations (as client)."""
    query = db.query(Consultation).filter(Consultation.client_id == UUID(user_id))

    if project_id:
        query = query.filter(Consultation.project_id == project_id)

    if status_filter:
        query = query.filter(Consultation.status == status_filter)

    consultations = query.order_by(Consultation.preferred_date.desc()).all()
    return [
        ConsultationResponse(
            id=c.id,
            project_id=c.project_id,
            developer_id=c.developer_id,
            client_id=c.client_id,
            preferred_date=_date_str(c.preferred_date),
            preferred_time=c.preferred_time,
            timezone=c.timezone,
            status=_enum_value(c.status) or "",
            meeting_link=c.meeting_link,
            notes=c.notes,
            created_at=c.created_at,
            updated_at=c.updated_at,
        )
        for c in consultations
    ]


@router.get("/developer/{developer_id}", response_model=List[ConsultationResponse])
async def list_developer_consultations(
    developer_id: UUID,
    status_filter: Optional[str] = None,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """List consultations for a developer (developer view)."""
    # Verify user is the developer
    developer = db.query(Developer).filter(
        Developer.id == developer_id,
        Developer.email.like(f"%{user_id}%")  # Simplified - in production, link via profile
    ).first()

    # For now, allow any authenticated user to see developer consultations
    query = db.query(Consultation).filter(Consultation.developer_id == developer_id)

    if status_filter:
        query = query.filter(Consultation.status == status_filter)

    consultations = query.order_by(Consultation.preferred_date.desc()).all()
    return [
        ConsultationResponse(
            id=c.id,
            project_id=c.project_id,
            developer_id=c.developer_id,
            client_id=c.client_id,
            preferred_date=_date_str(c.preferred_date),
            preferred_time=c.preferred_time,
            timezone=c.timezone,
            status=_enum_value(c.status) or "",
            meeting_link=c.meeting_link,
            notes=c.notes,
            created_at=c.created_at,
            updated_at=c.updated_at,
        )
        for c in consultations
    ]


@router.get("/{consultation_id}", response_model=ConsultationWithDetails)
async def get_consultation(
    consultation_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Get consultation with full details."""
    consultation = db.query(Consultation).filter(
        Consultation.id == consultation_id
    ).first()

    if not consultation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Consultation not found"
        )

    # Verify access (client or developer)
    if str(consultation.client_id) != user_id:
        # Check if user is the developer
        developer = db.query(Developer).filter(Developer.id == consultation.developer_id).first()
        if not developer or developer.email != user_id:  # Simplified
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to view this consultation"
            )

    # Get related data
    project = db.query(Project).filter(Project.id == consultation.project_id).first()
    developer = db.query(Developer).filter(Developer.id == consultation.developer_id).first()
    client = db.query(Profile).filter(Profile.id == consultation.client_id).first()

    return ConsultationWithDetails(
        id=consultation.id,
        project_id=consultation.project_id,
        developer_id=consultation.developer_id,
        client_id=consultation.client_id,
        preferred_date=_date_str(consultation.preferred_date),
        preferred_time=consultation.preferred_time,
        timezone=consultation.timezone,
        status=_enum_value(consultation.status) or "",
        meeting_link=consultation.meeting_link,
        notes=consultation.notes,
        created_at=consultation.created_at,
        updated_at=consultation.updated_at,
        project_title=project.title if project else "Unknown",
        developer_name=developer.full_name if developer else None,
        developer_email=developer.email if developer else None,
        client_name=client.full_name if client else "Unknown",
        client_email=client.email if client else "Unknown",
    )


@router.patch("/{consultation_id}", response_model=ConsultationResponse)
async def update_consultation(
    consultation_id: UUID,
    data: ConsultationUpdate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Update consultation status/details."""
    consultation = db.query(Consultation).filter(
        Consultation.id == consultation_id
    ).first()

    if not consultation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Consultation not found"
        )

    # Only the owning client edits here. Developers use
    # /developer/consultations/{id} and admins use /admin/consultations/{id}.
    if str(consultation.client_id) != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to update this consultation"
        )

    update_data = data.model_dump(exclude_unset=True)
    changes = []
    for field, value in update_data.items():
        # Parse date string to datetime if preferred_date is being updated
        if field == "preferred_date" and value is not None:
            value = _parse_date(value)
        old_value = getattr(consultation, field)
        if old_value != value:
            changes.append(field)
        setattr(consultation, field, value)

    if changes and consultation.developer_id:
        project = db.query(Project).filter(Project.id == consultation.project_id).first()
        project_title = project.title if project else "your project"
        client = db.query(Profile).filter(Profile.id == UUID(user_id)).first()
        client_name = (client.full_name if client else None) or "The client"
        if "status" in changes:
            summary = f"status is now {consultation.status.value if hasattr(consultation.status, 'value') else consultation.status}"
        elif {"preferred_date", "preferred_time"} & set(changes):
            summary = f"rescheduled to {consultation.preferred_date:%Y-%m-%d} {consultation.preferred_time}"
        elif "meeting_link" in changes:
            summary = "updated the meeting link"
        else:
            summary = "updated the details"
        message = f"{client_name} {summary} for \"{project_title}\"."
        link = f"/consultation/{consultation.project_id}"
        notify_developer(db, consultation.developer_id, "Meeting updated by client", message, link)
        notify_admins(db, "Meeting updated by client", message, link)

    db.commit()
    db.refresh(consultation)

    return ConsultationResponse(
        id=consultation.id,
        project_id=consultation.project_id,
        developer_id=consultation.developer_id,
        client_id=consultation.client_id,
        preferred_date=_date_str(consultation.preferred_date),
        preferred_time=consultation.preferred_time,
        timezone=consultation.timezone,
        status=_enum_value(consultation.status) or "",
        meeting_link=consultation.meeting_link,
        notes=consultation.notes,
        created_at=consultation.created_at,
        updated_at=consultation.updated_at,
    )


@router.delete("/{consultation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_consultation(
    consultation_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Cancel/delete a consultation owned by the current client."""
    consultation = db.query(Consultation).filter(
        Consultation.id == consultation_id
    ).first()

    if not consultation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Consultation not found"
        )

    if str(consultation.client_id) != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to delete this consultation"
        )

    db.delete(consultation)
    db.commit()