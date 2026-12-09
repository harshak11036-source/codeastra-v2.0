import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
  label?: string;
  icon?: React.ReactNode;
  iconPosition?: "left" | "right";
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, error, label, icon, iconPosition = "left", id, ...props }, ref) => {
    const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');
    const hasIcon = !!icon;

    return (
      <div className="field-group">
        {label && (
          <label htmlFor={inputId} className="label">
            {label}
          </label>
        )}
        <div className={cn("relative", hasIcon && "input-with-icon")}>
          {hasIcon && iconPosition === "left" && (
            <span className="input-icon" aria-hidden="true">
              {icon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            className={cn(
              "input",
              error && "input-error",
              hasIcon && iconPosition === "left" && "pl-10",
              hasIcon && iconPosition === "right" && "pr-10",
              className,
            )}
            {...props}
          />
          {hasIcon && iconPosition === "right" && (
            <span className="input-icon input-icon-right" aria-hidden="true">
              {icon}
            </span>
          )}
        </div>
      </div>
    );
  },
);
Input.displayName = "Input";