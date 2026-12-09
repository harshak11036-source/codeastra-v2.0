import * as React from "react";
import { cn } from "@/lib/utils";

export interface StatusChipProps {
  status: "confirmed" | "unclear" | "missing" | "pending";
  children: React.ReactNode;
  className?: string;
}

export function StatusChip({ status, children, className }: StatusChipProps) {
  return (
    <span
      className={cn(
        "status-chip",
        `status-${status}`,
        className,
      )}
    >
      {children}
    </span>
  );
}