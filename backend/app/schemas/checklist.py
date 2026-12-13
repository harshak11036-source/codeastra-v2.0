from datetime import datetime
from typing import Optional, List, Literal
from uuid import UUID
from pydantic import BaseModel, Field, ConfigDict

from app.schemas.base import EnumValueModel


class ChecklistItemBase(EnumValueModel):
    title: str = Field(..., min_length=1, max_length=500)
    description: Optional[str] = None
    status: Literal["pending", "in_progress", "done", "blocked"] = "pending"
    priority: int = 0
    estimated_hours: Optional[float] = None
    assigned_dev_id: Optional[UUID] = None


class ChecklistItemCreate(ChecklistItemBase):
    project_id: UUID


class ChecklistItemUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[Literal["pending", "in_progress", "done", "blocked"]] = None
    priority: Optional[int] = None
    estimated_hours: Optional[float] = None
    assigned_dev_id: Optional[UUID] = None


class ChecklistItemResponse(ChecklistItemBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    created_at: datetime
    updated_at: datetime


class ReorderRequest(BaseModel):
    item_orders: List[dict]  # [{"id": uuid, "priority": int}, ...]