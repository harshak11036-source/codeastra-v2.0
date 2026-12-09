import * as React from "react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { type GlossaryTerm, type VagueTerm } from "@/types";
import { cn } from "@/lib/utils";

interface ExplainingEntry extends GlossaryTerm {
  vague?: boolean;
  whyUnclear?: string;
  interpretations?: string[];
}

export interface ExplainTextProps {
  text: string;
  glossary?: GlossaryTerm[];
  vagueTerms?: VagueTerm[];
  className?: string;
  /** Highlight vague terms with an amber marker (used on the original request). */
  emphasizeVague?: boolean;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Renders text with clickable, underlined terms.
 *
 * Vague terms are highlighted; technical glossary terms get a dotted underline.
 * Clicking a term opens a plain-language definition so a client can understand
 * jargon without leaving the page.
 */
export function ExplainText({
  text,
  glossary,
  vagueTerms,
  className,
  emphasizeVague = false,
}: ExplainTextProps) {
  const [active, setActive] = useState<ExplainingEntry | null>(null);

  const entries = useMemo(() => {
    const map = new Map<string, ExplainingEntry>();
    (glossary || []).forEach((entry) => {
      const key = entry.term.trim().toLowerCase();
      if (key.length < 2 || map.has(key)) return;
      map.set(key, { ...entry, vague: entry.category === "vague" });
    });
    (vagueTerms || []).forEach((term) => {
      const key = term.term.trim().toLowerCase();
      if (key.length < 2) return;
      map.set(key, {
        term: term.term,
        definition: term.definition || term.whyUnclear,
        category: "vague",
        vague: true,
        whyUnclear: term.whyUnclear,
        interpretations: term.interpretations,
      });
    });
    return Array.from(map.values()).sort((a, b) => b.term.length - a.term.length);
  }, [glossary, vagueTerms]);

  const pattern = useMemo(() => {
    const terms = entries.map((entry) => entry.term).filter(Boolean);
    if (terms.length === 0) return null;
    const alternatives = terms.map(escapeRegExp).join("|");
    try {
      return new RegExp(`(?<![A-Za-z0-9])(${alternatives})(?![A-Za-z0-9])`, "gi");
    } catch {
      return new RegExp(`(${alternatives})`, "gi");
    }
  }, [entries]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActive(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  if (!text) return null;

  if (!pattern) {
    return <span className={className}>{text}</span>;
  }

  const byTerm = new Map(entries.map((entry) => [entry.term.toLowerCase(), entry]));
  const parts = text.split(pattern);

  return (
    <span className={className}>
      {parts.map((part, index) => {
        const entry = byTerm.get(part.toLowerCase());
        if (!entry) {
          return <React.Fragment key={index}>{part}</React.Fragment>;
        }
        return (
          <button
            key={index}
            type="button"
            onClick={() => setActive(entry)}
            className={cn(
              "term-explain",
              entry.vague && emphasizeVague ? "term-explain-vague" : "term-explain-tech",
            )}
            title={`Click to explain: ${entry.term}`}
            aria-haspopup="dialog"
          >
            {part}
          </button>
        );
      })}

      {active &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"
            onClick={() => setActive(null)}
            role="presentation"
          >
            <div
              className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-2xl"
              role="dialog"
              aria-modal="true"
              aria-label={`Definition of ${active.term}`}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
                    {active.vague ? "Ambiguous term" : "Click-to-explain"}
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    {active.term}
                  </p>
                </div>
                <button
                  type="button"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  onClick={() => setActive(null)}
                  aria-label="Close definition"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-slate-700">
                {active.definition}
              </p>

              {active.whyUnclear && active.whyUnclear !== active.definition && (
                <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                  <strong>Why it matters:</strong> {active.whyUnclear}
                </div>
              )}

              {active.interpretations && active.interpretations.length > 0 && (
                <div className="mt-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Possible meanings
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                    {active.interpretations.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              <button
                type="button"
                className="btn btn-outline btn-sm mt-5 w-full"
                onClick={() => setActive(null)}
              >
                Got it
              </button>
            </div>
          </div>,
          document.body,
        )}
    </span>
  );
}
