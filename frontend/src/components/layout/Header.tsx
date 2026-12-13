import React, { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Menu, X, Sun, Moon, User, LogOut, LayoutDashboard, Settings, Mic, Zap, Bot, Wrench, Globe, Home, MoreHorizontal, ChevronDown, MessageSquare, Bell } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import { Button } from '../ui/Button'
import { Dropdown } from '../ui/Dropdown'
import { cn, formatDate } from '../../lib/utils'
import { NAV_ITEMS } from '../../lib/constants'
import { api } from '../../lib/api'

interface AppNotification {
  id: string
  title: string
  message: string
  link?: string | null
  is_read: boolean
  created_at?: string
}

export const Header: React.FC = () => {
  const { user, logout, isAuthenticated, homePath, isAdmin, isDeveloper } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)
  const [moreMenuOpen, setMoreMenuOpen] = React.useState(false)
  const [notificationsOpen, setNotificationsOpen] = React.useState(false)
  const notificationsRef = React.useRef<HTMLDivElement>(null)

  // Cross-role notification feed. Polling keeps every dashboard in sync
  // without a page refresh (meeting requests, task updates, admin actions).
  const { data: notifications = [] } = useQuery<AppNotification[]>({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get<AppNotification[]>('/notifications')).data,
    enabled: isAuthenticated,
    refetchInterval: 15000,
  })
  const unreadCount = notifications.filter((n) => !n.is_read).length

  const markReadMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.patch(`/notifications/${id}/read`)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      await api.post('/notifications/read-all')
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })

  React.useEffect(() => {
    if (!notificationsOpen) return
    const handleClickOutside = (event: MouseEvent) => {
      if (notificationsRef.current && !notificationsRef.current.contains(event.target as Node)) {
        setNotificationsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [notificationsOpen])

  const handleNotificationClick = (notification: AppNotification) => {
    if (!notification.is_read) {
      markReadMutation.mutate(notification.id)
    }
    setNotificationsOpen(false)
    if (notification.link) {
      navigate(notification.link)
    }
  }

  const handleLogout = async () => {
    // Clears tokens, account-type state and the auth header, then the
    // role-protected routes send the user back to /login.
    await logout()
    queryClient.removeQueries({ queryKey: ['notifications'] })
    navigate('/login', { replace: true })
  }

  // Public navigation items (always visible)
  const publicNavItems: Array<{ href: string; label: string; auth?: boolean; icon?: React.ReactNode }> = [
    ...NAV_ITEMS,
  ]

  // Core nav items (always visible on desktop)
  const coreClientNavItems: Array<{ href: string; label: string; icon: React.ReactNode; auth: true }> = [
    { href: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" />, auth: true },
    { href: '/new-brief', label: 'New Brief', icon: <Zap className="w-4 h-4" />, auth: true },
    { href: '/voice-brief', label: 'Voice Brief', icon: <Mic className="w-4 h-4" />, auth: true },
    { href: '/chat', label: 'AI Chat', icon: <Bot className="w-4 h-4" />, auth: true },
  ]

  // Secondary nav items (in "More" dropdown on desktop)
  const secondaryClientNavItems: Array<{ href: string; label: string; icon: React.ReactNode; auth: true }> = [
    { href: '/maintenance', label: 'Maintenance', icon: <Wrench className="w-4 h-4" />, auth: true },
    { href: '/domain-explorer', label: 'Domains', icon: <Globe className="w-4 h-4" />, auth: true },
    { href: '/feedback', label: 'Feedback', icon: <MessageSquare className="w-4 h-4" />, auth: true },
  ]

  const coreAdminNavItems: Array<{ href: string; label: string; icon: React.ReactNode; auth: true }> = [
    { href: '/admin', label: 'Admin Console', icon: <LayoutDashboard className="w-4 h-4" />, auth: true },
    { href: '/new-brief', label: 'New Brief', icon: <Zap className="w-4 h-4" />, auth: true },
    { href: '/voice-brief', label: 'Voice Brief', icon: <Mic className="w-4 h-4" />, auth: true },
    { href: '/chat', label: 'AI Chat', icon: <Bot className="w-4 h-4" />, auth: true },
  ]

  const secondaryAdminNavItems: Array<{ href: string; label: string; icon: React.ReactNode; auth: true }> = [
    { href: '/maintenance', label: 'Maintenance', icon: <Wrench className="w-4 h-4" />, auth: true },
    { href: '/domain-explorer', label: 'Domains', icon: <Globe className="w-4 h-4" />, auth: true },
    { href: '/feedback', label: 'Feedback', icon: <MessageSquare className="w-4 h-4" />, auth: true },
  ]

  const coreDeveloperNavItems: Array<{ href: string; label: string; icon: React.ReactNode; auth: true }> = [
    { href: '/developer', label: 'Developer Workspace', icon: <LayoutDashboard className="w-4 h-4" />, auth: true },
  ]

  const secondaryDeveloperNavItems: Array<{ href: string; label: string; icon: React.ReactNode; auth: true }> = [
    { href: '/settings', label: 'Profile', icon: <Settings className="w-4 h-4" />, auth: true },
  ]

  const coreNavItems = isAdmin ? coreAdminNavItems : isDeveloper ? coreDeveloperNavItems : coreClientNavItems
  const secondaryNavItems = isAdmin ? secondaryAdminNavItems : isDeveloper ? secondaryDeveloperNavItems : secondaryClientNavItems

  // User dropdown menu options. Role is fixed by the logged-in account;
  // there is deliberately no role switching here.
  const userMenuOptions = [
    { value: 'profile', label: 'Profile', icon: <User className="w-4 h-4" /> },
    { value: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
    { value: 'logout', label: 'Logout', icon: <LogOut className="w-4 h-4" />, danger: true },
  ]

  const handleUserSelect = (value: string) => {
    switch (value) {
      case 'profile':
        navigate('/settings')
        break
      case 'settings':
        navigate('/settings')
        break
      case 'logout':
        void handleLogout()
        break
    }
  }

  // Combine nav items based on auth state
  const allNavItems = [...publicNavItems, ...(isAuthenticated ? [...coreNavItems, ...secondaryNavItems] : [])]

  // More dropdown options
  const moreMenuOptions = secondaryNavItems.map(item => ({
    value: item.href,
    label: item.label,
    icon: item.icon,
  }))

  const handleMoreSelect = (value: string) => {
    navigate(value)
    setMoreMenuOpen(false)
  }

  return (
    <header className="sticky top-0 z-40 bg-bg-primary/80 backdrop-blur-lg border-b border-border-light">
      <nav className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8" aria-label="Main navigation">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-2" aria-label="BriefReady Home">
              <span className="text-heading-lg font-semibold gradient-text-gold">BriefReady</span>
            </Link>

            {/* Desktop Navigation */}
            <div className="hidden md:flex md:gap-4 md:items-center">
              {/* Core nav items - always visible */}
              <div className="flex items-center gap-4">
                {coreNavItems.map((item) => {
                  const isActive = location.pathname === item.href || 
                    (item.href !== '/' && location.pathname.startsWith(item.href))
                  
                  if (item.auth && !isAuthenticated) return null

                  return (
                    <Link
                      key={item.href}
                      to={item.href}
                      className={cn(
                        'flex items-center gap-1.5 text-body-sm font-medium transition-colors duration-fast whitespace-nowrap',
                        isActive
                          ? 'text-accent-gold'
                          : 'text-text-secondary hover:text-text-primary'
                      )}
                    >
                      {item.icon && <span>{item.icon}</span>}
                      {item.label}
                    </Link>
                  )
                })}
              </div>

              {/* More dropdown for secondary items */}
              {secondaryNavItems.length > 0 && isAuthenticated && (
                <Dropdown
                  renderTrigger={({ isOpen, toggle, ref }) => (
                    <button
                      ref={ref}
                      type="button"
                      onClick={toggle}
                      className={cn(
                        'btn-ghost btn-sm flex items-center gap-1.5 text-body-sm font-medium whitespace-nowrap',
                        isOpen ? 'text-accent-gold' : 'text-text-secondary hover:text-text-primary'
                      )}
                      aria-label="More navigation options"
                      aria-expanded={isOpen}
                    >
                      <MoreHorizontal className="w-4 h-4" />
                      <ChevronDown className={cn('w-4 h-4 transition-transform', isOpen && 'rotate-180')} />
                    </button>
                  )}
                  options={moreMenuOptions}
                  onSelect={handleMoreSelect}
                  align="right"
                />
              )}
            </div>
          </div>

          {/* Right side actions */}
          <div className="flex items-center gap-4">
            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              className="btn-ghost btn-sm p-2 rounded-lg"
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            >
              {theme === 'light' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
            </button>

            {isAuthenticated ? (
              <>
                {/* Notifications bell (all roles) */}
                <div className="relative" ref={notificationsRef}>
                  <button
                    type="button"
                    onClick={() => setNotificationsOpen((open) => !open)}
                    className="btn-ghost btn-sm p-2 rounded-lg relative"
                    aria-label={`Notifications (${unreadCount} unread)`}
                    aria-expanded={notificationsOpen}
                  >
                    <Bell className="w-5 h-5" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-error text-white text-[10px] font-semibold flex items-center justify-center">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </button>
                  {notificationsOpen && (
                    <div className="absolute right-0 top-full mt-2 w-80 max-h-96 overflow-y-auto bg-bg-primary border border-border-light rounded-lg shadow-lg py-1 z-50">
                      <div className="flex items-center justify-between px-4 py-2 border-b border-border-light">
                        <span className="text-body-sm font-semibold text-text-primary">Notifications</span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => markAllReadMutation.mutate()}
                            className="text-caption text-accent-gold hover:underline"
                          >
                            Mark all read
                          </button>
                        )}
                      </div>
                      {notifications.length === 0 ? (
                        <p className="px-4 py-6 text-center text-body-sm text-text-muted">
                          No notifications yet. Cross-role activity shows up here.
                        </p>
                      ) : (
                        notifications.map((notification) => (
                          <button
                            key={notification.id}
                            type="button"
                            onClick={() => handleNotificationClick(notification)}
                            className={cn(
                              'w-full text-left px-4 py-3 border-b border-border-light/50 last:border-b-0 hover:bg-bg-tertiary transition-colors',
                              !notification.is_read && 'bg-accent-gold/5'
                            )}
                          >
                            <div className="flex items-start gap-2">
                              {!notification.is_read && (
                                <span className="mt-1.5 w-2 h-2 rounded-full bg-accent-gold flex-shrink-0" />
                              )}
                              <div className={cn('flex-1 min-w-0', notification.is_read && 'pl-4')}>
                                <p className="text-body-sm font-medium text-text-primary">{notification.title}</p>
                                <p className="text-caption text-text-secondary mt-0.5 break-words">{notification.message}</p>
                                {notification.created_at && (
                                  <p className="text-caption text-text-muted mt-1">{formatDate(notification.created_at)}</p>
                                )}
                              </div>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>

                <Link to={homePath} className="btn-primary btn-sm">
                  <LayoutDashboard className="w-4 h-4" />
                  Dashboard
                </Link>
                <Dropdown
                  renderTrigger={({ isOpen, toggle, ref }) => (
                    <button
                      ref={ref}
                      type="button"
                      onClick={toggle}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-bg-tertiary transition-colors focus-visible:ring-2 focus-visible:ring-focus-ring"
                      aria-label="User menu"
                      aria-expanded={isOpen}
                    >
                      <div className="w-8 h-8 rounded-full bg-accent-gold flex items-center justify-center text-bg-primary font-medium text-body-sm flex-shrink-0">
                        {user?.full_name?.charAt(0).toUpperCase() || user?.email?.charAt(0).toUpperCase()}
                      </div>
                      <span className="hidden sm:inline text-caption capitalize text-text-secondary truncate max-w-[100px]">
                        {user?.role}
                      </span>
                      <ChevronDown className={cn('w-4 h-4 transition-transform', isOpen && 'rotate-180')} />
                    </button>
                  )}
                  options={userMenuOptions}
                  onSelect={handleUserSelect}
                  align="right"
                />
              </>
            ) : (
              <div className="flex items-center gap-3">
                <Link to="/login" className="btn-ghost btn-sm">
                  Sign in
                </Link>
                <Link to="/register" className="btn-primary btn-sm">
                  Get Started
                </Link>
              </div>
            )}

            {/* Mobile menu button */}
            <button
              className="md:hidden btn-ghost btn-sm p-2"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation */}
        {mobileMenuOpen && (
          <div className="md:hidden py-4 border-t border-border-light animate-in fade-in-0 duration-200">
            <div className="flex flex-col gap-2">
              {isAuthenticated && (
                <Link
                  to={homePath}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    'flex items-center gap-2 px-3 py-2 rounded-lg text-body font-medium transition-colors',
                    location.pathname === homePath
                      ? 'bg-accent-gold/10 text-accent-gold'
                      : 'text-text-secondary hover:bg-bg-tertiary hover:text-text-primary'
                  )}
                >
                  <Home className="w-5 h-5" />
                  Home
                </Link>
              )}
              {allNavItems.map((item) => {
                if (item.auth && !isAuthenticated) return null
                const isActive = location.pathname === item.href || 
                  (item.href !== '/' && location.pathname.startsWith(item.href))
                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      'flex items-center gap-2 px-3 py-2 rounded-lg text-body font-medium transition-colors',
                      isActive
                        ? 'bg-accent-gold/10 text-accent-gold'
                        : 'text-text-secondary hover:bg-bg-tertiary hover:text-text-primary'
                    )}
                  >
                    {item.icon && <span>{item.icon}</span>}
                    {item.label}
                  </Link>
                )
              })}
              {isAuthenticated ? (
                <div className="flex flex-col gap-2 pt-4 border-t border-border-light">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false)
                      void handleLogout()
                    }}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg text-body font-medium text-error hover:bg-bg-tertiary transition-colors"
                  >
                    <LogOut className="w-5 h-5" />
                    Logout
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-2 pt-4 border-t border-border-light">
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="btn-secondary w-full justify-center"
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="btn-primary w-full justify-center"
                  >
                    Get Started
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </nav>
    </header>
  )
}
