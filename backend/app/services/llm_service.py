"""
LLM Service - enhances BriefReady analysis with an LLM when a key is configured.

Configuration (via environment or a `.env` file at the repo root / backend dir):
  LLM_API_KEY    - API key for an OpenAI-compatible endpoint (required)
  LLM_API_BASE   - base URL of the endpoint (default: http://127.0.0.1:3001/v1,
                   i.e. the local FreeLLMAPI router)
  LLM_MODEL      - model name (default: "gpt-oss-20b", a reliable
                   non-reasoning model on the local router)
  LLM_TIMEOUT    - request timeout in seconds (default: 120)

If no key is set, or the call fails for any reason, `llm_enhance_analysis`
returns None and the caller falls back to the rule-based pipeline.
"""

import os
import json
import asyncio
import logging
from typing import Optional, Dict, Any

from dotenv import load_dotenv
from pathlib import Path

import httpx

logger = logging.getLogger(__name__)

# Load .env from the repo root and the backend directory (if present)
_REPO_ROOT = Path(__file__).resolve().parents[3]
for _candidate in (_REPO_ROOT / ".env", _REPO_ROOT / "backend" / ".env"):
    if _candidate.is_file():
        load_dotenv(_candidate, override=False)

LLM_API_KEY = os.getenv("LLM_API_KEY", "").strip()
LLM_API_BASE = os.getenv("LLM_API_BASE", "http://127.0.0.1:3001/v1").rstrip("/")
LLM_MODEL = os.getenv("LLM_MODEL", "gpt-oss-20b")
LLM_TIMEOUT = float(os.getenv("LLM_TIMEOUT", "120"))

REQUIRED_QUESTION_TYPES = {"multiple-choice", "text", "yes-no", "date", "number", "multi-select"}
REQUIRED_TYPES = {"feature", "constraint", "deadline", "responsibility", "budget", "deliverable"}
CLASSIFICATIONS = {"confirmed", "unclear", "missing"}
IMPORTANCES = {"low", "medium", "high"}

SYSTEM_PROMPT = """You are a requirements analyst for a software agency.
Given a client's project request, return STRICT JSON (no markdown, no comments) with this shape:

{
  "requirements": [
    {"type": "feature|constraint|deadline|responsibility|budget|deliverable",
     "content": "concise requirement statement",
     "classification": "confirmed|unclear|missing",
     "confidence": 0.0-1.0,
     "sourcePhrase": "the exact phrase from the request that grounds this"}
  ],
  "vague_terms": [
    {"term": "the vague word",
     "context": "short surrounding snippet from the request",
     "whyUnclear": "one sentence on why it is ambiguous",
     "interpretations": ["2-4 concrete, measurable interpretations"],
     "suggestedQuestions": ["up to 2 follow-up questions"],
     "importance": "low|medium|high"}
  ],
  "questions": [
    {"question": "one question for the client",
     "type": "multiple-choice|text|yes-no|date|number|multi-select",
     "options": ["only for multiple-choice/multi-select; end with 'Other (please specify)'"],
     "explanation": "why we ask (optional)"}
  ]
}

Rules:
- requirements: 4-8 items, each a distinct, checkable requirement, under 25 words.
- vague_terms: only genuinely ambiguous terms (max 4).
- questions: 4-6 items, and the set MUST include at least one
  "multiple-choice" question (with concrete options ending in "Other (please specify)")
  AND at least one "text" question where the client types their own answer.
- For each top vague term, prefer one multiple-choice question whose options are
  its interpretations; for the rest use free-text questions.
- Never invent requirements that are not grounded in the request.
- Keep every string short. Return only the JSON object, nothing else.
"""


def is_configured() -> bool:
    """True when an LLM endpoint + key are available."""
    return bool(LLM_API_KEY)


def _find_location(text: str, term: str) -> Dict[str, int]:
    """Best-effort character position of a vague term in the original text."""
    if not term:
        return {"start": 0, "end": 0}
    idx = text.lower().find(term.lower())
    if idx >= 0:
        return {"start": idx, "end": idx + len(term)}
    return {"start": 0, "end": len(term)}


def _coerce_questions(raw_questions: list, text: str, vague_terms: list) -> list:
    """Validate LLM questions, assign IDs, and guarantee an MCQ + free-text mix."""
    from app.models.project import generate_question_id, QuestionType

    questions = []
    for item in raw_questions or []:
        if not isinstance(item, dict):
            continue
        q_text = str(item.get("question", "")).strip()
        if not q_text:
            continue
        q_type = str(item.get("type", "text")).strip().lower()
        options = item.get("options")
        if q_type not in REQUIRED_QUESTION_TYPES:
            q_type = "text"
        if q_type in ("multiple-choice", "multi-select"):
            if not options or not isinstance(options, list):
                q_type = "text"
                options = None
            else:
                options = [str(o).strip() for o in options if str(o).strip()]
                if len(options) < 2:
                    q_type = "text"
                    options = None
                elif len(options) == 1 and q_type == "multiple-choice":
                    options = [options[0], "Other (please specify)"]
        else:
            options = None

        q = {
            "id": generate_question_id(),
            "question": q_text,
            "type": QuestionType(q_type),
            "explanation": str(item.get("explanation", "")).strip() or None,
        }
        if options:
            q["options"] = options
        questions.append(q)

    # Enforce the requested mix: at least one multiple-choice AND one free-text.
    has_mcq = any(q["type"] == QuestionType.MULTIPLE_CHOICE for q in questions)
    has_text = any(q["type"] == QuestionType.TEXT for q in questions)

    if not has_mcq:
        term = next((t for t in (vague_terms or []) if t.get("term")), None)
        if term:
            interps = term.get("interpretations") or [f"Define what '{term['term']}' means for this project"]
            questions.insert(0, {
                "id": generate_question_id(),
                "question": f"Which interpretation of '{term['term']}' is closest to your intent?",
                "type": QuestionType.MULTIPLE_CHOICE,
                "options": [str(i) for i in interps[:3]] + ["Other (please specify)"],
                "explanation": term.get("whyUnclear") or "Narrowing this down keeps the estimate accurate",
            })
    if not has_text:
        questions.append({
            "id": generate_question_id(),
            "question": "In your own words, what does success look like for this project?",
            "type": QuestionType.TEXT,
            "explanation": "Your answer helps us frame acceptance criteria",
        })

    return questions[:10]


async def llm_enhance_analysis(
    request_text: str,
    project_name: Optional[str] = None,
    budget: Optional[float] = None,
    api_key: Optional[str] = None,
    api_base: Optional[str] = None,
    model: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """
    Ask the LLM for structured requirements, vague terms and client questions.

    Returns {"requirements": [...], "vague_terms": [...], "questions": [...]}
    with IDs assigned, or None when LLM is unconfigured / fails (caller falls back).

    Per-request overrides come from the API-key settings UI. They are used for
    this request only and are never logged or stored server-side.
    """
    resolved_key = (api_key or LLM_API_KEY).strip()
    resolved_base = (api_base or LLM_API_BASE).strip().rstrip("/")
    resolved_model = (model or LLM_MODEL).strip()

    if not resolved_key:
        logger.info("LLM not configured (missing LLM_API_KEY); using rule-based analysis")
        return None


    user_prompt = json.dumps({
        "project_name": project_name,
        "client_budget": budget,
        "request": request_text[:8000],
    })

    # The free router occasionally rate-limits (429) or hiccups (502).
    # Retry with backoff so the LLM path is reliable without hiding real failures.
    content = None
    last_exc: Optional[Exception] = None
    for attempt in range(3):
        try:
            async with httpx.AsyncClient(timeout=LLM_TIMEOUT) as client:
                resp = await client.post(
                    f"{resolved_base}/chat/completions",
                    headers={"Authorization": f"Bearer {resolved_key}"},
                    json={
                        "model": resolved_model,
                        "messages": [
                            {"role": "system", "content": SYSTEM_PROMPT},
                            {"role": "user", "content": user_prompt},
                        ],
                        "temperature": 0.2,
                        "max_tokens": 3500,
                    },
                )
                if resp.status_code in (429, 502, 503) and attempt < 2:
                    await asyncio.sleep(2 * (attempt + 1))
                    continue
                resp.raise_for_status()
                content = resp.json()["choices"][0]["message"]["content"]
                break
        except Exception as exc:  # network error, bad key, timeout, malformed response...
            last_exc = exc
            if attempt < 2:
                await asyncio.sleep(2 * (attempt + 1))
                continue
            break

    if content is None:
        logger.warning("LLM analysis failed, falling back to rules: %s", last_exc)
        return None

    # Parse JSON leniently (strip code fences / leading prose if any)
    cleaned = content.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.split("```")[1]
        if cleaned.startswith("json"):
            cleaned = cleaned[4:]
        cleaned = cleaned.strip()
    start, end = cleaned.find("{"), cleaned.rfind("}")
    if start < 0 or end <= start:
        logger.warning("LLM returned no JSON object")
        return None

    candidate = cleaned[start:end + 1]
    try:
        data = json.loads(candidate)
    except json.JSONDecodeError as exc:
        # Models occasionally emit unescaped quotes or a truncated object.
        # json-repair salvages those instead of dropping the whole analysis.
        try:
            from json_repair import repair_json
            data = repair_json(candidate, return_objects=True)
            if not isinstance(data, dict):
                raise ValueError("repair produced non-object JSON")
            logger.info("LLM JSON repaired after parse error: %s", exc)
        except Exception as repair_exc:
            logger.warning("LLM JSON parse failed: %s (repair: %s)", exc, repair_exc)
            return None

    # ---- requirements ----
    requirements = []
    from app.models.project import generate_requirement_id
    for item in (data.get("requirements") or [])[:12]:
        if not isinstance(item, dict):
            continue
        content_ = str(item.get("content", "")).strip()
        if not content_:
            continue
        req_type = str(item.get("type", "feature")).lower()
        if req_type not in REQUIRED_TYPES:
            req_type = "feature"
        classification = str(item.get("classification", "confirmed")).lower()
        if classification not in CLASSIFICATIONS:
            classification = "confirmed"
        try:
            confidence = float(item.get("confidence", 0.7))
        except (TypeError, ValueError):
            confidence = 0.7
        requirements.append({
            "id": generate_requirement_id(),
            "type": req_type,
            "content": content_,
            "classification": classification,
            "confidence": min(max(confidence, 0.0), 1.0),
            "sourcePhrase": str(item.get("sourcePhrase", "")).strip()[:150] or content_[:100],
        })

    # ---- vague terms ----
    vague_terms = []
    for item in (data.get("vague_terms") or [])[:8]:
        if not isinstance(item, dict):
            continue
        term = str(item.get("term", "")).strip()
        if not term:
            continue
        interps = [str(i).strip() for i in (item.get("interpretations") or []) if str(i).strip()][:4]
        if not interps:
            interps = [f"Define what '{term}' means for this specific project"]
        importance = str(item.get("importance", "medium")).lower()
        if importance not in IMPORTANCES:
            importance = "medium"
        from app.services.glossary import definition_for
        vague_terms.append({
            "term": term,
            "location": _find_location(request_text, term),
            "context": str(item.get("context", "")).strip()[:120],
            "whyUnclear": str(item.get("whyUnclear", "")).strip() or f"'{term}' is subjective and requires specific definition",
            "interpretations": interps,
            "suggestedQuestions": [str(q).strip() for q in (item.get("suggestedQuestions") or []) if str(q).strip()][:2],
            "importance": importance,
            "definition": definition_for(term) or str(item.get("definition", "")).strip() or str(item.get("whyUnclear", "")).strip() or None,
        })

    questions = _coerce_questions(data.get("questions") or [], request_text, vague_terms)

    if not requirements and not vague_terms and not questions:
        logger.warning("LLM returned nothing usable; using rule-based analysis")
        return None

    logger.info("LLM analysis OK: %d requirements, %d vague terms, %d questions",
                len(requirements), len(vague_terms), len(questions))
    return {"requirements": requirements, "vague_terms": vague_terms, "questions": questions}
