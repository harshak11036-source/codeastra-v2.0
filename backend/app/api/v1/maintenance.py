from typing import List, Optional
from uuid import UUID
from datetime import date, datetime, timedelta
from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user_id
from app.db.models import Project, MaintenanceReminder, MaintenanceStatus, MaintenanceRecurrence
from app.schemas.maintenance import (
    MaintenanceReminderCreate, MaintenanceReminderUpdate, MaintenanceReminderResponse
)

router = APIRouter(prefix="/maintenance", tags=["Maintenance"])


@router.post("", response_model=MaintenanceReminderResponse, status_code=status.HTTP_201_CREATED)
async def create_maintenance_reminder(
    data: MaintenanceReminderCreate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Create a maintenance reminder."""
    project = db.query(Project).filter(
        Project.id == data.project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    reminder = MaintenanceReminder(
        project_id=data.project_id,
        user_id=UUID(user_id),
        title=data.title,
        description=data.description,
        due_date=datetime.combine(data.due_date, datetime.min.time()),
        recurrence=data.recurrence,
        status=MaintenanceStatus.UPCOMING,
    )
    db.add(reminder)
    db.commit()
    db.refresh(reminder)

    return MaintenanceReminderResponse(
        id=reminder.id,
        project_id=reminder.project_id,
        user_id=reminder.user_id,
        title=reminder.title,
        description=reminder.description,
        due_date=reminder.due_date.date(),
        recurrence=reminder.recurrence,
        status=reminder.status,
        notified_at=reminder.notified_at,
        created_at=reminder.created_at,
    )


@router.get("", response_model=List[MaintenanceReminderResponse])
async def list_maintenance_reminders(
    status_filter: Optional[str] = Query(None, alias="status"),
    upcoming_days: Optional[int] = Query(None, ge=1, le=3650),
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """List user's maintenance reminders.

    Without filters all reminders are returned, which is what the UI's "All"
    filter expects. ``upcoming_days`` can be supplied to narrow the list to
    reminders due within that window.
    """
    query = db.query(MaintenanceReminder).filter(
        MaintenanceReminder.user_id == UUID(user_id)
    )

    if status_filter:
        query = query.filter(MaintenanceReminder.status == status_filter)
    elif upcoming_days is not None:
        cutoff = datetime.utcnow() + timedelta(days=upcoming_days)
        query = query.filter(
            MaintenanceReminder.due_date <= cutoff,
            MaintenanceReminder.status.in_([MaintenanceStatus.UPCOMING, MaintenanceStatus.SENT])
        )

    reminders = query.order_by(MaintenanceReminder.due_date).all()

    return [
        MaintenanceReminderResponse(
            id=r.id,
            project_id=r.project_id,
            user_id=r.user_id,
            title=r.title,
            description=r.description,
            due_date=r.due_date.date(),
            recurrence=r.recurrence,
            status=r.status,
            notified_at=r.notified_at,
            created_at=r.created_at,
        )
        for r in reminders
    ]


@router.get("/{reminder_id}", response_model=MaintenanceReminderResponse)
async def get_maintenance_reminder(
    reminder_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Get a specific maintenance reminder."""
    reminder = db.query(MaintenanceReminder).filter(
        MaintenanceReminder.id == reminder_id,
        MaintenanceReminder.user_id == UUID(user_id)
    ).first()

    if not reminder:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Maintenance reminder not found"
        )

    return MaintenanceReminderResponse(
        id=reminder.id,
        project_id=reminder.project_id,
        user_id=reminder.user_id,
        title=reminder.title,
        description=reminder.description,
        due_date=reminder.due_date.date(),
        recurrence=reminder.recurrence,
        status=reminder.status,
        notified_at=reminder.notified_at,
        created_at=reminder.created_at,
    )


@router.patch("/{reminder_id}", response_model=MaintenanceReminderResponse)
async def update_maintenance_reminder(
    reminder_id: UUID,
    data: MaintenanceReminderUpdate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Update a maintenance reminder."""
    reminder = db.query(MaintenanceReminder).filter(
        MaintenanceReminder.id == reminder_id,
        MaintenanceReminder.user_id == UUID(user_id)
    ).first()

    if not reminder:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Maintenance reminder not found"
        )

    update_data = data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        if field == "due_date" and value:
            value = datetime.combine(value, datetime.min.time())
        setattr(reminder, field, value)

    db.commit()
    db.refresh(reminder)

    return MaintenanceReminderResponse(
        id=reminder.id,
        project_id=reminder.project_id,
        user_id=reminder.user_id,
        title=reminder.title,
        description=reminder.description,
        due_date=reminder.due_date.date(),
        recurrence=reminder.recurrence,
        status=reminder.status,
        notified_at=reminder.notified_at,
        created_at=reminder.created_at,
    )


@router.post("/{reminder_id}/complete", response_model=MaintenanceReminderResponse)
async def complete_maintenance_reminder(
    reminder_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Mark a maintenance reminder as completed and schedule next if recurring."""
    reminder = db.query(MaintenanceReminder).filter(
        MaintenanceReminder.id == reminder_id,
        MaintenanceReminder.user_id == UUID(user_id)
    ).first()

    if not reminder:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Maintenance reminder not found"
        )

    reminder.status = MaintenanceStatus.COMPLETED
    reminder.notified_at = datetime.utcnow()

    # Schedule next occurrence if recurring
    if reminder.recurrence != MaintenanceRecurrence.ONCE:
        next_due = _calculate_next_due(reminder.due_date, reminder.recurrence)
        if next_due:
            # Create new reminder for next occurrence
            new_reminder = MaintenanceReminder(
                project_id=reminder.project_id,
                user_id=reminder.user_id,
                title=reminder.title,
                description=reminder.description,
                due_date=next_due,
                recurrence=reminder.recurrence,
                status=MaintenanceStatus.UPCOMING,
            )
            db.add(new_reminder)

    db.commit()
    db.refresh(reminder)

    return MaintenanceReminderResponse(
        id=reminder.id,
        project_id=reminder.project_id,
        user_id=reminder.user_id,
        title=reminder.title,
        description=reminder.description,
        due_date=reminder.due_date.date(),
        recurrence=reminder.recurrence,
        status=reminder.status,
        notified_at=reminder.notified_at,
        created_at=reminder.created_at,
    )


@router.post("/{reminder_id}/snooze", response_model=MaintenanceReminderResponse)
async def snooze_maintenance_reminder(
    reminder_id: UUID,
    days: int = Body(7, embed=True),
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Snooze a maintenance reminder."""
    reminder = db.query(MaintenanceReminder).filter(
        MaintenanceReminder.id == reminder_id,
        MaintenanceReminder.user_id == UUID(user_id)
    ).first()

    if not reminder:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Maintenance reminder not found"
        )

    reminder.status = MaintenanceStatus.SNOOZED
    reminder.due_date = datetime.utcnow() + timedelta(days=days)
    db.commit()
    db.refresh(reminder)

    return MaintenanceReminderResponse(
        id=reminder.id,
        project_id=reminder.project_id,
        user_id=reminder.user_id,
        title=reminder.title,
        description=reminder.description,
        due_date=reminder.due_date.date(),
        recurrence=reminder.recurrence,
        status=reminder.status,
        notified_at=reminder.notified_at,
        created_at=reminder.created_at,
    )


@router.delete("/{reminder_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_maintenance_reminder(
    reminder_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Delete a maintenance reminder."""
    reminder = db.query(MaintenanceReminder).filter(
        MaintenanceReminder.id == reminder_id,
        MaintenanceReminder.user_id == UUID(user_id)
    ).first()

    if not reminder:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Maintenance reminder not found"
        )

    db.delete(reminder)
    db.commit()


def _calculate_next_due(current_due: datetime, recurrence: MaintenanceRecurrence) -> Optional[datetime]:
    """Calculate next due date based on recurrence."""
    if recurrence == MaintenanceRecurrence.ONCE:
        return None
    elif recurrence == MaintenanceRecurrence.WEEKLY:
        return current_due + timedelta(weeks=1)
    elif recurrence == MaintenanceRecurrence.MONTHLY:
        # Approximate month addition
        return current_due + timedelta(days=30)
    elif recurrence == MaintenanceRecurrence.QUARTERLY:
        return current_due + timedelta(days=90)
    elif recurrence == MaintenanceRecurrence.YEARLY:
        return current_due + timedelta(days=365)
    return None