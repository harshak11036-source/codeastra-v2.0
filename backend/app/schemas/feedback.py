from datetime import datetime
from typing import Optional, List, Literal
from uuid import UUID
from pydantic import BaseModel, Field, ConfigDict

from app.schemas.base import EnumValueModel


class FeedbackBase(EnumValueModel):
    title: str = Field(..., min_length=1, max_length=500)
    description: Optional[str] = None
    category: Literal["bug", "feature", "improvement", "other"]
    is_public: bool = True


class FeedbackCreate(FeedbackBase):
    pass


class FeedbackUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    category: Optional[Literal["bug", "feature", "improvement", "other"]] = None
    status: Optional[Literal["open", "in_review", "planned", "in_progress", "done", "rejected"]] = None
    is_public: Optional[bool] = None


class FeedbackResponse(FeedbackBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: Optional[UUID] = None
    status: str
    votes: int
    created_at: datetime
    user_name: Optional[str] = None
    user_avatar: Optional[str] = None
    has_voted: bool = False


class FeedbackVoteRequest(BaseModel):
    feedback_id: UUID


class FeedbackCommentBase(BaseModel):
    content: str = Field(..., min_length=1)


class FeedbackCommentCreate(FeedbackCommentBase):
    feedback_id: UUID


class FeedbackCommentResponse(FeedbackCommentBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    feedback_id: UUID
    user_id: Optional[UUID] = None
    created_at: datetime
    user_name: Optional[str] = None
    user_avatar: Optional[str] = None