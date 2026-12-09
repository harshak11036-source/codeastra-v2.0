import * as React from "react";
import { cn } from "@/lib/utils";
import { Input } from "./Input";
import { Select } from "./Select";
import { TextArea } from "./TextArea";

export interface QuestionTypeProps {
  type: "multiple-choice" | "text" | "yes-no" | "date" | "number" | "multi-select";
  options?: string[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  explainMode?: boolean;
  onExplainToggle?: () => void;
  id?: string;
}

export function QuestionType({
  type,
  options,
  value,
  onChange,
  disabled = false,
  explainMode = false,
  onExplainToggle,
  id,
}: QuestionTypeProps) {
  const handleMultiSelectChange = (opt: string) => {
    const currentValues = value.split(",").filter(Boolean);
    const newValues = currentValues.includes(opt)
      ? currentValues.filter((v) => v !== opt)
      : [...currentValues, opt];
    onChange(newValues.join(","));
  };

  const renderInput = () => {
    switch (type) {
      case "multiple-choice":
        return options ? (
          <Select
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
          >
            <option value="">Select an option</option>
            {options.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </Select>
        ) : (
          <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} />
        );

      case "yes-no":
        return (
          <div className="flex gap-3" role="radiogroup">
            {["Yes", "No"].map((opt) => (
              <label
                key={opt}
                className={cn(
                  "flex-1 flex items-center justify-center gap-2 px-4 py-3 border cursor-pointer transition-colors",
                  value === opt
                    ? "border-black bg-black text-white"
                    : "border-gray-300 text-gray-700 hover:border-gray-400 hover:bg-gray-50",
                )}
              >
                <input
                  type="radio"
                  name={id}
                  value={opt}
                  className="radio"
                  checked={value === opt}
                  onChange={() => onChange(opt)}
                  disabled={disabled}
                />
                <span className="font-medium">{opt}</span>
              </label>
            ))}
          </div>
        );

      case "date":
        return (
          <Input
            id={id}
            type="date"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
          />
        );

      case "number":
        return (
          <Input
            id={id}
            type="number"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
          />
        );

      case "multi-select":
        return options ? (
          <div className="space-y-2 max-h-40 overflow-y-auto">
            {options.map((opt) => (
              <label key={opt} className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={value.split(",").includes(opt)}
                  onChange={(e) => handleMultiSelectChange(opt)}
                  disabled={disabled}
                />
                <span className="text-sm text-gray-700">{opt}</span>
              </label>
            ))}
          </div>
        ) : null;

      case "text":
      default:
        return (
          <TextArea
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            rows={4}
          />
        );
    }
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        {renderInput()}
        {onExplainToggle && (
          <button
            type="button"
            onClick={onExplainToggle}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 transition-colors"
            aria-label={explainMode ? "Hide explanation" : "Show explanation"}
          >
            {explainMode ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 15l-6-6-6 6" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10"/>
                <path d="M12 16v-4M12 8h.01" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            )}
          </button>
        )}
      </div>
    </div>
  );
}