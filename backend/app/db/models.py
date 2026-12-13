from datetime import datetime
from enum import Enum as PyEnum
from typing import Optional, List
from uuid import UUID, uuid4
from sqlalchemy import (
    Column, String, Text, DateTime, ForeignKey, Enum as SAEnum, Integer,
    Boolean, JSON, DECIMAL, Index, UniqueConstraint, func
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import relationship, declarative_base

Base = declarative_base()


def Enum(enum_cls, **kwargs):  # noqa: N802 - mirrors SQLAlchemy's Enum constructor
    """Persist Python enum values (e.g. "draft") instead of member names ("DRAFT").

    The API and services use the lowercase values everywhere, so making the
    database representation match avoids filters such as
    ``Project.status == "clarification"`` silently returning no rows.
    """
    kwargs.setdefault("values_callable", lambda cls: [member.value for member in cls])
    return SAEnum(enum_cls, **kwargs)


class UserRole(str, PyEnum):
    CLIENT = "client"
    DEVELOPER = "developer"
    ADMIN = "admin"


class ProjectStatus(str, PyEnum):
    DRAFT = "draft"
    REVIEW = "review"
    CLARIFICATION = "clarification"
    PLANNING = "planning"
    MATCHING = "matching"
    COMPLETE = "complete"


class ItemCategory(str, PyEnum):
    DELIVERABLE = "deliverable"
    FEATURE = "feature"
    CONSTRAINT = "constraint"
    DATE = "date"
    RESPONSIBILITY = "responsibility"


class ItemLabel(str, PyEnum):
    CONFIRMED = "confirmed"
    UNCLEAR = "unclear"
    MISSING = "missing"


class SourceType(str, PyEnum):
    ORIGINAL = "original"
    CLIENT_ANSWER = "client_answer"
    VOICE_TRANSCRIPT = "voice_transcript"


class QuestionType(str, PyEnum):
    MULTIPLE_CHOICE = "multiple_choice"
    TEXT = "text"
    BUDGET = "budget"
    PAGES = "pages"
    AUTH = "auth"
    CHATBOT = "chatbot"
    CUSTOM = "custom"


class ChecklistStatus(str, PyEnum):
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    DONE = "done"
    BLOCKED = "blocked"


class ConstraintType(str, PyEnum):
    TECHNICAL = "technical"
    BUDGET = "budget"
    TIMELINE = "timeline"
    REGULATORY = "regulatory"
    OTHER = "other"


class ConstraintSeverity(str, PyEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class SkillLevel(str, PyEnum):
    JUNIOR = "junior"
    MID = "mid"
    SENIOR = "senior"
    LEAD = "lead"
    ARCHITECT = "architect"


class ConsultationStatus(str, PyEnum):
    REQUESTED = "requested"
    CONFIRMED = "confirmed"
    COMPLETED = "completed"
    CANCELLED = "cancelled"
    DECLINED = "declined"


class NotificationRecipientKind(str, PyEnum):
    PROFILE = "profile"
    DEVELOPER = "developer"


class AIProvider(str, PyEnum):
    OPENAI = "openai"
    ANTHROPIC = "anthropic"
    GOOGLE = "google"
    GROQ = "groq"
    TOGETHER = "together"
    NVIDIA = "nvidia"


class VoiceStatus(str, PyEnum):
    PROCESSING = "processing"
    READY = "ready"
    CORRECTED = "corrected"
    EXTRACTED = "extracted"


class EstimatorComplexity(str, PyEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class FeedbackCategory(str, PyEnum):
    BUG = "bug"
    FEATURE = "feature"
    IMPROVEMENT = "improvement"
    OTHER = "other"


class FeedbackStatus(str, PyEnum):
    OPEN = "open"
    IN_REVIEW = "in_review"
    PLANNED = "planned"
    IN_PROGRESS = "in_progress"
    DONE = "done"
    REJECTED = "rejected"


class MaintenanceRecurrence(str, PyEnum):
    ONCE = "once"
    WEEKLY = "weekly"
    MONTHLY = "monthly"
    QUARTERLY = "quarterly"
    YEARLY = "yearly"


class MaintenanceStatus(str, PyEnum):
    UPCOMING = "upcoming"
    SENT = "sent"
    COMPLETED = "completed"
    SNOOZED = "snoozed"


class ChatRole(str, PyEnum):
    USER = "user"
    ASSISTANT = "assistant"
    SYSTEM = "system"


class Profile(Base):
    __tablename__ = "profiles"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    email = Column(String(255), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=True)
    full_name = Column(String(255))
    role = Column(Enum(UserRole), default=UserRole.CLIENT)
    company = Column(String(255))
    token_version = Column(Integer, nullable=False, default=0, server_default="0")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    projects = relationship("Project", back_populates="owner", cascade="all, delete-orphan")
    ai_keys = relationship("AIProviderKey", back_populates="user", cascade="all, delete-orphan")
    consultations = relationship("Consultation", back_populates="client", cascade="all, delete-orphan")
    voice_transcripts = relationship("VoiceTranscript", back_populates="user", cascade="all, delete-orphan")
    feedback = relationship("Feedback", back_populates="user", cascade="all, delete-orphan")
    feedback_votes = relationship("FeedbackVote", back_populates="user", cascade="all, delete-orphan")
    feedback_comments = relationship("FeedbackComment", back_populates="user", cascade="all, delete-orphan")
    maintenance_reminders = relationship("MaintenanceReminder", back_populates="user", cascade="all, delete-orphan")
    chat_messages = relationship("ChatMessage", back_populates="user", cascade="all, delete-orphan")


class Project(Base):
    __tablename__ = "projects"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    user_id = Column(PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(500), nullable=False)
    original_request = Column(Text, nullable=False)
    status = Column(Enum(ProjectStatus), default=ProjectStatus.DRAFT, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    owner = relationship("Profile", back_populates="projects")
    extracted_items = relationship("ExtractedItem", back_populates="project", cascade="all, delete-orphan")
    questions = relationship("Question", back_populates="project", cascade="all, delete-orphan")
    checklist_items = relationship("ChecklistItem", back_populates="project", cascade="all, delete-orphan")
    constraints = relationship("Constraint", back_populates="project", cascade="all, delete-orphan")
    consultations = relationship("Consultation", back_populates="project", cascade="all, delete-orphan")
    voice_transcripts = relationship("VoiceTranscript", back_populates="project", cascade="all, delete-orphan")
    estimator_configs = relationship("EstimatorConfig", back_populates="project", cascade="all, delete-orphan")
    maintenance_reminders = relationship("MaintenanceReminder", back_populates="project", cascade="all, delete-orphan")
    chat_messages = relationship("ChatMessage", back_populates="project", cascade="all, delete-orphan")


class ExtractedItem(Base):
    __tablename__ = "extracted_items"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    project_id = Column(PG_UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    category = Column(Enum(ItemCategory), nullable=False)
    label = Column(Enum(ItemLabel), default=ItemLabel.MISSING)
    content = Column(Text, nullable=False)
    source_quote = Column(Text)
    source_type = Column(Enum(SourceType), default=SourceType.ORIGINAL)
    position = Column(Integer, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    project = relationship("Project", back_populates="extracted_items")

    __table_args__ = (
        Index("ix_extracted_items_project_category", "project_id", "category"),
    )


class Question(Base):
    __tablename__ = "questions"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    project_id = Column(PG_UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    question_text = Column(Text, nullable=False)
    question_type = Column(Enum(QuestionType), default=QuestionType.TEXT)
    options = Column(JSON)
    answer = Column(Text)
    answered_at = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    project = relationship("Project", back_populates="questions")


class ChecklistItem(Base):
    __tablename__ = "checklist_items"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    project_id = Column(PG_UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(500), nullable=False)
    description = Column(Text)
    status = Column(Enum(ChecklistStatus), default=ChecklistStatus.PENDING)
    priority = Column(Integer, default=0)
    estimated_hours = Column(DECIMAL(6, 2))
    assigned_dev_id = Column(PG_UUID(as_uuid=True), ForeignKey("developers.id"))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    project = relationship("Project", back_populates="checklist_items")
    assigned_developer = relationship("Developer", back_populates="assigned_items")


class Constraint(Base):
    __tablename__ = "constraints"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    project_id = Column(PG_UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    constraint_text = Column(Text, nullable=False)
    type = Column(Enum(ConstraintType), default=ConstraintType.OTHER)
    severity = Column(Enum(ConstraintSeverity), default=ConstraintSeverity.MEDIUM)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    project = relationship("Project", back_populates="constraints")


class Developer(Base):
    __tablename__ = "developers"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    full_name = Column(String(255), nullable=False)
    email = Column(String(255), unique=True, nullable=False)
    hashed_password = Column(String(255), nullable=True)
    phone = Column(String(50))
    portfolio_url = Column(String(500))
    linkedin_url = Column(String(500))
    github_url = Column(String(500))
    skill_level = Column(Enum(SkillLevel), default=SkillLevel.MID)
    hourly_rate_inr = Column(DECIMAL(10, 2), nullable=False)
    skills = Column(JSON)
    bio = Column(Text)
    avatar_url = Column(String(500))
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    # Relationships
    assigned_items = relationship("ChecklistItem", back_populates="assigned_developer")
    consultations = relationship("Consultation", back_populates="developer")


class Consultation(Base):
    __tablename__ = "consultations"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    project_id = Column(PG_UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    developer_id = Column(PG_UUID(as_uuid=True), ForeignKey("developers.id"), index=True)
    client_id = Column(PG_UUID(as_uuid=True), ForeignKey("profiles.id"), index=True)
    preferred_date = Column(DateTime(timezone=True), nullable=False)
    preferred_time = Column(String(10), nullable=False)  # HH:MM format
    timezone = Column(String(50), default="Asia/Kolkata")
    status = Column(Enum(ConsultationStatus), default=ConsultationStatus.REQUESTED)
    meeting_link = Column(String(500))
    notes = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    project = relationship("Project", back_populates="consultations")
    developer = relationship("Developer", back_populates="consultations")
    client = relationship("Profile", back_populates="consultations")


class AIProviderKey(Base):
    __tablename__ = "ai_provider_keys"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    user_id = Column(PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    provider = Column(Enum(AIProvider), nullable=False)
    encrypted_key = Column(Text, nullable=False)
    model = Column(String(255), nullable=True)  # User-selected model
    is_default = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    user = relationship("Profile", back_populates="ai_keys")

    __table_args__ = (
        UniqueConstraint("user_id", "provider", name="uq_user_provider"),
    )


class VoiceTranscript(Base):
    __tablename__ = "voice_transcripts"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    project_id = Column(PG_UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    audio_url = Column(String(500))
    transcript = Column(Text, nullable=False)
    corrected_transcript = Column(Text)
    status = Column(Enum(VoiceStatus), default=VoiceStatus.PROCESSING)
    duration_seconds = Column(Integer)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    project = relationship("Project", back_populates="voice_transcripts")
    user = relationship("Profile", back_populates="voice_transcripts")


class EstimatorConfig(Base):
    __tablename__ = "estimator_configs"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    project_id = Column(PG_UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    module_name = Column(String(255), nullable=False)
    complexity = Column(Enum(EstimatorComplexity), default=EstimatorComplexity.MEDIUM)
    feature_count = Column(Integer, default=1)
    developer_hours = Column(DECIMAL(6, 2))
    team_size = Column(Integer, default=1)
    testing_hours = Column(DECIMAL(6, 2), default=0)
    infrastructure_monthly_inr = Column(DECIMAL(10, 2), default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    project = relationship("Project", back_populates="estimator_configs")


class Feedback(Base):
    __tablename__ = "feedback"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    user_id = Column(PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), index=True)
    title = Column(String(500), nullable=False)
    description = Column(Text)
    category = Column(Enum(FeedbackCategory))
    status = Column(Enum(FeedbackStatus), default=FeedbackStatus.OPEN, index=True)
    votes = Column(Integer, default=0)
    is_public = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    user = relationship("Profile", back_populates="feedback")
    votes_rel = relationship("FeedbackVote", back_populates="feedback", cascade="all, delete-orphan")
    comments = relationship("FeedbackComment", back_populates="feedback", cascade="all, delete-orphan")


class FeedbackVote(Base):
    __tablename__ = "feedback_votes"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    feedback_id = Column(PG_UUID(as_uuid=True), ForeignKey("feedback.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    feedback = relationship("Feedback", back_populates="votes_rel")
    user = relationship("Profile", back_populates="feedback_votes")

    __table_args__ = (
        UniqueConstraint("feedback_id", "user_id", name="uq_feedback_user_vote"),
    )


class FeedbackComment(Base):
    __tablename__ = "feedback_comments"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    feedback_id = Column(PG_UUID(as_uuid=True), ForeignKey("feedback.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), index=True)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    feedback = relationship("Feedback", back_populates="comments")
    user = relationship("Profile", back_populates="feedback_comments")


class MaintenanceReminder(Base):
    __tablename__ = "maintenance_reminders"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    project_id = Column(PG_UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(500), nullable=False)
    description = Column(Text)
    due_date = Column(DateTime(timezone=True), nullable=False, index=True)
    recurrence = Column(Enum(MaintenanceRecurrence), default=MaintenanceRecurrence.ONCE)
    status = Column(Enum(MaintenanceStatus), default=MaintenanceStatus.UPCOMING, index=True)
    notified_at = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    project = relationship("Project", back_populates="maintenance_reminders")
    user = relationship("Profile", back_populates="maintenance_reminders")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    project_id = Column(PG_UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(Enum(ChatRole), nullable=False)
    content = Column(Text, nullable=False)
    message_metadata = Column("metadata", JSON)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    project = relationship("Project", back_populates="chat_messages")
    user = relationship("Profile", back_populates="chat_messages")


class Notification(Base):
    """Cross-role activity feed.

    Profiles (clients/admins) and developers are separate login entities, so a
    notification stores which kind of recipient it belongs to. Anything one
    role does that another role cares about (meeting requests, task updates,
    admin actions) writes a row here; every dashboard polls it.
    """
    __tablename__ = "notifications"

    id = Column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    recipient_kind = Column(Enum(NotificationRecipientKind), nullable=False)
    recipient_id = Column(PG_UUID(as_uuid=True), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    link = Column(String(500))
    is_read = Column(Boolean, nullable=False, default=False, server_default="0")
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    __table_args__ = (
        Index("ix_notifications_recipient", "recipient_kind", "recipient_id"),
    )