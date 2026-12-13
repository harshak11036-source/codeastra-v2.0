from datetime import datetime
from typing import Optional, Literal, List
from uuid import UUID
from pydantic import BaseModel, Field, ConfigDict

from app.schemas.base import EnumValueModel


class AIProviderKeyBase(EnumValueModel):
    provider: Literal["openai", "anthropic", "google", "groq", "together", "nvidia"]
    model: Optional[str] = None
    is_default: bool = False


class AIProviderKeyCreate(AIProviderKeyBase):
    api_key: str = Field(..., min_length=1)


class AIProviderKeyUpdate(BaseModel):
    api_key: Optional[str] = None
    model: Optional[str] = None
    is_default: Optional[bool] = None


class AIProviderKeyResponse(AIProviderKeyBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    masked_key: str  # e.g., "sk-****1234"
    is_valid: bool
    created_at: datetime


class AIProviderKeyTestRequest(BaseModel):
    provider: Literal["openai", "anthropic", "google", "groq", "together", "nvidia"]
    api_key: str
    model: Optional[str] = None


class AIProviderKeyTestResponse(BaseModel):
    success: bool
    message: str
    models: List[str] = []


class AIProviderInfo(BaseModel):
    provider: Literal["openai", "anthropic", "google", "groq", "together", "nvidia"]
    name: str
    models: List[str]
    description: str
    website: str
    docs_url: str