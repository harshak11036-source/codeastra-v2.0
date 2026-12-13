import React from 'react'
import { cn } from '../../lib/utils'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', loading, leftIcon, rightIcon, children, disabled, ...props }, ref) => {
    // `relative` keeps any absolutely-positioned child (for example a legacy
    // transparent file input) inside the button instead of covering the page.
    const baseClasses = 'relative inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-all duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50 disabled:cursor-not-allowed'
    
    const variants = {
      primary: 'bg-accent-gold text-bg-primary hover:bg-accent-gold-dark active:bg-accent-gold-dark shadow-sm hover:shadow-md',
      secondary: 'bg-bg-tertiary text-text-primary hover:bg-border-light active:bg-border-light border border-border-light',
      ghost: 'bg-transparent text-text-secondary hover:bg-bg-tertiary active:bg-bg-tertiary',
      danger: 'bg-error text-white hover:bg-red-700 active:bg-red-800',
      outline: 'border-2 border-accent-gold text-accent-gold hover:bg-accent-gold hover:text-bg-primary active:bg-accent-gold-dark active:border-accent-gold-dark',
    }

    const sizes = {
      sm: 'px-3 py-1.5 text-caption',
      md: 'px-5 py-2.5 text-body-sm',
      lg: 'px-7 py-3.5 text-body',
    }

    return (
      <button
        ref={ref}
        className={cn(baseClasses, variants[variant], sizes[size], className)}
        disabled={disabled || loading}
        {...props}
      >
        {loading && (
          <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        )}
        {!loading && leftIcon && <span>{leftIcon}</span>}
        {children}
        {!loading && rightIcon && <span>{rightIcon}</span>}
      </button>
    )
  }
)

Button.displayName = 'Button'