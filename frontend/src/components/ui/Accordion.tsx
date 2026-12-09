import * as React from "react";
import { cn } from "@/lib/utils";

export interface AccordionProps {
  value: string;
  onValueChange: (value: string) => void;
  items: Array<{
    id: string;
    title: string;
    content: React.ReactNode;
  }>;
}

export function Accordion({ value, onValueChange, items }: AccordionProps) {
  return (
    <div className="accordion">
      {items.map((item) => (
        <AccordionItem
          key={item.id}
          id={item.id}
          title={item.title}
          content={item.content}
          isOpen={value === item.id}
          onToggle={() => onValueChange(value === item.id ? "" : item.id)}
        />
      ))}
    </div>
  );
}

interface AccordionItemProps {
  id: string;
  title: string;
  content: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
}

function AccordionItem({ id, title, content, isOpen, onToggle }: AccordionItemProps) {
  return (
    <div className="accordion-item">
      <button
        type="button"
        className="accordion-trigger"
        onClick={onToggle}
        aria-expanded={isOpen}
      >
        <span>{title}</span>
        <svg
          className={cn(
            "w-4 h-4 transition-transform flex-shrink-0 ml-4",
            isOpen && "rotate-180"
          )}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {isOpen && (
        <div className="accordion-content">
          {content}
        </div>
      )}
    </div>
  );
}