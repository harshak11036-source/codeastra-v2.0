from datetime import datetime
from typing import Optional, List, Literal
from uuid import UUID
from pydantic import BaseModel, Field, ConfigDict
from enum import Enum

from app.db.models import SkillLevel
from app.schemas.base import EnumValueModel


class DeveloperBase(EnumValueModel):
    full_name: str = Field(..., min_length=1, max_length=255)
    email: str = Field(..., pattern=r"^[^@]+@[^@]+\.[^@]+$")
    phone: Optional[str] = None
    portfolio_url: Optional[str] = None
    linkedin_url: Optional[str] = None
    github_url: Optional[str] = None
    skill_level: Literal["junior", "mid", "senior", "lead", "architect"] = "mid"
    hourly_rate_inr: float = Field(..., gt=0)
    skills: List[str] = []
    bio: Optional[str] = None
    avatar_url: Optional[str] = None
    is_active: bool = True


class DeveloperCreate(DeveloperBase):
    pass


class DeveloperUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    portfolio_url: Optional[str] = None
    linkedin_url: Optional[str] = None
    github_url: Optional[str] = None
    skill_level: Optional[Literal["junior", "mid", "senior", "lead", "architect"]] = None
    hourly_rate_inr: Optional[float] = None
    skills: Optional[List[str]] = None
    bio: Optional[str] = None
    avatar_url: Optional[str] = None
    is_active: Optional[bool] = None


class DeveloperResponse(DeveloperBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    created_at: datetime
    skill_level: str

    @classmethod
    def model_validate(cls, obj, *args, **kwargs):
        if hasattr(obj, 'skill_level') and hasattr(obj.skill_level, 'value'):
            obj.skill_level = obj.skill_level.value
        return super().model_validate(obj, *args, **kwargs)


class DeveloperMatchRequest(BaseModel):
    project_id: UUID


class DeveloperMatchResponse(BaseModel):
    recommended_developer: DeveloperResponse
    reason: str
    estimated_cost_inr: float
    cost_breakdown: dict
    skill_level_reason: str