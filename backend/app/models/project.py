"""
Project models - Pydantic schemas for BriefReady API
"""

from typing import Optional, List, Literal
from pydantic import BaseModel, Field
from enum import Enum
import uuid


# Enums for classification
class RequirementType(str, Enum):
    FEATURE = "feature"
    CONSTRAINT = "constraint"
    DEADLINE = "deadline"
    RESPONSIBILITY = "responsibility"
    BUDGET = "budget"
    DELIVERABLE = "deliverable"


class Classification(str, Enum):
    CONFIRMED = "confirmed"
    UNCLEAR = "unclear"
    MISSING = "missing"


class Importance(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class QuestionType(str, Enum):
    MULTIPLE_CHOICE = "multiple-choice"
    TEXT = "text"
    YES_NO = "yes-no"
    DATE = "date"
    NUMBER = "number"
    MULTI_SELECT = "multi-select"


class ServiceTierName(str, Enum):
    STARTER = "starter"
    PROFESSIONAL = "professional"
    ENTERPRISE = "enterprise"


# Request/Response Models
class AnalyseRequest(BaseModel):
    """Request model for requirement analysis"""
    request_text: str = Field(..., min_length=10, max_length=100000)
    project_name: Optional[str] = Field(None, max_length=200)
    client_budget: Optional[float] = Field(None, gt=0)
    currency: str = Field(default="USD", max_length=3)
    client_cpk: Optional[str] = Field(None, max_length=100)


class SourcePosition(BaseModel):
    start: int
    end: int


class Requirement(BaseModel):
    id: str
    type: RequirementType
    content: str
    classification: Classification
    sourcePhrase: Optional[str] = None
    confidence: float = Field(..., ge=0.0, le=1.0)
    sourcePosition: Optional[SourcePosition] = None


class VagueTerm(BaseModel):
    term: str
    location: SourcePosition
    context: str
    whyUnclear: str
    interpretations: List[str]
    suggestedQuestions: List[str]
    importance: Importance


class ChecklistItem(BaseModel):
    id: str
    description: str
    status: Literal["confirmed", "pending", "missing"]
    requirementId: Optional[str] = None


class ClientQuestion(BaseModel):
    id: str
    requirementId: Optional[str] = None
    question: str
    type: QuestionType
    options: Optional[List[str]] = None
    answer: Optional[str] = None
    explanation: Optional[str] = None


class BudgetRange(BaseModel):
    min: float
    max: float
    currency: str


class TimelineRange(BaseModel):
    min: str
    max: str


class ServiceTier(BaseModel):
    name: ServiceTierName
    description: str
    includedFeatures: List[str]
    excludedFeatures: List[str]
    estimatedPrice: BudgetRange
    estimatedTimeline: TimelineRange
    isRecommended: bool = False


class BudgetAlignment(BaseModel):
    recommendedTier: str
    suggestions: List[str]


class ProjectBrief(BaseModel):
    id: str
    projectName: str
    originalRequest: str
    requirements: List[Requirement]
    vagueTerms: List[VagueTerm]
    checklist: List[ChecklistItem]
    questions: List[ClientQuestion]
    serviceTiers: List[ServiceTier]
    budgetAlignment: Optional[BudgetAlignment] = None
    createdAt: str
    updatedAt: str
    version: int = 1
    isClientView: Optional[bool] = False
    clientAnswers: Optional[dict] = None
    selectedTier: Optional[str] = None
    clientBudget: Optional[float] = None
    currency: Optional[str] = None
    clientCpk: Optional[str] = None


class AnalysisResult(BaseModel):
    """Response model for analysis"""
    id: str
    projectName: str
    originalRequest: str
    requirements: List[Requirement]
    vagueTerms: List[VagueTerm]
    checklist: List[ChecklistItem]
    questions: List[ClientQuestion]
    estimatedPrice: Optional[BudgetRange] = None
    estimatedTimeline: Optional[TimelineRange] = None


class ProjectSummary(BaseModel):
    """Lightweight project row for history / dashboard listings."""

    id: str
    projectName: str
    createdAt: Optional[str] = None
    updatedAt: Optional[str] = None
    version: int = 1
    clientBudget: Optional[float] = None
    selectedTier: Optional[str] = None
    requirementCount: Optional[int] = None
    questionCount: Optional[int] = None
    answeredCount: Optional[int] = None


class ClientAnswerSubmission(BaseModel):
    """Model for submitting client answers"""
    questionId: str
    answer: str


class BulkAnswerSubmission(BaseModel):
    """Model for submitting many client answers at once"""
    answers: List[ClientAnswerSubmission] = Field(default_factory=list)


class ServiceTierSelection(BaseModel):
    """Model for selecting a service tier on a project"""
    tier: str = Field(..., max_length=32)


class UpdatedRequirement(BaseModel):
    """A requirement as edited by the user in the UI."""
    id: str
    type: RequirementType
    content: str = Field(..., min_length=1, max_length=5000)
    classification: Classification
    confidence: float = Field(0.5, ge=0.0, le=1.0)
    sourcePhrase: Optional[str] = None


class UpdatedChecklistItem(BaseModel):
    """A checklist item as edited by the user in the UI."""
    id: str
    description: str = Field(..., min_length=1, max_length=2000)
    status: Literal["confirmed", "pending", "missing"]
    requirementId: Optional[str] = None


class AnalysisUpdate(BaseModel):
    """Payload for user edits to a project's requirements / checklist."""
    requirements: List[UpdatedRequirement]
    checklist: List[UpdatedChecklistItem]


# In-memory storage (will be replaced with Supabase in production)
projects_db: dict = {}
briefs_db: dict = {}
answers_db: dict = {}


class Project(BaseModel):
    """Project database model"""
    id: str
    projectName: str
    originalRequest: str
    clientBudget: Optional[float] = None
    currency: str = "USD"
    clientCpk: Optional[str] = None
    requirements: List[Requirement] = []
    vagueTerms: List[VagueTerm] = []
    checklist: List[ChecklistItem] = []
    questions: List[ClientQuestion] = []
    clientAnswers: dict = {}
    version: int = 1
    createdAt: str
    updatedAt: str


# Database utilities
def get_next_version(project: Project) -> int:
    """Get the next version number for a project"""
    return project.version + 1


def generate_id() -> str:
    """Generate a unique project ID"""
    return f"proj_{uuid.uuid4().hex[:12]}"


def generate_question_id() -> str:
    """Generate a unique question ID"""
    return f"q_{uuid.uuid4().hex[:8]}"


def generate_requirement_id() -> str:
    """Generate a unique requirement ID"""
    return f"req_{uuid.uuid4().hex[:8]}"


def generate_checklist_id() -> str:
    """Generate a unique checklist item ID"""
    return f"chk_{uuid.uuid4().hex[:8]}"