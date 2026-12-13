import React, { useState, useEffect } from 'react'
import { useNavigate, Link, useLocation } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { Mail, Lock, Eye, EyeOff, User, Code, Shield, ArrowRight } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Card } from '../components/ui/Card'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { toast } from 'react-hot-toast'
import { useAuth, AccountType, homePathForRole } from '../contexts/AuthContext'
import { APP_NAME } from '../lib/constants'
import { cn } from '../lib/utils'

const ROLE_TABS: Array<{
  value: AccountType
  label: string
  description: string
  icon: React.ReactNode
}> = [
  {
    value: 'client',
    label: 'Client',
    description: 'Create briefs and hire developers',
    icon: <User className="w-5 h-5" />,
  },
  {
    value: 'developer',
    label: 'Developer',
    description: 'See assigned work and consultations',
    icon: <Code className="w-5 h-5" />,
  },
  {
    value: 'admin',
    label: 'Admin',
    description: 'Company-wide access and controls',
    icon: <Shield className="w-5 h-5" />,
  },
]

const extractError = (error: any, fallback: string): string => {
  const detail = error?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg
  return error?.message || fallback
}

export const Login: React.FC = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const { login, register, registerDeveloper } = useAuth()
  const [role, setRole] = useState<AccountType>('client')
  const [isLogin, setIsLogin] = useState(true)
  const [showPassword, setShowPassword] = useState(false)
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    fullName: '',
  })
  const [developerData, setDeveloperData] = useState({
    skill_level: 'mid',
    hourly_rate_inr: '1500',
    skills: '',
    bio: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})

  // Set login/register mode based on route
  useEffect(() => {
    const isRegisterRoute = location.pathname === '/register'
    setIsLogin(!isRegisterRoute)
  }, [location.pathname])

  const resetForm = () => {
    setErrors({})
    setFormData({ email: '', password: '', fullName: '' })
    setDeveloperData({ skill_level: 'mid', hourly_rate_inr: '1500', skills: '', bio: '' })
  }

  const handleSuccess = () => {
    toast.success(isLogin ? 'Welcome back!' : 'Account created!')
    navigate(homePathForRole(role), { replace: true })
  }

  const loginMutation = useMutation({
    mutationFn: async (data: { email: string; password: string }) => {
      await login(data.email, data.password, role)
    },
    onSuccess: handleSuccess,
    onError: (error: any) => {
      const message = extractError(error, 'Invalid email or password')
      setErrors({ form: message })
      toast.error(message)
    },
  })

  const registerMutation = useMutation({
    mutationFn: async (data: { email: string; password: string; full_name: string }) => {
      await register(data.email, data.password, data.full_name)
    },
    onSuccess: handleSuccess,
    onError: (error: any) => {
      const message = extractError(error, 'Registration failed')
      setErrors({ form: message })
      toast.error(message)
    },
  })

  const developerRegisterMutation = useMutation({
    mutationFn: async () => {
      await registerDeveloper({
        email: formData.email,
        password: formData.password,
        full_name: formData.fullName,
        skill_level: developerData.skill_level,
        hourly_rate_inr: Number(developerData.hourly_rate_inr) || 0,
        skills: developerData.skills
          .split(',')
          .map((skill) => skill.trim())
          .filter(Boolean),
        bio: developerData.bio || undefined,
      })
    },
    onSuccess: handleSuccess,
    onError: (error: any) => {
      const message = extractError(error, 'Registration failed')
      setErrors({ form: message })
      toast.error(message)
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setErrors({})

    if (!formData.email || !formData.password) {
      setErrors({ form: 'Please fill in all fields' })
      return
    }

    if (isLogin) {
      loginMutation.mutate({ email: formData.email, password: formData.password })
      return
    }

    if (role === 'admin') {
      setErrors({ form: 'Admin accounts are provisioned by the company owner.' })
      return
    }

    if (!formData.fullName) {
      setErrors({ form: 'Please enter your full name' })
      return
    }
    if (formData.password.length < 8) {
      setErrors({ password: 'Password must be at least 8 characters' })
      return
    }

    if (role === 'developer') {
      if (!developerData.hourly_rate_inr || Number(developerData.hourly_rate_inr) <= 0) {
        setErrors({ hourly_rate_inr: 'Enter a valid hourly rate' })
        return
      }
      developerRegisterMutation.mutate()
      return
    }

    registerMutation.mutate({
      email: formData.email,
      password: formData.password,
      full_name: formData.fullName,
    })
  }

  const isPending =
    loginMutation.isPending || registerMutation.isPending || developerRegisterMutation.isPending

  const activeTab = ROLE_TABS.find((tab) => tab.value === role)!

  return (
    <div className="min-h-screen flex flex-col bg-bg-primary">
      <Header />

      <main className="flex-1 flex items-center justify-center py-12 px-4">
        <div className="w-full max-w-xl">
          <div className="text-center mb-8">
            <Link to="/" className="inline-flex items-center gap-2 mb-6">
              <span className="text-heading-lg font-semibold gradient-text-gold">{APP_NAME}</span>
            </Link>
            <h1 className="text-display-sm font-bold text-text-primary mb-2">
              {isLogin ? 'Welcome back' : `Create your ${role} account`}
            </h1>
            <p className="text-body text-text-muted">
              {isLogin
                ? 'Choose how you sign in. Each account type has its own workspace.'
                : 'Pick the account type that matches how you will use BriefReady.'}
            </p>
          </div>

          {/* Role selector */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
            {ROLE_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setRole(tab.value)
                  setIsLogin(true)
                  resetForm()
                }}
                className={cn(
                  'text-left rounded-xl border p-4 transition-colors',
                  role === tab.value
                    ? 'border-accent-gold bg-accent-gold/10'
                    : 'border-border-light bg-bg-secondary hover:border-accent-gold/40'
                )}
              >
                <div className={cn('flex items-center gap-2 font-medium', role === tab.value ? 'text-accent-gold' : 'text-text-primary')}>
                  {tab.icon}
                  {tab.label}
                </div>
                <p className="text-caption text-text-muted mt-1">{tab.description}</p>
              </button>
            ))}
          </div>

          <Card className="p-8">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-heading-md font-semibold text-text-primary">
                  {isLogin ? `${activeTab.label} sign in` : `${activeTab.label} sign up`}
                </h2>
                {role === 'admin' && (
                  <p className="text-caption text-text-muted mt-1">
                    Admin accounts are created by the company owner.
                  </p>
                )}
              </div>
              {role !== 'admin' && (
                <button
                  type="button"
                  onClick={() => {
                    setIsLogin(!isLogin)
                    resetForm()
                  }}
                  className="text-body-sm text-accent-gold hover:underline font-medium"
                >
                  {isLogin ? 'Create account' : 'Sign in'}
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              {errors.form && (
                <div className="p-4 rounded-lg bg-error/10 border border-error/20 text-error text-body-sm">
                  {errors.form}
                </div>
              )}

              {!isLogin && (
                <Input
                  label="Full Name"
                  type="text"
                  value={formData.fullName}
                  onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                  placeholder="Your name"
                  error={errors.fullName}
                  autoComplete="name"
                />
              )}

              <Input
                label="Email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="you@example.com"
                error={errors.email}
                autoComplete="email"
                leftIcon={<Mail className="w-5 h-5" />}
              />

              <div className="relative">
                <Input
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="••••••••"
                  error={errors.password}
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  leftIcon={<Lock className="w-5 h-5" />}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-[38px] text-text-muted hover:text-text-primary"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>

              {!isLogin && role === 'developer' && (
                <>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Select
                      label="Skill level"
                      value={developerData.skill_level}
                      onChange={(value) => setDeveloperData({ ...developerData, skill_level: value })}
                      options={[
                        { value: 'junior', label: 'Junior' },
                        { value: 'mid', label: 'Mid-level' },
                        { value: 'senior', label: 'Senior' },
                        { value: 'lead', label: 'Lead' },
                        { value: 'architect', label: 'Architect' },
                      ]}
                    />
                    <Input
                      label="Hourly rate (INR)"
                      type="number"
                      min={1}
                      value={developerData.hourly_rate_inr}
                      onChange={(e) => setDeveloperData({ ...developerData, hourly_rate_inr: e.target.value })}
                      error={errors.hourly_rate_inr}
                    />
                  </div>
                  <Input
                    label="Skills"
                    type="text"
                    value={developerData.skills}
                    onChange={(e) => setDeveloperData({ ...developerData, skills: e.target.value })}
                    placeholder="React, FastAPI, PostgreSQL"
                  />
                </>
              )}

              <Button type="submit" className="w-full" size="lg" disabled={isPending}>
                {isPending
                  ? isLogin
                    ? 'Signing in...'
                    : 'Creating account...'
                  : isLogin
                    ? `Sign in as ${activeTab.label}`
                    : `Create ${activeTab.label} account`}
                {!isPending && <ArrowRight className="w-4 h-4 ml-2" />}
              </Button>
            </form>

            {isLogin && (
              <p className="text-center text-body-sm text-text-muted mt-6">
                {role === 'developer'
                  ? 'Developer accounts are separate from client accounts.'
                  : role === 'admin'
                    ? 'Use the admin account provided by the company owner.'
                    : "Don't have an account? "}
                {role === 'client' && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsLogin(false)
                      resetForm()
                    }}
                    className="text-accent-gold hover:underline font-medium"
                  >
                    Sign up
                  </button>
                )}
              </p>
            )}
          </Card>

          <p className="text-center text-caption text-text-muted mt-6">
            By continuing, you agree to our{' '}
            <a href="/terms" className="text-accent-gold hover:underline">Terms of Service</a>{' '}
            and{' '}
            <a href="/privacy" className="text-accent-gold hover:underline">Privacy Policy</a>
          </p>
        </div>
      </main>

      <Footer />
    </div>
  )
}
