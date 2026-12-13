import React, { useState, useRef, useEffect, useImperativeHandle, forwardRef } from 'react'
import { ChevronDown, Check } from 'lucide-react'
import { cn } from '../../lib/utils'

interface DropdownOption {
  value: string
  label: string
  icon?: React.ReactNode
  disabled?: boolean
  danger?: boolean
  divider?: boolean
}

interface DropdownRef {
  open: () => void
  close: () => void
  toggle: () => void
}

interface DropdownProps {
  trigger?: React.ReactNode
  options: DropdownOption[]
  onSelect: (value: string) => void
  placeholder?: string
  value?: string
  disabled?: boolean
  align?: 'left' | 'right'
  renderTrigger?: (props: { isOpen: boolean; toggle: () => void; ref: React.RefObject<HTMLButtonElement> }) => React.ReactNode
}

const Dropdown = forwardRef<DropdownRef, DropdownProps>(({
  trigger,
  options,
  onSelect,
  placeholder,
  value,
  disabled,
  align = 'right',
  renderTrigger,
}, forwardedRef) => {
  const [isOpen, setIsOpen] = useState(false)
  const triggerButtonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useImperativeHandle(forwardedRef, () => ({
    open: () => setIsOpen(true),
    close: () => setIsOpen(false),
    toggle: () => setIsOpen(prev => !prev),
  }))

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node
      // Check if click is outside both trigger button and menu (portal)
      const isOutsideTrigger = triggerButtonRef.current && !triggerButtonRef.current.contains(target)
      const isOutsideMenu = menuRef.current && !menuRef.current.contains(target)
      
      if (isOutsideTrigger && isOutsideMenu) {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isOpen])

  const handleOptionClick = (optionValue: string) => {
    onSelect(optionValue)
    // Close the dropdown after selection
    setIsOpen(false)
  }

  const toggle = () => setIsOpen(prev => !prev)
  const close = () => setIsOpen(false)

  const dropdownContent = (
    <div
      ref={menuRef}
      className={cn(
        'dropdown-menu',
        align === 'left' && 'left-0 right-auto'
      )}
      style={{ minWidth: '200px' }}
    >
      {options.map((option) => {
        if (option.divider) {
          return <hr key={option.value} className="dropdown-divider border-t border-border-light my-1" />
        }
        return (
          <button
            key={option.value}
            onClick={() => !option.disabled && handleOptionClick(option.value)}
            disabled={option.disabled}
            className={cn(
              'dropdown-item flex items-center gap-2',
              option.danger && 'text-error',
              option.disabled && 'opacity-50 cursor-not-allowed'
            )}
          >
            {option.icon && <span className="w-4 h-4 flex-shrink-0">{option.icon}</span>}
            <span className="flex-1 text-left">{option.label}</span>
            {value === option.value && <Check className="w-4 h-4 text-accent-gold flex-shrink-0" />}
          </button>
        )
      })}
    </div>
  )

  // If renderTrigger is provided, use it for full control
  if (renderTrigger) {
    return (
      <div className="relative inline-block">
        {renderTrigger({ isOpen, toggle, ref: triggerButtonRef })}
        {isOpen && dropdownContent}
      </div>
    )
  }

  // Default trigger behavior (backward compatible)
  return (
    <div className="relative inline-block">
      <button
        ref={triggerButtonRef}
        type="button"
        disabled={disabled}
        aria-haspopup="true"
        aria-expanded={isOpen}
        aria-disabled={disabled}
        onClick={() => !disabled && toggle()}
        onKeyDown={(event) => {
          if ((event.key === 'Enter' || event.key === ' ') && !disabled) {
            event.preventDefault()
            toggle()
          }
        }}
        className={cn(
          'btn-secondary flex items-center gap-2',
          disabled && 'opacity-50 cursor-not-allowed',
          'focus-visible:ring-2 focus-visible:ring-focus-ring'
        )}
      >
        {trigger}
        <ChevronDown className={cn('w-4 h-4 transition-transform', isOpen && 'rotate-180')} />
      </button>
      {isOpen && dropdownContent}
    </div>
  )
})

Dropdown.displayName = 'Dropdown'

export { Dropdown }