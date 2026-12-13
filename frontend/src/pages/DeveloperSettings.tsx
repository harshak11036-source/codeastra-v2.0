import React, { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Code, Save, Lock, Loader2 } from 'lucide-react'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Textarea } from '../components/ui/Textarea'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { useAuth } from '../contexts/AuthContext'
import { toast } from 'react-hot-toast'

interface DeveloperProfile {
  id: string
  email: string
  full_name: string
  skill_level: string
  hourly_rate_inr: number
  skills: string[]
  bio?: string | null
  phone?: string | null
  portfolio_url?: string | null
  linkedin_url?: string | null
  github_url?: string | null
}

const SKILL_OPTIONS = [
  { value: 'junior', label: 'Junior' },
  { value: 'mid', label: 'Mid-level' },
  { value: 'senior', label: 'Senior' },
  { value: 'lead', label: 'Lead' },
  { value: 'architect', label: 'Architect' },
]

export const DeveloperSettings: React.FC = () => {
  const { refreshUser } = useAuth()
  const queryClient = useQueryClient()
  const [profile, setProfile] = useState({
    full_name: '',
    skill_level: 'mid',
    hourly_rate_inr: '',
    skills: '',
    bio: '',
    phone: '',
    portfolio_url: '',
    linkedin_url: '',
    github_url: '',
  })
  const [passwords, setPasswords] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  })

  const { data, isLoading } = useQuery<DeveloperProfile>({
    queryKey: ['developer-me'],
    queryFn: async () => (await api.get('/auth/developer/me')).data,
  })

  useEffect(() => {
    if (data) {
      setProfile({
        full_name: data.full_name || '',
        skill_level: data.skill_level || 'mid',
        hourly_rate_inr: String(data.hourly_rate_inr ?? ''),
        skills: (data.skills || []).join(', '),
        bio: data.bio || '',
        phone: data.phone || '',
        portfolio_url: data.portfolio_url || '',
        linkedin_url: data.linkedin_url || '',
        github_url: data.github_url || '',
      })
    }
  }, [data])

  const saveMutation = useMutation({
    mutationFn: async () => {
      await api.patch('/auth/developer/me', {
        full_name: profile.full_name,
        skill_level: profile.skill_level,
        hourly_rate_inr: Number(profile.hourly_rate_inr) || 0,
        skills: profile.skills
          .split(',')
          .map((skill) => skill.trim())
          .filter(Boolean),
        bio: profile.bio,
        phone: profile.phone,
        portfolio_url: profile.portfolio_url,
        linkedin_url: profile.linkedin_url,
        github_url: profile.github_url,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['developer-me'] })
      queryClient.invalidateQueries({ queryKey: ['developer-overview'] })
      refreshUser()
      toast.success('Profile updated')
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || 'Could not update profile')
    },
  })

  const passwordMutation = useMutation({
    mutationFn: async () => {
      await api.post('/auth/developer/change-password', {
        current_password: passwords.current_password,
        new_password: passwords.new_password,
      })
    },
    onSuccess: () => {
      setPasswords({ current_password: '', new_password: '', confirm_password: '' })
      toast.success('Password changed')
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || 'Could not change password')
    },
  })

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (passwords.new_password.length < 8) {
      toast.error('New password must be at least 8 characters')
      return
    }
    if (passwords.new_password !== passwords.confirm_password) {
      toast.error('New passwords do not match')
      return
    }
    passwordMutation.mutate()
  }

  return (
    <div className="min-h-screen flex flex-col bg-bg-primary">
      <Header />

      <main className="flex-1 py-8">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 mb-8">
            <Code className="w-6 h-6 text-accent-gold" />
            <div>
              <h1 className="text-display-sm font-bold text-text-primary">Developer settings</h1>
              <p className="text-body text-text-muted mt-1">{data?.email}</p>
            </div>
          </div>

          {isLoading ? (
            <div className="py-24 text-center">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-accent-gold" />
            </div>
          ) : (
            <div className="space-y-6">
              <Card className="p-6">
                <h2 className="text-heading-md font-semibold text-text-primary mb-6">Profile</h2>
                <div className="space-y-5">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Input
                      label="Full name"
                      value={profile.full_name}
                      onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
                    />
                    <Input label="Email" value={data?.email || ''} disabled />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Select
                      label="Skill level"
                      value={profile.skill_level}
                      onChange={(value) => setProfile({ ...profile, skill_level: value })}
                      options={SKILL_OPTIONS}
                    />
                    <Input
                      label="Hourly rate (INR)"
                      type="number"
                      min={1}
                      value={profile.hourly_rate_inr}
                      onChange={(e) => setProfile({ ...profile, hourly_rate_inr: e.target.value })}
                    />
                  </div>
                  <Input
                    label="Skills"
                    value={profile.skills}
                    onChange={(e) => setProfile({ ...profile, skills: e.target.value })}
                    hint="Comma-separated, e.g. React, FastAPI, PostgreSQL"
                  />
                  <Textarea
                    label="Bio"
                    rows={4}
                    value={profile.bio}
                    onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
                  />
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Input
                      label="Phone"
                      value={profile.phone}
                      onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                    />
                    <Input
                      label="Portfolio URL"
                      value={profile.portfolio_url}
                      onChange={(e) => setProfile({ ...profile, portfolio_url: e.target.value })}
                    />
                    <Input
                      label="LinkedIn"
                      value={profile.linkedin_url}
                      onChange={(e) => setProfile({ ...profile, linkedin_url: e.target.value })}
                    />
                    <Input
                      label="GitHub"
                      value={profile.github_url}
                      onChange={(e) => setProfile({ ...profile, github_url: e.target.value })}
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
                      {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      Save profile
                    </Button>
                  </div>
                </div>
              </Card>

              <Card className="p-6">
                <h2 className="text-heading-md font-semibold text-text-primary mb-6">Change password</h2>
                <form onSubmit={handlePasswordSubmit} className="space-y-5">
                  <Input
                    label="Current password"
                    type="password"
                    value={passwords.current_password}
                    onChange={(e) => setPasswords({ ...passwords, current_password: e.target.value })}
                  />
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Input
                      label="New password"
                      type="password"
                      value={passwords.new_password}
                      onChange={(e) => setPasswords({ ...passwords, new_password: e.target.value })}
                    />
                    <Input
                      label="Confirm new password"
                      type="password"
                      value={passwords.confirm_password}
                      onChange={(e) => setPasswords({ ...passwords, confirm_password: e.target.value })}
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" variant="secondary" disabled={passwordMutation.isPending}>
                      {passwordMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                      Update password
                    </Button>
                  </div>
                </form>
              </Card>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  )
}
