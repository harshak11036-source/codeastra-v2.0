"""Reference website fetching.

Two modes:
- When a search API key is supplied (Tavily), perform a real web search for
  visual/functional references and return the top results.
- Otherwise return a curated, domain-aware gallery. The curated set is based
  on the same requirement keywords, so it still feels relevant without an
  external key.

Keys are always supplied per-request by the caller and are never logged.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, Iterable, List, Optional
from urllib.parse import urlparse

import httpx

logger = logging.getLogger(__name__)

MAX_REFERENCES = 8


def _v(obj: Any, key: str, default: Any = None) -> Any:
    if obj is None:
        return default
    return obj.get(key, default) if isinstance(obj, dict) else getattr(obj, key, default)


# Each reference is deliberately a real, stable destination — not a generated
# URL. `why` explains what the client/developer should look at.
_REFERENCE_LIBRARY: Dict[str, List[Dict[str, str]]] = {
    "general": [
        {
            "title": "Nielsen Norman Group",
            "url": "https://www.nngroup.com/",
            "description": "Evidence-based UX guidance and usability patterns — useful for agreeing on behaviour.",
        },
        {
            "title": "Awwwards",
            "url": "https://www.awwwards.com/",
            "description": "Award-winning web design for visual direction and layout inspiration.",
        },
        {
            "title": "Mobbin",
            "url": "https://mobbin.com/",
            "description": "A library of real mobile and web app screens for interaction patterns.",
        },
        {
            "title": "web.dev",
            "url": "https://web.dev/",
            "description": "Performance, accessibility, and modern web best practices from Google.",
        },
    ],
    "ecommerce": [
        {
            "title": "Baymard Institute",
            "url": "https://baymard.com/",
            "description": "Large-scale ecommerce UX research, especially checkout and product pages.",
        },
        {
            "title": "Shopify Polaris",
            "url": "https://polaris.shopify.com/",
            "description": "A production design system for commerce admin and storefront workflows.",
        },
        {
            "title": "Stripe Checkout",
            "url": "https://stripe.com/payments/checkout",
            "description": "A clear, high-converting payment and checkout flow to benchmark against.",
        },
        {
            "title": "Amazon",
            "url": "https://www.amazon.com/",
            "description": "A familiar commerce pattern for search, product detail, cart, and recommendations.",
        },
    ],
    "booking": [
        {
            "title": "Calendly",
            "url": "https://calendly.com/",
            "description": "A simple scheduling and availability flow that clients already understand.",
        },
        {
            "title": "OpenTable",
            "url": "https://www.opentable.com/",
            "description": "Reservation discovery, date/time selection, and confirmation patterns.",
        },
        {
            "title": "Booking.com",
            "url": "https://www.booking.com/",
            "description": "Search, filters, availability, and booking confirmation at scale.",
        },
        {
            "title": "Airbnb",
            "url": "https://www.airbnb.com/",
            "description": "Calendar, map, and trust-building patterns for marketplace bookings.",
        },
    ],
    "dashboard": [
        {
            "title": "Linear",
            "url": "https://linear.app/",
            "description": "A fast, keyboard-friendly SaaS workspace with excellent information density.",
        },
        {
            "title": "Notion",
            "url": "https://www.notion.so/",
            "description": "Flexible content and workspace patterns for collaborative products.",
        },
        {
            "title": "Vercel Dashboard",
            "url": "https://vercel.com/",
            "description": "A clean developer dashboard for projects, deployments, and settings.",
        },
        {
            "title": "Grafana",
            "url": "https://grafana.com/",
            "description": "Dashboard and monitoring patterns for data-heavy operational views.",
        },
        {
            "title": "Datadog",
            "url": "https://www.datadoghq.com/",
            "description": "Enterprise monitoring, alerting, and analytics interface patterns.",
        },
    ],
    "saas": [
        {
            "title": "Stripe Dashboard",
            "url": "https://dashboard.stripe.com/",
            "description": "Subscription, billing, and account-management patterns for SaaS products.",
        },
        {
            "title": "HubSpot",
            "url": "https://www.hubspot.com/",
            "description": "CRM and customer lifecycle patterns for B2B products.",
        },
        {
            "title": "Salesforce Lightning",
            "url": "https://www.lightningdesignsystem.com/",
            "description": "Enterprise design system with complex forms, tables, and permissions.",
        },
        {
            "title": "Figma",
            "url": "https://www.figma.com/",
            "description": "Collaboration, permissions, and real-time editing patterns.",
        },
    ],
    "mobile": [
        {
            "title": "Apple Human Interface Guidelines",
            "url": "https://developer.apple.com/design/human-interface-guidelines",
            "description": "Native iOS navigation, controls, and accessibility expectations.",
        },
        {
            "title": "Material Design 3",
            "url": "https://m3.material.io/",
            "description": "Google's cross-platform design system for Android and responsive apps.",
        },
        {
            "title": "Mobbin",
            "url": "https://mobbin.com/",
            "description": "Real mobile app screens for onboarding, navigation, and task flows.",
        },
        {
            "title": "PWA Builder",
            "url": "https://www.pwabuilder.com/",
            "description": "Guidance for installable, offline-capable web apps.",
        },
    ],
    "learning": [
        {
            "title": "Coursera",
            "url": "https://www.coursera.org/",
            "description": "Course discovery, progress tracking, and learner dashboards.",
        },
        {
            "title": "Duolingo",
            "url": "https://www.duolingo.com/",
            "description": "Engagement loops, streaks, and bite-sized lesson patterns.",
        },
        {
            "title": "Khan Academy",
            "url": "https://www.khanacademy.org/",
            "description": "Accessible learning content and progress for a broad audience.",
        },
    ],
    "marketing": [
        {
            "title": "Land-book",
            "url": "https://land-book.com/",
            "description": "A gallery of landing pages organised by style and industry.",
        },
        {
            "title": "Dribbble",
            "url": "https://dribbble.com/",
            "description": "Visual concepts and UI explorations for early style alignment.",
        },
        {
            "title": "Refactoring UI",
            "url": "https://www.refactoringui.com/",
            "description": "Practical rules for typography, spacing, colour, and hierarchy.",
        },
    ],
    "accessibility": [
        {
            "title": "WCAG 2.2 Quick Reference",
            "url": "https://www.w3.org/WAI/WCAG22/quickref/",
            "description": "The accessibility success criteria to turn 'accessible' into testable requirements.",
        },
        {
            "title": "GOV.UK Design System",
            "url": "https://design-system.service.gov.uk/",
            "description": "Accessible, content-first components with clear usage guidance.",
        },
    ],
}

_CATEGORY_PATTERNS = [
    ("ecommerce", r"e-?commerce|shop|store|cart|checkout|product|payment|retail|order"),
    ("booking", r"book|reservation|appointment|schedul|calendar|ticket|slot"),
    ("dashboard", r"dashboard|analytic|admin|panel|report|monitor|metric"),
    ("saas", r"saas|subscription|billing|portal|workspace|crm|erp|invoice"),
    ("mobile", r"mobile|ios|android|app store|offline|pwa|native"),
    ("learning", r"course|learning|lms|education|student|training|lesson"),
    ("marketing", r"marketing|landing|portfolio|website|brand|redesign"),
    ("accessibility", r"accessib|wcag|disab|screen reader"),
]


def _haystack(project: Dict[str, Any]) -> str:
    parts: List[str] = [
        str(project.get("projectName") or ""),
        str(project.get("originalRequest") or ""),
    ]
    for req in project.get("requirements") or []:
        parts.append(str(_v(req, "content", "") or ""))
        parts.append(str(_v(req, "type", "") or ""))
    for term in project.get("vagueTerms") or []:
        parts.append(str(_v(term, "term", "") or ""))
    return " ".join(parts).lower()


def curated_references(project: Dict[str, Any], limit: int = MAX_REFERENCES) -> List[Dict[str, str]]:
    text = _haystack(project)
    categories: List[str] = []
    for category, pattern in _CATEGORY_PATTERNS:
        if re.search(pattern, text, re.IGNORECASE):
            categories.append(category)

    if not categories:
        categories = ["marketing"]

    picks: List[Dict[str, str]] = []
    seen_urls: set[str] = set()

    def add(item: Dict[str, str]) -> None:
        url = item.get("url", "")
        if not url or url in seen_urls or len(picks) >= limit:
            return
        seen_urls.add(url)
        picks.append(
            {
                "id": f"ref_{len(picks) + 1}",
                "title": item["title"],
                "url": url,
                "description": item.get("description", ""),
                "source": "curated",
            }
        )

    # Lead with category-specific references, then broaden with general ones.
    for category in categories:
        for item in _REFERENCE_LIBRARY.get(category, [])[:3]:
            add(item)
    for item in _REFERENCE_LIBRARY["general"]:
        add(item)

    # Rotate a couple of extra category picks in if there is room.
    for category in categories:
        for item in _REFERENCE_LIBRARY.get(category, [])[3:]:
            add(item)

    return picks[:limit]


def _safe_url(url: str) -> Optional[str]:
    try:
        parsed = urlparse(url)
    except Exception:
        return None
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return None
    return url


def _reference_query(project: Dict[str, Any]) -> str:
    name = str(project.get("projectName") or "").strip()
    request = str(project.get("originalRequest") or "").strip()
    pieces = [name] if name else []
    pieces.append(request[:180])
    pieces.append("website UI UX reference examples")
    return " ".join(p for p in pieces if p).strip()


async def search_references(
    project: Dict[str, Any],
    api_key: str,
    limit: int = MAX_REFERENCES,
) -> List[Dict[str, str]]:
    """Fetch live reference results from Tavily."""
    query = _reference_query(project)
    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.post(
            "https://api.tavily.com/search",
            json={
                "api_key": api_key,
                "query": query,
                "search_depth": "basic",
                "max_results": min(limit, 10),
                "include_answer": False,
                "include_raw_content": False,
            },
        )
        response.raise_for_status()
        data = response.json()

    results: List[Dict[str, str]] = []
    seen: set[str] = set()
    for item in data.get("results") or []:
        url = _safe_url(str(item.get("url") or ""))
        if not url or url in seen:
            continue
        seen.add(url)
        description = re.sub(r"\s+", " ", str(item.get("content") or "")).strip()
        results.append(
            {
                "id": f"ref_{len(results) + 1}",
                "title": (str(item.get("title") or "") or urlparse(url).netloc).strip()[:160],
                "url": url,
                "description": description[:280],
                "source": "tavily",
            }
        )
        if len(results) >= limit:
            break

    if not results:
        raise ValueError("search returned no usable results")
    return results


async def fetch_references(
    project: Dict[str, Any],
    search_api_key: Optional[str] = None,
    limit: int = MAX_REFERENCES,
) -> List[Dict[str, str]]:
    """Return live references when a search key exists, else curated ones."""
    key = (search_api_key or "").strip()
    if key:
        try:
            return await search_references(project, key, limit=limit)
        except Exception as exc:  # bad key, network, quota — fall back safely
            logger.warning("Reference search failed (%s); using curated gallery", exc)
    return curated_references(project, limit=limit)
