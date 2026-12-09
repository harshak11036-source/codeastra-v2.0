import * as React from "react";
import { cn } from "@/lib/utils";

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "info" | "error" | "success" | "warning";
}

export const Alert = React.forwardRef<HTMLDivElement, AlertProps>(
  ({ className, variant = "info", children, ...props }, ref) => (
    <div
      ref={ref}
      role="alert"
      className={cn(
        "alert",
        variant === "error" && "alert-error",
        variant === "success" && "alert-success",
        variant === "warning" && "alert-warning",
        variant === "info" && "alert-info",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  ),
);
Alert.displayName = "Alert";

export const AlertTitle = React.forwardRef<HTMLHeadingElement, React.HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h4
      ref={ref}
      className={cn("alert-title font-semibold text-sm", className)}
      {...props}
    />
  ),
);
AlertTitle.displayName = "AlertTitle";

export const AlertDescription = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => (
    <p
      ref={ref}
      className={cn("alert-description text-sm text-current/80 mt-1", className)}
      {...props}
    />
  ),
);
AlertDescription.displayName = "AlertDescription";