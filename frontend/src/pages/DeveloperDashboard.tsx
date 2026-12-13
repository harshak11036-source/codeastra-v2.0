import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Briefcase,
  CheckCircle,
  Clock,
  Calendar,
  Code,
  ExternalLink,
  Loader2,
  Settings,
  User,
  XCircle,
  Save,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Select } from '../components/ui/Select'
import { Input } from '../components/ui/Input'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { useAuth } from '../contexts/AuthContext'
import { toast } from 'react-hot-toast'
import { formatDate, formatCurrency, cn } from '../lib/utils'

interface Assignment {
  id: string
  project_id: string
  project_title: string
  title: string
  description?: string
  status: string
  priority: number
  estimated_hours?: number
}

interface DeveloperConsultation {
  id: string
  project_id: string
  project_title: string
  client_name: string
  client_email: string
  preferred_date?: string
  preferred_time: string
  timezone: string
  status: string
  meeting_link?: string
  notes?: string
}

interface DeveloperOverview {
  profile: {
    id: string
    email: string
    full_name: string
    skill_level?: string
    hourly_rate_inr: number
    skills: string[]
    bio?: string
    phone?: string
    portfolio_url?: string
    linkedin_url?: string
    github_url?: string
    is_active: boolean
    created_at?: string
  }
  stats: {
    assignments: number
    pending: number
    in_progress: number
    done: number
    consultations: number
    upcoming_consultations: number
  }
  assignments: Assignment[]
  consultations: DeveloperConsultation[]
}

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
  { value: 'blocked', label: 'Blocked' },
]

const CONSULTATION_LABELS: Record<string, string> = {
  requested: 'Pending',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  declined: 'Declined',
}

const statusBadge = (status: string): 'confirmed' | 'unclear' | 'missing' | 'pending' | 'in_progress' | 'done' | 'blocked' => {
  if (status === 'done') return 'done'
  if (status === 'in_progress') return 'in_progress'
  if (status === 'blocked') return 'blocked'
  if (status === 'confirmed') return 'confirmed'
  if (status === 'declined' || status === 'cancelled') return 'missing'
  return 'pending'
}

interface ConsultationCardProps {
  consultation: DeveloperConsultation
  onUpdate: (id: string, payload: Record<string, string>) => void
  isPending: boolean
}

/** One meeting request with developer controls: accept/decline, reschedule,
 *  and a paste-able Meet/Zoom link. Every change is saved through the shared
 *  API so the client and admin see it on their next poll. */
const DeveloperConsultationCard: React.FC<ConsultationCardProps> = ({ consultation, onUpdate, isPending }) => {
  const [date, setDate] = useState(consultation.preferred_date ? consultation.preferred_date.slice(0, 10) : '')
  const [time, setTime] = useState(consultation.preferred_time || '')
  const [link, setLink] = useState(consultation.meeting_link || '')

  const reschedulePayload = () => {
    const payload: Record<string, string> = {}
    if (date && date !== (consultation.preferred_date || '').slice(0, 10)) payload.preferred_date = date
    if (time && time !== consultation.preferred_time) payload.preferred_time = time
    if (link.trim() !== (consultation.meeting_link || '')) payload.meeting_link = link.trim()
    return payload
  }

  return (
    <div className="rounded-xl border border-border-light p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-medium text-text-primary">{consultation.project_title}</p>
          <p className="text-body-sm text-text-muted mt-1">
            {consultation.client_name || 'Client'}
            {consultation.client_email ? ` · ${consultation.client_email}` : ''}
          </p>
        </div>
        <Badge variant={statusBadge(consultation.status)}>
          {CONSULTATION_LABELS[consultation.status] || consultation.status}
        </Badge>
      </div>
      <div className="flex flex-wrap items-center gap-4 mt-3 text-body-sm text-text-secondary">
        {consultation.preferred_date && (
          <span className="inline-flex items-center gap-1">
            <Calendar className="w-4 h-4" />
            {formatDate(consultation.preferred_date)} · {consultation.preferred_time}
          </span>
        )}
        {consultation.meeting_link && (
          <a
            href={consultation.meeting_link}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-accent-gold hover:underline"
          >
            Meeting link <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
      {consultation.notes && (
        <p className="text-body-sm text-text-muted mt-2">{consultation.notes}</p>
      )}

      {(consultation.status === 'requested' || consultation.status === 'confirmed') && (
        <div className="mt-4 pt-4 border-t border-border-light space-y-3">
          <div className="grid sm:grid-cols-3 gap-3">
            <Input
              type="date"
              label="Reschedule date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <Input
              type="time"
              label="Time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
            <Input
              label="Meeting link (Meet/Zoom)"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://meet.google.com/..."
            />
          </div>
          <div className="flex flex-wrap gap-3">
            {consultation.status === 'requested' && (
              <>
                <Button
                  size="sm"
                  disabled={isPending}
                  onClick={() => onUpdate(consultation.id, { status: 'confirmed', ...reschedulePayload() })}
                >
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Accept
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={isPending}
                  onClick={() => onUpdate(consultation.id, { status: 'declined' })}
                >
                  <XCircle className="w-4 h-4 mr-2 text-error" />
                  Decline
                </Button>
              </>
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={isPending || Object.keys(reschedulePayload()).length === 0}
              onClick={() => onUpdate(consultation.id, reschedulePayload())}
            >
              <Save className="w-4 h-4 mr-2" />
              Save reschedule / link
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

export const DeveloperDashboard: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  // Poll the shared API so new client meeting requests and admin assignments
  // appear without a page refresh.
  const { data, isLoading } = useQuery<DeveloperOverview>({
    queryKey: ['developer-overview'],
    queryFn: async () => (await api.get('/developer/overview')).data,
    refetchInterval: 15000,
  })

  const statusMutation = useMutation({
    mutationFn: async ({ itemId, status }: { itemId: string; status: string }) => {
      await api.patch(`/developer/assignments/${itemId}`, { status })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['developer-overview'] })
      toast.success('Assignment updated')
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || 'Could not update assignment')
    },
  })

  const consultationMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: Record<string, string> }) => {
      await api.patch(`/developer/consultations/${id}`, payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['developer-overview'] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      toast.success('Meeting updated — the client has been notified')
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || 'Could not update the meeting')
    },
  })

  const handleConsultationUpdate = (id: string, payload: Record<string, string>) => {
    consultationMutation.mutate({ id, payload })
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-accent-gold border-t-transparent" />
        </main>
        <Footer />
      </div>
    )
  }

  const stats = data?.stats
  const profile = data?.profile
  const assignments = data?.assignments || []
  const consultations = data?.consultations || []

  const statCards = [
    { label: 'Assigned tasks', value: stats?.assignments ?? 0, icon: <Briefcase className="w-6 h-6" />, color: 'bg-accent-gold/10 text-accent-gold' },
    { label: 'In progress', value: stats?.in_progress ?? 0, icon: <Clock className="w-6 h-6" />, color: 'bg-blue-500/10 text-blue-500' },
    { label: 'Completed', value: stats?.done ?? 0, icon: <CheckCircle className="w-6 h-6" />, color: 'bg-success/10 text-success' },
    { label: 'Upcoming consults', value: stats?.upcoming_consultations ?? 0, icon: <Calendar className="w-6 h-6" />, color: 'bg-warning/10 text-warning' },
  ]

  return (
    <div className="min-h-screen flex flex-col bg-bg-primary">
      <Header />

      <main className="flex-1 py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
            <div>
              <div className="flex items-center gap-2">
                <Code className="w-6 h-6 text-accent-gold" />
                <h1 className="text-display-sm font-bold text-text-primary">Developer workspace</h1>
              </div>
              <p className="text-body text-text-muted mt-1">
                Welcome back, {user?.full_name || user?.email?.split('@')[0]}!
              </p>
            </div>
            <div className="flex gap-3">
              <Button variant="secondary" onClick={() => navigate('/settings')}>
                <Settings className="w-4 h-4 mr-2" />
                Profile settings
              </Button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            {statCards.map((card) => (
              <Card key={card.label} className="p-6">
                <div className="flex items-center gap-4">
                  <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center', card.color)}>
                    {card.icon}
                  </div>
                  <div>
                    <p className="text-heading-lg font-bold text-text-primary">{card.value}</p>
                    <p className="text-body-sm text-text-muted">{card.label}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <Card>
                <div className="p-6 border-b border-border-light">
                  <h2 className="text-heading-md font-semibold text-text-primary">My assignments</h2>
                  <p className="text-body-sm text-text-muted mt-1">
                    Tasks assigned to you across client briefs.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-border-light">
                        <th className="text-left px-6 py-4 font-semibold text-text-secondary">Task</th>
                        <th className="text-left px-6 py-4 font-semibold text-text-secondary">Brief</th>
                        <th className="text-left px-6 py-4 font-semibold text-text-secondary">Hours</th>
                        <th className="text-left px-6 py-4 font-semibold text-text-secondary">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {assignments.length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-6 py-12 text-center text-text-muted">
                            <Briefcase className="w-12 h-12 mx-auto text-border-light mb-4" />
                            <p>No assignments yet</p>
                            <p className="text-body-sm mt-1">New work will appear here when a client brief assigns you a task.</p>
                          </td>
                        </tr>
                      )}
                      {assignments.map((assignment) => (
                        <tr key={assignment.id} className="border-b border-border-light/50 hover:bg-bg-tertiary/50">
                          <td className="px-6 py-4">
                            <p className="font-medium text-text-primary">{assignment.title}</p>
                            {assignment.description && (
                              <p className="text-body-sm text-text-muted mt-0.5">{assignment.description}</p>
                            )}
                          </td>
                          <td className="px-6 py-4 text-body-sm text-text-secondary">{assignment.project_title}</td>
                          <td className="px-6 py-4 text-body-sm text-text-muted">
                            {assignment.estimated_hours ?? '—'}
                          </td>
                          <td className="px-6 py-4">
                            <Select
                              value={assignment.status}
                              onChange={(value) => statusMutation.mutate({ itemId: assignment.id, status: value })}
                              options={STATUS_OPTIONS}
                              className="w-36"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <Card>
                <div className="p-6 border-b border-border-light">
                  <h2 className="text-heading-md font-semibold text-text-primary">Consultations</h2>
                  <p className="text-body-sm text-text-muted mt-1">
                    Calls booked by clients against your profile. Accept, decline, reschedule, or paste a meeting link.
                  </p>
                </div>
                <div className="p-6 space-y-3">
                  {consultations.length === 0 && (
                    <div className="text-center py-8 text-text-muted">
                      <Calendar className="w-10 h-10 mx-auto text-border-light mb-3" />
                      <p>No consultations booked yet</p>
                    </div>
                  )}
                  {consultations.map((consultation) => (
                    <DeveloperConsultationCard
                      key={consultation.id}
                      consultation={consultation}
                      onUpdate={handleConsultationUpdate}
                      isPending={consultationMutation.isPending}
                    />
                  ))}
                </div>
              </Card>
            </div>

            <div className="space-y-6">
              <Card className="p-6">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 rounded-full bg-accent-gold flex items-center justify-center text-bg-primary font-semibold text-heading-md">
                    {(profile?.full_name || user?.full_name || 'D').charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h2 className="font-semibold text-text-primary">{profile?.full_name}</h2>
                    <p className="text-body-sm text-text-muted capitalize">{profile?.skill_level} developer</p>
                  </div>
                </div>
                <div className="space-y-3 text-body-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-text-secondary">Hourly rate</span>
                    <span className="font-medium text-text-primary">
                      {formatCurrency(profile?.hourly_rate_inr || 0)}/hr
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-text-secondary">Status</span>
                    <span className={profile?.is_active ? 'text-success' : 'text-error'}>
                      {profile?.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>
                {(profile?.skills || []).length > 0 && (
                  <div className="mt-4">
                    <p className="text-caption text-text-muted uppercase tracking-wide mb-2">Skills</p>
                    <div className="flex flex-wrap gap-2">
                      {profile?.skills.map((skill) => (
                        <span key={skill} className="px-2.5 py-1 rounded-lg bg-bg-tertiary text-caption text-text-secondary">
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {profile?.bio && (
                  <p className="text-body-sm text-text-muted mt-4">{profile.bio}</p>
                )}
                <Button variant="outline" className="w-full mt-5" onClick={() => navigate('/settings')}>
                  <User className="w-4 h-4 mr-2" />
                  Edit profile
                </Button>
              </Card>

              <Card className="p-6">
                <h2 className="font-semibold text-text-primary mb-3">Quick tips</h2>
                <ul className="space-y-3 text-body-sm text-text-muted">
                  <li>Keep your skills and hourly rate current so matching stays accurate.</li>
                  <li>Update task status as you work so clients see progress.</li>
                  <li>Join consultations from the meeting link when provided.</li>
                </ul>
              </Card>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}
