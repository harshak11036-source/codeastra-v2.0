from datetime import datetime, date
from typing import Optional, Literal
from uuid import UUID
from pydantic import BaseModel, Field, ConfigDict

from app.schemas.base import EnumValueModel


class MaintenanceReminderBase(EnumValueModel):
    title: str = Field(..., min_length=1, max_length=500)
    description: Optional[str] = None
    due_date: date
    recurrence: Literal["once", "weekly", "monthly", "quarterly", "yearly"] = "once"


class MaintenanceReminderCreate(MaintenanceReminderBase):
    project_id: UUID


class MaintenanceReminderUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    due_date: Optional[date] = None
    recurrence: Optional[Literal["once", "weekly", "monthly", "quarterly", "yearly"]] = None
    status: Optional[Literal["upcoming", "sent", "completed", "snoozed"]] = None


class MaintenanceReminderResponse(MaintenanceReminderBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    user_id: UUID
    status: str
    notified_at: Optional[datetime] = None
    created_at: datetime