from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.base import EnumValueModel


class ConstraintBase(EnumValueModel):
    constraint_text: str = Field(..., min_length=1)
    type: Literal["technical", "budget", "timeline", "regulatory", "other"] = "other"
    severity: Literal["low", "medium", "high", "critical"] = "medium"


class ConstraintResponse(ConstraintBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    created_at: datetime
