import * as React from "react";
import { cn } from "@/lib/utils";

export interface SourceHighlightProps {
  text: string;
  sourcePhrase?: string;
  start?: number;
  end?: number;
}

export function SourceHighlight({ text, sourcePhrase, start, end }: SourceHighlightProps) {
  if (start === undefined || end === undefined) {
    return <span className="text-black">{text}</span>;
  }

  const before = text.slice(0, start);
  const highlighted = text.slice(start, end);
  const after = text.slice(end);

  return (
    <span>
      {before && <span className="text-gray-600">{before}</span>}
      <mark className="bg-yellow-100 px-1.5 font-medium text-black border border-yellow-300">
        {highlighted}
      </mark>
      {after && <span className="text-gray-600">{after}</span>}
    </span>
  );
}