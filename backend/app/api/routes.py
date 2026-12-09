"""
API routes for BriefReady
"""

from fastapi import APIRouter, Depends, HTTPException, Query, Response, Request
from fastapi.responses import JSONResponse
from typing import Optional, Dict, Any, List
from datetime import datetime, timedelta
from urllib.parse import urlencode
import os
import math
import re
import uuid

from app.models.project import (
    AnalyseRequest, AnalysisResult, ProjectBrief, ProjectSummary, ClientAnswerSubmission,
    BulkAnswerSubmission, ServiceTierSelection, AnalysisUpdate,
    UpdatedRequirement, UpdatedChecklistItem,
    Requirement, VagueTerm, ChecklistItem, ClientQuestion, ServiceTier,
    BudgetRange, TimelineRange, generate_id, generate_question_id,
    generate_requirement_id, generate_checklist_id,
    RequirementType, Classification, Importance, QuestionType, ServiceTierName,
    ConsultationRequestModel, ConsultationBooking, DocumentUpdate,
    SettingsTestRequest, GlossaryTerm, ReferenceSite, ComplexityEstimate,
    BudgetAlignment, ChecklistCreate, ChecklistUpdate, ChecklistReorder,
    ReferenceRefreshRequest,
)
from app.services.llm_service import llm_enhance_analysis
from app.services.repository import (
    get_project_data,
    list_project_summaries,
    save_project,
    save_consultation,
    get_consultation,
)
from app.services.glossary import build_glossary, definition_for
from app.services.references import curated_references, fetch_references
from app.services.document import (
    build_default_document,
    html_to_text,
    sanitize_document,
)

api_router = APIRouter()


# Vague terms detection patterns (extracted from Wikipedia AI Writing Signs)
VAGUE_TERMS_PATTERN = re.compile(
    r'\b(fast|quick|modern|simple|user-friendly|robust|scalable|snappy|'
    r'intuitive|seamless|clean|responsive|real-time|mobile-friendly|'
    r'ASAP|urgent|latest|advanced|powerful|fast-loading|smooth|'
    r'huge|many|several|some|few|easy|basic|standard|top-notch|'
    r'premium|state-of-the-art|cutting-edge|industry-leading)\b',
    re.IGNORECASE
)

# Interpretation templates for common vague terms
VAGUE_TERM_INTERP = {
    "fast": ["Page load under 2 seconds", "API response under 200ms", "Core Web Vitals: LCP < 2.5s"],
    "quick": ["24-hour turnaround", "Same-day response", "Within 48 hours"],
    "modern": ["Recent design system (2020+)", "Minimalist aesthetic", "Dark mode support"],
    "simple": ["3-click workflow", "No training required", "Intuitive navigation"],
    "user-friendly": ["WCAG AA compliance", "Mobile-first design", "<3 clicks to key action"],
    "robust": ["99.9% uptime", "Error handling", "Comprehensive testing"],
    "scalable": ["Support 10k users", "Horizontal scaling", "Microservices architecture"],
    "snappy": ["Sub-200ms response", "No loading spinners", "Instant feedback"],
    "intuitive": ["User testing validated", "Onboarding walkthrough", "Clear CTAs"],
    "seamless": ["No account required", "Single sign-on", "Cross-platform sync"],
    "clean": ["Minimalist UI", "White space balance", "Consistent typography"],
    "responsive": ["Mobile + Desktop", "Tablet optimized", "Progressive Web App"],
    "real-time": ["WebSocket connection", "Polling every 5s", "Server-sent events"],
    "mobile-friendly": ["Responsive design", "PWA capable", "Native app"],
    "ASAP": ["Within 24 hours", "By end of week", "By Friday"],
    "urgent": ["24-hour turnaround", "Priority queue", "Same-week delivery"],
    "latest": ["React 18+", "Node 18+", "Latest browser APIs"],
    "advanced": ["Machine learning", "AI features", "Custom integrations"],
    "powerful": ["Admin dashboard", "API access", "Bulk operations"],
    "fast-loading": ["Lazy loading", "Code splitting", "Image optimization"],
    "smooth": ["No jank", "60fps scrolling", "Optimized animations"],
}


def _classify_requirement(content: str) -> str:
    """Pick a requirement type from keywords (rule-based fallback)."""
    lower = content.lower()
    if any(word in lower for word in ["budget", "cost", "price", "$", "€", "£", "usd", "eur"]):
        return "budget"
    if any(word in lower for word in ["deadline", "due", "by end", "before", "launch date", "q1", "q2", "q3", "q4"]):
        return "deadline"
    if any(word in lower for word in ["integrat", "connect", "api", "crm", "salesforce", "webhook"]):
        return "constraint"
    if any(word in lower for word in ["team", "responsible", "owner", "maintain", "support plan"]):
        return "responsibility"
    if any(word in lower for word in ["deliverable", "handover", "documentation", "report"]):
        return "deliverable"
    return "feature"


def extract_requirements(text: str) -> list:
    """Extract candidate requirements from free text (rule-based fallback).

    Splits on sentence boundaries and on inline enumerations such as
    "Requirements: login, dashboard, export" so a single-paragraph request
    still yields several distinct requirements.
    """
    import re

    requirements = []
    seen = set()

    def add(content: str) -> None:
        content = re.sub(r"\s+", " ", content).strip(" \t-*•,;.")
        content = re.sub(r"^(?:and|also|plus)\s+", "", content, flags=re.IGNORECASE)
        if len(content) < 12:
            return
        key = content.lower()
        if key in seen:
            return
        seen.add(key)
        req_type = _classify_requirement(content)
        requirements.append({
            "id": generate_requirement_id(),
            "type": req_type,
            "content": content,
            "confidence": 0.8 if req_type != "feature" else 0.6,
        })

    normalized = re.sub(r"\s+", " ", text).strip()
    sentences = re.split(r"(?<=[.!?])\s+", normalized)

    for sentence in sentences:
        # "Requirements: a, b, and c" -> one requirement per item
        match = re.search(
            r"(?:requirements?|features?|must include|needs?|includes?)\s*[:\-]\s*(.+)",
            sentence,
            re.IGNORECASE,
        )
        if match and ("," in match.group(1) or ";" in match.group(1)):
            items = re.split(r",\s*|;\s*", match.group(1))
            for item in items:
                add(item)
        else:
            add(sentence)

    return requirements[:12]


def detect_vague_terms(text: str) -> list:
    """Detect vague terms in text"""
    vague_terms = []
    matches = VAGUE_TERMS_PATTERN.finditer(text)
    
    for match in matches:
        term = match.group().lower()
        context_start = max(0, match.start() - 50)
        context_end = min(len(text), match.end() + 50)
        context = text[context_start:context_end].strip()
        
        interpretations = VAGUE_TERM_INTERP.get(term, [f"Define what '{term}' means for this specific project"])
        importance = "high" if term.upper() in ["ASAP", "URGENT"] else "medium"
        
        vague_terms.append({
            "term": match.group(),
            "location": {"start": match.start(), "end": match.end()},
            "context": context,
            "whyUnclear": f"'{term}' is subjective and requires specific definition for accurate estimation",
            "interpretations": interpretations[:3],
            "suggestedQuestions": [
                f"What does '{term}' mean in this context?",
                f"Can you provide specific metrics or examples?"
            ],
            "importance": Importance(importance),
            "definition": definition_for(term),
        })
    
    return vague_terms


def get_field(obj, key, default=None):
    """Read a field from either a dict or a Pydantic model object."""
    if isinstance(obj, dict):
        return obj.get(key, default)
    return getattr(obj, key, default)


def generate_checklist(requirements: list, vague_terms: list) -> list:
    """Generate checklist items from requirements and vague terms"""
    checklist = []
    
    # Items for unclear requirements
    for req in requirements:
        if get_field(req, "classification") == "unclear":
            content = get_field(req, "content", "") or ""
            checklist.append({
                "id": generate_checklist_id(),
                "description": f"Clarify requirement: {content[:60]}...",
                "status": "pending",
                "requirementId": get_field(req, "id")
            })
    
    # Items for vague terms
    for term in vague_terms:
        checklist.append({
            "id": generate_checklist_id(),
            "description": f"Define '{term['term']}' - {term['whyUnclear']}",
            "status": "pending",
        })
    
    # Items for missing critical info
    if not any(get_field(r, "type") == "deadline" for r in requirements):
        checklist.append({
            "id": generate_checklist_id(),
            "description": "Define project timeline and key milestones",
            "status": "pending"
        })
    
    if not any(get_field(r, "type") == "budget" for r in requirements):
        checklist.append({
            "id": generate_checklist_id(),
            "description": "Confirm final budget and payment schedule",
            "status": "pending"
        })
    
    # Mark confirmed items
    for item in checklist[:3]:
        item["status"] = "confirmed"
    
    return checklist


OTHER_OPTION = "Other (please specify)"


def generate_questions(vague_terms: list, requirements: list) -> list:
    """Generate clarifying questions: a mix of multiple-choice and free-text.

    Clients pick a predefined interpretation (multiple-choice, ending with
    "Other (please specify)") or type their own answer (text questions).
    """
    questions = []

    # Questions for vague terms: alternate MCQ / free-text
    for i, term in enumerate(vague_terms[:3]):
        interps = [str(x) for x in (term.get("interpretations") or [])][:3]
        why = term.get("whyUnclear")
        if i % 2 == 0 and interps:
            questions.append({
                "id": generate_question_id(),
                "question": f"Which interpretation of '{term['term']}' is closest to your intent?",
                "type": QuestionType.MULTIPLE_CHOICE,
                "options": interps + [OTHER_OPTION],
                "explanation": why,
            })
        else:
            questions.append({
                "id": generate_question_id(),
                "question": f"In your own words, what does '{term['term']}' specifically mean for this project?",
                "type": QuestionType.TEXT,
                "explanation": why,
            })

    # Baseline MCQ so the mix always includes at least one multiple-choice question
    if not any(q["type"] == QuestionType.MULTIPLE_CHOICE for q in questions):
        questions.append({
            "id": generate_question_id(),
            "question": "How should the main user interface feel?",
            "type": QuestionType.MULTIPLE_CHOICE,
            "options": [
                "Minimal & fast",
                "Feature-rich & polished",
                "Dashboard-dense",
                OTHER_OPTION,
            ],
            "explanation": "Sets the design direction early"
        })

    # Type-based questions (free-text)
    questions.extend([
        {
            "id": generate_question_id(),
            "question": "What is your expected timeline for this project?",
            "type": QuestionType.DATE,
            "explanation": "Helps us create realistic milestones"
        },
        {
            "id": generate_question_id(),
            "question": "Are there any technical constraints (tech stack, compliance, etc.)?",
            "type": QuestionType.TEXT,
            "explanation": "Important for feasibility assessment"
        },
        {
            "id": generate_question_id(),
            "question": "Who are the primary stakeholders?",
            "type": QuestionType.TEXT,
            "explanation": "For communication and sign-off"
        },
    ])

    return questions


def estimate_complexity(
    requirements: list,
    vague_terms: Optional[list] = None,
    questions: Optional[list] = None,
) -> Dict[str, Any]:
    """Estimate delivery effort from the scoped requirements.

    The result scales the tier prices/timelines below, so a 3-requirement
    landing page does not receive the same estimate as a 15-requirement
    multi-integration platform.
    """
    vague_terms = vague_terms or []
    questions = questions or []

    weights = {
        "feature": 7,
        "constraint": 8,
        "deliverable": 5,
        "responsibility": 4,
        "deadline": 2,
        "budget": 1,
    }
    hours = 24.0
    feature_count = 0
    integration_count = 0
    unclear_count = 0
    missing_count = 0
    integration_words = (
        "integrat", "api", "crm", "erp", "sso", "oauth", "payment", "webhook",
        "sync", "migration", "import", "export", "third-party",
    )

    for req in requirements:
        req_type = str(get_field(req, "type", "feature"))
        content = str(get_field(req, "content", "") or "").lower()
        hours += weights.get(req_type, 6)
        if req_type == "feature":
            feature_count += 1
        if any(word in content for word in integration_words):
            integration_count += 1
            hours += 6
        classification = str(get_field(req, "classification", "confirmed"))
        if classification == "unclear":
            unclear_count += 1
            hours += 4
        elif classification == "missing":
            missing_count += 1
            hours += 8

    hours += len(vague_terms) * 2.5
    hours += len(questions) * 1.2
    hours = max(36.0, min(720.0, hours))

    drivers = []
    if feature_count:
        drivers.append(f"{feature_count} feature{'s' if feature_count != 1 else ''}")
    if integration_count:
        drivers.append(f"{integration_count} integration{'s' if integration_count != 1 else ''}")
    if unclear_count:
        drivers.append(f"{unclear_count} unclear requirement{'s' if unclear_count != 1 else ''}")
    if missing_count:
        drivers.append(f"{missing_count} missing detail{'s' if missing_count != 1 else ''}")
    if vague_terms:
        drivers.append(f"{len(vague_terms)} ambiguous term{'s' if len(vague_terms) != 1 else ''}")
    if questions:
        drivers.append(f"{len(questions)} clarifying question{'s' if len(questions) != 1 else ''}")

    score = min(100.0, round((hours / 360.0) * 100, 1))
    if score <= 30:
        level = "Light"
    elif score <= 60:
        level = "Moderate"
    else:
        level = "Complex"

    return {
        "score": score,
        "level": level,
        "estimatedHours": int(round(hours)),
        "drivers": drivers,
    }


def generate_service_tiers(
    requirements: list,
    budget: Optional[float],
    vague_terms: Optional[list] = None,
    questions: Optional[list] = None,
    currency: str = "USD",
) -> list:
    """Generate scope-scaled delivery tiers.

    Prices and timelines are derived from estimated hours instead of being
    fixed ranges, and the recommended tier is chosen by matching the client's
    budget to the computed bands when a budget is available.
    """
    complexity = estimate_complexity(requirements, vague_terms, questions)
    base_hours = max(36, int(complexity["estimatedHours"]))

    def money(value: float) -> float:
        return float(max(1000, int(round(value / 500.0) * 500)))

    def weeks(hours: float, divisor: float) -> int:
        return max(2, int(math.ceil(hours / divisor)))

    tier_specs = [
        {
            "name": ServiceTierName.ENTERPRISE,
            "tierNumber": 1,
            "label": "Tier 1 (Highest)",
            "description": "All scoped features plus security hardening, debugging, and post-launch follow-up.",
            "scope_multiplier": 1.55,
            "rate": 120.0,
            "divisor": 32.0,
            "included": [
                "All scoped features implemented",
                "Security hardening & review",
                "Full debugging and QA",
                "Post-launch follow-up support",
                "Documentation & handover",
            ],
            "excluded": [],
        },
        {
            "name": ServiceTierName.PROFESSIONAL,
            "tierNumber": 2,
            "label": "Tier 2 (Mid)",
            "description": "All scoped features plus debugging and QA — security and follow-up handled in-house.",
            "scope_multiplier": 1.25,
            "rate": 90.0,
            "divisor": 38.0,
            "included": [
                "All scoped features implemented",
                "Debugging and QA pass",
                "Responsive implementation",
                "Handover notes",
            ],
            "excluded": [
                "Security hardening",
                "Post-launch follow-up",
            ],
        },
        {
            "name": ServiceTierName.STARTER,
            "tierNumber": 3,
            "label": "Tier 3 (Basic)",
            "description": "Core build only — a rapid prototype without debugging, security, or follow-up.",
            "scope_multiplier": 1.0,
            "rate": 65.0,
            "divisor": 44.0,
            "included": [
                "Core scoped features implemented",
                "Basic responsive layout",
                "Source code handover",
            ],
            "excluded": [
                "Debugging and QA",
                "Security hardening",
                "Post-launch follow-up",
            ],
        },
    ]

    tiers: List[ServiceTier] = []
    for spec in tier_specs:
        tier_hours = int(round(base_hours * spec["scope_multiplier"]))
        mid_price = tier_hours * spec["rate"]
        min_price = money(mid_price * 0.85)
        max_price = money(mid_price * 1.2)
        min_weeks = weeks(tier_hours, spec["divisor"])
        max_weeks = max(min_weeks + 1, weeks(tier_hours, spec["divisor"] * 0.7))

        included = list(spec["included"])
        if requirements:
            included.insert(0, f"All {len(requirements)} scoped requirements")

        tiers.append(
            ServiceTier(
                name=spec["name"],
                description=spec["description"],
                includedFeatures=included,
                excludedFeatures=list(spec["excluded"]),
                estimatedPrice=BudgetRange(min=min_price, max=max_price, currency=currency or "USD"),
                estimatedTimeline=TimelineRange(min=f"{min_weeks} weeks", max=f"{max_weeks} weeks"),
                isRecommended=False,
                estimatedHours=tier_hours,
                tierNumber=spec["tierNumber"],
            )
        )

    # Pick the best tier for the budget (containing band, else nearest midpoint).
    if budget and budget > 0:
        containing = [
            tier for tier in tiers
            if tier.estimatedPrice.min <= budget <= tier.estimatedPrice.max
        ]
        if containing:
            recommended = containing[-1]
        else:
            recommended = min(
                tiers,
                key=lambda tier: abs(
                    budget - (tier.estimatedPrice.min + tier.estimatedPrice.max) / 2
                ),
            )
    else:
        recommended = next(tier for tier in tiers if tier.name == ServiceTierName.PROFESSIONAL)

    for tier in tiers:
        tier.isRecommended = tier.name == recommended.name

    return tiers


def budget_alignment_for(tiers: list, budget: Optional[float]) -> Optional[Dict[str, Any]]:
    """Explain how the client's budget maps to the computed tiers."""
    if not budget or not tiers:
        return None

    recommended = next((tier for tier in tiers if tier.isRecommended), tiers[0])
    price = recommended.estimatedPrice
    suggestions = [
        f"Your budget of ${budget:,.0f} is closest to the {recommended.name.value.title()} tier "
        f"(${price.min:,.0f}–${price.max:,.0f}).",
        f"Estimated delivery: {recommended.estimatedTimeline.min}–{recommended.estimatedTimeline.max}.",
    ]
    if budget < tiers[-1].estimatedPrice.min:
        suggestions.append(
            "The budget is below the core-build band — reduce scope or phase the delivery."
        )
    elif budget > recommended.estimatedPrice.max:
        suggestions.append(
            "There is room to include the higher tier's security, debugging, and follow-up."
        )
    else:
        suggestions.append(
            "The budget fits the selected scope; confirm the tier to lock in QA and support."
        )
    return {"recommendedTier": recommended.name.value, "suggestions": suggestions}


def _llm_overrides(http_request: Request) -> Dict[str, Optional[str]]:
    """Per-request API-key overrides supplied by the settings dialog."""
    def header(name: str) -> Optional[str]:
        value = (http_request.headers.get(name) or "").strip()
        return value or None

    return {
        "api_key": header("x-llm-api-key"),
        "api_base": header("x-llm-api-base"),
        "model": header("x-llm-model"),
    }


def _search_key(http_request: Request) -> Optional[str]:
    return (
        (http_request.headers.get("x-search-api-key") or "").strip()
        or os.getenv("TAVILY_API_KEY", "").strip()
        or None
    )


@api_router.post("/analyse", response_model=AnalysisResult)
async def analyse_request(payload: AnalyseRequest, http_request: Request):
    """
    Analyze a client request and extract structured requirements.
    """
    project_id = generate_id()
    created_at = datetime.utcnow().isoformat()
    overrides = _llm_overrides(http_request)

    # Try the LLM-enhanced analysis first; fall back to rules on any failure.
    llm = await llm_enhance_analysis(
        payload.request_text,
        payload.project_name,
        payload.client_budget,
        api_key=overrides["api_key"],
        api_base=overrides["api_base"],
        model=overrides["model"],
    )

    if llm:
        raw_requirements = llm["requirements"]
        vague_terms = llm["vague_terms"]
        questions = llm["questions"]
    else:
        # Extract requirements
        raw_requirements = extract_requirements(payload.request_text)

        # Detect vague terms
        vague_terms = detect_vague_terms(payload.request_text)

        # Generate questions
        questions = generate_questions(vague_terms, raw_requirements)

    # Classify requirements (rule-based when the LLM did not classify them)
    requirements = []
    for req in raw_requirements:
        classification = "confirmed"
        confidence = req["confidence"]

        if "classification" not in req:
            if req["type"] == "feature":
                if any(v["term"].lower() in req["content"].lower() for v in vague_terms):
                    classification = "unclear"
                    confidence = 0.6
        else:
            classification = req["classification"]

        requirements.append(Requirement(
            id=req["id"],
            type=RequirementType(req["type"]),
            content=req["content"],
            classification=Classification(classification),
            confidence=confidence,
            sourcePhrase=req.get("sourcePhrase") or (req["content"][:100] if len(req["content"]) > 100 else req["content"])
        ))

    # Generate checklist
    checklist = generate_checklist(requirements, vague_terms)

    # Scope estimate + dynamic pricing
    complexity = estimate_complexity(requirements, vague_terms, questions)
    tiers = generate_service_tiers(
        requirements,
        payload.client_budget,
        vague_terms=vague_terms,
        questions=questions,
        currency=payload.currency,
    )

    # Click-to-Explain glossary and reference websites
    question_texts = [
        str(get_field(q, "question", "") or "") for q in questions
    ]
    glossary = build_glossary([payload.request_text, *question_texts], vague_terms)
    references = await fetch_references(
        {
            "projectName": payload.project_name or "Untitled Project",
            "originalRequest": payload.request_text,
            "requirements": requirements,
            "vagueTerms": vague_terms,
        },
        search_api_key=_search_key(http_request),
    )

    # Create project
    project = {
        "id": project_id,
        "projectName": payload.project_name or "Untitled Project",
        "originalRequest": payload.request_text,
        "clientBudget": payload.client_budget,
        "currency": payload.currency,
        "clientCpk": payload.client_cpk,
        "requirements": requirements,
        "vagueTerms": vague_terms,
        "checklist": checklist,
        "questions": questions,
        "serviceTiers": tiers,
        "references": references,
        "glossary": glossary,
        "complexity": complexity,
        "version": 1,
        "createdAt": created_at,
        "updatedAt": created_at,
    }
    project["briefDocument"] = build_default_document(project)

    await save_project(project)

    estimated_price = BudgetRange(
        min=min(tier.estimatedPrice.min for tier in tiers),
        max=max(tier.estimatedPrice.max for tier in tiers),
        currency=payload.currency,
    )
    professional = next(
        (tier for tier in tiers if tier.name == ServiceTierName.PROFESSIONAL),
        tiers[0] if tiers else None,
    )

    return AnalysisResult(
        id=project_id,
        projectName=project["projectName"],
        originalRequest=project["originalRequest"],
        requirements=requirements,
        vagueTerms=vague_terms,
        checklist=checklist,
        questions=questions,
        estimatedPrice=estimated_price if payload.client_budget is None else None,
        estimatedTimeline=professional.estimatedTimeline if professional else None,
        references=references,
        glossary=glossary,
        complexity=complexity,
    )


@api_router.get("/projects", response_model=List[ProjectSummary])
async def list_projects(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    """List recent projects for the home-page history."""
    return await list_project_summaries(limit=limit, offset=offset)


@api_router.get("/projects/{project_id}", response_model=ProjectBrief)
async def get_project(project_id: str):
    """Get a project by ID"""
    project = await get_project_data(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    vague_terms = project.get("vagueTerms") or []
    questions = project.get("questions") or []

    tiers = generate_service_tiers(
        project["requirements"],
        project.get("clientBudget"),
        vague_terms=vague_terms,
        questions=questions,
        currency=project.get("currency") or "USD",
    )
    complexity = estimate_complexity(project["requirements"], vague_terms, questions)

    references = project.get("references") or curated_references(project)
    question_texts = [
        str(get_field(q, "question", "") or "") for q in questions
    ]
    glossary = build_glossary(
        [project.get("originalRequest") or "", *question_texts],
        vague_terms,
    )
    glossary_definitions = {
        str(entry.get("term", "")).strip().lower(): entry.get("definition")
        for entry in glossary
        if entry.get("term")
    }
    for term in vague_terms:
        current = get_field(term, "definition")
        if not current:
            resolved = glossary_definitions.get(str(get_field(term, "term", "")).strip().lower())
            if resolved:
                if isinstance(term, dict):
                    term["definition"] = resolved
                else:
                    term.definition = resolved

    # Keep the generated document available to exports and the rich editor.
    project["serviceTiers"] = tiers
    project["references"] = references
    project["glossary"] = glossary
    project["complexity"] = complexity
    if project.get("documentEdited") and project.get("briefDocument"):
        brief_document = project["briefDocument"]
    else:
        brief_document = build_default_document(project)

    budget_alignment = budget_alignment_for(tiers, project.get("clientBudget"))

    return ProjectBrief(
        id=project["id"],
        projectName=project["projectName"],
        originalRequest=project["originalRequest"],
        requirements=project["requirements"],
        vagueTerms=vague_terms,
        checklist=project["checklist"],
        questions=questions,
        serviceTiers=tiers,
        budgetAlignment=budget_alignment,
        createdAt=project["createdAt"],
        updatedAt=project["updatedAt"],
        version=project["version"],
        clientAnswers=project.get("clientAnswers"),
        selectedTier=project.get("selectedTier"),
        clientBudget=project.get("clientBudget"),
        currency=project.get("currency"),
        clientCpk=project.get("clientCpk"),
        references=references,
        glossary=glossary,
        complexity=complexity,
        briefDocument=brief_document,
        documentEdited=bool(project.get("documentEdited")),
        consultation=project.get("consultation"),
    )


# Client Questionnaire Endpoints
def _save_answer(project: dict, question_id: str, answer: str) -> None:
    """Store one client answer and confirm its linked requirement (if any).

    Free-text answers that are not tied to a requirement become a new,
    confirmed requirement (and checklist item). This closes the loop where a
    client clarifies something in prose but the brief never reflects it.
    """
    if "clientAnswers" not in project:
        project["clientAnswers"] = {}

    project["clientAnswers"][question_id] = answer

    matched_question = None
    for q in project["questions"]:
        q_id = q.get("id") if isinstance(q, dict) else q.id
        if q_id == question_id:
            matched_question = q
            break

    q_req = None
    if matched_question is not None:
        q_req = (
            matched_question.get("requirementId")
            if isinstance(matched_question, dict)
            else matched_question.requirementId
        )

    if q_req:
        for r in project["requirements"]:
            if r.id == q_req:
                r.classification = Classification.CONFIRMED
                r.confidence = 0.95
        return

    cleaned = (answer or "").strip()
    if matched_question is None or len(cleaned) < 12:
        return

    existing = {
        (r.content or "").strip().lower()
        for r in project["requirements"]
    }
    if cleaned.lower() in existing:
        return

    question_type = (
        matched_question.get("type")
        if isinstance(matched_question, dict)
        else matched_question.type
    )
    type_map = {
        "budget": RequirementType.BUDGET,
        "deadline": RequirementType.DEADLINE,
        "responsibility": RequirementType.RESPONSIBILITY,
        "deliverable": RequirementType.DELIVERABLE,
        "constraint": RequirementType.CONSTRAINT,
    }
    req_type = type_map.get(str(question_type), RequirementType.FEATURE)
    req_id = generate_requirement_id()

    project["requirements"].append(
        Requirement(
            id=req_id,
            type=req_type,
            content=cleaned[:5000],
            classification=Classification.CONFIRMED,
            confidence=0.9,
            sourcePhrase="Client answer",
        )
    )

    if matched_question is not None:
        if isinstance(matched_question, dict):
            matched_question["requirementId"] = req_id
        else:
            matched_question.requirementId = req_id

    already_in_checklist = any(
        (c.description or "").strip().lower() == cleaned.lower()
        for c in project["checklist"]
    )
    if not already_in_checklist:
        project["checklist"].append(
            ChecklistItem(
                id=generate_checklist_id(),
                description=cleaned[:2000],
                status="confirmed",
                requirementId=req_id,
            )
        )


@api_router.post("/projects/{project_id}/answers")
async def submit_answer(project_id: str, answer: ClientAnswerSubmission):
    """Submit a client answer"""
    project = await get_project_data(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    _save_answer(project, answer.questionId, answer.answer)
    project["updatedAt"] = datetime.utcnow().isoformat()
    await save_project(project)
    return {"status": "success", "message": "Answer saved"}


@api_router.post("/projects/{project_id}/answers/bulk")
async def submit_answers_bulk(project_id: str, payload: BulkAnswerSubmission):
    """Submit many client answers at once (e.g. 'Submit All Answers')."""
    if not payload.answers:
        raise HTTPException(status_code=400, detail="No answers provided")

    project = await get_project_data(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    for answer in payload.answers:
        _save_answer(project, answer.questionId, answer.answer)
    project["updatedAt"] = datetime.utcnow().isoformat()
    await save_project(project)
    return {"status": "success", "count": len(payload.answers), "message": f"{len(payload.answers)} answers saved"}


# Service Tier Endpoints
@api_router.post("/projects/{project_id}/service-tier")
async def select_service_tier(project_id: str, selection: ServiceTierSelection):
    """Record the service tier the user picked on a project."""
    valid = {name.value for name in ServiceTierName}
    tier = selection.tier.strip().lower()
    if tier not in valid:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid tier '{selection.tier}'. Must be one of: {sorted(valid)}",
        )

    project = await get_project_data(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    project["selectedTier"] = tier
    project["updatedAt"] = datetime.utcnow().isoformat()
    await save_project(project)
    return {"status": "success", "selectedTier": tier, "message": f"{tier.capitalize()} tier selected"}


# Brief Editing Endpoints
@api_router.put("/projects/{project_id}/analysis")
async def update_analysis(project_id: str, payload: AnalysisUpdate):
    """Apply user edits to a project's requirements and checklist."""
    project = await get_project_data(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    requirements = [
        Requirement(
            id=r.id,
            type=r.type,
            content=r.content,
            classification=r.classification,
            confidence=r.confidence,
            sourcePhrase=r.sourcePhrase,
        )
        for r in payload.requirements
    ]
    checklist = [
        ChecklistItem(
            id=c.id,
            description=c.description,
            status=c.status,
            requirementId=c.requirementId,
        )
        for c in payload.checklist
    ]

    # Normalize questions to Pydantic models (the LLM path stores raw dicts).
    questions = [
        q if isinstance(q, ClientQuestion) else ClientQuestion.model_validate(q)
        for q in project["questions"]
    ]

    # Drop questions that referenced requirements which were removed,
    # and their stored answers, so nothing points at deleted data.
    remaining_ids = {r.id for r in requirements}
    kept_questions = [
        q for q in questions
        if q.requirementId is None or q.requirementId in remaining_ids
    ]
    if len(kept_questions) != len(questions):
        removed_ids = {q.id for q in questions} - {q.id for q in kept_questions}
        client_answers = project.get("clientAnswers") or {}
        project["clientAnswers"] = {
            k: v for k, v in client_answers.items() if k not in removed_ids
        }

    project["requirements"] = requirements
    project["checklist"] = checklist
    project["questions"] = kept_questions
    project["version"] = int(project.get("version", 1)) + 1
    project["updatedAt"] = datetime.utcnow().isoformat()
    await save_project(project)

    return {
        "status": "success",
        "version": project["version"],
        "message": f"Brief updated to v{project['version']}",
    }


@api_router.get("/projects/{project_id}/brief")
async def get_project_brief(project_id: str):
    """Get a project brief as JSON"""
    project = await get_project_data(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


# ---------------------------------------------------------------------------
# Checklist editing
# ---------------------------------------------------------------------------

def _touch(project: dict) -> None:
    project["version"] = int(project.get("version", 1)) + 1
    project["updatedAt"] = datetime.utcnow().isoformat()


@api_router.post("/projects/{project_id}/checklist", status_code=201)
async def add_checklist_item(project_id: str, payload: ChecklistCreate):
    """Add a delivery checklist item."""
    project = await get_project_data(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    item = ChecklistItem(
        id=generate_checklist_id(),
        description=payload.description.strip(),
        status=payload.status,
        requirementId=payload.requirementId,
    )
    project["checklist"].append(item)
    _touch(project)
    await save_project(project)
    return {"status": "success", "item": item.model_dump(mode="json"), "version": project["version"]}


@api_router.patch("/projects/{project_id}/checklist/{item_id}")
async def update_checklist_item(project_id: str, item_id: str, payload: ChecklistUpdate):
    """Edit a checklist item's description or status."""
    project = await get_project_data(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    item = next((c for c in project["checklist"] if c.id == item_id), None)
    if item is None:
        raise HTTPException(status_code=404, detail="Checklist item not found")

    if payload.description is not None:
        item.description = payload.description.strip()
    if payload.status is not None:
        item.status = payload.status

    _touch(project)
    await save_project(project)
    return {"status": "success", "item": item.model_dump(mode="json"), "version": project["version"]}


@api_router.delete("/projects/{project_id}/checklist/{item_id}")
async def delete_checklist_item(project_id: str, item_id: str):
    """Remove a checklist item."""
    project = await get_project_data(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    before = len(project["checklist"])
    project["checklist"] = [c for c in project["checklist"] if c.id != item_id]
    if len(project["checklist"]) == before:
        raise HTTPException(status_code=404, detail="Checklist item not found")

    _touch(project)
    await save_project(project)
    return {"status": "success", "version": project["version"]}


@api_router.post("/projects/{project_id}/checklist/reorder")
async def reorder_checklist(project_id: str, payload: ChecklistReorder):
    """Reorder checklist items by id (ids not supplied keep their order at the end)."""
    project = await get_project_data(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    by_id = {c.id: c for c in project["checklist"]}
    ordered = [by_id[item_id] for item_id in payload.ids if item_id in by_id]
    ordered += [c for c in project["checklist"] if c.id not in set(payload.ids)]
    project["checklist"] = ordered
    _touch(project)
    await save_project(project)
    return {
        "status": "success",
        "checklist": [c.model_dump(mode="json") for c in ordered],
        "version": project["version"],
    }


# ---------------------------------------------------------------------------
# Editable document
# ---------------------------------------------------------------------------

@api_router.put("/projects/{project_id}/document")
async def update_document(project_id: str, payload: DocumentUpdate):
    """Save the rich-text project document (sanitized server-side)."""
    project = await get_project_data(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    sanitized = sanitize_document(payload.html)
    project["briefDocument"] = sanitized
    project["documentEdited"] = True
    _touch(project)
    await save_project(project)
    return {
        "status": "success",
        "html": sanitized,
        "documentEdited": True,
        "version": project["version"],
    }


@api_router.post("/projects/{project_id}/document/reset")
async def reset_document(project_id: str):
    """Regenerate the document from the structured brief."""
    project = await get_project_data(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    # Refresh the derived collections first so the regenerated document is current.
    project["serviceTiers"] = generate_service_tiers(
        project["requirements"],
        project.get("clientBudget"),
        vague_terms=project.get("vagueTerms"),
        questions=project.get("questions"),
        currency=project.get("currency") or "USD",
    )
    project["references"] = project.get("references") or curated_references(project)
    project["glossary"] = build_glossary(
        [project.get("originalRequest") or "", *[
            str(get_field(q, "question", "") or "") for q in project.get("questions") or []
        ]],
        project.get("vagueTerms"),
    )
    project["briefDocument"] = build_default_document(project)
    project["documentEdited"] = False
    _touch(project)
    await save_project(project)
    return {
        "status": "success",
        "html": project["briefDocument"],
        "documentEdited": False,
        "version": project["version"],
    }


# ---------------------------------------------------------------------------
# Reference gallery
# ---------------------------------------------------------------------------

@api_router.post("/projects/{project_id}/references/refresh")
async def refresh_references(
    project_id: str,
    payload: ReferenceRefreshRequest,
    http_request: Request,
):
    """Refresh the reference gallery (live search with a key, curated otherwise)."""
    project = await get_project_data(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    key = (payload.searchKey or "").strip() or _search_key(http_request)
    references = await fetch_references(project, search_api_key=key)
    project["references"] = references
    _touch(project)
    await save_project(project)
    return {
        "status": "success",
        "references": references,
        "source": references[0].get("source") if references else "curated",
        "version": project["version"],
    }


# ---------------------------------------------------------------------------
# Consultation booking
# ---------------------------------------------------------------------------

def _meeting_url(platform: str, booking_id: str) -> str:
    """A real start/join URL, configurable with an env var for a fixed room."""
    defaults = {
        "google-meet": "https://meet.google.com/new",
        "zoom": "https://zoom.us/start/videomeeting",
    }
    env_names = {
        "google-meet": "CONSULTATION_MEET_URL",
        "zoom": "CONSULTATION_ZOOM_URL",
    }
    configured = os.getenv(env_names.get(platform, ""), "").strip()
    return configured or defaults.get(platform, defaults["google-meet"])


def _calendar_url(payload: ConsultationRequestModel, meeting_url: str) -> str:
    """A Google Calendar 'add event' link with the booking details prefilled."""
    date_part = re.sub(r"[^0-9]", "", payload.preferredDate)[:8]
    time_part = re.sub(r"[^0-9]", "", payload.preferredTime)[:4].ljust(4, "0")
    start = f"{date_part}T{time_part}00"
    if payload.timezone.upper() in ("UTC", "GMT", ""):
        start += "Z"
        end = None
    else:
        end = None
    try:
        start_dt = datetime.strptime(f"{date_part}{time_part}", "%Y%m%d%H%M")
        end_part = (start_dt + timedelta(minutes=45)).strftime("%Y%m%dT%H%M00")
    except ValueError:
        date_part = datetime.utcnow().strftime("%Y%m%d")
        time_part = "0900"
        start = f"{date_part}T{time_part}00Z"
        end_part = f"{date_part}T094500Z"

    params = {
        "action": "TEMPLATE",
        "text": f"BriefReady consultation — {payload.name}",
        "dates": f"{start}/{end_part}",
        "details": (
            f"Project kickoff consultation booked with BriefReady.\n"
            f"Platform: {payload.platform}\nNotes: {payload.notes or '—'}"
        ),
        "location": meeting_url,
    }
    if payload.timezone and payload.timezone.upper() not in ("UTC", "GMT"):
        params["ctz"] = payload.timezone
    return "https://calendar.google.com/calendar/render?" + urlencode(params)


@api_router.post("/consultations", response_model=ConsultationBooking, status_code=201)
async def create_consultation(payload: ConsultationRequestModel):
    """Book a pre-workflow Meet/Zoom consultation and return join/calendar links."""
    booking_id = f"cons_{uuid.uuid4().hex[:10]}"
    created_at = datetime.utcnow().isoformat()
    meeting_url = _meeting_url(payload.platform, booking_id)
    booking = {
        "id": booking_id,
        "name": payload.name.strip(),
        "email": payload.email.strip(),
        "preferredDate": payload.preferredDate,
        "preferredTime": payload.preferredTime,
        "timezone": payload.timezone,
        "platform": payload.platform,
        "notes": payload.notes,
        "projectId": payload.projectId,
        "status": "confirmed",
        "meetingUrl": meeting_url,
        "calendarUrl": _calendar_url(payload, meeting_url),
        "createdAt": created_at,
    }

    await save_consultation(booking)

    if payload.projectId:
        project = await get_project_data(payload.projectId)
        if project is not None:
            project["consultation"] = booking
            project["updatedAt"] = created_at
            await save_project(project)

    return ConsultationBooking.model_validate(booking)


@api_router.get("/consultations/{booking_id}", response_model=ConsultationBooking)
async def read_consultation(booking_id: str):
    """Read a previously booked consultation."""
    booking = await get_consultation(booking_id)
    if booking is None:
        raise HTTPException(status_code=404, detail="Consultation not found")
    return ConsultationBooking.model_validate(booking)


# ---------------------------------------------------------------------------
# API-key settings
# ---------------------------------------------------------------------------

@api_router.post("/settings/test")
async def test_settings(payload: SettingsTestRequest):
    """Validate the optional LLM and search keys supplied by the settings UI.

    Keys are used for this request only; they are never stored or logged.
    """
    llm_key = (payload.apiKey or os.getenv("LLM_API_KEY", "")).strip()
    llm_base = (payload.apiBase or os.getenv("LLM_API_BASE", "https://api.openai.com/v1")).strip().rstrip("/")
    llm_model = (payload.model or os.getenv("LLM_MODEL", "gpt-4o-mini")).strip()
    search_key = (payload.searchKey or os.getenv("TAVILY_API_KEY", "")).strip()

    llm_result: Dict[str, Any] = {"ok": False, "model": llm_model, "message": "No LLM key configured."}
    if llm_key:
        try:
            import httpx

            async with httpx.AsyncClient(timeout=15.0) as client:
                response = await client.post(
                    f"{llm_base}/chat/completions",
                    headers={"Authorization": f"Bearer {llm_key}"},
                    json={
                        "model": llm_model,
                        "messages": [{"role": "user", "content": "Reply with OK"}],
                        "max_tokens": 5,
                    },
                )
                if response.status_code < 400:
                    llm_result = {
                        "ok": True,
                        "model": llm_model,
                        "message": f"Connected to {llm_model}.",
                    }
                else:
                    llm_result["message"] = f"LLM returned HTTP {response.status_code}: {response.text[:160]}"
        except Exception as exc:
            llm_result["message"] = f"Could not reach the LLM endpoint: {exc}"

    search_result: Dict[str, Any] = {"ok": False, "message": "No search key configured."}
    if search_key:
        try:
            import httpx

            async with httpx.AsyncClient(timeout=15.0) as client:
                response = await client.post(
                    "https://api.tavily.com/search",
                    json={
                        "api_key": search_key,
                        "query": "BriefReady connection test",
                        "search_depth": "basic",
                        "max_results": 1,
                    },
                )
                if response.status_code < 400:
                    search_result = {"ok": True, "message": "Search key is valid."}
                else:
                    search_result = {
                        "ok": False,
                        "message": f"Search provider returned HTTP {response.status_code}.",
                    }
        except Exception as exc:
            search_result = {"ok": False, "message": f"Could not reach the search provider: {exc}"}

    return {"llm": llm_result, "search": search_result}


# Export Endpoints
def _slug(name: str) -> str:
    """Build a filesystem-safe slug from a project name."""
    safe = re.sub(r"[^a-zA-Z0-9-]+", "_", name.strip()).strip("_")
    return safe or "brief"


def _as_dict(value, key, default=None):
    """Read `key` from either a dict or a Pydantic model."""
    if isinstance(value, dict):
        return value.get(key, default)
    return getattr(value, key, default)


def _client_answer(project, question) -> str:
    """Answer text for a question (explicit clientAnswers wins over inline)."""
    answers = project.get("clientAnswers") or {}
    qid = _as_dict(question, "id")
    value = answers.get(qid) if isinstance(answers, dict) else None
    return str(value or _as_dict(question, "answer", "") or "").strip()


def _tier_label(tier, project) -> str:
    label = str(_as_dict(tier, "name", "tier")).replace("-", " ").title()
    selected = project.get("selectedTier")
    if selected and str(selected).lower() == str(_as_dict(tier, "name", "")).lower():
        label += " (selected)"
    return label


def _requirements_summary(project) -> str:
    requirements = project.get("requirements") or []
    confirmed = sum(1 for r in requirements if str(_as_dict(r, "classification", "")) == "confirmed")
    unclear = sum(1 for r in requirements if str(_as_dict(r, "classification", "")) == "unclear")
    missing = sum(1 for r in requirements if str(_as_dict(r, "classification", "")) == "missing")
    return (
        f"{len(requirements)} requirements: {confirmed} confirmed, "
        f"{unclear} need clarification, {missing} missing."
    )


def build_markdown(project) -> str:
    """Render the full project brief as Markdown (document + appendix)."""
    lines = [f"# {project['projectName']}", ""]

    edited_document = project.get("briefDocument") if project.get("documentEdited") else None
    if edited_document:
        lines += [
            "## Project Document",
            "",
            html_to_text(edited_document),
            "",
            "---",
            "",
            "## Appendix — structured data",
            "",
        ]

    lines += ["## Original Request", "", project["originalRequest"], ""]
    lines += ["## Summary", "", f"- {_requirements_summary(project)}"]

    complexity = project.get("complexity") or {}
    if complexity:
        lines.append(
            f"- Complexity: {_as_dict(complexity, 'level', 'n/a')} "
            f"({_as_dict(complexity, 'estimatedHours', 'n/a')} estimated hours, "
            f"score {_as_dict(complexity, 'score', 'n/a')}/100)."
        )
        drivers = _as_dict(complexity, "drivers", []) or []
        if drivers:
            lines.append(f"- Scope drivers: {', '.join(str(d) for d in drivers)}.")
    if project.get("selectedTier"):
        lines.append(f"- Selected tier: {str(project['selectedTier']).title()}.")
    lines.append("")

    lines += ["## Requirements", ""]
    for req in project.get("requirements") or []:
        lines.append(
            f"- **{(_as_dict(req, 'content') or '')}** "
            f"({_as_dict(req, 'classification', 'n/a')}, "
            f"{int(float(_as_dict(req, 'confidence', 0) or 0) * 100)}% confidence)"
        )

    vague = project.get("vagueTerms") or []
    if vague:
        lines += ["", "## Ambiguous Terms", ""]
        for term in vague:
            lines.append(f"### \"{_as_dict(term, 'term')}\"")
            lines.append(f"_{_as_dict(term, 'whyUnclear')}_")
            definition = _as_dict(term, "definition")
            if definition:
                lines.append(f"**Plain-language definition:** {definition}")
            for interp in (_as_dict(term, "interpretations") or []):
                lines.append(f"- {interp}")
            lines.append("")

    lines += ["## Client Questions & Answers", ""]
    for q in project.get("questions") or []:
        lines.append(f"### {(_as_dict(q, 'question') or '').strip()}")
        answer = _client_answer(project, q)
        lines.append(f"**Answer:** {answer if answer else '_Still to be confirmed_'}")
        explanation = _as_dict(q, "explanation")
        if explanation:
            lines.append(f"_{explanation}_")
        lines.append("")

    lines += ["## Delivery Checklist", ""]
    for item in project.get("checklist") or []:
        status = str(_as_dict(item, "status", "pending"))
        mark = "x" if status == "confirmed" else " "
        lines.append(f"- [{mark}] {(_as_dict(item, 'description') or '')} ({status.upper()})")

    tiers = project.get("serviceTiers") or []
    if tiers:
        lines += ["", "## Service Tiers", ""]
        for tier in tiers:
            price = _as_dict(tier, "estimatedPrice", {}) or {}
            timeline = _as_dict(tier, "estimatedTimeline", {}) or {}
            recommended = " — **Recommended**" if _as_dict(tier, "isRecommended") else ""
            lines.append(
                f"### {_tier_label(tier, project)}{recommended}"
            )
            lines.append(
                f"- Price: {_as_dict(price, 'currency', project.get('currency') or 'USD')} "
                f"{float(_as_dict(price, 'min', 0) or 0):,.0f} – "
                f"{float(_as_dict(price, 'max', 0) or 0):,.0f}"
            )
            lines.append(
                f"- Timeline: {_as_dict(timeline, 'min', '')} – {_as_dict(timeline, 'max', '')}"
            )
            hours = _as_dict(tier, "estimatedHours")
            if hours:
                lines.append(f"- Estimated effort: {hours} hours")
            for feature in _as_dict(tier, "includedFeatures", []) or []:
                lines.append(f"- Included: {feature}")
            for feature in _as_dict(tier, "excludedFeatures", []) or []:
                lines.append(f"- Not included: {feature}")
            lines.append("")

    references = project.get("references") or curated_references(project)
    if references:
        lines += ["## Reference Websites", ""]
        for ref in references:
            lines.append(
                f"- [{_as_dict(ref, 'title')}]({_as_dict(ref, 'url')}) — "
                f"{_as_dict(ref, 'description', '')}"
            )
        lines.append("")

    glossary = project.get("glossary") or []
    if glossary:
        lines += ["## Glossary", ""]
        for entry in glossary:
            lines.append(
                f"- **{_as_dict(entry, 'term')}** — {_as_dict(entry, 'definition')}"
            )
        lines.append("")

    consultation = project.get("consultation") or {}
    if consultation:
        lines += [
            "## Consultation",
            "",
            f"- When: {_as_dict(consultation, 'preferredDate')} at "
            f"{_as_dict(consultation, 'preferredTime')} "
            f"({_as_dict(consultation, 'timezone', 'UTC')})",
            f"- Platform: {_as_dict(consultation, 'platform', 'google-meet')}",
            f"- Join: {_as_dict(consultation, 'meetingUrl', '')}",
            f"- Add to calendar: {_as_dict(consultation, 'calendarUrl', '')}",
            "",
        ]

    budget = project.get("clientBudget")
    if budget:
        lines += ["## Budget", "", f"- Client budget: {float(budget):,.0f} {project.get('currency') or 'USD'}", ""]

    return "\n".join(lines) + "\n"


def build_csv(project) -> str:
    """Render the full brief as a long-format CSV (all sections included)."""
    import csv
    import io

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["section", "id", "title", "status", "detail", "value", "confidence"])

    writer.writerow([
        "project", project.get("id", ""), project.get("projectName", ""),
        "", project.get("originalRequest", ""), project.get("selectedTier") or "", "",
    ])
    for req in project.get("requirements") or []:
        writer.writerow([
            "requirement", _as_dict(req, "id"), _as_dict(req, "content"),
            _as_dict(req, "classification"), _as_dict(req, "sourcePhrase", ""),
            _as_dict(req, "type"), _as_dict(req, "confidence"),
        ])
    for term in project.get("vagueTerms") or []:
        writer.writerow([
            "vague_term", "", _as_dict(term, "term"), _as_dict(term, "importance"),
            _as_dict(term, "whyUnclear"), _as_dict(term, "definition", ""), "",
        ])
    for q in project.get("questions") or []:
        writer.writerow([
            "question", _as_dict(q, "id"), _as_dict(q, "question"),
            "answered" if _client_answer(project, q) else "pending",
            _as_dict(q, "type"), _client_answer(project, q), "",
        ])
    for item in project.get("checklist") or []:
        writer.writerow([
            "checklist", _as_dict(item, "id"), _as_dict(item, "description"),
            _as_dict(item, "status"), "", _as_dict(item, "requirementId", ""), "",
        ])
    for tier in project.get("serviceTiers") or []:
        price = _as_dict(tier, "estimatedPrice", {}) or {}
        timeline = _as_dict(tier, "estimatedTimeline", {}) or {}
        writer.writerow([
            "tier", "", _tier_label(tier, project),
            "recommended" if _as_dict(tier, "isRecommended") else "",
            f"{_as_dict(timeline, 'min', '')}–{_as_dict(timeline, 'max', '')}",
            f"{float(_as_dict(price, 'min', 0) or 0):.0f}–{float(_as_dict(price, 'max', 0) or 0):.0f}",
            _as_dict(tier, "estimatedHours", ""),
        ])
    for ref in project.get("references") or []:
        writer.writerow([
            "reference", _as_dict(ref, "id"), _as_dict(ref, "title"),
            _as_dict(ref, "source"), _as_dict(ref, "description"), _as_dict(ref, "url"), "",
        ])
    for entry in project.get("glossary") or []:
        writer.writerow([
            "glossary", "", _as_dict(entry, "term"), _as_dict(entry, "category"),
            _as_dict(entry, "definition"), "", "",
        ])
    consultation = project.get("consultation") or {}
    if consultation:
        writer.writerow([
            "consultation", _as_dict(consultation, "id", ""), _as_dict(consultation, "name", ""),
            _as_dict(consultation, "status", "confirmed"),
            f"{_as_dict(consultation, 'preferredDate', '')} {_as_dict(consultation, 'preferredTime', '')}",
            _as_dict(consultation, "meetingUrl", ""), "",
        ])

    return buffer.getvalue()


def build_docx(project) -> bytes:
    """Render the full project brief as a DOCX file (bytes)."""
    import io
    from docx import Document

    doc = Document()
    doc.add_heading(project["projectName"], 0)
    doc.add_paragraph("Project brief prepared with BriefReady.")

    doc.add_heading("Summary", level=1)
    doc.add_paragraph(_requirements_summary(project))
    complexity = project.get("complexity") or {}
    if complexity:
        doc.add_paragraph(
            f"Complexity: {_as_dict(complexity, 'level', 'n/a')} — "
            f"{_as_dict(complexity, 'estimatedHours', 'n/a')} estimated hours "
            f"(score {_as_dict(complexity, 'score', 'n/a')}/100)."
        )
    if project.get("selectedTier"):
        doc.add_paragraph(f"Selected tier: {str(project['selectedTier']).title()}")

    doc.add_heading("Original Request", level=1)
    doc.add_paragraph(project["originalRequest"])

    doc.add_heading("Requirements", level=1)
    for req in project["requirements"]:
        p = doc.add_paragraph()
        p.style = "List Bullet"
        req_content = _as_dict(req, "content", "")
        req_class = str(_as_dict(req, "classification", "n/a"))
        req_conf = float(_as_dict(req, "confidence", 0) or 0)
        p.add_run(req_content).bold = True
        p.add_run(f" [{req_class.upper()} - {req_conf*100:.0f}% confidence]")

    vague = project.get("vagueTerms") or []
    if vague:
        doc.add_heading("Ambiguous Terms", level=1)
        for term in vague:
            doc.add_heading(f"'{_as_dict(term, 'term')}'", level=2)
            doc.add_paragraph(f"Why unclear: {_as_dict(term, 'whyUnclear')}")
            definition = _as_dict(term, "definition")
            if definition:
                doc.add_paragraph(f"Definition: {definition}")
            interpretations = _as_dict(term, "interpretations") or []
            if interpretations:
                doc.add_paragraph("Interpretations:")
                for interp in interpretations:
                    p = doc.add_paragraph(str(interp))
                    p.style = "List Bullet"

    questions = project.get("questions") or []
    if questions:
        doc.add_heading("Client Questions & Answers", level=1)
        for q in questions:
            doc.add_paragraph(_as_dict(q, "question", ""), style="List Bullet")
            answer = _client_answer(project, q)
            doc.add_paragraph(f"Answer: {answer if answer else 'Still to be confirmed'}")

    checklist = project.get("checklist") or []
    if checklist:
        doc.add_heading("Delivery Checklist", level=1)
        for item in checklist:
            p = doc.add_paragraph(style="List Bullet")
            p.add_run(_as_dict(item, "description", "") or "")
            p.add_run(f" [{str(_as_dict(item, 'status', 'pending')).upper()}]")

    tiers = project.get("serviceTiers") or []
    if tiers:
        doc.add_heading("Service Tiers", level=1)
        table = doc.add_table(rows=1, cols=4)
        table.style = "Table Grid"
        headers = ["Tier", "Price", "Timeline", "Notes"]
        for idx, text in enumerate(headers):
            table.rows[0].cells[idx].text = text
        for tier in tiers:
            price = _as_dict(tier, "estimatedPrice", {}) or {}
            timeline = _as_dict(tier, "estimatedTimeline", {}) or {}
            cells = table.add_row().cells
            cells[0].text = _tier_label(tier, project)
            cells[1].text = (
                f"{_as_dict(price, 'currency', project.get('currency') or 'USD')} "
                f"{float(_as_dict(price, 'min', 0) or 0):,.0f} – "
                f"{float(_as_dict(price, 'max', 0) or 0):,.0f}"
            )
            cells[2].text = f"{_as_dict(timeline, 'min', '')} – {_as_dict(timeline, 'max', '')}"
            notes = "Recommended" if _as_dict(tier, "isRecommended") else ""
            hours = _as_dict(tier, "estimatedHours")
            if hours:
                notes = (notes + f", {hours} hours").strip(", ")
            cells[3].text = notes
        for tier in tiers:
            doc.add_paragraph(_tier_label(tier, project), style="Heading 2")
            for feature in _as_dict(tier, "includedFeatures", []) or []:
                p = doc.add_paragraph(f"Included: {feature}")
                p.style = "List Bullet"
            for feature in _as_dict(tier, "excludedFeatures", []) or []:
                p = doc.add_paragraph(f"Not included: {feature}")
                p.style = "List Bullet"

    references = project.get("references") or []
    if references:
        doc.add_heading("Reference Websites", level=1)
        for ref in references:
            p = doc.add_paragraph(style="List Bullet")
            p.add_run(str(_as_dict(ref, "title", ""))).bold = True
            p.add_run(f" — {_as_dict(ref, 'url', '')}")
            description = _as_dict(ref, "description")
            if description:
                doc.add_paragraph(str(description))

    glossary = project.get("glossary") or []
    if glossary:
        doc.add_heading("Glossary", level=1)
        for entry in glossary:
            p = doc.add_paragraph(style="List Bullet")
            p.add_run(str(_as_dict(entry, "term", ""))).bold = True
            p.add_run(f": {_as_dict(entry, 'definition', '')}")

    consultation = project.get("consultation") or {}
    if consultation:
        doc.add_heading("Consultation", level=1)
        doc.add_paragraph(
            f"{_as_dict(consultation, 'preferredDate', '')} at "
            f"{_as_dict(consultation, 'preferredTime', '')} "
            f"({_as_dict(consultation, 'timezone', 'UTC')}) via "
            f"{_as_dict(consultation, 'platform', 'google-meet')}."
        )
        if _as_dict(consultation, "meetingUrl"):
            doc.add_paragraph(str(_as_dict(consultation, "meetingUrl")))

    if project.get("documentEdited") and project.get("briefDocument"):
        doc.add_heading("Edited Project Document", level=1)
        for line in html_to_text(project["briefDocument"]).splitlines():
            if line.strip():
                doc.add_paragraph(line.strip())

    buffer = io.BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def _pdf_escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _wrap_pdf_line(line: str, width: int = 92) -> list:
    """Wrap a plain-text line to approximately `width` characters."""
    if not line:
        return [""]
    words = line.split(" ")
    lines = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if len(candidate) <= width:
            current = candidate
        else:
            if current:
                lines.append(current)
            while len(word) > width:
                lines.append(word[:width])
                word = word[width:]
            current = word
    if current or not lines:
        lines.append(current)
    return lines


def build_simple_pdf(text: str) -> bytes:
    """Write a valid, dependency-free PDF (Helvetica, A4) from plain text."""
    encoded_lines: list = []
    for raw in str(text or "").replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        safe = raw.encode("cp1252", "replace").decode("cp1252")
        encoded_lines.extend(_wrap_pdf_line(safe))

    lines_per_page = 52
    pages = [
        encoded_lines[i: i + lines_per_page]
        for i in range(0, max(1, len(encoded_lines)), lines_per_page)
    ] or [[""]]

    objects: list = []
    page_count = len(pages)
    kids = " ".join(f"{5 + 2 * i} 0 R" for i in range(page_count))
    objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    objects.append(f"<< /Type /Pages /Kids [{kids}] /Count {page_count} >>".encode("ascii"))
    objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")

    for index, page_lines in enumerate(pages):
        stream_lines = ["BT", "/F1 10 Tf", "14 TL", "50 792 Td"]
        for line_index, line in enumerate(page_lines):
            if line_index:
                stream_lines.append("T*")
            stream_lines.append(f"({_pdf_escape(line)}) Tj")
        stream_lines.append("ET")
        stream = "\n".join(stream_lines).encode("cp1252", "replace")
        objects.append(
            b"<< /Length " + str(len(stream)).encode("ascii") + b" >>\nstream\n"
            + stream + b"\nendstream"
        )
        objects.append(
            (
                f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
                f"/Resources << /Font << /F1 3 0 R >> >> "
                f"/Contents {4 + 2 * index} 0 R >>"
            ).encode("ascii")
        )

    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for obj_index, obj in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{obj_index} 0 obj\n".encode("ascii") + obj + b"\nendobj\n"

    xref_offset = len(out)
    out += f"xref\n0 {len(objects) + 1}\n".encode("ascii")
    out += b"0000000000 65535 f \n"
    for offset in offsets[1:]:
        out += f"{offset:010d} 00000 n \n".encode("ascii")
    out += (
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
        f"startxref\n{xref_offset}\n%%EOF\n"
    ).encode("ascii")
    return bytes(out)


def build_pdf(project) -> tuple[bytes, str]:
    """Render the project brief as a real PDF.

    WeasyPrint is used when its native dependencies are available. Otherwise
    a dependency-free PDF writer produces a valid (plain) PDF, so the export
    never silently becomes a .txt file.
    """
    if project.get("documentEdited") and project.get("briefDocument"):
        body = project["briefDocument"]
    else:
        body = build_default_document(project)

    html = (
        "<html><head><meta charset='utf-8'><title>"
        + str(project.get("projectName") or "Project Brief")
        + "</title><style>"
        "@page{size:A4;margin:18mm}"
        "body{font-family:Helvetica,Arial,sans-serif;line-height:1.45;color:#111}"
        "h1{border-bottom:2px solid #2563eb;padding-bottom:.3em;font-size:22px}"
        "h2{color:#1e3a8a;margin-top:1.2em;font-size:16px}"
        "table{border-collapse:collapse;width:100%;margin:.5em 0}"
        "th,td{border:1px solid #d1d5db;padding:4px 6px;text-align:left;font-size:10px}"
        "th{background:#eff6ff}"
        "blockquote{border-left:3px solid #93c5fd;margin:0;padding-left:1em;color:#374151}"
        "a{color:#1d4ed8}"
        "</style></head><body>" + body + "</body></html>"
    )
    try:
        from weasyprint import HTML

        return HTML(string=html).write_pdf(), "application/pdf"
    except Exception:
        text = html_to_text(body) or build_markdown(project)
        return build_simple_pdf(text), "application/pdf"


def build_xlsx(project) -> bytes:
    """Render the full brief as a multi-sheet XLSX workbook."""
    import io
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    header_font = Font(bold=True, color="FFFFFF")
    header_fill = PatternFill("solid", fgColor="2563EB")

    def add_sheet(title, headers, rows, widths=None):
        ws = wb.create_sheet(title)
        ws.append(headers)
        for cell in ws[1]:
            cell.font = header_font
            cell.fill = header_fill
        for row in rows:
            ws.append(row)
        ws.freeze_panes = "A2"
        for index, width in enumerate(widths or [], start=1):
            ws.column_dimensions[get_column_letter(index)].width = width
        for row in ws.iter_rows(min_row=2):
            for cell in row:
                cell.alignment = Alignment(vertical="top", wrap_text=True)
        return ws

    summary = wb.active
    summary.title = "Summary"
    summary.append(["Field", "Value"])
    for cell in summary[1]:
        cell.font = header_font
        cell.fill = header_fill
    summary_rows = [
        ("Project", project.get("projectName", "")),
        ("Project ID", project.get("id", "")),
        ("Requirements", _requirements_summary(project)),
        ("Selected tier", project.get("selectedTier") or ""),
        ("Client budget", project.get("clientBudget") or ""),
        ("Currency", project.get("currency") or "USD"),
        ("Original request", project.get("originalRequest", "")),
    ]
    complexity = project.get("complexity") or {}
    if complexity:
        summary_rows += [
            ("Complexity", _as_dict(complexity, "level", "")),
            ("Estimated hours", _as_dict(complexity, "estimatedHours", "")),
            ("Complexity score", _as_dict(complexity, "score", "")),
            ("Scope drivers", ", ".join(str(d) for d in (_as_dict(complexity, "drivers", []) or []))),
        ]
    consultation = project.get("consultation") or {}
    if consultation:
        summary_rows.append(
            (
                "Consultation",
                f"{_as_dict(consultation, 'preferredDate', '')} "
                f"{_as_dict(consultation, 'preferredTime', '')} "
                f"({_as_dict(consultation, 'timezone', 'UTC')})",
            )
        )
    for row in summary_rows:
        summary.append(row)
    summary.column_dimensions["A"].width = 22
    summary.column_dimensions["B"].width = 90
    for row in summary.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = Alignment(vertical="top", wrap_text=True)

    add_sheet(
        "Requirements",
        ["ID", "Type", "Content", "Classification", "Confidence", "Source phrase"],
        [
            [
                _as_dict(req, "id"),
                _as_dict(req, "type"),
                _as_dict(req, "content"),
                _as_dict(req, "classification"),
                _as_dict(req, "confidence"),
                _as_dict(req, "sourcePhrase", ""),
            ]
            for req in project.get("requirements") or []
        ],
        [22, 14, 70, 14, 12, 40],
    )

    add_sheet(
        "Ambiguous Terms",
        ["Term", "Why unclear", "Definition", "Interpretations", "Importance"],
        [
            [
                _as_dict(term, "term"),
                _as_dict(term, "whyUnclear"),
                _as_dict(term, "definition", ""),
                " | ".join(_as_dict(term, "interpretations", []) or []),
                _as_dict(term, "importance"),
            ]
            for term in project.get("vagueTerms") or []
        ],
        [20, 50, 50, 50, 12],
    )

    add_sheet(
        "Questions",
        ["ID", "Question", "Type", "Answer", "Status"],
        [
            [
                _as_dict(q, "id"),
                _as_dict(q, "question"),
                _as_dict(q, "type"),
                _client_answer(project, q),
                "answered" if _client_answer(project, q) else "pending",
            ]
            for q in project.get("questions") or []
        ],
        [22, 60, 16, 60, 12],
    )

    add_sheet(
        "Checklist",
        ["ID", "Description", "Status", "Requirement ID"],
        [
            [
                _as_dict(item, "id"),
                _as_dict(item, "description"),
                _as_dict(item, "status"),
                _as_dict(item, "requirementId", ""),
            ]
            for item in project.get("checklist") or []
        ],
        [22, 70, 14, 22],
    )

    add_sheet(
        "Service Tiers",
        [
            "Tier", "Description", "Price min", "Price max", "Currency",
            "Timeline min", "Timeline max", "Hours", "Recommended",
            "Included", "Excluded",
        ],
        [
            [
                _tier_label(tier, project),
                _as_dict(tier, "description", ""),
                float(_as_dict(_as_dict(tier, "estimatedPrice", {}) or {}, "min", 0) or 0),
                float(_as_dict(_as_dict(tier, "estimatedPrice", {}) or {}, "max", 0) or 0),
                _as_dict(_as_dict(tier, "estimatedPrice", {}) or {}, "currency", "USD"),
                _as_dict(_as_dict(tier, "estimatedTimeline", {}) or {}, "min", ""),
                _as_dict(_as_dict(tier, "estimatedTimeline", {}) or {}, "max", ""),
                _as_dict(tier, "estimatedHours", ""),
                "yes" if _as_dict(tier, "isRecommended") else "no",
                " | ".join(_as_dict(tier, "includedFeatures", []) or []),
                " | ".join(_as_dict(tier, "excludedFeatures", []) or []),
            ]
            for tier in project.get("serviceTiers") or []
        ],
        [18, 50, 14, 14, 10, 14, 14, 10, 14, 60, 40],
    )

    add_sheet(
        "References",
        ["Title", "URL", "Description", "Source"],
        [
            [
                _as_dict(ref, "title"),
                _as_dict(ref, "url"),
                _as_dict(ref, "description", ""),
                _as_dict(ref, "source", ""),
            ]
            for ref in project.get("references") or []
        ],
        [30, 50, 70, 12],
    )

    add_sheet(
        "Glossary",
        ["Term", "Definition", "Category"],
        [
            [
                _as_dict(entry, "term"),
                _as_dict(entry, "definition"),
                _as_dict(entry, "category", "term"),
            ]
            for entry in project.get("glossary") or []
        ],
        [24, 80, 14],
    )

    buffer = io.BytesIO()
    wb.save(buffer)
    return buffer.getvalue()


SUPPORTED_FORMATS = {"docx", "pdf", "md", "csv", "xlsx"}


@api_router.get("/projects/{project_id}/export/{format}")
async def export_project(project_id: str, format: str):
    """Export a project brief in docx, pdf, md, csv, or xlsx format."""
    fmt = format.lower()
    if fmt not in SUPPORTED_FORMATS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported format '{format}'. Use one of: {', '.join(sorted(SUPPORTED_FORMATS))}",
        )

    project = await get_project_data(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    # Make sure derived data is present even for projects created before these
    # features existed (or straight from the JSON store).
    project["serviceTiers"] = project.get("serviceTiers") or generate_service_tiers(
        project["requirements"],
        project.get("clientBudget"),
        vague_terms=project.get("vagueTerms"),
        questions=project.get("questions"),
        currency=project.get("currency") or "USD",
    )
    project["references"] = project.get("references") or curated_references(project)
    project["glossary"] = project.get("glossary") or build_glossary(
        [project.get("originalRequest") or "", *[
            str(get_field(q, "question", "") or "") for q in project.get("questions") or []
        ]],
        project.get("vagueTerms"),
    )

    slug = _slug(project["projectName"])

    if fmt == "docx":
        try:
            data = build_docx(project)
            media_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            filename = f"{slug}_brief.docx"
        except ImportError:
            data = build_markdown(project).encode("utf-8")
            media_type = "text/plain"
            filename = f"{slug}_brief.txt"
    elif fmt == "pdf":
        data, media_type = build_pdf(project)
        filename = f"{slug}_brief.pdf"
    elif fmt == "md":
        data = build_markdown(project).encode("utf-8")
        media_type = "text/markdown"
        filename = f"{slug}_brief.md"
    elif fmt == "xlsx":
        try:
            data = build_xlsx(project)
            media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            filename = f"{slug}_brief.xlsx"
        except ImportError:
            data = build_csv(project).encode("utf-8")
            media_type = "text/csv"
            filename = f"{slug}_brief.csv"
    else:  # csv
        data = build_csv(project).encode("utf-8")
        media_type = "text/csv"
        filename = f"{slug}_brief.csv"

    return Response(
        content=data,
        media_type=media_type,
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


# Note: The application-level exception handler is registered in app.main,
# since APIRouter does not expose an exception_handler attribute.


