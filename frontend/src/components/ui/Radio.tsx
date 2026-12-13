import React from 'react'
import { cn } from '../../lib/utils'

interface RadioOption {
  value: string
  label: string
  description?: string
  disabled?: boolean
}

interface RadioGroupProps extends Omit<React.FieldsetHTMLAttributes<HTMLFieldSetElement>, 'onChange'> {
  label?: string
  error?: string
  hint?: string
  options: RadioOption[]
  value: string
  onChange: (value: string) => void
  name: string
  orientation?: 'vertical' | 'horizontal'
}

export const RadioGroup = React.forwardRef<HTMLFieldSetElement, RadioGroupProps>(
  ({ className, label, error, hint, options, value, onChange, name, orientation = 'vertical', ...props }, ref) => {
    const groupId = name

    return (
      <fieldset
        ref={ref}
        className={cn('w-full', className)}
        {...props}
      >
        {label && (
          <legend className="label">{label}</legend>
        )}
        <div className={cn(
          'space-y-3',
          orientation === 'horizontal' && 'flex flex-wrap gap-4'
        )}>
          {options.map((option) => (
            <label
              key={option.value}
              className={cn(
                'flex items-start gap-3 cursor-pointer',
                orientation === 'horizontal' && 'flex-1 min-w-[200px]'
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={value === option.value}
                onChange={() => onChange(option.value)}
                disabled={option.disabled}
                className={cn('radio mt-0.5', option.disabled && 'opacity-50 cursor-not-allowed')}
              />
              <div className="flex-1">
                <span className={cn('font-medium text-text-primary', option.disabled && 'opacity-50')}>
                  {option.label}
                </span>
                {option.description && (
                  <p className="text-body-sm text-text-muted mt-0.5">{option.description}</p>
                )}
              </div>
            </label>
          ))}
        </div>
        {error && (
          <p className="form-error" role="alert">{error}</p>
        )}
        {hint && !error && (
          <p className="form-hint">{hint}</p>
        )}
      </fieldset>
    )
  }
)

RadioGroup.displayName = 'RadioGroup'