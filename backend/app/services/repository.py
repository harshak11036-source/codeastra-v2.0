"""
Repository - single data-access layer for projects.

- When Supabase is configured (SUPABASE_URL + SUPABASE_SERVICE_KEY) projects
  are read/written from PostgreSQL via Supabase.
- Otherwise the app falls back to the in-memory dict mirrored to
  backend/data/projects.json (unchanged legacy behaviour).

Routes should call get_project_data() / save_project() instead of touching
projects_db directly.
"""

import logging
from typing import Any, Dict, List, Optional

from app.models.project import (
    ChecklistItem,
    ClientQuestion,
    Requirement,
    VagueTerm,
    consultations_db,
    projects_db,
)
from app.services.persistence import (
    load_consultations,
    load_projects,
    save_consultations,
    save_projects,
)

logger = logging.getLogger(__name__)

_supabase_service = None
_checked = False


def _get_supabase_service():
    """Lazily resolve the Supabase service (or None when unavailable)."""
    global _supabase_service, _checked
    if _checked:
        return _supabase_service

    _checked = True
    from app.services.supabase_client import (
        SupabaseProjectService,
        is_supabase_configured,
    )

    if not is_supabase_configured():
        logger.info("Supabase not configured; using file-backed persistence")
        _supabase_service = None
        return None

    try:
        _supabase_service = SupabaseProjectService(use_admin=True)
        logger.info("Supabase persistence enabled")
    except Exception as exc:  # pragma: no cover - defensive
        logger.warning("Supabase init failed (%s); using file persistence", exc)
        _supabase_service = None
    return _supabase_service


def init_storage(db: Dict[str, Any]) -> int:
    """Initialise local storage. Supabase-backed data loads lazily per request."""
    if _get_supabase_service() is not None:
        return 0
    loaded = load_projects(db)
    load_consultations(consultations_db)
    return loaded


def _normalize(project: Dict[str, Any]) -> Dict[str, Any]:
    """Coerce related collections into Pydantic models (routes expect them)."""
    project = dict(project)
    project["requirements"] = [
        r if isinstance(r, Requirement) else Requirement.model_validate(r)
        for r in project.get("requirements") or []
    ]
    project["vagueTerms"] = [
        v if isinstance(v, VagueTerm) else VagueTerm.model_validate(v)
        for v in project.get("vagueTerms") or []
    ]
    project["checklist"] = [
        c if isinstance(c, ChecklistItem) else ChecklistItem.model_validate(c)
        for c in project.get("checklist") or []
    ]
    project["questions"] = [
        q if isinstance(q, ClientQuestion) else ClientQuestion.model_validate(q)
        for q in project.get("questions") or []
    ]
    return project


async def get_project_data(project_id: str) -> Optional[Dict[str, Any]]:
    """Fetch a project (Supabase first, in-memory cache fallback)."""
    service = _get_supabase_service()
    if service is not None:
        data = await service.get_project(project_id)
        if data is not None:
            normalized = _normalize(data)
            projects_db[project_id] = normalized
            return normalized
        return None

    project = projects_db.get(project_id)
    return _normalize(project) if project else None


async def save_project(project: Dict[str, Any]) -> None:
    """Persist a project (Supabase when configured, else JSON file)."""
    projects_db[project["id"]] = project
    service = _get_supabase_service()
    if service is not None:
        await service.upsert_project(project)
        return
    save_projects(projects_db)


def _embedded_count(value: Any) -> Optional[int]:
    """Read a PostgREST embedded count (e.g. ``[{"count": 3}]``)."""
    if isinstance(value, dict) and value.get("count") is not None:
        return int(value["count"])
    if isinstance(value, list) and value:
        first = value[0]
        if isinstance(first, dict) and first.get("count") is not None:
            return int(first["count"])
    if isinstance(value, int):
        return value
    return None


def _summary_from_project(project: Dict[str, Any]) -> Dict[str, Any]:
    """Build a lightweight, API-shaped summary for one project."""
    normalized = _normalize(project)
    answers = normalized.get("clientAnswers") or {}
    return {
        "id": normalized.get("id"),
        "projectName": normalized.get("projectName") or "Untitled Project",
        "createdAt": normalized.get("createdAt"),
        "updatedAt": normalized.get("updatedAt"),
        "version": int(normalized.get("version") or 1),
        "clientBudget": normalized.get("clientBudget"),
        "selectedTier": normalized.get("selectedTier"),
        "requirementCount": len(normalized.get("requirements") or []),
        "questionCount": len(normalized.get("questions") or []),
        "answeredCount": sum(
            1 for answer in answers.values()
            if isinstance(answer, str) and answer.strip()
        ),
    }


async def list_project_summaries(
    limit: int = 20, offset: int = 0
) -> List[Dict[str, Any]]:
    """Return recent projects, newest first, for the home-page history list."""
    service = _get_supabase_service()
    if service is not None:
        rows = await service.list_projects(limit=limit, offset=offset)
        return [
            {
                "id": row.get("id"),
                "projectName": row.get("project_name") or "Untitled Project",
                "createdAt": row.get("created_at"),
                "updatedAt": row.get("updated_at"),
                "version": int(row.get("version") or 1),
                "clientBudget": row.get("client_budget"),
                "selectedTier": row.get("selected_tier"),
                "requirementCount": _embedded_count(row.get("requirements")),
                "questionCount": _embedded_count(row.get("client_questions")),
                "answeredCount": _embedded_count(row.get("client_answers")),
            }
            for row in rows
            if row.get("id")
        ]

    summaries = [
        _summary_from_project(project)
        for project in projects_db.values()
        if project
    ]
    summaries.sort(
        key=lambda item: item.get("updatedAt") or item.get("createdAt") or "",
        reverse=True,
    )
    return summaries[offset: offset + limit]


# ---------------------------------------------------------------------------
# Consultations (pre-workflow Meet/Zoom booking)
# ---------------------------------------------------------------------------

async def save_consultation(booking: Dict[str, Any]) -> Dict[str, Any]:
    """Persist a consultation booking (Supabase when available, else file)."""
    booking_id = str(booking.get("id") or "")
    if not booking_id:
        raise ValueError("Consultation booking requires an id")

    consultations_db[booking_id] = booking
    service = _get_supabase_service()
    if service is not None:
        try:
            await service.create_consultation(booking)
            return booking
        except Exception as exc:  # table may not be migrated yet
            logger.warning("Supabase consultation save failed (%s); using file store", exc)

    save_consultations(consultations_db)
    return booking


async def get_consultation(booking_id: str) -> Optional[Dict[str, Any]]:
    service = _get_supabase_service()
    if service is not None:
        try:
            data = await service.get_consultation(booking_id)
            if data is not None:
                consultations_db[booking_id] = data
                return data
        except Exception as exc:
            logger.warning("Supabase consultation read failed (%s); using file store", exc)
    return consultations_db.get(booking_id)
