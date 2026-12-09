import * as React from "react";
import { cn } from "@/lib/utils";

export interface StepFlowProps {
  /** 1-based index of the step the user is currently on. */
  currentStep: number;
  className?: string;
}

const STEPS = [
  { number: 1, title: "Analyze & Review", description: "Paste the request" },
  { number: 2, title: "Client Questions", description: "Clarify with the client" },
  { number: 3, title: "Final Brief", description: "Review & export" },
];

export function StepFlow({ currentStep, className }: StepFlowProps) {
  return (
    <div
      className={cn("mb-8", className)}
      role="group"
      aria-label="Project progress"
    >
      <div className="flex items-start">
        {STEPS.map((step, index) => {
          const isDone = step.number < currentStep;
          const isActive = step.number === currentStep;

          return (
            <React.Fragment key={step.number}>
              {index > 0 && (
                <div
                  className={cn(
                    "mx-1 mt-4 h-0.5 flex-1 rounded-full transition-colors sm:mx-2",
                    step.number <= currentStep ? "bg-brand-600" : "bg-slate-200",
                  )}
                  aria-hidden="true"
                />
              )}
              <div className="flex w-20 flex-shrink-0 flex-col items-center text-center sm:w-32">
                <div
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-semibold transition-colors",
                    isDone && "border-brand-600 bg-brand-600 text-white",
                    isActive && "border-brand-600 bg-white text-brand-700 ring-4 ring-brand-100",
                    !isDone && !isActive && "border-slate-200 bg-white text-slate-400",
                  )}
                  aria-current={isActive ? "step" : undefined}
                >
                  {isDone ? (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        fillRule="evenodd"
                        d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                        clipRule="evenodd"
                      />
                    </svg>
                  ) : (
                    step.number
                  )}
                </div>
                <p
                  className={cn(
                    "mt-2 text-xs font-medium sm:text-sm",
                    isActive || isDone ? "text-slate-900" : "text-slate-400",
                  )}
                >
                  {step.title}
                </p>
                <p className="mt-0.5 hidden text-[11px] text-slate-400 sm:block">
                  {step.description}
                </p>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
