import * as React from "react";
import { cn } from "@/lib/utils";

export interface ProgressViewState {
  currentStep: number;
  totalSteps: number;
  label?: string;
  accent?: boolean;
}

export function ProgressView({ state }: { state: ProgressViewState }) {
  const percentage = Math.min(100, (state.currentStep / state.totalSteps) * 100);

  return (
    <div className="w-full">
      {state.label && (
        <div className="flex justify-between items-center mb-2">
          <span className="text-sm text-gray-600">{state.label}</span>
          <span className="text-sm font-medium text-gray-900">
            Step {state.currentStep} of {state.totalSteps}
          </span>
        </div>
      )}
      <div className="progress">
        <div
          className={cn("progress-bar", state.accent && "progress-bar-accent")}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}