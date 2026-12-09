"""
API routes for BriefReady
"""

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.responses import JSONResponse
from typing import Optional, Dict, Any, List
from datetime import datetime
import re
import uuid

from app.models.project import (
    AnalyseRequest, AnalysisResult, ProjectBrief, ProjectSummary, ClientAnswerSubmission,
    BulkAnswerSubmission, ServiceTierSelection, AnalysisUpdate,
    UpdatedRequirement, UpdatedChecklistItem,
    Requirement, VagueTerm, ChecklistItem, ClientQuestion, ServiceTier,
    BudgetRange, TimelineRange, generate_id, generate_question_id,
    generate_requirement_id, generate_checklist_id,
    RequirementType, Classification, Importance, QuestionType, ServiceTierName
)
from app.services.llm_service import llm_enhance_analysis
from app.services.repository import (
    get_project_data,
    list_project_summaries,
    save_project,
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
            "importance": Importance(importance)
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


def generate_service_tiers(requirements: list, budget: Optional[float]) -> list:
    """Generate service tier recommendations"""
    tiers = []
    
    # Count requirement types
    feature_count = len([r for r in requirements if get_field(r, "type") == "feature"])
    has_integration = any("integrate" in (get_field(r, "content", "") or "").lower() for r in requirements)
    has_budget = any(get_field(r, "type") == "budget" for r in requirements)
    
    # Starter Tier
    starter_tier = ServiceTier(
        name=ServiceTierName.STARTER,
        description="Essential features for small projects",
        includedFeatures=[
            "Core features (up to 5)",
            "Basic design & responsiveness",
            "Standard security implementation",
            "Basic user authentication",
            "Email support"
        ],
        excludedFeatures=[
            "Advanced integrations",
            "Custom workflows",
            "Enterprise security",
            "Custom domain"
        ],
        estimatedPrice=BudgetRange(min=15000, max=30000, currency="USD"),
        estimatedTimeline=TimelineRange(min="4 weeks", max="8 weeks"),
        isRecommended=budget is None or (has_budget and budget >= 15000 and budget <= 30000)
    )
    tiers.append(starter_tier)
    
    # Professional Tier
    professional_tier = ServiceTier(
        name=ServiceTierName.PROFESSIONAL,
        description="Full-featured solution with integrations",
        includedFeatures=[
            "All Starter features",
            "Advanced integrations (CRM, ERP, APIs)",
            "Custom workflows",
            "Role-based access control",
            "Export & reporting",
            "Priority support"
        ],
        excludedFeatures=[
            "Custom AI/ML features",
            "On-premise deployment",
            "Dedicated infrastructure"
        ],
        estimatedPrice=BudgetRange(min=45000, max=85000, currency="USD"),
        estimatedTimeline=TimelineRange(min="8 weeks", max="16 weeks"),
        isRecommended=budget is not None and budget >= 45000
    )
    tiers.append(professional_tier)
    
    # Enterprise Tier
    enterprise_tier = ServiceTier(
        name=ServiceTierName.ENTERPRISE,
        description="Enterprise-grade with maximum customization",
        includedFeatures=[
            "All Professional features",
            "Multi-region deployment",
            "Custom AI/ML models",
            "White-label solution",
            "Dedicated account manager",
            "SLA guarantees",
            "On-premise option"
        ],
        excludedFeatures=[],
        estimatedPrice=BudgetRange(min=100000, max=250000, currency="USD"),
        estimatedTimeline=TimelineRange(min="16 weeks", max="32 weeks"),
        isRecommended=budget is not None and budget >= 100000
    )
    tiers.append(enterprise_tier)
    
    return tiers


@api_router.post("/analyse", response_model=AnalysisResult)
async def analyse_request(request: AnalyseRequest):
    """
    Analyze a client request and extract structured requirements.
    """
    project_id = generate_id()
    created_at = datetime.utcnow().isoformat()
    
    # Try the LLM-enhanced analysis first; fall back to rules on any failure
    llm = await llm_enhance_analysis(
        request.request_text, request.project_name, request.client_budget
    )
    
    if llm:
        raw_requirements = llm["requirements"]
        vague_terms = llm["vague_terms"]
        questions = llm["questions"]
    else:
        # Extract requirements
        raw_requirements = extract_requirements(request.request_text)
        
        # Detect vague terms
        vague_terms = detect_vague_terms(request.request_text)
        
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
    
    # Generate service tiers
    tiers = generate_service_tiers(requirements, request.client_budget)
    
    # Create project
    project = {
        "id": project_id,
        "projectName": request.project_name or "Untitled Project",
        "originalRequest": request.request_text,
        "clientBudget": request.client_budget,
        "currency": request.currency,
        "clientCpk": request.client_cpk,
        "requirements": requirements,
        "vagueTerms": vague_terms,
        "checklist": checklist,
        "questions": questions,
        "serviceTiers": tiers,
        "version": 1,
        "createdAt": created_at,
        "updatedAt": created_at
    }
    
    await save_project(project)

    return AnalysisResult(
        id=project_id,
        projectName=project["projectName"],
        originalRequest=project["originalRequest"],
        requirements=requirements,
        vagueTerms=vague_terms,
        checklist=checklist,
        questions=questions,
        estimatedPrice=BudgetRange(min=15000, max=85000, currency="USD") if request.client_budget is None else None,
        estimatedTimeline=TimelineRange(min="4 weeks", max="16 weeks")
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

    # Calculate budget alignment
    budget_alignment = None
    if project.get("clientBudget"):
        recommended_tier = "starter"
        suggestions = ["Your budget aligns with the Starter tier"]
        
        if project["clientBudget"] >= 45000:
            recommended_tier = "professional"
            suggestions = ["Professional tier is recommended for your budget"]
        if project["clientBudget"] >= 100000:
            recommended_tier = "enterprise"
            suggestions = ["Enterprise tier matches your budget"]
        
        budget_alignment = {
            "recommendedTier": recommended_tier,
            "suggestions": suggestions
        }
    
    return ProjectBrief(
        id=project["id"],
        projectName=project["projectName"],
        originalRequest=project["originalRequest"],
        requirements=project["requirements"],
        vagueTerms=project["vagueTerms"],
        checklist=project["checklist"],
        questions=project["questions"],
        serviceTiers=generate_service_tiers(project["requirements"], project.get("clientBudget")),
        budgetAlignment=budget_alignment,
        createdAt=project["createdAt"],
        updatedAt=project["updatedAt"],
        version=project["version"],
        clientAnswers=project.get("clientAnswers"),
        selectedTier=project.get("selectedTier"),
        clientBudget=project.get("clientBudget"),
        currency=project.get("currency"),
        clientCpk=project.get("clientCpk"),
    )


# Client Questionnaire Endpoints
def _save_answer(project: dict, question_id: str, answer: str) -> None:
    """Store one client answer and confirm its linked requirement (if any)."""
    if "clientAnswers" not in project:
        project["clientAnswers"] = {}

    project["clientAnswers"][question_id] = answer

    # An answered question confirms the requirement it was generated for.
    for q in project["questions"]:
        q_id = q.get("id") if isinstance(q, dict) else q.id
        q_req = q.get("requirementId") if isinstance(q, dict) else q.requirementId
        if q_id == question_id and q_req:
            for r in project["requirements"]:
                if r.id == q_req:
                    r.classification = Classification.CONFIRMED
                    r.confidence = 0.95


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


def build_markdown(project) -> str:
    """Render the project brief as Markdown."""
    lines = [f"# {project['projectName']}", ""]
    lines += ["## Original Request", project["originalRequest"], ""]

    lines += ["## Requirements", ""]
    for req in project["requirements"]:
        lines.append(
            f"- **{(_as_dict(req, 'content') or '')}** "
            f"({_as_dict(req, 'classification', 'n/a')}, "
            f"{int(_as_dict(req, 'confidence', 0) * 100)}% confidence)"
        )

    vague = project.get("vagueTerms") or []
    if vague:
        lines += ["", "## Vague Terms", ""]
        for term in vague:
            lines.append(f"### \"{_as_dict(term, 'term')}\"")
            lines.append(f"_{_as_dict(term, 'whyUnclear')}_")
            for interp in (_as_dict(term, 'interpretations') or []):
                lines.append(f"- {interp}")
            lines.append("")

    lines += ["## Checklist", ""]
    for item in project.get("checklist", []):
        lines.append(f"- [ ] {(_as_dict(item, 'description') or '')} "
                     f"({(_as_dict(item, 'status') or 'pending').upper()})")

    questions = project.get("questions") or []
    if questions:
        lines += ["", "## Client Questions", ""]
        for q in questions:
            lines.append(f"- {(_as_dict(q, 'question') or '')}")

    return "\n".join(lines) + "\n"


def build_csv(project) -> str:
    """Render requirements as CSV."""
    import csv
    import io
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["id", "type", "content", "classification", "confidence", "source_phrase"])
    for req in project["requirements"]:
        writer.writerow([
            _as_dict(req, "id"),
            _as_dict(req, "type"),
            _as_dict(req, "content"),
            _as_dict(req, "classification"),
            _as_dict(req, "confidence"),
            _as_dict(req, "sourcePhrase", ""),
        ])
    return buffer.getvalue()


def build_docx(project) -> bytes:
    """Render the project brief as a DOCX file (bytes)."""
    import io
    from docx import Document

    doc = Document()
    doc.add_heading(project["projectName"], 0)

    doc.add_heading("Original Request", level=1)
    doc.add_paragraph(project["originalRequest"])

    doc.add_heading("Requirements", level=1)
    for req in project["requirements"]:
        p = doc.add_paragraph()
        req_content = _as_dict(req, "content", "")
        req_class = _as_dict(req, "classification", "n/a")
        req_conf = _as_dict(req, "confidence", 0)
        p.add_run(f"- {req_content} ").bold = True
        p.add_run(f"[{req_class.upper()} - {req_conf*100:.0f}% confidence]")

    vague = project.get("vagueTerms") or []
    if vague:
        doc.add_heading("Vague Terms", level=1)
        for term in vague:
            doc.add_heading(f"'{_as_dict(term, 'term')}'", level=2)
            doc.add_paragraph(f"Why unclear: {_as_dict(term, 'whyUnclear')}")
            doc.add_paragraph("Interpretations:")
            for interp in (_as_dict(term, "interpretations") or []):
                doc.add_paragraph(f"  • {interp}")

    doc.add_heading("Checklist", level=1)
    for item in project.get("checklist", []):
        p = doc.add_paragraph()
        p.style = "List Bullet"
        p.add_run(f"{_as_dict(item, 'description')} [{_as_dict(item, 'status').upper()}]")

    buffer = io.BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def build_pdf(project) -> tuple[bytes, str]:
    """Render the project brief as PDF via WeasyPrint, falling back to plain text."""
    html = (
        "<html><head><meta charset='utf-8'>"
        "<style>body{font-family:Helvetica,Arial,sans-serif;margin:2em;line-height:1.4}"
        "h1{border-bottom:2px solid #ccc;padding-bottom:.3em}h2{color:#333}</style>"
        "</head><body>"
        + build_markdown(project).replace("# ", "<h1>", 1).replace("\n## ", "\n<h2>").replace("\n### ", "\n<h3>")
        + "</body></html>"
    )
    try:
        from weasyprint import HTML
        pdf_bytes = HTML(string=html).write_pdf()
        return pdf_bytes, "application/pdf"
    except Exception:
        # Graceful fallback: deliver the markdown content as text
        return (
            build_markdown(project).encode("utf-8"),
            "text/plain",
        )


SUPPORTED_FORMATS = {"docx", "pdf", "md", "csv"}


@api_router.get("/projects/{project_id}/export/{format}")
async def export_project(project_id: str, format: str):
    """Export a project brief in docx, pdf, md, or csv format."""
    fmt = format.lower()
    if fmt not in SUPPORTED_FORMATS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported format '{format}'. Use one of: {', '.join(sorted(SUPPORTED_FORMATS))}",
        )

    project = await get_project_data(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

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
        filename = f"{slug}_brief.pdf" if media_type == "application/pdf" else f"{slug}_brief.txt"
    elif fmt == "md":
        data = build_markdown(project).encode("utf-8")
        media_type = "text/markdown"
        filename = f"{slug}_brief.md"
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


