import logging
import re
from datetime import datetime, timedelta, timezone
from typing import List
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import case
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user_id
from app.db.models import Project, ChatMessage, ChatRole
from app.schemas.chat import ChatRequest, ChatResponse, ChatMessageResponse
from app.services.ai_service import ai_service, load_user_provider_keys, load_user_provider_models

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/chat", tags=["Chat"])


def _role_order():
    """Sort user messages before assistant replies when timestamps collide."""
    return case((ChatMessage.role == ChatRole.USER, 0), else_=1)


CHAT_SYSTEM_PROMPT = """You are an AI assistant helping with a project brief. You have access to the project's:
- Original client request
- Extracted requirements (confirmed/unclear/missing)
- Clarification questions and answers
- Checklist items
- Constraints
- Cost estimates

RULES:
1. Only answer based on the project data provided. Do not hallucinate.
2. If you don't know the answer, say "I don't have that information in the project data."
3. Cite sources in plain language (for example, "per the confirmed budget item"). Never output bracket tags, citation markers, or 【...】 annotations.
4. Be helpful but honest about limitations.
5. Never make up numbers, features, or details not in the data.
6. For estimates, always remind the user they are AI-generated and need developer verification.

Current project data:
{project_data}"""


@router.post("/{project_id}", response_model=ChatResponse)
async def chat_with_project(
    project_id: UUID,
    data: ChatRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Chat with AI about a project."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    # Build project context
    project_data = _build_project_context(project)

    # Get recent chat history (newest first, then restore chronological order).
    # The user/assistant tiebreaker keeps a reply from appearing above its
    # question when both rows share the same timestamp (SQLite's CURRENT_TIMESTAMP
    # only stores whole seconds by default).
    recent_messages = db.query(ChatMessage).filter(
        ChatMessage.project_id == project_id,
        ChatMessage.user_id == UUID(user_id)
    ).order_by(
        ChatMessage.created_at.desc(),
        _role_order().desc(),
        ChatMessage.id.desc(),
    ).limit(10).all()

    history = [
        {"role": msg.role.value if hasattr(msg.role, "value") else msg.role, "content": msg.content}
        for msg in reversed(recent_messages)
    ]

    # Add current user message
    history.append({"role": "user", "content": data.message})

    # Give the model the recent conversation so follow-up questions work.
    prior_turns = "\n".join(
        f"{msg['role'].capitalize()}: {msg['content']}" for msg in history[:-1]
    )
    prompt = (
        f"Conversation so far:\n{prior_turns}\n\nUser: {data.message}"
        if prior_turns
        else data.message
    )

    # Generate response. If no provider is available, answer deterministically
    # from the project data so chat remains usable without an API key.
    try:
        response_text, provider = await ai_service.generate_with_fallback(
            prompt=prompt,
            system_prompt=CHAT_SYSTEM_PROMPT.format(project_data=project_data),
            temperature=0.3,
            max_tokens=2000,
            user_keys=load_user_provider_keys(db, user_id),
            user_models=load_user_provider_models(db, user_id),
        )
    except Exception as exc:
        logger.warning("Chat provider unavailable, using local answer: %s", exc)
        response_text = _local_chat_response(project, data.message)
        provider = "local"

    response_text = _clean_ai_response(response_text)

    # Save user message and assistant reply with explicit, ordered timestamps.
    # Relying on the database default can give both rows the same second,
    # which previously caused the reply to render above the question.
    message_time = datetime.now(timezone.utc)
    user_msg = ChatMessage(
        project_id=project_id,
        user_id=UUID(user_id),
        role=ChatRole.USER,
        content=data.message,
        created_at=message_time,
    )
    db.add(user_msg)

    # Save assistant message
    assistant_msg = ChatMessage(
        project_id=project_id,
        user_id=UUID(user_id),
        role=ChatRole.ASSISTANT,
        content=response_text,
        message_metadata={"provider": provider},
        created_at=message_time + timedelta(microseconds=1),
    )
    db.add(assistant_msg)

    db.commit()
    db.refresh(assistant_msg)

    # Extract sources from project data (simplified)
    sources = _extract_sources(project, data.message)

    return ChatResponse(
        message=ChatMessageResponse(
            id=assistant_msg.id,
            project_id=assistant_msg.project_id,
            user_id=assistant_msg.user_id,
            role=assistant_msg.role.value if hasattr(assistant_msg.role, 'value') else assistant_msg.role,
            content=assistant_msg.content,
            metadata=assistant_msg.message_metadata,
            created_at=assistant_msg.created_at,
        ),
        sources=sources,
        confidence=0.8,
        disclaimer="AI-generated response — please verify before acting on it."
    )


@router.get("/{project_id}", response_model=List[ChatMessageResponse])
async def get_chat_history(
    project_id: UUID,
    limit: int = 50,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Get chat history for a project."""
    project = db.query(Project).filter(
        Project.id == project_id,
        Project.user_id == UUID(user_id)
    ).first()

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    messages = db.query(ChatMessage).filter(
        ChatMessage.project_id == project_id,
        ChatMessage.user_id == UUID(user_id)
    ).order_by(
        ChatMessage.created_at.desc(),
        _role_order().desc(),
        ChatMessage.id.desc(),
    ).limit(limit).all()

    return [
        ChatMessageResponse(
            id=msg.id,
            project_id=msg.project_id,
            user_id=msg.user_id,
            role=msg.role.value if hasattr(msg.role, 'value') else msg.role,
            content=msg.content,
            metadata=msg.message_metadata,
            created_at=msg.created_at,
        )
        for msg in reversed(messages)
    ]


def _clean_ai_response(text: str) -> str:
    """Remove citation artifacts that some models add (for example 【...】)."""
    cleaned = re.sub(r"【[^】]*】", "", text or "")
    cleaned = re.sub(r"[ \t]+\n", "\n", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def _local_chat_response(project: Project, question: str) -> str:
    """Answer common project questions from stored data when AI is unavailable."""
    text = (question or "").lower().strip()

    deliverables = [
        item
        for item in project.extracted_items
        if str(getattr(item.category, "value", item.category)) == "deliverable"
    ]
    constraints = list(project.constraints)
    open_questions = [q for q in project.questions if not q.answer]

    if text in {"hi", "hello", "hey", "hi there", "hello there"}:
        return (
            f"Hi! I can answer from the **{project.title}** project data. "
            "Try asking about deliverables, clarification questions, constraints, "
            "the checklist, or cost estimates."
        )

    if any(word in text for word in ("deliverable", "scope", "what are we building")):
        if not deliverables:
            return "I don't have any confirmed deliverables in the project data."
        lines = [
            f"- [{str(getattr(item.label, 'value', item.label)).upper()}] {item.content}"
            + (f' (source: "{item.source_quote}")' if item.source_quote else "")
            for item in deliverables[:8]
        ]
        return "Deliverables found in the project data:\n" + "\n".join(lines)

    if any(word in text for word in ("question", "clarif", "pending", "unanswered")):
        if not open_questions:
            return "There are no unanswered clarification questions in the project data."
        lines = [f"{index}. {q.question_text}" for index, q in enumerate(open_questions[:8], 1)]
        return "Pending clarification questions:\n" + "\n".join(lines)

    if any(word in text for word in ("budget", "cost", "price", "estimate", "how much")):
        parts = []
        budget_constraints = [
            c for c in constraints
            if "budget" in (c.constraint_text or "").lower()
            or "cost" in (c.constraint_text or "").lower()
        ]
        if budget_constraints:
            parts.append(
                "Budget constraints:\n"
                + "\n".join(f"- {c.constraint_text}" for c in budget_constraints[:5])
            )
        if project.estimator_configs:
            parts.append(
                "Estimator configuration:\n"
                + "\n".join(
                    f"- {config.module_name}: {str(getattr(config.complexity, 'value', config.complexity))}, "
                    f"{config.feature_count} features, {config.developer_hours or 'auto'} hours, "
                    f"team size {config.team_size}"
                    for config in project.estimator_configs[:5]
                )
            )
        if not parts:
            return "I don't have any budget or cost estimates in the project data yet."
        parts.append("These estimates are AI-generated and need developer verification.")
        return "\n\n".join(parts)

    if any(word in text for word in ("checklist", "task", "progress", "status")):
        if not project.checklist_items:
            return "There are no checklist items in the project data yet."
        lines = [
            f"- [{str(getattr(item.status, 'value', item.status)).upper()}] {item.title}"
            for item in project.checklist_items[:10]
        ]
        return "Checklist:\n" + "\n".join(lines)

    if any(word in text for word in ("constraint", "limitation", "requirement")):
        if not constraints:
            return "I don't have any constraints in the project data."
        lines = [
            f"- [{str(getattr(c.severity, 'value', c.severity)).upper()}] {c.constraint_text}"
            for c in constraints[:8]
        ]
        return "Constraints:\n" + "\n".join(lines)

    confirmed = [item for item in project.extracted_items if str(getattr(item.label, "value", item.label)) == "confirmed"]
    summary = [
        f"**{project.title}** — project data summary:",
        f"- Extracted requirements: {len(project.extracted_items)} ({len(confirmed)} confirmed)",
        f"- Clarification questions: {len(project.questions)} ({len(open_questions)} unanswered)",
        f"- Checklist items: {len(project.checklist_items)}",
        f"- Constraints: {len(constraints)}",
        f"- Estimator configurations: {len(project.estimator_configs)}",
        "",
        "I can go into detail on deliverables, questions, constraints, the checklist, or estimates.",
    ]
    return "\n".join(summary)


def _build_project_context(project: Project) -> str:
    """Build a text summary of project data for the AI."""
    parts = [
        f"Project: {project.title}",
        f"Original Request: {project.original_request}",
        "",
        "EXTRACTED REQUIREMENTS:",
    ]

    for item in project.extracted_items:
        quote = f' (source: "{item.source_quote}")' if item.source_quote else ""
        parts.append(f"  [{item.label.value.upper()}] {item.category.value}: {item.content}{quote}")

    if project.questions:
        parts.append("\nCLARIFICATION Q&A:")
        for q in project.questions:
            ans = q.answer or "[UNANSWERED]"
            parts.append(f"  Q: {q.question_text}\n  A: {ans}")

    if project.checklist_items:
        parts.append("\nCHECKLIST:")
        for item in project.checklist_items:
            parts.append(f"  [{item.status.value.upper()}] {item.title} (Priority: {item.priority})")

    if project.constraints:
        parts.append("\nCONSTRAINTS:")
        for c in project.constraints:
            parts.append(f"  [{c.severity.value.upper()}] {c.type.value}: {c.constraint_text}")

    if project.estimator_configs:
        parts.append("\nESTIMATOR CONFIG:")
        for config in project.estimator_configs:
            parts.append(f"  {config.module_name}: {config.complexity.value}, {config.feature_count} features, {config.developer_hours or 'auto'}h, team={config.team_size}")

    return "\n".join(parts)


def _extract_sources(project: Project, query: str) -> List[dict]:
    """Extract relevant sources from project data based on query."""
    sources = []
    query_lower = query.lower()

    # Check extracted items
    for item in project.extracted_items:
        if any(word in item.content.lower() for word in query_lower.split() if len(word) > 3):
            sources.append({
                "type": "extracted_item",
                "category": item.category.value,
                "label": item.label.value,
                "content": item.content,
                "source_quote": item.source_quote,
            })

    # Check questions
    for q in project.questions:
        if any(word in q.question_text.lower() for word in query_lower.split() if len(word) > 3):
            sources.append({
                "type": "question",
                "question": q.question_text,
                "answer": q.answer,
            })

    # Check checklist
    for item in project.checklist_items:
        if any(word in item.title.lower() for word in query_lower.split() if len(word) > 3):
            sources.append({
                "type": "checklist",
                "title": item.title,
                "status": item.status.value,
            })

    return sources[:5]  # Limit to top 5