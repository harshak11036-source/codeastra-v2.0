import React from 'react'
import { cn } from '../../lib/utils'

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: string
  size?: 'sm' | 'md'
  dot?: boolean
}

const VARIANT_CLASSES: Record<string, string> = {
  confirmed: 'badge-confirmed',
  unclear: 'badge-unclear',
  missing: 'badge-missing',
  estimate: 'badge-estimate',
  pending: 'badge-status-pending',
  in_progress: 'badge-status-in_progress',
  done: 'badge-status-done',
  blocked: 'badge-status-blocked',
  default: 'badge bg-bg-tertiary text-text-secondary border border-border-light',
  // Aliases used across feature pages
  feature: 'badge-confirmed',
  bug: 'badge-missing',
  improvement: 'badge-unclear',
  other: 'badge bg-bg-tertiary text-text-secondary border border-border-light',
  low: 'badge-confirmed',
  medium: 'badge-unclear',
  high: 'badge-missing',
  open: 'badge-status-in_progress',
  in_review: 'badge-unclear',
  planned: 'badge-status-pending',
  rejected: 'badge-missing',
  requested: 'badge-unclear',
  completed: 'badge-confirmed',
  cancelled: 'badge bg-bg-tertiary text-text-secondary border border-border-light',
  processing: 'badge-unclear',
  ready: 'badge-confirmed',
  corrected: 'badge-status-in_progress',
  extracted: 'badge-confirmed',
  upcoming: 'badge-unclear',
  sent: 'badge-status-in_progress',
  snoozed: 'badge bg-bg-tertiary text-text-secondary border border-border-light',
}

const DOT_CLASSES: Record<string, string> = {
  confirmed: 'bg-success',
  unclear: 'bg-warning',
  missing: 'bg-error',
  estimate: 'bg-accent-gold',
  in_progress: 'bg-blue-500',
  done: 'bg-success',
  blocked: 'bg-error',
  pending: 'bg-text-muted',
  feature: 'bg-success',
  bug: 'bg-error',
  improvement: 'bg-warning',
  low: 'bg-success',
  medium: 'bg-warning',
  high: 'bg-error',
  open: 'bg-blue-500',
  in_review: 'bg-warning',
  planned: 'bg-text-muted',
  rejected: 'bg-error',
  requested: 'bg-warning',
  completed: 'bg-success',
  processing: 'bg-warning',
  ready: 'bg-success',
  corrected: 'bg-blue-500',
  extracted: 'bg-success',
  upcoming: 'bg-warning',
  sent: 'bg-blue-500',
}

export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant = 'default', size = 'md', dot, children, ...props }, ref) => {
    const sizes = {
      sm: 'px-2 py-0.5 text-[10px]',
      md: 'px-2.5 py-0.5 text-caption',
    }

    return (
      <span
        ref={ref}
        className={cn(
          'inline-flex items-center gap-1',
          VARIANT_CLASSES[variant] || VARIANT_CLASSES.default,
          sizes[size],
          className
        )}
        {...props}
      >
        {dot && (
          <span
            className={cn(
              'w-1.5 h-1.5 rounded-full',
              DOT_CLASSES[variant] || 'bg-text-muted'
            )}
          />
        )}
        {children}
      </span>
    )
  }
)

Badge.displayName = 'Badge'
