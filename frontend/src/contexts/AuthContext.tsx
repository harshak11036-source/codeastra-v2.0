import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react'
import { api } from '../lib/api'

export type AccountType = 'client' | 'developer' | 'admin'
export type UserRole = AccountType

interface User {
  id: string
  email: string
  full_name: string
  role: UserRole
  company?: string
  skill_level?: string
  hourly_rate_inr?: number
  skills?: string[]
  bio?: string | null
  phone?: string | null
  portfolio_url?: string | null
  linkedin_url?: string | null
  github_url?: string | null
  is_active?: boolean
  created_at?: string
}

export interface DeveloperRegisterData {
  email: string
  password: string
  full_name: string
  skill_level?: string
  hourly_rate_inr: number
  skills?: string[]
  bio?: string
  phone?: string
  portfolio_url?: string
  linkedin_url?: string
  github_url?: string
}

interface AuthContextType {
  user: User | null
  accountType: AccountType | null
  loading: boolean
  login: (email: string, password: string, accountType?: AccountType) => Promise<void>
  register: (email: string, password: string, fullName: string) => Promise<void>
  registerDeveloper: (data: DeveloperRegisterData) => Promise<void>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  isAuthenticated: boolean
  isAdmin: boolean
  isDeveloper: boolean
  isClient: boolean
  homePath: string
}

const ACCOUNT_TYPE_KEY = 'briefready_account_type'

export const homePathForRole = (role?: string | null): string => {
  if (role === 'admin') return '/admin'
  if (role === 'developer') return '/developer'
  return '/dashboard'
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

const storeSession = (accessToken: string, refreshToken?: string) => {
  localStorage.setItem('access_token', accessToken)
  if (refreshToken) localStorage.setItem('refresh_token', refreshToken)
  api.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [accountType, setAccountType] = useState<AccountType | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchUser = useCallback(async () => {
    // Anonymous visitors have no tokens; skip the probe so public pages do not
    // make a guaranteed-401 request on every load.
    const hasSession =
      !!localStorage.getItem('access_token') || !!localStorage.getItem('refresh_token')

    if (!hasSession) {
      setUser(null)
      setAccountType(null)
      setLoading(false)
      return
    }

    const storedType = (localStorage.getItem(ACCOUNT_TYPE_KEY) as AccountType | null) || 'client'

    try {
      if (storedType === 'developer') {
        const response = await api.get('/auth/developer/me')
        setUser({ ...response.data, role: 'developer' })
        setAccountType('developer')
      } else {
        const response = await api.get('/auth/me')
        setUser(response.data)
        setAccountType(response.data.role as AccountType)
      }
    } catch (error: any) {
      // Log error for debugging (visible in browser console)
      console.error('[AuthContext] fetchUser failed:', error?.response?.status, error?.message, error?.config?.baseURL)
      const status = error?.response?.status
      // Only an actual authentication failure means the session is gone. A
      // rate limit, network blip or server error must not log the user out.
      if (status === 401 || status === 403) {
        setUser(null)
        setAccountType(null)
        localStorage.removeItem(ACCOUNT_TYPE_KEY)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchUser()
  }, [fetchUser])

  const login = async (email: string, password: string, type: AccountType = 'client') => {
    if (type === 'developer') {
      const response = await api.post('/auth/developer/login', { email, password })
      const { access_token, refresh_token, developer } = response.data

      storeSession(access_token, refresh_token)
      localStorage.setItem(ACCOUNT_TYPE_KEY, 'developer')
      setAccountType('developer')
      setUser({ ...developer, role: 'developer' })
      return
    }

    const response = await api.post('/auth/login', { email, password })
    const { access_token, refresh_token, user: userData } = response.data
    const role = userData.role as AccountType

    // A single email belongs to exactly one login entity. Selecting the wrong
    // tab should fail rather than silently open another dashboard.
    if (type === 'admin' && role !== 'admin') {
      await api.post('/auth/logout').catch(() => undefined)
      throw new Error('This account does not have admin access. Use the Client tab instead.')
    }
    if (type === 'client' && role !== 'client') {
      await api.post('/auth/logout').catch(() => undefined)
      throw new Error('This is an admin account. Use the Admin tab to sign in.')
    }

    storeSession(access_token, refresh_token)
    localStorage.setItem(ACCOUNT_TYPE_KEY, role)
    setAccountType(role)
    setUser(userData)
  }

  const register = async (email: string, password: string, fullName: string) => {
    const response = await api.post('/auth/register', { email, password, full_name: fullName })
    const { access_token, refresh_token, user: userData } = response.data

    storeSession(access_token, refresh_token)
    localStorage.setItem(ACCOUNT_TYPE_KEY, 'client')
    setAccountType('client')
    setUser(userData)
  }

  const registerDeveloper = async (data: DeveloperRegisterData) => {
    const response = await api.post('/auth/developer/register', data)
    const { access_token, refresh_token, developer } = response.data

    storeSession(access_token, refresh_token)
    localStorage.setItem(ACCOUNT_TYPE_KEY, 'developer')
    setAccountType('developer')
    setUser({ ...developer, role: 'developer' })
  }

  const logout = async () => {
    try {
      await api.post('/auth/logout')
    } catch {
      // Ignore errors
    } finally {
      localStorage.removeItem('access_token')
      localStorage.removeItem('refresh_token')
      localStorage.removeItem(ACCOUNT_TYPE_KEY)
      delete api.defaults.headers.common['Authorization']
      setUser(null)
      setAccountType(null)
    }
  }

  const refreshUser = async () => {
    await fetchUser()
  }

  // Initialize auth header from localStorage
  useEffect(() => {
    const token = localStorage.getItem('access_token')
    if (token) {
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`
    }
  }, [])

  const role = user?.role

  return (
    <AuthContext.Provider value={{
      user,
      accountType,
      loading,
      login,
      register,
      registerDeveloper,
      logout,
      refreshUser,
      isAuthenticated: !!user,
      isAdmin: role === 'admin',
      isDeveloper: role === 'developer',
      isClient: role === 'client',
      homePath: homePathForRole(role),
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
