import * as React from "react";
import { cn } from "@/lib/utils";
import { Badge } from "./Badge";

export interface RequirementTagProps {
  type: "feature" | "constraint" | "deadline" | "responsibility" | "budget" | "deliverable";
  children: React.ReactNode;
}

const typeLabels: Record<RequirementTagProps["type"], string> = {
  feature: "Feature",
  constraint: "Constraint",
  deadline: "Deadline",
  responsibility: "Responsibility",
  budget: "Budget",
  deliverable: "Deliverable",
};

const typeVariants: Record<RequirementTagProps["type"], "default" | "primary" | "accent" | "success" | "warning" | "error"> = {
  feature: "accent",
  constraint: "primary",
  deadline: "warning",
  responsibility: "success",
  budget: "default",
  deliverable: "error",
};

export function RequirementTag({ type, children }: RequirementTagProps) {
  return (
    <Badge variant={typeVariants[type]} className="text-xs">
      {typeLabels[type]}: {children}
    </Badge>
  );
}