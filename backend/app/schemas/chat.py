from datetime import datetime
from typing import Optional, List, Literal, Any
from uuid import UUID
from pydantic import BaseModel, Field, ConfigDict


class ChatMessageBase(BaseModel):
    role: Literal["user", "assistant", "system"]
    content: str = Field(..., min_length=1)
    metadata: Optional[dict] = None


class ChatMessageCreate(ChatMessageBase):
    project_id: UUID


class ChatMessageResponse(ChatMessageBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    user_id: UUID
    created_at: datetime


class ChatRequest(BaseModel):
    # project_id is supplied via the URL path; optional here for backwards compat
    project_id: Optional[UUID] = None
    message: str = Field(..., min_length=1)


class ChatResponse(BaseModel):
    message: ChatMessageResponse
    sources: List[dict] = []  # Citations from project data
    confidence: float = 0.0
    disclaimer: str = "AI-generated response - please verify before acting on it."