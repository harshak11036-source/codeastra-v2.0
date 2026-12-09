import * as React from "react";
import { cn } from "@/lib/utils";

export interface ProgressCircleProps {
  value: number;
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export const ProgressCircle = React.forwardRef<
  SVGSVGElement,
  ProgressCircleProps
>(({ value, size = 100, strokeWidth = 8, className }, ref) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (value / 100) * circumference;

  return (
    <svg
      ref={ref}
      width={size}
      height={size}
      className={cn("overflow-visible", className)}
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="#e5e7eb"
        strokeWidth={strokeWidth}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="#059669"
        strokeWidth={strokeWidth}
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        style={{ transition: "stroke-dashoffset 0.5s ease-out" }}
      />
      <text x={size / 2} y={size / 2} dominantBaseline="middle" textAnchor="middle" className="fill-gray-900 text-2xl font-bold">
        {Math.round(value)}%
      </text>
    </svg>
  );
});
ProgressCircle.displayName = "ProgressCircle";