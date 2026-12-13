import React from 'react'
import { cn } from '../../lib/utils'

interface TabItem {
  value: string
  label: string
  icon?: React.ReactNode
  disabled?: boolean
  badge?: string | number
}

interface TabsProps {
  tabs: TabItem[]
  activeTab: string
  onChange: (value: string) => void
  className?: string
  variant?: 'default' | 'pills' | 'underline'
}

export const Tabs: React.FC<TabsProps> = ({
  tabs,
  activeTab,
  onChange,
  className,
  variant = 'default',
}) => {
  const variants = {
    default: 'tabs',
    pills: 'flex gap-1',
    underline: 'flex gap-4 border-b border-border-light pb-1',
  }

  const tabVariants = {
    default: 'tab',
    pills: 'tab',
    underline: 'px-1 py-3 border-b-2 border-transparent hover:border-accent-gold/50 text-text-secondary hover:text-text-primary font-medium text-body-sm transition-colors',
  }

  const activeVariants = {
    default: 'tab-active',
    pills: 'tab-active',
    underline: 'border-accent-gold text-accent-gold',
  }

  return (
    <div className={cn(variants[variant], className)} role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          role="tab"
          aria-selected={activeTab === tab.value}
          aria-controls={`panel-${tab.value}`}
          id={`tab-${tab.value}`}
          onClick={() => !tab.disabled && onChange(tab.value)}
          disabled={tab.disabled}
          className={cn(
            tabVariants[variant],
            activeTab === tab.value && activeVariants[variant],
            tab.disabled && 'opacity-50 cursor-not-allowed'
          )}
        >
          {tab.icon && <span className="w-4 h-4 mr-2">{tab.icon}</span>}
          {tab.label}
          {tab.badge && (
            <span className="ml-2 px-1.5 py-0.5 text-[10px] font-medium bg-bg-tertiary text-text-muted rounded-full">
              {tab.badge}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

interface TabPanelProps {
  value: string
  activeTab: string
  children: React.ReactNode
  className?: string
}

export const TabPanel: React.FC<TabPanelProps> = ({
  value,
  activeTab,
  children,
  className,
}) => {
  if (activeTab !== value) return null

  return (
    <div
      role="tabpanel"
      id={`panel-${value}`}
      aria-labelledby={`tab-${value}`}
      className={cn('animate-in fade-in-0 duration-200', className)}
    >
      {children}
    </div>
  )
}