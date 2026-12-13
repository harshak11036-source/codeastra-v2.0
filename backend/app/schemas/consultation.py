from datetime import datetime
from typing import Optional, Literal
from uuid import UUID
from pydantic import BaseModel, Field, ConfigDict


class ConsultationBase(BaseModel):
    # Use string for date to avoid datetime/date validation issues
    preferred_date: str
    preferred_time: str = Field(..., pattern=r"^([01]\d|2[0-3]):([0-5]\d)$")  # HH:MM
    timezone: str = "Asia/Kolkata"
    notes: Optional[str] = None


class ConsultationCreate(ConsultationBase):
    project_id: UUID
    developer_id: UUID
    meeting_link: Optional[str] = None


class ConsultationUpdate(BaseModel):
    status: Optional[Literal["requested", "confirmed", "completed", "cancelled", "declined"]] = None
    meeting_link: Optional[str] = None
    notes: Optional[str] = None
    preferred_date: Optional[str] = None
    preferred_time: Optional[str] = Field(default=None, pattern=r"^([01]\d|2[0-3]):([0-5]\d)$")


class ConsultationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    developer_id: Optional[UUID] = None
    client_id: UUID
    preferred_date: str
    preferred_time: str
    timezone: str
    status: str
    meeting_link: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class ConsultationWithDetails(ConsultationResponse):
    project_title: str
    developer_name: Optional[str] = None
    developer_email: Optional[str] = None
    client_name: str
    client_email: str