from datetime import datetime
from typing import List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.base import EnumValueModel


class ExtractedItemBase(EnumValueModel):
    category: Literal["deliverable", "feature", "constraint", "date", "responsibility"]
    label: Literal["confirmed", "unclear", "missing"] = "missing"
    content: str = Field(..., min_length=1)
    source_quote: Optional[str] = None
    source_type: Literal["original", "client_answer", "voice_transcript"] = "original"
    position: int = 0


class ExtractedItemCreate(ExtractedItemBase):
    project_id: UUID


class ExtractedItemUpdate(BaseModel):
    label: Optional[Literal["confirmed", "unclear", "missing"]] = None
    content: Optional[str] = None
    source_quote: Optional[str] = None
    position: Optional[int] = None


class ExtractedItemResponse(ExtractedItemBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    created_at: datetime


class VagueTermDetection(BaseModel):
    term: str
    location: int
    context: str
    why_unclear: str
    interpretations: List[str]
    suggested_questions: List[str]
    importance: Literal["low", "medium", "high"]


class ExtractionRequest(BaseModel):
    text: str = Field(..., min_length=1, description="The raw project request text")
    title: Optional[str] = Field(default=None, max_length=200)
    project_id: Optional[UUID] = None


class ExtractionResponse(BaseModel):
    project_id: UUID
    items: List[ExtractedItemResponse]
    vague_terms: List[VagueTermDetection]
    original_text: str
