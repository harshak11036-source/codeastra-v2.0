from datetime import datetime
from typing import Optional, List, Literal, Any
from uuid import UUID
from pydantic import BaseModel, Field, ConfigDict

from app.schemas.base import EnumValueModel


class QuestionOption(BaseModel):
    label: str
    value: str


class QuestionBase(EnumValueModel):
    question_text: str = Field(..., min_length=1)
    question_type: Literal["multiple_choice", "text", "budget", "pages", "auth", "chatbot", "custom"] = "text"
    options: Optional[List[QuestionOption]] = None


class QuestionCreate(QuestionBase):
    project_id: UUID


class QuestionUpdate(BaseModel):
    answer: Optional[str] = None


class QuestionResponse(QuestionBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    answer: Optional[str] = None
    answered_at: Optional[datetime] = None
    created_at: datetime


class GenerateQuestionsRequest(BaseModel):
    project_id: UUID


class ClientAnswerRequest(BaseModel):
    question_id: UUID
    answer: str


class ClientQuestionnaireResponse(BaseModel):
    project_id: UUID
    questions: List[QuestionResponse]
    share_token: str


class ShareableQuestionnaire(BaseModel):
    project_id: UUID
    title: str
    original_request: str
    questions: List[QuestionResponse]
    tech_explanations: dict  # term -> explanation