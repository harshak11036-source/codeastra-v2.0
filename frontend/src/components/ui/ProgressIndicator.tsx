import * as React from "react";
import { cn } from "@/lib/utils";

export interface ProgressIndicatorProps {
  steps: Array<{ id: string; label: string; status: "complete" | "current" | "pending" }>;
  className?: string;
}

export function ProgressIndicator({ steps, className }: ProgressIndicatorProps) {
  return (
    <nav className={cn("progress-steps", className)}>
      <div className="flex items-center justify-between w-full">
        {steps.map((step, index) => {
          const isComplete = step.status === "complete";
          const isCurrent = step.status === "current";
          const isLast = index === steps.length - 1;

          return (
            <div key={step.id} className={cn("progress-step", isComplete && "completed", isCurrent && "active")}>
              <div className="progress-step-circle">
                {isComplete ? (
                  <svg width="12" height="12" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/>
                  </svg>
                ) : (
                  index + 1
                )}
              </div>
              <span className="progress-step-label">{step.label}</span>
              {!isLast && <div className="progress-step-line" />}
            </div>
          );
        })}
      </div>
    </nav>
  );
}