from datetime import datetime
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.checklist import ChecklistItemResponse
from app.schemas.constraint import ConstraintResponse
from app.schemas.extraction import ExtractedItemResponse
from app.schemas.question import QuestionResponse


class ProjectBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=500)
    original_request: str = Field(..., min_length=1)


class ProjectCreate(ProjectBase):
    pass


class ProjectUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=500)
    original_request: Optional[str] = None
    status: Optional[str] = None


class ProjectResponse(ProjectBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    status: str
    created_at: datetime
    updated_at: datetime


class ProjectListResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    title: str
    original_request: str
    status: str
    created_at: datetime
    updated_at: datetime


class ProjectWithDetails(ProjectResponse):
    extracted_items: List[ExtractedItemResponse] = Field(default_factory=list)
    questions: List[QuestionResponse] = Field(default_factory=list)
    checklist_items: List[ChecklistItemResponse] = Field(default_factory=list)
    constraints: List[ConstraintResponse] = Field(default_factory=list)
