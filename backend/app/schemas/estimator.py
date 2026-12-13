from datetime import datetime
from typing import Optional, List, Literal
from uuid import UUID
from pydantic import BaseModel, Field, ConfigDict

from app.schemas.base import EnumValueModel


class EstimatorConfigBase(EnumValueModel):
    module_name: str = Field(..., min_length=1, max_length=255)
    complexity: Literal["low", "medium", "high"] = "medium"
    feature_count: int = Field(1, ge=1)
    developer_hours: Optional[float] = Field(None, ge=0)
    team_size: int = Field(1, ge=1)
    testing_hours: float = Field(0, ge=0)
    infrastructure_monthly_inr: float = Field(0, ge=0)


class EstimatorConfigCreate(EstimatorConfigBase):
    project_id: UUID


class EstimatorConfigUpdate(BaseModel):
    module_name: Optional[str] = None
    complexity: Optional[Literal["low", "medium", "high"]] = None
    feature_count: Optional[int] = None
    developer_hours: Optional[float] = None
    team_size: Optional[int] = None
    testing_hours: Optional[float] = None
    infrastructure_monthly_inr: Optional[float] = None


class EstimatorConfigResponse(EstimatorConfigBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    created_at: datetime
    updated_at: datetime


class EstimatorBreakdownItem(BaseModel):
    module_name: str
    complexity: str
    feature_count: int
    developer_hours: float
    team_size: int
    testing_hours: float
    infrastructure_monthly_inr: float
    duration_months: int
    rate_per_hour: float
    development_cost: float
    testing_cost: float
    infrastructure_cost: float
    total_cost: float


class EstimatorBreakdownResponse(BaseModel):
    items: List[EstimatorBreakdownItem]
    total_development_cost: float
    total_testing_cost: float
    total_infrastructure_cost: float
    grand_total: float
    formula: str
    assumptions: List[str]


class EstimatorExportRequest(BaseModel):
    project_id: UUID
    format: Literal["csv", "json"]