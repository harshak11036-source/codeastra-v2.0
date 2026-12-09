"""Plain-language glossary for Click-to-Explain.

Definitions are available for the vague terms the analyser flags and for the
technical terms that commonly appear in clarifying questions. The glossary is
returned with every project so the UI can make terms clickable without an
extra request.
"""

from __future__ import annotations

import re
from typing import Any, Dict, Iterable, List, Optional

MAX_GLOSSARY_TERMS = 30

VAGUE_TERM_DEFINITIONS: Dict[str, str] = {
    "fast": "Loads or responds quickly. Ask for a concrete target such as 'page loads in under 2 seconds'.",
    "quick": "A short turnaround, but it does not say how short. Confirm a specific date or number of days.",
    "modern": "A current visual style. It could mean minimal, bold editorial, a SaaS grid, or something else — align on references.",
    "simple": "Few steps and low mental effort. Confirm how many clicks/screens the main task should take.",
    "user-friendly": "Easy for the target audience to use. Usually means clear navigation, plain language, and accessibility checks.",
    "robust": "Reliable under errors and load. Ask about uptime, error handling, monitoring, and recovery expectations.",
    "scalable": "Handles growth without a rewrite. Confirm expected users, traffic, data volume, and peak load.",
    "snappy": "Feels instant. Ask for a response-time target instead of an adjective.",
    "intuitive": "Users can work it out without training. Confirm with usability testing or a short onboarding flow.",
    "seamless": "No awkward hand-offs between systems or steps. Define which systems must share data and how.",
    "clean": "A restrained visual style with clear spacing and typography. Agree on a visual reference.",
    "responsive": "Works across phone, tablet, and desktop. Confirm which devices and browsers are in scope.",
    "real-time": "Updates appear immediately or near-immediately. Confirm whether seconds, minutes, or live sockets are required.",
    "mobile-friendly": "Usable on a phone. It may mean responsive web, a PWA, or a native app — pick one.",
    "asap": "As soon as possible. It is not a date. Convert it to a delivery date and milestone plan.",
    "urgent": "Higher priority than normal work. Confirm the cost/scope trade-off and the actual deadline.",
    "latest": "The newest version of something, which changes over time. Pin exact versions or browser targets.",
    "advanced": "More capable than a basic build, but the specific features need to be listed.",
    "powerful": "Feature-rich. Ask which workflows and admin capabilities are actually required.",
    "fast-loading": "Pages appear quickly. Set a measurable performance budget (for example LCP under 2.5s).",
    "smooth": "Animations and scrolling feel fluid. Confirm target devices and whether 60fps is required.",
    "huge": "A large amount, but unspecified. Ask for a number or range.",
    "many": "An unspecified quantity. Replace it with a concrete count.",
    "several": "More than two but unspecified. Replace it with a concrete count.",
    "some": "An unspecified subset. List exactly which items are included.",
    "few": "A small number, but unspecified. Replace it with a concrete count.",
    "easy": "Low effort or low complexity. Define the user and the task before estimating.",
    "basic": "The minimum version. List what is in and explicitly out of scope.",
    "standard": "A default expectation. Ask which standard (design, security, accessibility) applies.",
    "top-notch": "Very high quality. Define acceptance criteria and who signs off.",
    "premium": "High-end quality or service. Agree on the visual, support, and performance level.",
    "state-of-the-art": "The newest approach. Confirm the exact technology and why it is needed.",
    "cutting-edge": "Experimental or very recent. Confirm the risk tolerance and fallback plan.",
    "industry-leading": "Better than competitors. Name the competitors and the metric to beat.",
}

TECH_DEFINITIONS: Dict[str, str] = {
    "api": "Application Programming Interface — a contract that lets two systems exchange data.",
    "sso": "Single Sign-On — one login gives access to multiple apps, often via Google or Microsoft.",
    "crm": "Customer Relationship Management — software for tracking leads, customers, and sales.",
    "erp": "Enterprise Resource Planning — software that connects finance, inventory, and operations.",
    "cms": "Content Management System — lets non-developers create and edit site content.",
    "sla": "Service Level Agreement — a written promise about uptime, response time, or support.",
    "kpi": "Key Performance Indicator — the number used to judge whether the project is succeeding.",
    "ux": "User Experience — how easy and pleasant the product feels to use.",
    "ui": "User Interface — the screens, controls, and visual elements people interact with.",
    "pwa": "Progressive Web App — a website that can install on a phone and work offline.",
    "wcag": "Web Content Accessibility Guidelines — the standard for making sites usable by people with disabilities.",
    "seo": "Search Engine Optimisation — making pages easier for search engines to find and rank.",
    "ci/cd": "Continuous Integration / Continuous Delivery — automated testing and deployment pipelines.",
    "webhook": "An automatic HTTP message one system sends to another when an event happens.",
    "oauth": "An open authorisation standard that lets users grant access without sharing passwords.",
    "2fa": "Two-Factor Authentication — a second proof of identity beyond a password.",
    "mfa": "Multi-Factor Authentication — two or more independent proofs of identity.",
    "rbac": "Role-Based Access Control — permissions are assigned to roles such as Admin or Editor.",
    "cdn": "Content Delivery Network — servers distributed globally to serve assets faster.",
    "lms": "Learning Management System — software for delivering courses and tracking learners.",
    "pos": "Point of Sale — the checkout system used in a physical shop or restaurant.",
    "cta": "Call to Action — the button or link that asks the user to take the next step.",
    "mvp": "Minimum Viable Product — the smallest release that proves the core value.",
    "qa": "Quality Assurance — planned testing that checks the build against requirements.",
    "sdk": "Software Development Kit — a set of tools and libraries for building on a platform.",
    "saas": "Software as a Service — a product delivered over the web on a subscription.",
    "b2b": "Business to Business — the customer is another company, not an individual consumer.",
    "b2c": "Business to Consumer — the customer is an individual member of the public.",
    "jwt": "JSON Web Token — a compact, signed token commonly used to prove a user's identity.",
    "graphql": "A query language for APIs that lets clients request exactly the fields they need.",
    "rest": "REST — a common style of web API built around resources and HTTP methods.",
    "postgres": "PostgreSQL — a widely used open-source relational database.",
    "supabase": "A hosted Postgres platform with auth, storage, and real-time APIs.",
    "vercel": "A hosting platform optimised for frontend frameworks and serverless functions.",
    "docker": "A way to package an app and its dependencies into a portable container.",
    "staging": "A pre-production environment used to test changes before real users see them.",
    "production": "The live environment that real users and customers access.",
    "onboarding": "The first-run experience that helps a new user understand and start using a product.",
    "dashboard": "A screen that summarises the most important data and actions at a glance.",
    "frontend": "The part of the app users see and interact with in the browser or app.",
    "backend": "The server-side systems that store data and enforce business rules.",
    "checkout": "The flow where a customer confirms an order and pays.",
    "subscription": "A recurring payment model, usually monthly or annually.",
    "multi-tenant": "One application serves multiple separate customer organisations from the same codebase.",
    "single-tenant": "Each customer gets a separate application instance and data store.",
    "audit log": "A record of who changed what and when, used for security and compliance.",
    "rate limit": "A cap on how many requests a client can make in a period of time.",
    "latency": "The delay between an action and the response — a measurable definition of 'fast'.",
    "uptime": "The percentage of time a service is available, often written as 99.9%.",
}

# Terms that are worth explaining in questions even without a vague-term match.
_EXTRA_TERMS = {
    "acceptance criteria",
    "accessibility",
    "admin panel",
    "analytics",
    "authentication",
    "authorisation",
    "backup",
    "browser support",
    "compliance",
    "conversion",
    "data migration",
    "deployment",
    "encryption",
    "hosting",
    "integration",
    "maintenance",
    "milestone",
    "notification",
    "payment gateway",
    "performance budget",
    "role",
    "scope creep",
    "sign-off",
    "stakeholder",
    "testing",
    "user role",
    "wireframe",
}


def _clean_term(term: str) -> str:
    return re.sub(r"\s+", " ", (term or "").strip())


def definition_for(term: str) -> Optional[str]:
    """Return a plain-language definition for a vague or technical term."""
    key = _clean_term(term).lower()
    if key in VAGUE_TERM_DEFINITIONS:
        return VAGUE_TERM_DEFINITIONS[key]
    if key in TECH_DEFINITIONS:
        return TECH_DEFINITIONS[key]
    if key in _EXTRA_TERMS:
        return f"{term} — confirm the exact scope, owner, and acceptance criteria for this project."
    return None


def _term_pattern(term: str) -> re.Pattern:
    escaped = re.escape(term).replace(r"\ ", r"[\s-]+")
    return re.compile(rf"(?<![A-Za-z0-9]){escaped}(?![A-Za-z0-9])", re.IGNORECASE)


def build_glossary(
    texts: Iterable[str],
    vague_terms: Optional[List[Any]] = None,
    limit: int = MAX_GLOSSARY_TERMS,
) -> List[Dict[str, str]]:
    """Build a de-duplicated glossary from vague terms and visible text."""
    entries: List[Dict[str, str]] = []
    seen: set[str] = set()

    def add(term: str, definition: str, category: str) -> None:
        key = term.strip().lower()
        if not key or key in seen or len(entries) >= limit:
            return
        seen.add(key)
        entries.append(
            {"term": term.strip(), "definition": definition, "category": category}
        )

    for item in vague_terms or []:
        term = _clean_term(
            item.get("term") if isinstance(item, dict) else getattr(item, "term", "")
        )
        if not term:
            continue
        why = (
            item.get("whyUnclear")
            if isinstance(item, dict)
            else getattr(item, "whyUnclear", None)
        )
        definition = definition_for(term) or (
            why or f"'{term}' is subjective — agree on a concrete, measurable meaning."
        )
        add(term, definition, "vague")

    combined = "\n".join(str(text or "") for text in texts)
    if not combined.strip():
        return entries

    all_terms: Dict[str, str] = {**TECH_DEFINITIONS}
    for term in _EXTRA_TERMS:
        all_terms.setdefault(term, f"{term} — confirm the exact scope, owner, and acceptance criteria.")

    for term, definition in all_terms.items():
        if len(entries) >= limit:
            break
        if _term_pattern(term).search(combined):
            add(term, definition, "technical")

    return entries
