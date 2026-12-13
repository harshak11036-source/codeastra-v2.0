import json
import logging
import re
from typing import Any, List, Dict, Optional, Tuple
from uuid import UUID

from app.services.ai_service import ai_service
from app.schemas.extraction import (
    ExtractedItemCreate,
    ExtractedItemResponse,
    VagueTermDetection,
    ExtractionResponse,
)

logger = logging.getLogger(__name__)


# Vague terms from Wikipedia "Signs of AI writing" + domain-specific additions
VAGUE_TERMS = [
    # Time-related
    "asap", "as soon as possible", "quickly", "fast", "soon", "urgent", "immediately",
    "shortly", "in no time", "right away", "promptly", "expedited",
    # Quality-related
    "modern", "simple", "clean", "user-friendly", "intuitive", "professional",
    "scalable", "robust", "secure", "reliable", "performant", "efficient",
    "seamless", "smooth", "polished", "sophisticated", "elegant", "minimal",
    "best-in-class", "world-class", "enterprise-grade", "production-ready",
    "cutting-edge", "state-of-the-art", "next-generation", "innovative",
    # Scope-related
    "comprehensive", "complete", "full-featured", "all-in-one", "end-to-end",
    "everything", "whatever needed", "and more", "etc", "etc.",
    # Budget-related
    "affordable", "reasonable", "budget-friendly", "cost-effective", "cheap",
    "inexpensive", "low cost", "good value",
    # Technical
    "api", "integration", "automation", "ai-powered", "ml-powered", "cloud-based",
    "mobile-friendly", "responsive", "cross-platform", "real-time",
]


class ExtractionService:
    """Service for extracting structured requirements from raw text."""

    EXTRACTION_PROMPT = """You are an expert requirements analyst. Extract explicit requirements from a client project request.

CRITICAL RULES:
1. ONLY extract what is EXPLICITLY STATED in the text. Do not infer, assume, or hallucinate.
2. For each extracted item, you MUST provide the EXACT source phrase from the original text that supports it.
3. Classify each item as: "confirmed" (explicitly stated with clear details), "unclear" (mentioned but ambiguous/vague), or "missing" (important category not mentioned at all).
4. Categories: deliverable, feature, constraint, date, responsibility.

OUTPUT FORMAT: Return ONLY valid JSON matching this schema:
{{
  "items": [
    {{
      "category": "deliverable|feature|constraint|date|responsibility",
      "label": "confirmed|unclear|missing",
      "content": "description of the requirement",
      "source_quote": "EXACT phrase from original text (required for confirmed/unclear)",
      "source_type": "original",
      "position": 0
    }}
  ]
}}

EXAMPLES:

Input: "Build a modern website quickly. Need 5 pages with contact form. Budget $5000. Launch by Dec 15."

Output:
{{
  "items": [
    {{"category": "deliverable", "label": "confirmed", "content": "Website (5 pages)", "source_quote": "5 pages", "source_type": "original", "position": 45}},
    {{"category": "feature", "label": "confirmed", "content": "Contact form", "source_quote": "contact form", "source_type": "original", "position": 55}},
    {{"category": "constraint", "label": "confirmed", "content": "Budget $5000", "source_quote": "Budget $5000", "source_type": "original", "position": 75}},
    {{"category": "date", "label": "confirmed", "content": "Launch by Dec 15", "source_quote": "Launch by Dec 15", "source_type": "original", "position": 95}},
    {{"category": "deliverable", "label": "unclear", "content": "Modern design", "source_quote": "modern", "source_type": "original", "position": 12}},
    {{"category": "date", "label": "unclear", "content": "Quick timeline", "source_quote": "quickly", "source_type": "original", "position": 22}},
    {{"category": "responsibility", "label": "missing", "content": "Content provider not specified", "source_quote": null, "source_type": "original", "position": 0}},
    {{"category": "feature", "label": "missing", "content": "No specific features listed beyond contact form", "source_quote": null, "source_type": "original", "position": 0}}
  ]
}}

Input: "We need an e-commerce site like Shopify but simpler. Modern design, fast checkout, secure payments. Launch before holiday season. Budget $8k."

Output:
{{
  "items": [
    {{"category": "deliverable", "label": "confirmed", "content": "E-commerce website", "source_quote": "e-commerce site", "source_type": "original", "position": 13}},
    {{"category": "feature", "label": "unclear", "content": "Like Shopify (which features?)", "source_quote": "like Shopify", "source_type": "original", "position": 23}},
    {{"category": "feature", "label": "unclear", "content": "Simpler than Shopify (what gets cut?)", "source_quote": "simpler", "source_type": "original", "position": 39}},
    {{"category": "feature", "label": "unclear", "content": "Fast checkout", "source_quote": "fast checkout", "source_type": "original", "position": 65}},
    {{"category": "feature", "label": "unclear", "content": "Secure payments", "source_quote": "secure payments", "source_type": "original", "position": 80}},
    {{"category": "constraint", "label": "confirmed", "content": "Budget $8000", "source_quote": "Budget $8k", "source_type": "original", "position": 125}},
    {{"category": "date", "label": "unclear", "content": "Before holiday season", "source_quote": "before holiday season", "source_type": "original", "position": 105}},
    {{"category": "deliverable", "label": "unclear", "content": "Modern design", "source_quote": "Modern design", "source_type": "original", "position": 50}},
    {{"category": "responsibility", "label": "missing", "content": "Content/product data provider not specified", "source_quote": null, "source_type": "original", "position": 0}},
    {{"category": "feature", "label": "missing", "content": "No page count specified", "source_quote": null, "source_type": "original", "position": 0}}
  ]
}}

Now analyze this request:
{text}"""

    VAGUE_DETECTION_PROMPT = """You are an expert at identifying vague/ambiguous language in project requirements.

Given the original request text and the extracted items, identify vague terms and explain why they are ambiguous IN CONTEXT.

For each vague term found, provide:
1. The exact term/phrase
2. Its location (character index) in the original text
3. Surrounding context (50 chars before/after)
4. Why it's unclear FOR THIS SPECIFIC PROJECT
5. 2-3 plausible interpretations
6. Specific follow-up questions to clarify
7. Importance: low/medium/high (how much it affects scope/cost/timeline)

VAGUE TERMS TO WATCH FOR (but not limited to):
{term_list}

OUTPUT FORMAT: Return ONLY valid JSON:
{
  "vague_terms": [
    {
      "term": "modern",
      "location": 12,
      "context": "Build a modern website quickly",
      "why_unclear": "'Modern' has no standard definition in web design. Could mean Material Design, flat design, dark mode, animations, specific framework, etc.",
      "interpretations": [
        "Material Design / Google design system",
        "Clean, minimal aesthetic with lots of whitespace",
        "Dark mode support with modern CSS features"
      ],
      "suggested_questions": [
        "Do you have a design system or style guide in mind (e.g., Material Design, Tailwind, custom)?",
        "Should the design include dark mode support?",
        "Are there specific websites whose design you like?"
      ],
      "importance": "high"
    }
  ]
}

Original request:
{text}

Extracted items summary:
{items_summary}

Now detect vague terms:"""

    def __init__(self):
        self.vague_terms_pattern = re.compile(
            r"\b(" + "|".join(re.escape(t) for t in VAGUE_TERMS) + r")\b",
            re.IGNORECASE
        )

    async def extract_requirements(
        self,
        text: str,
        project_id: Optional[UUID] = None,
        user_keys: Optional[Dict[str, str]] = None,
        user_models: Optional[Dict[str, str]] = None,
    ) -> ExtractionResponse:
        """Extract structured requirements from raw text."""
        # Run AI extraction. If providers are unavailable or return no usable
        # items (for example, a very short or nonsensical brief), build a
        # deterministic baseline so the review/question flow still works.
        items_data: List[dict] = []
        ai_failed = False
        try:
            response_text, provider = await ai_service.generate_with_fallback(
                prompt=self.EXTRACTION_PROMPT.format(text=text),
                temperature=0.1,
                response_format={"type": "json_object"},
                user_keys=user_keys,
                user_models=user_models,
            )
            data = self._load_json(response_text)
            if isinstance(data, dict) and isinstance(data.get("items"), list):
                items_data = [item for item in data["items"] if isinstance(item, dict)]
        except Exception as exc:
            ai_failed = True
            logger.warning("AI extraction unavailable, using local fallback: %s", exc)

        if not items_data:
            items_data = self._fallback_items(text)

        # Validate and create items
        items = []
        valid_categories = {"deliverable", "feature", "constraint", "date", "responsibility"}
        valid_labels = {"confirmed", "unclear", "missing"}

        for i, item_data in enumerate(items_data):
            content = str(item_data.get("content") or "").strip()
            if not content:
                continue

            category = str(item_data.get("category") or "feature").strip().lower()
            if category not in valid_categories:
                category = "feature"

            label = str(item_data.get("label") or "missing").strip().lower()
            if label not in valid_labels:
                label = "missing"

            source_quote = item_data.get("source_quote")
            if source_quote is not None:
                source_quote = str(source_quote).strip() or None

            if label in ("confirmed", "unclear") and source_quote:
                # Verify quote exists in original text
                if source_quote not in text:
                    # Try to find similar quote
                    found = self._find_quote_in_text(source_quote, text)
                    if found:
                        source_quote = found
                    else:
                        # Downgrade to missing if quote not found
                        label = "missing"
                        source_quote = None
            elif label == "confirmed" and not source_quote:
                # Confirmed items must be traceable to the original request.
                label = "unclear"

            try:
                position = int(item_data.get("position", 0) or 0)
            except (TypeError, ValueError):
                position = 0

            try:
                item = ExtractedItemCreate(
                    project_id=project_id or UUID(int=0),
                    category=category,
                    label=label,
                    content=content,
                    source_quote=source_quote,
                    source_type=item_data.get("source_type", "original"),
                    position=position,
                )
            except Exception:
                logger.debug("Skipping malformed extracted item: %s", item_data)
                continue
            items.append(item)

        # Detect vague terms. If the extraction call already proved that no AI
        # provider is usable, skip a second doomed request and use regex.
        vague_terms = await self.detect_vague_terms(
            text, items, user_keys=user_keys, user_models=user_models, allow_ai=not ai_failed
        )

        # Convert to response objects
        from datetime import datetime, timezone
        now = datetime.now(timezone.utc)
        item_responses = [
            ExtractedItemResponse(
                id=UUID(int=0),  # Will be set by DB
                created_at=now,
                **item.model_dump()
            )
            for item in items
        ]

        return ExtractionResponse(
            project_id=project_id or UUID(int=0),
            items=item_responses,
            vague_terms=vague_terms,
            original_text=text,
        )

    def _load_json(self, text: str) -> Any:
        """Parse a provider response, tolerating markdown fences/prose."""
        cleaned = (text or "").strip()
        try:
            return json.loads(cleaned)
        except json.JSONDecodeError:
            pass

        if "```" in cleaned:
            for chunk in cleaned.split("```"):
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
        raise json.JSONDecodeError("No valid JSON found", cleaned, 0)

    def _fallback_items(self, text: str) -> List[dict]:
        """Build deterministic extraction items when AI is unavailable.

        Explicit phrases become confirmed/unclear items. Anything not covered
        is added as a ``missing`` item, which is exactly what the clarification
        question generator is designed to consume.
        """
        items: List[dict] = []
        seen_content = set()

        def add(category: str, label: str, content: str, quote: Optional[str], position: int = 0):
            key = content.strip().lower()
            if not key or key in seen_content:
                return
            seen_content.add(key)
            items.append({
                "category": category,
                "label": label,
                "content": content.strip(),
                "source_quote": quote.strip() if quote else None,
                "source_type": "original",
                "position": position,
            })

        # Budget / cost
        budget_match = re.search(
            r"(?:budget|cost|price|spend|pricing)[^.\n]{0,80}", text, re.IGNORECASE
        )
        if budget_match:
            quote = budget_match.group(0)
            add("constraint", "confirmed", quote, quote, budget_match.start())

        # Deadline / launch date
        date_match = re.search(
            r"\b(?:by|before|launch(?:ed|ing)?|deadline|due|go[- ]live)[^.\n]{0,80}",
            text,
            re.IGNORECASE,
        )
        if date_match:
            quote = date_match.group(0)
            add("date", "unclear", quote, quote, date_match.start())

        # Primary deliverable
        deliverable_match = re.search(
            r"\b(?:e-?commerce(?:\s+website|\s+site)?|online store|website|web app(?:lication)?|"
            r"mobile app(?:lication)?|landing page|dashboard|logo|api)\b",
            text,
            re.IGNORECASE,
        )
        if deliverable_match:
            quote = deliverable_match.group(0)
            add("deliverable", "confirmed", quote, quote, deliverable_match.start())

        # Common features
        feature_patterns = [
            (r"\b(?:user\s+)?(?:login|sign[- ]?in|authentication)\b", "User login/authentication"),
            (r"\bshopping cart\b", "Shopping cart"),
            (r"\bcheckout\b", "Checkout"),
            (r"\bpayments?\b", "Payment processing"),
            (r"\b(?:product\s+)?catalog\b", "Product catalog"),
            (r"\bsearch\b", "Search"),
            (r"\bbookings?\b", "Booking"),
            (r"\bchat(?:bot)?\b", "Chat/chatbot"),
            (r"\bnotifications?\b", "Notifications"),
            (r"\badmin(?: panel)?\b", "Admin panel"),
            (r"\bblog\b", "Blog"),
            (r"\bapi\b", "API integration"),
        ]
        for pattern, content in feature_patterns:
            match = re.search(pattern, text, re.IGNORECASE)
            if match:
                quote = match.group(0)
                add("feature", "confirmed", content, quote, match.start())

        # Responsibilities
        responsibility_match = re.search(
            r"\b(?:we|client|i)\s+(?:will\s+)?provide\b[^.\n]{0,80}",
            text,
            re.IGNORECASE,
        )
        if responsibility_match:
            quote = responsibility_match.group(0)
            add("responsibility", "confirmed", quote, quote, responsibility_match.start())

        # Add missing items for every category not covered above.
        covered = {
            item["category"]
            for item in items
            if item["label"] != "missing" and item["source_quote"]
        }
        missing_defaults = {
            "deliverable": "No clear deliverable specified",
            "feature": "No specific features specified",
            "constraint": "Budget and technical constraints not specified",
            "date": "Target deadline not specified",
            "responsibility": "Content and asset ownership not specified",
        }
        for category, content in missing_defaults.items():
            if category not in covered:
                add(category, "missing", content, None)

        return items[:12]

    async def detect_vague_terms(
        self,
        text: str,
        items: List[ExtractedItemCreate],
        user_keys: Optional[Dict[str, str]] = None,
        user_models: Optional[Dict[str, str]] = None,
        allow_ai: bool = True,
    ) -> List[VagueTermDetection]:
        """Detect vague terms using regex + AI analysis."""
        # First pass: regex detection
        regex_matches = []
        for match in self.vague_terms_pattern.finditer(text):
            regex_matches.append({
                "term": match.group(),
                "location": match.start(),
                "context": text[max(0, match.start()-50):match.end()+50]
            })

        if not regex_matches:
            return []

        if not allow_ai:
            return self._basic_vague_detection(regex_matches, text)

        # Second pass: AI analysis for context-specific explanations
        items_summary = "\n".join([
            f"- {item.category}: {item.content} ({item.label})"
            for item in items
        ])

        try:
            response_text, _ = await ai_service.generate_with_fallback(
                prompt=self.VAGUE_DETECTION_PROMPT.format(
                    text=text,
                    items_summary=items_summary,
                    term_list=", ".join(VAGUE_TERMS)
                ),
                temperature=0.1,
                response_format={"type": "json_object"},
                user_keys=user_keys,
                user_models=user_models,
            )
            data = self._load_json(response_text)
            if isinstance(data, list):
                data = {"vague_terms": data}
            vague_terms = [
                VagueTermDetection(**vt)
                for vt in (data.get("vague_terms", []) if isinstance(data, dict) else [])
                if isinstance(vt, dict)
            ]
            return vague_terms
        except Exception:
            # Fallback: basic regex-based detection
            return self._basic_vague_detection(regex_matches, text)

    def _basic_vague_detection(
        self,
        matches: List[dict],
        text: str
    ) -> List[VagueTermDetection]:
        """Fallback basic vague term detection."""
        results = []
        for match in matches:
            term = match["term"].lower()
            results.append(VagueTermDetection(
                term=match["term"],
                location=match["location"],
                context=match["context"],
                why_unclear=f"'{term}' is a vague term that needs clarification for accurate scoping.",
                interpretations=[
                    f"Interpretation 1 for '{term}'",
                    f"Interpretation 2 for '{term}'",
                ],
                suggested_questions=[
                    f"What specifically do you mean by '{term}'?",
                    f"Can you provide examples of what '{term}' means to you?",
                ],
                importance="medium"
            ))
        return results

    def _find_quote_in_text(self, quote: str, text: str) -> Optional[str]:
        """Try to find a quote in text with some flexibility."""
        # Exact match
        if quote in text:
            return quote
        # Case insensitive
        quote_lower = quote.lower()
        text_lower = text.lower()
        if quote_lower in text_lower:
            idx = text_lower.index(quote_lower)
            return text[idx:idx+len(quote)]
        # Partial match (first 20 chars)
        if len(quote) > 20:
            partial = quote[:20]
            if partial.lower() in text_lower:
                idx = text_lower.index(partial.lower())
                return text[idx:idx+len(quote)]
        return None


extraction_service = ExtractionService()