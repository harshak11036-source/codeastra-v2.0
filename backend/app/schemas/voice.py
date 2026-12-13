from datetime import datetime
from typing import Optional, Literal
from uuid import UUID
from pydantic import BaseModel, Field, ConfigDict

from app.schemas.base import EnumValueModel


class VoiceTranscriptBase(EnumValueModel):
    transcript: str
    corrected_transcript: Optional[str] = None
    status: Literal["processing", "ready", "corrected", "extracted"] = "processing"
    duration_seconds: Optional[int] = None


class VoiceTranscriptCreate(VoiceTranscriptBase):
    project_id: UUID
    audio_url: Optional[str] = None


class VoiceTranscriptUpdate(BaseModel):
    corrected_transcript: Optional[str] = None
    status: Optional[Literal["processing", "ready", "corrected", "extracted"]] = None


class VoiceTranscriptResponse(VoiceTranscriptBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    user_id: UUID
    audio_url: Optional[str] = None
    created_at: datetime


class VoiceUploadResponse(BaseModel):
    transcript_id: UUID
    upload_url: str
    expires_in: int


class VoiceUploadUrlRequest(BaseModel):
    project_id: UUID
    filename: str


class VoiceTranscribeRequest(BaseModel):
    transcript_id: UUID


class VoiceExtractRequest(BaseModel):
    transcript_id: UUID