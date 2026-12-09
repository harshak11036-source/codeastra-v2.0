"""
Supabase Client - Database layer for BriefReady
Replaces file-based persistence with PostgreSQL via Supabase.

Configured via environment:
  SUPABASE_URL          - project URL      (https://xxxx.supabase.co)
  SUPABASE_SERVICE_KEY  - service_role key (backend only!)
  SUPABASE_ANON_KEY     - anon key         (optional here)

When not configured, callers fall back to the file-backed store in
app/services/persistence.py.
"""

import os
import uuid
import logging
from enum import Enum
from pathlib import Path
from typing import Any, Dict, List, Optional
from datetime import datetime

from dotenv import load_dotenv
from supabase import Client, create_client
from postgrest import APIError

logger = logging.getLogger(__name__)

_REPO_ROOT = Path(__file__).resolve().parents[3]
for _candidate in (
    _REPO_ROOT / ".env.local",
    _REPO_ROOT / ".env",
    _REPO_ROOT / "backend" / ".env.local",
    _REPO_ROOT / "backend" / ".env",
):
    if _candidate.is_file():
        load_dotenv(_candidate, override=False)


def _get_supabase_url() -> str:
    return (
        os.getenv("SUPABASE_URL")
        or os.getenv("NEXT_PUBLIC_SUPABASE_URL")
        or os.getenv("VITE_SUPABASE_URL")
        or ""
    ).strip()


def _get_supabase_service_key() -> str:
    return (
        os.getenv("SUPABASE_SERVICE_KEY")
        or os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        or os.getenv("SUPABASE_SECRET_KEY")
        or ""
    ).strip()


def _get_supabase_anon_key() -> str:
    return (
        os.getenv("SUPABASE_ANON_KEY")
        or os.getenv("NEXT_PUBLIC_SUPABASE_ANON_KEY")
        or os.getenv("VITE_SUPABASE_ANON_KEY")
        or os.getenv("SUPABASE_PUBLISHABLE_KEY")
        or ""
    ).strip()


SUPABASE_URL = _get_supabase_url()
SUPABASE_KEY = _get_supabase_service_key()
SUPABASE_ANON_KEY = _get_supabase_anon_key()

_supabase_client: Optional[Client] = None
_supabase_admin_client: Optional[Client] = None


def _v(obj: Any, key: str, default: Any = None) -> Any:
    """Read a field from either a dict or a Pydantic model, unwrapping Enums."""
    if obj is None:
        return default
    val = obj.get(key, default) if isinstance(obj, dict) else getattr(obj, key, default)
    if isinstance(val, Enum):
        return val.value
    return val


def get_supabase_client(use_admin: bool = False) -> Optional[Client]:
    """Get or create a Supabase client (singleton)."""
    global _supabase_client, _supabase_admin_client

    url = _get_supabase_url()
    service_key = _get_supabase_service_key()
    anon_key = _get_supabase_anon_key()

    if use_admin:
        if _supabase_admin_client is None:
            if not url or not service_key:
                logger.warning("Supabase admin credentials not configured")
                return None
            _supabase_admin_client = create_client(url, service_key)
        return _supabase_admin_client

    if _supabase_client is None:
        key = anon_key or service_key
        if not url or not key:
            logger.warning("Supabase credentials not configured")
            return None
        _supabase_client = create_client(url, key)
    return _supabase_client


def is_supabase_configured() -> bool:
    """True when SUPABASE_URL + service key are available."""
    return bool(_get_supabase_url() and _get_supabase_service_key())


class SupabaseProjectService:
    """Project CRUD operations using Supabase."""

    def __init__(self, use_admin: bool = True):
        self.client = get_supabase_client(use_admin=use_admin)
        if not self.client:
            raise RuntimeError(
                "Supabase not configured. Set SUPABASE_URL and SUPABASE_SERVICE_KEY"
            )

    # ==================== WRITE ====================

    async def create_project(self, project_data: Dict[str, Any]) -> Dict[str, Any]:
        """Insert a project and all of its related rows."""
        project_id = _v(project_data, "id")
        now = datetime.utcnow().isoformat()
        try:
            project_record = {
                "id": project_id,
                "project_name": _v(project_data, "projectName", "Untitled Project"),
                "original_request": _v(project_data, "originalRequest", ""),
                "client_budget": _v(project_data, "clientBudget"),
                "currency": _v(project_data, "currency", "USD"),
                "client_cpk": _v(project_data, "clientCpk"),
                "selected_tier": _v(project_data, "selectedTier"),
                "version": _v(project_data, "version", 1),
                "created_at": _v(project_data, "createdAt", now),
                "updated_at": _v(project_data, "updatedAt", now),
                "document_html": _v(project_data, "briefDocument"),
                "document_edited": bool(_v(project_data, "documentEdited", False)),
                "reference_sites": _v(project_data, "references", []) or [],
                "consultation": _v(project_data, "consultation"),
            }
            try:
                self.client.table("projects").insert(project_record).execute()
            except APIError as insert_error:
                # Older databases may not have the optional feature columns
                # yet. Retry without them so the app keeps working while the
                # migration is applied.
                message = str(getattr(insert_error, "message", insert_error)).lower()
                if "column" not in message and "schema" not in message:
                    raise
                for key in (
                    "document_html",
                    "document_edited",
                    "reference_sites",
                    "consultation",
                ):
                    project_record.pop(key, None)
                self.client.table("projects").insert(project_record).execute()

            # ---- requirements ----
            req_records = []
            for req in _v(project_data, "requirements", []) or []:
                pos = _v(req, "sourcePosition")
                req_records.append({
                    "id": _v(req, "id"),
                    "project_id": project_id,
                    "type": _v(req, "type"),
                    "content": _v(req, "content"),
                    "classification": _v(req, "classification"),
                    "confidence": float(_v(req, "confidence", 0.5)),
                    "source_phrase": _v(req, "sourcePhrase"),
                    "source_position_start": _v(pos, "start") if pos else None,
                    "source_position_end": _v(pos, "end") if pos else None,
                })
            if req_records:
                self.client.table("requirements").insert(req_records).execute()

            # ---- vague terms ----
            vt_records = []
            for vt in _v(project_data, "vagueTerms", []) or []:
                loc = _v(vt, "location")
                vt_records.append({
                    "id": _v(vt, "id") or f"vt_{uuid.uuid4().hex[:10]}",
                    "project_id": project_id,
                    "term": _v(vt, "term", ""),
                    "location_start": int(_v(loc, "start", 0) or 0),
                    "location_end": int(_v(loc, "end", 0) or 0),
                    "context": _v(vt, "context", "") or "",
                    "why_unclear": _v(vt, "whyUnclear", "") or "",
                    "interpretations": _v(vt, "interpretations", []) or [],
                    "suggested_questions": _v(vt, "suggestedQuestions", []) or [],
                    "importance": _v(vt, "importance", "medium"),
                })
            if vt_records:
                self.client.table("vague_terms").insert(vt_records).execute()

            # ---- checklist ----
            cl_records = []
            for item in _v(project_data, "checklist", []) or []:
                cl_records.append({
                    "id": _v(item, "id"),
                    "project_id": project_id,
                    "description": _v(item, "description", ""),
                    "status": _v(item, "status", "pending"),
                    "requirement_id": _v(item, "requirementId"),
                })
            if cl_records:
                self.client.table("checklist_items").insert(cl_records).execute()

            # ---- questions ----
            q_records = []
            for q in _v(project_data, "questions", []) or []:
                q_records.append({
                    "id": _v(q, "id"),
                    "project_id": project_id,
                    "requirement_id": _v(q, "requirementId"),
                    "question": _v(q, "question", ""),
                    "type": _v(q, "type", "text"),
                    "options": _v(q, "options"),
                    "answer": _v(q, "answer"),
                    "explanation": _v(q, "explanation"),
                })
            if q_records:
                self.client.table("client_questions").insert(q_records).execute()

            # ---- service tiers ----
            tier_records = []
            for tier in _v(project_data, "serviceTiers", []) or []:
                price = _v(tier, "estimatedPrice")
                timeline = _v(tier, "estimatedTimeline")
                name = _v(tier, "name")
                tier_records.append({
                    "id": f"tier_{project_id}_{name}",
                    "project_id": project_id,
                    "name": name,
                    "description": _v(tier, "description", ""),
                    "included_features": _v(tier, "includedFeatures", []) or [],
                    "excluded_features": _v(tier, "excludedFeatures", []) or [],
                    "estimated_price_min": float(_v(price, "min", 0) or 0),
                    "estimated_price_max": float(_v(price, "max", 0) or 0),
                    "price_currency": _v(price, "currency", "USD"),
                    "estimated_timeline_min": _v(timeline, "min", ""),
                    "estimated_timeline_max": _v(timeline, "max", ""),
                    "is_recommended": bool(_v(tier, "isRecommended", False)),
                })
            if tier_records:
                self.client.table("service_tiers").insert(tier_records).execute()

            # ---- client answers ----
            answers = _v(project_data, "clientAnswers", {}) or {}
            if answers:
                answer_records = [
                    {"project_id": project_id, "question_id": qid, "answer": ans}
                    for qid, ans in answers.items()
                ]
                self.client.table("client_answers").upsert(
                    answer_records, on_conflict="project_id,question_id"
                ).execute()

            return project_data

        except APIError as e:
            logger.error("Supabase error creating project: %s", e)
            raise RuntimeError(f"Database error: {e.message}")

    async def upsert_project(self, project_data: Dict[str, Any]) -> Dict[str, Any]:
        """Create the project, or fully replace it if it already exists."""
        project_id = _v(project_data, "id")
        existing = await self.get_project(project_id)
        if existing is None:
            return await self.create_project(project_data)

        # Replace: delete the row (children cascade), then insert fresh.
        try:
            self.client.table("projects").delete().eq("id", project_id).execute()
        except APIError as e:
            logger.error("Supabase error replacing project: %s", e)
            raise RuntimeError(f"Database error: {e.message}")
        return await self.create_project(project_data)

    # ==================== READ ====================

    async def get_project(self, project_id: str) -> Optional[Dict[str, Any]]:
        """Fetch a project with all related rows in API (camelCase) shape."""
        try:
            project_result = (
                self.client.table("projects").select("*").eq("id", project_id).execute()
            )
            if not project_result.data:
                return None
            project = project_result.data[0]

            requirements = self.client.table("requirements").select("*").eq("project_id", project_id).execute().data or []
            vague_terms = self.client.table("vague_terms").select("*").eq("project_id", project_id).execute().data or []
            checklist = self.client.table("checklist_items").select("*").eq("project_id", project_id).execute().data or []
            questions = self.client.table("client_questions").select("*").eq("project_id", project_id).execute().data or []
            tiers = self.client.table("service_tiers").select("*").eq("project_id", project_id).execute().data or []
            answers = self.client.table("client_answers").select("*").eq("project_id", project_id).execute().data or []

            return {
                "id": project["id"],
                "projectName": project.get("project_name", "Untitled Project"),
                "originalRequest": project.get("original_request", ""),
                "clientBudget": project.get("client_budget"),
                "currency": project.get("currency", "USD"),
                "clientCpk": project.get("client_cpk"),
                "selectedTier": project.get("selected_tier"),
                "version": project.get("version", 1),
                "createdAt": project.get("created_at"),
                "updatedAt": project.get("updated_at"),
                "briefDocument": project.get("document_html"),
                "documentEdited": bool(project.get("document_edited")),
                "references": project.get("reference_sites") or [],
                "consultation": project.get("consultation"),
                "requirements": [
                    {
                        "id": r["id"],
                        "type": r["type"],
                        "content": r["content"],
                        "classification": r["classification"],
                        "confidence": float(r.get("confidence") or 0.0),
                        "sourcePhrase": r.get("source_phrase"),
                        "sourcePosition": (
                            {
                                "start": r.get("source_position_start", 0) or 0,
                                "end": r.get("source_position_end", 0) or 0,
                            }
                            if r.get("source_position_start") is not None
                            else None
                        ),
                    }
                    for r in requirements
                ],
                "vagueTerms": [
                    {
                        "term": vt["term"],
                        "location": {
                            "start": vt.get("location_start", 0) or 0,
                            "end": vt.get("location_end", 0) or 0,
                        },
                        "context": vt.get("context", "") or "",
                        "whyUnclear": vt.get("why_unclear", "") or "",
                        "interpretations": vt.get("interpretations") or [],
                        "suggestedQuestions": vt.get("suggested_questions") or [],
                        "importance": vt.get("importance", "medium"),
                    }
                    for vt in vague_terms
                ],
                "checklist": [
                    {
                        "id": c["id"],
                        "description": c["description"],
                        "status": c["status"],
                        "requirementId": c.get("requirement_id"),
                    }
                    for c in checklist
                ],
                "questions": [
                    {
                        "id": q["id"],
                        "requirementId": q.get("requirement_id"),
                        "question": q["question"],
                        "type": q["type"],
                        "options": q.get("options"),
                        "answer": q.get("answer"),
                        "explanation": q.get("explanation"),
                    }
                    for q in questions
                ],
                "serviceTiers": [
                    {
                        "name": t["name"],
                        "description": t.get("description", ""),
                        "includedFeatures": t.get("included_features") or [],
                        "excludedFeatures": t.get("excluded_features") or [],
                        "estimatedPrice": {
                            "min": float(t.get("estimated_price_min") or 0),
                            "max": float(t.get("estimated_price_max") or 0),
                            "currency": t.get("price_currency", "USD"),
                        },
                        "estimatedTimeline": {
                            "min": t.get("estimated_timeline_min") or "",
                            "max": t.get("estimated_timeline_max") or "",
                        },
                        "isRecommended": bool(t.get("is_recommended")),
                    }
                    for t in tiers
                ],
                "clientAnswers": {a["question_id"]: a["answer"] for a in answers},
            }

        except APIError as e:
            if getattr(e, "code", None) == "PGRST116":  # no rows
                return None
            logger.error("Supabase error getting project: %s", e)
            raise RuntimeError(f"Database error: {e.message}")

    async def list_projects(self, limit: int = 50, offset: int = 0) -> List[Dict[str, Any]]:
        """List projects (basic info plus row counts) for the history list."""
        base_columns = (
            "id,project_name,created_at,updated_at,version,client_budget,selected_tier"
        )
        try:
            # PostgREST embedded counts keep this to a single request.
            result = (
                self.client.table("projects")
                .select(
                    f"{base_columns},"
                    "requirements(count),client_questions(count),client_answers(count)"
                )
                .order("updated_at", desc=True)
                .range(offset, offset + limit - 1)
                .execute()
            )
            return result.data or []
        except APIError as e:
            logger.warning(
                "Supabase list with counts failed (%s); retrying without counts", e
            )

        try:
            result = (
                self.client.table("projects")
                .select(base_columns)
                .order("updated_at", desc=True)
                .range(offset, offset + limit - 1)
                .execute()
            )
            return result.data or []
        except APIError as e:
            logger.error("Supabase error listing projects: %s", e)
            raise RuntimeError(f"Database error: {e.message}")

    # ==================== UPDATE / DELETE ====================

    async def update_project(self, project_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        """Patch project metadata and/or replace requirements/checklist/questions."""
        try:
            project_updates: Dict[str, Any] = {
                "updated_at": datetime.utcnow().isoformat(),
            }
            if "projectName" in updates:
                project_updates["project_name"] = updates["projectName"]
            if "version" in updates:
                project_updates["version"] = updates["version"]
            if "selectedTier" in updates:
                project_updates["selected_tier"] = updates["selectedTier"]
            if "documentHtml" in updates:
                project_updates["document_html"] = updates["documentHtml"]
            if "documentEdited" in updates:
                project_updates["document_edited"] = bool(updates["documentEdited"])
            if "references" in updates:
                project_updates["reference_sites"] = updates["references"] or []
            if "consultation" in updates:
                project_updates["consultation"] = updates["consultation"]

            self.client.table("projects").update(project_updates).eq("id", project_id).execute()

            if "requirements" in updates:
                self.client.table("requirements").delete().eq("project_id", project_id).execute()
                records = []
                for req in updates["requirements"] or []:
                    pos = _v(req, "sourcePosition")
                    records.append({
                        "id": _v(req, "id"),
                        "project_id": project_id,
                        "type": _v(req, "type"),
                        "content": _v(req, "content"),
                        "classification": _v(req, "classification"),
                        "confidence": float(_v(req, "confidence", 0.5)),
                        "source_phrase": _v(req, "sourcePhrase"),
                        "source_position_start": _v(pos, "start") if pos else None,
                        "source_position_end": _v(pos, "end") if pos else None,
                    })
                if records:
                    self.client.table("requirements").insert(records).execute()

            if "checklist" in updates:
                self.client.table("checklist_items").delete().eq("project_id", project_id).execute()
                records = [
                    {
                        "id": _v(item, "id"),
                        "project_id": project_id,
                        "description": _v(item, "description", ""),
                        "status": _v(item, "status", "pending"),
                        "requirement_id": _v(item, "requirementId"),
                    }
                    for item in updates["checklist"] or []
                ]
                if records:
                    self.client.table("checklist_items").insert(records).execute()

            if "questions" in updates:
                self.client.table("client_questions").delete().eq("project_id", project_id).execute()
                records = [
                    {
                        "id": _v(q, "id"),
                        "project_id": project_id,
                        "requirement_id": _v(q, "requirementId"),
                        "question": _v(q, "question", ""),
                        "type": _v(q, "type", "text"),
                        "options": _v(q, "options"),
                        "answer": _v(q, "answer"),
                        "explanation": _v(q, "explanation"),
                    }
                    for q in updates["questions"] or []
                ]
                if records:
                    self.client.table("client_questions").insert(records).execute()

            return await self.get_project(project_id)

        except APIError as e:
            logger.error("Supabase error updating project: %s", e)
            raise RuntimeError(f"Database error: {e.message}")

    async def delete_project(self, project_id: str) -> bool:
        """Delete a project (related rows cascade)."""
        try:
            result = self.client.table("projects").delete().eq("id", project_id).execute()
            return len(result.data or []) > 0
        except APIError as e:
            logger.error("Supabase error deleting project: %s", e)
            raise RuntimeError(f"Database error: {e.message}")

    # ==================== CLIENT ANSWERS ====================

    async def save_answer(self, project_id: str, question_id: str, answer: str) -> Dict[str, Any]:
        """Upsert one client answer and mirror it on the question row."""
        try:
            self.client.table("client_answers").upsert(
                {"project_id": project_id, "question_id": question_id, "answer": answer},
                on_conflict="project_id,question_id",
            ).execute()
            self.client.table("client_questions").update({"answer": answer}).eq("id", question_id).execute()
            return {"status": "success", "message": "Answer saved"}
        except APIError as e:
            logger.error("Supabase error saving answer: %s", e)
            raise RuntimeError(f"Database error: {e.message}")

    async def save_answers_bulk(self, project_id: str, answers: Dict[str, str]) -> Dict[str, Any]:
        """Upsert many client answers in one call."""
        try:
            cleaned = {qid: ans for qid, ans in answers.items() if ans and ans.strip()}
            if not cleaned:
                return {"count": 0, "message": "No answers to save"}

            self.client.table("client_answers").upsert(
                [
                    {"project_id": project_id, "question_id": qid, "answer": ans}
                    for qid, ans in cleaned.items()
                ],
                on_conflict="project_id,question_id",
            ).execute()

            for qid, ans in cleaned.items():
                self.client.table("client_questions").update({"answer": ans}).eq("id", qid).execute()

            return {"count": len(cleaned), "message": f"{len(cleaned)} answers saved"}
        except APIError as e:
            logger.error("Supabase error bulk saving answers: %s", e)
            raise RuntimeError(f"Database error: {e.message}")

    async def select_service_tier(self, project_id: str, tier: str) -> Dict[str, Any]:
        """Record the tier selected on a project."""
        try:
            self.client.table("projects").update({
                "selected_tier": tier,
                "updated_at": datetime.utcnow().isoformat(),
            }).eq("id", project_id).execute()
            return {"status": "success", "selectedTier": tier}
        except APIError as e:
            logger.error("Supabase error selecting tier: %s", e)
            raise RuntimeError(f"Database error: {e.message}")

    # ==================== CONSULTATIONS ====================

    async def create_consultation(self, booking: Dict[str, Any]) -> Dict[str, Any]:
        """Insert a Meet/Zoom consultation booking."""
        record = {
            "id": _v(booking, "id"),
            "project_id": _v(booking, "projectId"),
            "name": _v(booking, "name", ""),
            "email": _v(booking, "email", ""),
            "preferred_date": _v(booking, "preferredDate", ""),
            "preferred_time": _v(booking, "preferredTime", ""),
            "timezone": _v(booking, "timezone", "UTC"),
            "platform": _v(booking, "platform", "google-meet"),
            "notes": _v(booking, "notes"),
            "meeting_url": _v(booking, "meetingUrl"),
            "calendar_url": _v(booking, "calendarUrl"),
            "status": _v(booking, "status", "confirmed"),
            "created_at": _v(booking, "createdAt", datetime.utcnow().isoformat()),
        }
        try:
            self.client.table("consultations").upsert(record, on_conflict="id").execute()
            return booking
        except APIError as e:
            logger.error("Supabase error creating consultation: %s", e)
            raise RuntimeError(f"Database error: {e.message}")

    async def get_consultation(self, booking_id: str) -> Optional[Dict[str, Any]]:
        try:
            result = (
                self.client.table("consultations")
                .select("*")
                .eq("id", booking_id)
                .execute()
            )
            if not result.data:
                return None
            row = result.data[0]
            return {
                "id": row["id"],
                "projectId": row.get("project_id"),
                "name": row.get("name", ""),
                "email": row.get("email", ""),
                "preferredDate": row.get("preferred_date", ""),
                "preferredTime": row.get("preferred_time", ""),
                "timezone": row.get("timezone", "UTC"),
                "platform": row.get("platform", "google-meet"),
                "notes": row.get("notes"),
                "meetingUrl": row.get("meeting_url"),
                "calendarUrl": row.get("calendar_url"),
                "status": row.get("status", "confirmed"),
                "createdAt": row.get("created_at"),
            }
        except APIError as e:
            logger.error("Supabase error fetching consultation: %s", e)
            raise RuntimeError(f"Database error: {e.message}")
