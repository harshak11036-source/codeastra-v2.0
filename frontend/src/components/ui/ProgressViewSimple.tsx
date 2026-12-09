import * as React from "react";
import { cn } from "@/lib/utils";

export interface ProgressViewSimpleProps {
  currentStep: number;
  totalSteps: number;
  label?: string;
  className?: string;
}

export function ProgressViewSimple({
  currentStep,
  totalSteps,
  label,
  className,
}: ProgressViewSimpleProps) {
  const steps = Array.from({ length: totalSteps }, (_, i) => i + 1);

  return (
    <div className={cn("progress-steps", className)}>
      {label && (
        <div className="w-full mb-6">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm text-gray-600">{label}</span>
            <span className="text-sm font-medium text-gray-900">
              Step {currentStep} of {totalSteps}
            </span>
          </div>
          <div className="progress">
            <div className="progress-bar" style={{ width: `${(currentStep / totalSteps) * 100}%` }} />
          </div>
        </div>
      )}
      <div className="flex items-center justify-between">
        {steps.map((step) => (
          <div
            key={step}
            className={cn(
              "progress-step",
              step < currentStep && "completed",
              step === currentStep && "active",
            )}
          >
            <div className="progress-step-circle">
              {step < currentStep ? (
                <svg width="12" height="12" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/>
                </svg>
              ) : (
                step
              )}
            </div>
            <span className="progress-step-label">Step {step}</span>
          </div>
        ))}
      </div>
    </div>
  );
}