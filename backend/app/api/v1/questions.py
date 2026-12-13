import json
import logging
import uuid
from typing import Any, List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user_id, get_optional_user_id
from app.db.models import Project, Question, ExtractedItem, ProjectStatus
from app.schemas.question import (
    QuestionResponse, GenerateQuestionsRequest, ClientAnswerRequest,
    ClientQuestionnaireResponse, ShareableQuestionnaire
)
from app.services.ai_service import ai_service, load_user_provider_keys, load_user_provider_models

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/questions", tags=["Questions"])


QUESTION_GENERATION_PROMPT = """You are an expert requirements analyst. Generate a prioritized list of clarification questions for a client based on the extracted requirements.

CONTEXT:
- Original request: {original_request}
- Extracted items with labels:
{items_summary}

RULES:
1. Focus on items labeled "unclear" and "missing" - these need client input.
2. Generate questions that are SPECIFIC to this project, not generic.
3. Use appropriate question types:
   - "multiple_choice" for options with "Type your own answer" always included
   - "text" for open-ended
   - "budget" for budget ranges
   - "pages" for page counts
   - "auth" for yes/no authentication questions
   - "chatbot" for yes/no chatbot questions
   - "custom" for other types
4. Prioritize: blockers first (missing critical info), then high-impact unclear items.
5. Include technical term explanations for complex terms.
6. Maximum 10 questions.

OUTPUT FORMAT (JSON only):
{{
  "questions": [
    {{
      "question_text": "How many pages does the website need?",
      "question_type": "pages",
      "options": [
        {{"label": "1-5 pages", "value": "1-5"}},
        {{"label": "6-10 pages", "value": "6-10"}},
        {{"label": "11-20 pages", "value": "11-20"}},
        {{"label": "20+ pages", "value": "20+"}},
        {{"label": "Type your own answer", "value": "custom"}}
      ]
    }},
    {{
      "question_text": "Do you need user authentication/login?",
      "question_type": "auth",
      "options": [
        {{"label": "Yes, with email/password", "value": "email_password"}},
        {{"label": "Yes, with social login (Google, GitHub)", "value": "social"}},
        {{"label": "No, public access only", "value": "none"}},
        {{"label": "Not sure - explain options", "value": "explain"}}
      ]
    }}
  ],
  "tech_explanations": {{
    "authentication": "Verifying user identity (login, signup, password reset)",
    "PCI DSS": "Payment Card Industry Data Security Standard - required for handling credit cards"
  }}
}}"""


@router.post("/generate", response_model=List[QuestionResponse])
async def generate_questions(
    data: GenerateQuestionsRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Generate clarification questions for a project."""
    project = db.query(Project).filter(
        Project.id == data.project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    # Get extracted items
    items = db.query(ExtractedItem).filter(
        ExtractedItem.project_id == data.project_id
    ).all()

    items_summary = "\n".join([
        f"- [{item.label}] {item.category}: {item.content}" +
        (f" (source: \"{item.source_quote}\")" if item.source_quote else "")
        for item in items
    ])

    # Questions that have already been answered must not be replaced: doing so
    # would orphan the client's answers. Return the existing questionnaire.
    existing_questions = db.query(Question).filter(
        Question.project_id == data.project_id
    ).order_by(Question.created_at).all()

    if existing_questions and any(q.answer for q in existing_questions):
        return [
            QuestionResponse(
                id=q.id,
                project_id=q.project_id,
                question_text=q.question_text,
                question_type=q.question_type.value if hasattr(q.question_type, 'value') else q.question_type,
                options=q.options,
                answer=q.answer,
                answered_at=q.answered_at,
                created_at=q.created_at,
            )
            for q in existing_questions
        ]

    # If there are unanswered questions, regenerate them from scratch so that
    # repeated clicks do not accumulate near-duplicate AI questions.
    if existing_questions:
        for question in existing_questions:
            db.delete(question)
        db.flush()
        existing_questions = []

    # Generate questions via AI. If the provider is unavailable or returns an
    # empty list (for example, when the brief is too vague to analyse), fall
    # back to deterministic baseline questions so the flow never dead-ends.
    questions_data: List[dict] = []
    try:
        response_text, _ = await ai_service.generate_with_fallback(
            prompt=QUESTION_GENERATION_PROMPT.format(
                original_request=project.original_request,
                items_summary=items_summary or "(no requirements were extracted)",
            ),
            temperature=0.3,
            response_format={"type": "json_object"},
            user_keys=load_user_provider_keys(db, user_id),
            user_models=load_user_provider_models(db, user_id),
        )
        questions_data = _parse_generated_questions(response_text)
    except Exception as exc:
        logger.warning("Question generation provider failed: %s", exc)

    if not questions_data:
        questions_data = _generate_fallback_questions(items, project.original_request)

    seen_texts = {_normalize_question_text(q.question_text) for q in existing_questions}

    # Save questions to database, skipping empty/malformed/duplicate entries.
    saved_questions = []
    for q_data in questions_data:
        if not isinstance(q_data, dict):
            continue
        question_text = str(q_data.get("question_text") or "").strip()
        normalized = _normalize_question_text(question_text)
        if not question_text or normalized in seen_texts:
            continue

        question_type = str(q_data.get("question_type") or "text").strip().lower()
        if question_type not in {
            "multiple_choice", "text", "budget", "pages", "auth", "chatbot", "custom"
        }:
            question_type = "text"
        options = _normalize_options(q_data.get("options"))
        if options and question_type in {"text", "custom"}:
            # The frontend renders options only for multiple_choice questions.
            question_type = "multiple_choice"

        question = Question(
            project_id=data.project_id,
            question_text=question_text,
            question_type=question_type,
            options=options,
        )
        db.add(question)
        saved_questions.append(question)
        seen_texts.add(normalized)

    # Update project status once there is at least one question to ask.
    all_questions = existing_questions + saved_questions
    if all_questions:
        project.status = ProjectStatus.CLARIFICATION
    db.commit()

    # Refresh to get IDs, then return the complete, chronologically ordered set.
    for q in saved_questions:
        db.refresh(q)

    current_questions = db.query(Question).filter(
        Question.project_id == data.project_id
    ).order_by(Question.created_at, Question.id).all()

    return [
        QuestionResponse(
            id=q.id,
            project_id=q.project_id,
            question_text=q.question_text,
            question_type=q.question_type.value if hasattr(q.question_type, 'value') else q.question_type,
            options=q.options,
            answer=q.answer,
            answered_at=q.answered_at,
            created_at=q.created_at,
        )
        for q in current_questions
    ]


@router.get("/public/{share_token}", response_model=ShareableQuestionnaire)
async def get_public_questionnaire(
    share_token: str,
    db: Session = Depends(get_db),
):
    """Get questionnaire for client (no auth required)."""
    # Share token is the project UUID (no separate token store yet).
    try:
        project_id = UUID(share_token)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invalid questionnaire link"
        )

    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Questionnaire not found"
        )

    questions = db.query(Question).filter(
        Question.project_id == project_id
    ).order_by(Question.created_at).all()

    # Generate tech explanations for terms in questions
    tech_explanations = _generate_tech_explanations(questions)

    return ShareableQuestionnaire(
        project_id=project.id,
        title=project.title,
        original_request=project.original_request,
        questions=[
            QuestionResponse(
                id=q.id,
                project_id=q.project_id,
                question_text=q.question_text,
                question_type=q.question_type,
                options=q.options,
                answer=q.answer,
                answered_at=q.answered_at,
                created_at=q.created_at,
            )
            for q in questions
        ],
        tech_explanations=tech_explanations,
    )


@router.get("/{project_id}", response_model=List[QuestionResponse])
async def get_questions(
    project_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Get all questions for a project."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    questions = db.query(Question).filter(
        Question.project_id == project_id
    ).order_by(Question.created_at).all()

    return [
        QuestionResponse(
            id=q.id,
            project_id=q.project_id,
            question_text=q.question_text,
            question_type=q.question_type,
            options=q.options,
            answer=q.answer,
            answered_at=q.answered_at,
            created_at=q.created_at,
        )
        for q in questions
    ]


@router.post("/answer", response_model=QuestionResponse)
async def answer_question(
    data: ClientAnswerRequest,
    user_id: Optional[str] = Depends(get_optional_user_id),
    db: Session = Depends(get_db),
):
    """Submit an answer to a question (client or user)."""
    question = db.query(Question).filter(Question.id == data.question_id).first()
    if not question:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Question not found"
        )

    question.answer = data.answer
    question.answered_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(question)

    # Update related extracted items based on answer
    await _update_items_from_answer(db, question, data.answer)

    return QuestionResponse(
        id=question.id,
        project_id=question.project_id,
        question_text=question.question_text,
        question_type=question.question_type,
        options=question.options,
        answer=question.answer,
        answered_at=question.answered_at,
        created_at=question.created_at,
    )


@router.post("/{project_id}/send", response_model=ClientQuestionnaireResponse)
async def send_questionnaire(
    project_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Generate a shareable link for the client questionnaire."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    questions = db.query(Question).filter(
        Question.project_id == project_id
    ).all()

    share_token = str(project_id)  # In production, use a proper UUID token

    return ClientQuestionnaireResponse(
        project_id=project_id,
        questions=[
            QuestionResponse(
                id=q.id,
                project_id=q.project_id,
                question_text=q.question_text,
                question_type=q.question_type,
                options=q.options,
                answer=q.answer,
                answered_at=q.answered_at,
                created_at=q.created_at,
            )
            for q in questions
        ],
        share_token=share_token,
    )


# Helper functions
from datetime import datetime, timezone


def _enum_value(value: Any) -> str:
    """Return the string value for SQLAlchemy enums and plain strings."""
    return str(getattr(value, "value", value))


def _normalize_question_text(text: str) -> str:
    return " ".join(str(text).lower().split()).strip(" .?!:;")


def _load_json_object(text: str) -> Any:
    """Parse JSON, tolerating markdown fences and leading/trailing prose."""
    cleaned = (text or "").strip()
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass

    if "```" in cleaned:
        chunks = cleaned.split("```")
        for chunk in chunks:
            candidate = chunk.strip()
            if candidate.startswith("json"):
                candidate = candidate[4:].strip()
            if candidate.startswith("{") or candidate.startswith("["):
                try:
                    return json.loads(candidate)
                except json.JSONDecodeError:
                    continue

    start = min(
        (position for position in (cleaned.find("{"), cleaned.find("[")) if position >= 0),
        default=-1,
    )
    if start >= 0:
        end = max(cleaned.rfind("}"), cleaned.rfind("]"))
        if end > start:
            try:
                return json.loads(cleaned[start:end + 1])
            except json.JSONDecodeError:
                pass
    raise json.JSONDecodeError("No valid JSON object found", cleaned, 0)


def _parse_generated_questions(response_text: str) -> List[dict]:
    try:
        data = _load_json_object(response_text)
    except json.JSONDecodeError:
        return []
    if isinstance(data, list):
        questions = data
    elif isinstance(data, dict):
        questions = data.get("questions", [])
    else:
        return []
    if not isinstance(questions, list):
        return []
    return [question for question in questions if isinstance(question, dict)]


def _normalize_options(options: Any) -> Optional[List[dict]]:
    """Normalize AI options to the {label, value} shape the frontend expects."""
    if not isinstance(options, list):
        return None

    normalized = []
    for option in options:
        if isinstance(option, dict):
            label = str(option.get("label") or option.get("text") or "").strip()
            value = str(option.get("value") or label).strip()
        elif isinstance(option, str):
            label = option.strip()
            value = label
        else:
            continue
        if label:
            normalized.append({"label": label, "value": value or label})
    return normalized or None


def _generate_fallback_questions(items, original_request: str = "") -> List[dict]:
    """Generate useful baseline questions when AI generation is unavailable.

    Works with an empty extraction too: if the brief was too vague to extract
    requirements, we ask the client for the missing fundamentals instead of
    returning an empty questionnaire.
    """
    questions: List[dict] = []

    item_values = []
    for item in items or []:
        item_values.append(
            {
                "category": _enum_value(getattr(item, "category", "")),
                "label": _enum_value(getattr(item, "label", "")),
                "content": str(getattr(item, "content", "") or "").lower(),
            }
        )

    # Only treat text as evidence when it came from a real (non-missing) item.
    # Otherwise placeholder lines like "Budget ... not specified" would make
    # the generator think a budget was already supplied and skip asking for it.
    present_contents = [
        item["content"] for item in item_values if item["label"] != "missing"
    ]
    haystack = " ".join(present_contents + [str(original_request or "").lower()])

    has_deliverable = any(
        item["category"] == "deliverable" and item["label"] != "missing"
        for item in item_values
    )
    has_pages = "page" in haystack
    has_auth = any(
        term in haystack for term in ("auth", "login", "sign in", "sign-in", "account")
    )
    has_budget = any(
        term in haystack
        for term in ("budget", "cost", "price", "pricing", "₹", "$", "usd", "inr")
    )
    has_date = any(
        item["category"] == "date" and item["label"] != "missing"
        for item in item_values
    ) or any(
        term in haystack for term in ("deadline", "launch", "go live", "go-live", "due date")
    )
    has_responsibility = any(
        item["category"] == "responsibility" and item["label"] != "missing"
        for item in item_values
    )
    has_integration = any(
        term in haystack
        for term in ("integration", "integrate", "api", "salesforce", "crm", "erp", "webhook")
    )

    if not has_deliverable:
        questions.append({
            "question_text": "What is the main deliverable you expect from this project?",
            "question_type": "text",
            "options": None,
        })

    if not has_pages:
        questions.append({
            "question_text": "How many pages or screens does the project need?",
            "question_type": "pages",
            "options": [
                {"label": "1-5 pages", "value": "1-5"},
                {"label": "6-10 pages", "value": "6-10"},
                {"label": "11-20 pages", "value": "11-20"},
                {"label": "20+ pages", "value": "20+"},
                {"label": "Type your own answer", "value": "custom"},
            ],
        })

    if not has_auth:
        questions.append({
            "question_text": "Do you need user authentication (login/signup)?",
            "question_type": "auth",
            "options": [
                {"label": "Yes, email/password", "value": "email_password"},
                {"label": "Yes, social login (Google, GitHub)", "value": "social"},
                {"label": "No, public only", "value": "none"},
                {"label": "Not sure - explain options", "value": "explain"},
            ],
        })

    if not has_budget:
        questions.append({
            "question_text": "What is your budget range for this project?",
            "question_type": "budget",
            "options": [
                {"label": "Under ₹50,000", "value": "under_50k"},
                {"label": "₹50,000 - ₹1,00,000", "value": "50k_1l"},
                {"label": "₹1,00,000 - ₹3,00,000", "value": "1l_3l"},
                {"label": "₹3,00,000 - ₹5,00,000", "value": "3l_5l"},
                {"label": "₹5,00,000+", "value": "5l_plus"},
                {"label": "Type your own answer", "value": "custom"},
            ],
        })

    if not has_date:
        questions.append({
            "question_text": "When do you need this completed by?",
            "question_type": "text",
            "options": None,
        })

    if not has_responsibility:
        questions.append({
            "question_text": "Who will provide the content and assets (text, images, logos)?",
            "question_type": "multiple_choice",
            "options": [
                {"label": "We will provide everything", "value": "client_provided"},
                {"label": "We have some assets, but need help with the rest", "value": "partial"},
                {"label": "We need help creating all content and assets", "value": "need_help"},
                {"label": "Not sure - explain options", "value": "explain"},
            ],
        })

    if not has_integration:
        questions.append({
            "question_text": "Does this project need to integrate with existing systems or tools (payments, CRM, email, etc.)?",
            "question_type": "multiple_choice",
            "options": [
                {"label": "Yes, payment processing", "value": "payments"},
                {"label": "Yes, CRM or email marketing", "value": "crm_email"},
                {"label": "Yes, another system (please describe)", "value": "other"},
                {"label": "No integrations needed", "value": "none"},
                {"label": "Not sure - explain options", "value": "explain"},
            ],
        })

    # Always give the client at least two meaningful things to answer.
    if len(questions) < 2:
        questions.append({
            "question_text": "What are the must-have features or user flows for this project?",
            "question_type": "text",
            "options": None,
        })
    if len(questions) < 2:
        questions.append({
            "question_text": "What does a successful outcome look like for you?",
            "question_type": "text",
            "options": None,
        })

    return questions[:8]


def _generate_tech_explanations(questions: List[Question]) -> dict:
    """Generate plain-language explanations for technical terms in questions."""
    explanations = {}

    # Common technical terms that might appear
    term_definitions = {
        "authentication": "Verifying who a user is (login, signup, password reset, session management)",
        "authorization": "Controlling what a logged-in user can access (roles, permissions)",
        "api": "Application Programming Interface - how different software systems talk to each other",
        "database": "Where your data is stored (users, products, orders, content)",
        "cms": "Content Management System - lets you edit website content without code",
        "responsive": "Website automatically adjusts layout for mobile, tablet, desktop",
        "seo": "Search Engine Optimization - helps your site appear in Google search results",
        "ssl/tls": "Encryption that makes your site secure (https:// instead of http://)",
        "pci dss": "Security standard required if you accept credit card payments",
        "webhook": "Automated notifications sent from one system to another when something happens",
        "ci/cd": "Continuous Integration/Continuous Deployment - automated testing and deployment",
        "docker": "Containerization - packages your app with all dependencies for consistent deployment",
        "kubernetes": "Orchestration system for managing containerized applications at scale",
        "graphql": "Query language for APIs - lets clients request exactly the data they need",
        "rest": "Standard architecture for web APIs using HTTP verbs (GET, POST, PUT, DELETE)",
        "jwt": "JSON Web Token - secure way to transmit user identity between systems",
        "oauth": "Open Authorization - lets users log in with Google, GitHub, etc. instead of creating new passwords",
    }

    # Scan questions for terms
    all_text = " ".join([q.question_text.lower() for q in questions])
    if questions:
        for q in questions:
            if q.options:
                for opt in q.options:
                    if isinstance(opt, dict):
                        opt_text = f"{opt.get('label', '')} {opt.get('value', '')}"
                    else:
                        opt_text = f"{getattr(opt, 'label', '')} {getattr(opt, 'value', '')}"
                    all_text += " " + opt_text.lower()

    for term, definition in term_definitions.items():
        if term in all_text:
            explanations[term] = definition

    return explanations


async def _update_items_from_answer(db: Session, question: Question, answer: str):
    """Update extracted items based on client answer."""
    # This would map answers back to unclear/missing items
    # For now, we'll just mark the project as having answers
    project = db.query(Project).filter(Project.id == question.project_id).first()
    if project and project.status == "clarification":
        # Check if all questions answered
        unanswered = db.query(Question).filter(
            Question.project_id == question.project_id,
            Question.answer.is_(None)
        ).count()
        if unanswered == 0:
            project.status = "planning"
            db.commit()


# ==================== Client Portal Endpoint ====================

from pydantic import BaseModel
from sqlalchemy import func

from app.db.models import Profile


class ClientPortalQuestion(BaseModel):
    id: str
    question_text: str
    question_type: str
    options: Optional[List[dict]] = None
    answer: Optional[str] = None
    answered_at: Optional[str] = None


class ClientQuestionnaireSummary(BaseModel):
    project_id: str
    project_title: str
    status: str
    sent_at: str
    total_questions: int
    answered_count: int
    completion_percent: int
    questions: List[ClientPortalQuestion] = []


def _question_type_value(question: Question) -> str:
    return (
        question.question_type.value
        if hasattr(question.question_type, "value")
        else question.question_type
    )


@router.get("/client/{email}", response_model=List[ClientQuestionnaireSummary])
async def get_client_questionnaires(
    email: str,
    db: Session = Depends(get_db),
):
    """Get questionnaires for a registered client email (no auth required).

    Projects are owned by freelancers, so an unregistered client cannot be
    linked to a project by email. Registered profiles can use the portal to
    see every project that has clarification questions. Unregistered clients
    should use the shared questionnaire link instead.
    """
    normalized_email = email.strip().lower()
    if not normalized_email:
        return []

    profile = (
        db.query(Profile)
        .filter(func.lower(Profile.email) == normalized_email)
        .first()
    )
    if not profile:
        return []

    projects = (
        db.query(Project)
        .filter(Project.user_id == profile.id)
        .order_by(Project.created_at.desc())
        .all()
    )

    results: List[ClientQuestionnaireSummary] = []
    for project in projects:
        questions = (
            db.query(Question)
            .filter(Question.project_id == project.id)
            .order_by(Question.created_at)
            .all()
        )
        if not questions:
            continue

        answered = sum(1 for question in questions if question.answer)
        total = len(questions)
        status_value = (
            project.status.value
            if hasattr(project.status, "value")
            else project.status
        )

        results.append(
            ClientQuestionnaireSummary(
                project_id=str(project.id),
                project_title=project.title,
                status=status_value,
                sent_at=project.created_at.isoformat() if project.created_at else "",
                total_questions=total,
                answered_count=answered,
                completion_percent=int(answered / total * 100) if total else 0,
                questions=[
                    ClientPortalQuestion(
                        id=str(question.id),
                        question_text=question.question_text,
                        question_type=_question_type_value(question),
                        options=question.options,
                        answer=question.answer,
                        answered_at=(
                            question.answered_at.isoformat()
                            if question.answered_at
                            else None
                        ),
                    )
                    for question in questions
                ],
            )
        )

    return results
