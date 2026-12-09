"""Editable project document helpers.

The document is stored as sanitized HTML. We generate a useful default from
the structured brief, allow the user to edit it in the rich-text editor, and
convert it to plain text for DOCX/PDF/Markdown exports.
"""

from __future__ import annotations

import html as html_lib
import logging
import re
from html.parser import HTMLParser
from typing import Any, Dict, Iterable, List, Optional

logger = logging.getLogger(__name__)

try:  # bleach is the primary sanitizer
    import bleach  # type: ignore

    _BLEACH_AVAILABLE = True
except Exception:  # pragma: no cover - optional dependency
    bleach = None  # type: ignore
    _BLEACH_AVAILABLE = False


ALLOWED_TAGS = [
    "h1", "h2", "h3", "h4", "p", "br", "strong", "b", "em", "i", "u",
    "ul", "ol", "li", "blockquote", "a", "hr", "table", "thead", "tbody",
    "tr", "th", "td", "span", "div",
]
ALLOWED_ATTRIBUTES = {
    "a": ["href", "title", "target", "rel"],
    "span": ["class"],
    "div": ["class"],
    "td": ["colspan", "rowspan"],
    "th": ["colspan", "rowspan"],
}
ALLOWED_PROTOCOLS = ["http", "https", "mailto"]


def _v(obj: Any, key: str, default: Any = None) -> Any:
    if obj is None:
        return default
    return obj.get(key, default) if isinstance(obj, dict) else getattr(obj, key, default)


def _esc(value: Any) -> str:
    return html_lib.escape(str(value or ""))


def sanitize_document(html: str) -> str:
    """Strip unsafe markup while keeping the editor's formatting."""
    raw = str(html or "")
    if not raw.strip():
        return ""
    if _BLEACH_AVAILABLE:
        cleaned = bleach.clean(
            raw,
            tags=ALLOWED_TAGS,
            attributes=ALLOWED_ATTRIBUTES,
            protocols=ALLOWED_PROTOCOLS,
            strip=True,
        )
        # Force external links to open safely.
        cleaned = re.sub(
            r"<a\s+([^>]*?)>",
            lambda m: "<a " + _harden_anchor_attrs(m.group(1)) + ">",
            cleaned,
            flags=re.IGNORECASE,
        )
        return cleaned.strip()

    # Minimal fallback: remove script/style blocks and event handlers.
    cleaned = re.sub(r"(?is)<(script|style).*?>.*?</\1>", "", raw)
    cleaned = re.sub(r"(?i)\son\w+\s*=\s*(\"[^\"]*\"|'[^']*'|[^\s>]+)", "", cleaned)
    cleaned = re.sub(r"(?i)javascript:", "", cleaned)
    return cleaned.strip()


def _harden_anchor_attrs(attrs: str) -> str:
    attrs = re.sub(r"(?i)\s(on\w+|style)\s*=\s*(\"[^\"]*\"|'[^']*'|[^\s>]+)", "", attrs)
    if "target=" not in attrs.lower():
        attrs += ' target="_blank"'
    if "rel=" not in attrs.lower():
        attrs += ' rel="noopener noreferrer"'
    return attrs


class _TextExtractor(HTMLParser):
    """Turn simple HTML into readable plain text (for exports)."""

    BLOCK_TAGS = {
        "p", "div", "h1", "h2", "h3", "h4", "li", "tr", "blockquote", "br", "hr",
    }

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: List[str] = []
        self._list_depth = 0

    def handle_starttag(self, tag: str, attrs) -> None:
        tag = tag.lower()
        if tag in ("ul", "ol"):
            self._list_depth += 1
        if tag == "li":
            self._ensure_newline()
            self.parts.append("  " * max(0, self._list_depth - 1) + "- ")
        elif tag in self.BLOCK_TAGS:
            self._ensure_newline()
        elif tag in ("td", "th"):
            self.parts.append(" | ")

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if tag in ("ul", "ol"):
            self._list_depth = max(0, self._list_depth - 1)
        if tag in self.BLOCK_TAGS or tag in ("td", "th"):
            self._ensure_newline()

    def handle_data(self, data: str) -> None:
        text = re.sub(r"\s+", " ", data)
        if text.strip():
            self.parts.append(text)

    def _ensure_newline(self) -> None:
        if self.parts and not self.parts[-1].endswith("\n"):
            self.parts.append("\n")

    def get_text(self) -> str:
        text = "".join(self.parts)
        text = re.sub(r"[ \t]+\n", "\n", text)
        text = re.sub(r"\n{3,}", "\n\n", text)
        return text.strip()


def html_to_text(html: str) -> str:
    if not html:
        return ""
    parser = _TextExtractor()
    try:
        parser.feed(html)
        parser.close()
        return parser.get_text()
    except Exception:
        return re.sub(r"<[^>]+>", " ", html).strip()


def build_default_document(project: Dict[str, Any]) -> str:
    """Generate a formal first-draft project document as semantic HTML."""
    name = _esc(project.get("projectName") or "Untitled Project")
    request = _esc(project.get("originalRequest") or "")
    requirements = project.get("requirements") or []
    vague_terms = project.get("vagueTerms") or []
    checklist = project.get("checklist") or []
    questions = project.get("questions") or []
    answers = project.get("clientAnswers") or {}
    tiers = project.get("serviceTiers") or []
    references = project.get("references") or []
    glossary = project.get("glossary") or []
    selected_tier = project.get("selectedTier")
    consultation = project.get("consultation") or {}

    confirmed = sum(1 for r in requirements if str(_v(r, "classification", "")) == "confirmed")
    unclear = sum(1 for r in requirements if str(_v(r, "classification", "")) == "unclear")
    missing = sum(1 for r in requirements if str(_v(r, "classification", "")) == "missing")

    parts: List[str] = [
        f"<h1>{name} — Project Brief</h1>",
        "<p><em>Drafted with BriefReady. Everything below is editable before sign-off.</em></p>",
        "<h2>1. Executive summary</h2>",
        (
            f"<p>This brief captures <strong>{len(requirements)} requirements</strong> "
            f"({confirmed} confirmed, {unclear} needing clarification, {missing} missing), "
            f"<strong>{len(vague_terms)} ambiguous terms</strong>, and "
            f"<strong>{len(questions)} clarifying questions</strong> for the client. "
            "Unresolved items are deliberately left marked rather than guessed.</p>"
        ),
        "<h2>2. Original request</h2>",
        f"<blockquote><p>{request}</p></blockquote>",
        "<h2>3. Requirements</h2>",
    ]

    if requirements:
        parts.append("<table><thead><tr><th>Type</th><th>Requirement</th><th>Status</th><th>Confidence</th></tr></thead><tbody>")
        for req in requirements:
            parts.append(
                "<tr>"
                f"<td>{_esc(_v(req, 'type', 'feature'))}</td>"
                f"<td>{_esc(_v(req, 'content', ''))}</td>"
                f"<td>{_esc(_v(req, 'classification', 'unclear'))}</td>"
                f"<td>{int(float(_v(req, 'confidence', 0) or 0) * 100)}%</td>"
                "</tr>"
            )
        parts.append("</tbody></table>")
    else:
        parts.append("<p>No requirements extracted yet.</p>")

    if vague_terms:
        parts.append("<h2>4. Ambiguous terms</h2>")
        for term in vague_terms:
            definition = _v(term, "definition") or _v(term, "whyUnclear", "")
            parts.append(
                f"<p><strong>{_esc(_v(term, 'term', ''))}</strong> — {_esc(definition)}</p>"
            )

    parts.append("<h2>5. Clarifications</h2>")
    if questions:
        for question in questions:
            qid = _v(question, "id", "")
            answer = answers.get(qid) if isinstance(answers, dict) else None
            parts.append(f"<p><strong>Q:</strong> {_esc(_v(question, 'question', ''))}</p>")
            parts.append(
                f"<p><strong>A:</strong> {_esc(answer) if answer else '<em>Still to be confirmed</em>'}</p>"
            )
    else:
        parts.append("<p>No clarifying questions were generated.</p>")

    if checklist:
        parts.append("<h2>6. Delivery checklist</h2><ul>")
        for item in checklist:
            parts.append(
                f"<li>{_esc(_v(item, 'description', ''))} "
                f"[{_esc(_v(item, 'status', 'pending'))}]</li>"
            )
        parts.append("</ul>")

    if references:
        parts.append("<h2>7. Reference websites</h2><ul>")
        for ref in references:
            parts.append(
                f"<li><a href=\"{_esc(_v(ref, 'url', ''))}\">{_esc(_v(ref, 'title', ''))}</a>"
                f" — {_esc(_v(ref, 'description', ''))}</li>"
            )
        parts.append("</ul>")

    if tiers:
        parts.append("<h2>8. Delivery tiers</h2>")
        parts.append("<table><thead><tr><th>Tier</th><th>Price</th><th>Timeline</th></tr></thead><tbody>")
        for tier in tiers:
            price = _v(tier, "estimatedPrice", {}) or {}
            timeline = _v(tier, "estimatedTimeline", {}) or {}
            label = _esc(_v(tier, "name", ""))
            if selected_tier and str(selected_tier).lower() == str(_v(tier, "name", "")).lower():
                label += " (selected)"
            parts.append(
                "<tr>"
                f"<td>{label}</td>"
                f"<td>${int(float(_v(price, 'min', 0) or 0)):,} – ${int(float(_v(price, 'max', 0) or 0)):,}</td>"
                f"<td>{_esc(_v(timeline, 'min', ''))} – {_esc(_v(timeline, 'max', ''))}</td>"
                "</tr>"
            )
        parts.append("</tbody></table>")

    if consultation:
        parts.append("<h2>9. Kickoff consultation</h2>")
        parts.append(
            f"<p>{_esc(_v(consultation, 'preferredDate', ''))} at "
            f"{_esc(_v(consultation, 'preferredTime', ''))} "
            f"({_esc(_v(consultation, 'timezone', 'UTC'))}) via "
            f"{_esc(_v(consultation, 'platform', 'google-meet'))}.</p>"
        )

    if glossary:
        parts.append("<h2>10. Glossary</h2><ul>")
        for entry in glossary[:12]:
            parts.append(
                f"<li><strong>{_esc(_v(entry, 'term', ''))}</strong>: "
                f"{_esc(_v(entry, 'definition', ''))}</li>"
            )
        parts.append("</ul>")

    parts.append("<hr>")
    parts.append(
        "<p><em>Prepared with BriefReady. Update this document as the scope is confirmed; "
        "the exported PDF/DOCX/XLSX will include the latest saved version.</em></p>"
    )
    return sanitize_document("\n".join(parts))
