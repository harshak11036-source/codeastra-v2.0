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
    definition: Optional[str] = None


class GlossaryTerm(BaseModel):
    """A plain-language Click-to-Explain definition."""

    term: str
    definition: str
    category: str = "term"


class ReferenceSite(BaseModel):
    """A reference website shown in the visual/functional reference gallery."""

    id: str = Field(default_factory=lambda: f"ref_{uuid.uuid4().hex[:8]}")
    title: str
    url: str
    description: str = ""
    source: str = "curated"


class ComplexityEstimate(BaseModel):
    """Scope-based estimate used to scale tier prices and timelines."""

    score: float
    level: str
    estimatedHours: int
    drivers: List[str] = Field(default_factory=list)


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
    estimatedHours: Optional[int] = None
    tierNumber: Optional[int] = None


class ConsultationRequestModel(BaseModel):
    """A request to book a pre-workflow Meet/Zoom consultation."""

    name: str = Field(..., min_length=1, max_length=120)
    email: str = Field(..., min_length=3, max_length=200)
    preferredDate: str = Field(..., min_length=4, max_length=32)
    preferredTime: str = Field(..., min_length=1, max_length=32)
    timezone: str = Field("UTC", max_length=80)
    platform: Literal["google-meet", "zoom"] = "google-meet"
    notes: Optional[str] = Field(None, max_length=2000)
    projectId: Optional[str] = None


class ConsultationBooking(ConsultationRequestModel):
    """A stored consultation booking with join/calendar links."""

    id: str
    status: str = "confirmed"
    meetingUrl: Optional[str] = None
    calendarUrl: Optional[str] = None
    createdAt: str


class DocumentUpdate(BaseModel):
    """Sanitized rich-text HTML for the editable project document."""

    html: str = Field(default="", max_length=200000)


class ChecklistCreate(BaseModel):
    """A new checklist item added in the final brief."""

    description: str = Field(..., min_length=1, max_length=2000)
    status: Literal["confirmed", "pending", "missing"] = "pending"
    requirementId: Optional[str] = None


class ChecklistUpdate(BaseModel):
    """Inline edits to a checklist item (description and/or status)."""

    description: Optional[str] = Field(None, min_length=1, max_length=2000)
    status: Optional[Literal["confirmed", "pending", "missing"]] = None


class ChecklistReorder(BaseModel):
    """New top-to-bottom order for checklist item ids."""

    ids: List[str] = Field(default_factory=list)


class ReferenceRefreshRequest(BaseModel):
    """Optional search key override when refreshing the reference gallery."""

    searchKey: Optional[str] = None


class SettingsTestRequest(BaseModel):
    """Optional overrides used by the API-key settings dialog."""

    apiKey: Optional[str] = None
    apiBase: Optional[str] = None
    model: Optional[str] = None
    searchKey: Optional[str] = None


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
    references: List[ReferenceSite] = Field(default_factory=list)
    glossary: List[GlossaryTerm] = Field(default_factory=list)
    complexity: Optional[ComplexityEstimate] = None
    briefDocument: Optional[str] = None
    documentEdited: bool = False
    consultation: Optional[ConsultationBooking] = None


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
    references: List[ReferenceSite] = Field(default_factory=list)
    glossary: List[GlossaryTerm] = Field(default_factory=list)
    complexity: Optional[ComplexityEstimate] = None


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
consultations_db: dict = {}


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