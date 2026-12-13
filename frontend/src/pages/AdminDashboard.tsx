import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Users,
  Code,
  FileText,
  Calendar,
  MessageSquare,
  Shield,
  Search,
  Loader2,
  CheckCircle,
  XCircle,
  Eye,
} from 'lucide-react'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { useAuth } from '../contexts/AuthContext'
import { toast } from 'react-hot-toast'
import { formatDate, formatCurrency, cn } from '../lib/utils'

type Tab = 'overview' | 'users' | 'developers' | 'projects' | 'consultations'

interface AdminStats {
  users: { total: number; clients: number; admins: number }
  developers: { total: number; active: number }
  projects: { total: number; by_status: Record<string, number> }
  consultations: { total: number; open: number }
  feedback: { total: number; open: number }
}

interface AdminUser {
  id: string
  email: string
  full_name: string
  role: 'client' | 'admin'
  company?: string
  created_at?: string
}

interface AdminDeveloper {
  id: string
  email: string
  full_name: string
  skill_level?: string
  hourly_rate_inr: number
  skills: string[]
  is_active: boolean
  created_at?: string
  assigned_items: number
  consultations: number
}

interface AdminProject {
  id: string
  title: string
  status: string
  owner_name: string
  owner_email: string
  created_at?: string
  updated_at?: string
}

interface AdminConsultation {
  id: string
  project_id: string
  project_title: string
  client_name: string
  client_email: string
  developer_name?: string
  developer_email?: string
  preferred_date?: string
  preferred_time: string
  status: string
  meeting_link?: string
  created_at?: string
}

const TABS: Array<{ value: Tab; label: string; icon: React.ReactNode }> = [
  { value: 'overview', label: 'Overview', icon: <Shield className="w-4 h-4" /> },
  { value: 'users', label: 'Users', icon: <Users className="w-4 h-4" /> },
  { value: 'developers', label: 'Developers', icon: <Code className="w-4 h-4" /> },
  { value: 'projects', label: 'Briefs', icon: <FileText className="w-4 h-4" /> },
  { value: 'consultations', label: 'Consultations', icon: <Calendar className="w-4 h-4" /> },
]

const STATUS_COLORS: Record<string, 'confirmed' | 'unclear' | 'missing' | 'pending' | 'in_progress' | 'done' | 'blocked'> = {
  draft: 'pending',
  review: 'unclear',
  clarification: 'unclear',
  planning: 'in_progress',
  matching: 'in_progress',
  complete: 'confirmed',
}

export const AdminDashboard: React.FC = () => {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<Tab>('overview')
  const [userSearch, setUserSearch] = useState('')
  const [userRoleFilter, setUserRoleFilter] = useState('all')
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)

  // All admin queries poll the shared API so client and developer activity
  // (new briefs, meeting requests, task updates) appears without a refresh.
  const { data: stats } = useQuery<AdminStats>({
    queryKey: ['admin-stats'],
    queryFn: async () => (await api.get('/admin/stats')).data,
    refetchInterval: 20000,
  })

  const { data: users = [], isLoading: usersLoading } = useQuery<AdminUser[]>({
    queryKey: ['admin-users'],
    queryFn: async () => (await api.get('/admin/users')).data,
    refetchInterval: 20000,
  })

  const { data: developers = [], isLoading: devsLoading } = useQuery<AdminDeveloper[]>({
    queryKey: ['admin-developers'],
    queryFn: async () => (await api.get('/admin/developers')).data,
    refetchInterval: 20000,
  })

  const { data: projects = [], isLoading: projectsLoading } = useQuery<AdminProject[]>({
    queryKey: ['admin-projects'],
    queryFn: async () => (await api.get('/admin/projects')).data,
    refetchInterval: 20000,
  })

  const { data: consultations = [], isLoading: consultationsLoading } = useQuery<AdminConsultation[]>({
    queryKey: ['admin-consultations'],
    queryFn: async () => (await api.get('/admin/consultations')).data,
    refetchInterval: 15000,
  })

  const { data: projectDetail, isLoading: detailLoading } = useQuery<any>({
    queryKey: ['admin-project-detail', selectedProjectId],
    queryFn: async () => (await api.get(`/admin/projects/${selectedProjectId}`)).data,
    enabled: !!selectedProjectId,
  })

  const roleMutation = useMutation({
    mutationFn: async ({ id, role }: { id: string; role: string }) => {
      await api.patch(`/admin/users/${id}`, { role })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] })
      toast.success('User role updated')
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || 'Could not update role')
    },
  })

  const developerMutation = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      await api.patch(`/admin/developers/${id}`, { is_active })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-developers'] })
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] })
      toast.success('Developer updated')
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || 'Could not update developer')
    },
  })

  const consultationMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      await api.patch(`/admin/consultations/${id}`, { status })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-consultations'] })
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] })
      toast.success('Meeting updated — client and developer have been notified')
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || 'Could not update the meeting')
    },
  })

  const assignMutation = useMutation({
    mutationFn: async ({ itemId, developerId }: { itemId: string; developerId: string }) => {
      await api.patch(`/admin/assignments/${itemId}`, { assigned_dev_id: developerId })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-project-detail', selectedProjectId] })
      queryClient.invalidateQueries({ queryKey: ['admin-developers'] })
      toast.success('Developer assigned — they and the client have been notified')
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || 'Could not assign the developer')
    },
  })

  const filteredUsers = users
    .filter((u) => userRoleFilter === 'all' || u.role === userRoleFilter)
    .filter((u) => {
      const query = userSearch.trim().toLowerCase()
      if (!query) return true
      return (
        u.email.toLowerCase().includes(query) ||
        (u.full_name || '').toLowerCase().includes(query)
      )
    })

  const statCards = [
    { label: 'Total users', value: stats?.users.total ?? 0, icon: <Users className="w-6 h-6" />, color: 'bg-accent-gold/10 text-accent-gold' },
    { label: 'Developers', value: stats?.developers.total ?? 0, icon: <Code className="w-6 h-6" />, color: 'bg-blue-500/10 text-blue-500' },
    { label: 'Briefs', value: stats?.projects.total ?? 0, icon: <FileText className="w-6 h-6" />, color: 'bg-success/10 text-success' },
    { label: 'Consultations', value: stats?.consultations.total ?? 0, icon: <Calendar className="w-6 h-6" />, color: 'bg-warning/10 text-warning' },
    { label: 'Open feedback', value: stats?.feedback.open ?? 0, icon: <MessageSquare className="w-6 h-6" />, color: 'bg-purple-500/10 text-purple-500' },
    { label: 'Admins', value: stats?.users.admins ?? 0, icon: <Shield className="w-6 h-6" />, color: 'bg-error/10 text-error' },
  ]

  return (
    <div className="min-h-screen flex flex-col bg-bg-primary">
      <Header />

      <main className="flex-1 py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
            <div>
              <div className="flex items-center gap-2">
                <Shield className="w-6 h-6 text-accent-gold" />
                <h1 className="text-display-sm font-bold text-text-primary">Admin console</h1>
              </div>
              <p className="text-body text-text-muted mt-1">
                Company-wide access for {user?.full_name || user?.email}
              </p>
            </div>
            <Badge variant="confirmed">Owner access</Badge>
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap gap-2 mb-8">
            {TABS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setTab(item.value)}
                className={cn(
                  'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-body-sm font-medium transition-colors',
                  tab === item.value
                    ? 'bg-accent-gold text-bg-primary'
                    : 'bg-bg-secondary text-text-secondary hover:text-text-primary border border-border-light'
                )}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'overview' && (
            <>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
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

              <div className="grid lg:grid-cols-2 gap-6">
                <Card className="p-6">
                  <h2 className="text-heading-md font-semibold text-text-primary mb-4">Briefs by status</h2>
                  <div className="space-y-3">
                    {Object.entries(stats?.projects.by_status || {}).map(([status, count]) => (
                      <div key={status} className="flex items-center justify-between">
                        <span className="text-body-sm text-text-secondary capitalize">{status}</span>
                        <span className="text-body-sm font-medium text-text-primary">{count}</span>
                      </div>
                    ))}
                    {Object.keys(stats?.projects.by_status || {}).length === 0 && (
                      <p className="text-body-sm text-text-muted">No briefs yet.</p>
                    )}
                  </div>
                </Card>

                <Card className="p-6">
                  <h2 className="text-heading-md font-semibold text-text-primary mb-4">Platform summary</h2>
                  <div className="space-y-3 text-body-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-text-secondary">Client accounts</span>
                      <span className="font-medium text-text-primary">{stats?.users.clients ?? 0}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-text-secondary">Active developers</span>
                      <span className="font-medium text-text-primary">
                        {stats?.developers.active ?? 0} / {stats?.developers.total ?? 0}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-text-secondary">Open consultations</span>
                      <span className="font-medium text-text-primary">{stats?.consultations.open ?? 0}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-text-secondary">Feedback items</span>
                      <span className="font-medium text-text-primary">{stats?.feedback.total ?? 0}</span>
                    </div>
                  </div>
                </Card>
              </div>
            </>
          )}

          {tab === 'users' && (
            <Card>
              <div className="p-6 flex flex-col sm:flex-row gap-4 border-b border-border-light">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" />
                  <input
                    type="text"
                    placeholder="Search users..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    className="input pl-10"
                  />
                </div>
                <Select
                  value={userRoleFilter}
                  onChange={setUserRoleFilter}
                  options={[
                    { value: 'all', label: 'All roles' },
                    { value: 'client', label: 'Clients' },
                    { value: 'admin', label: 'Admins' },
                  ]}
                  className="w-44"
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border-light">
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">User</th>
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">Role</th>
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">Joined</th>
                      <th className="text-right px-6 py-4 font-semibold text-text-secondary">Access</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersLoading && (
                      <tr><td colSpan={4} className="px-6 py-12 text-center text-text-muted"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></td></tr>
                    )}
                    {!usersLoading && filteredUsers.length === 0 && (
                      <tr><td colSpan={4} className="px-6 py-12 text-center text-text-muted">No users found</td></tr>
                    )}
                    {filteredUsers.map((row) => (
                      <tr key={row.id} className="border-b border-border-light/50 hover:bg-bg-tertiary/50">
                        <td className="px-6 py-4">
                          <p className="font-medium text-text-primary">{row.full_name || 'Unnamed user'}</p>
                          <p className="text-body-sm text-text-muted">{row.email}</p>
                        </td>
                        <td className="px-6 py-4">
                          <Badge variant={row.role === 'admin' ? 'confirmed' : 'pending'}>
                            {row.role === 'admin' ? 'Admin / Owner' : 'Client'}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 text-body-sm text-text-muted">
                          {row.created_at ? formatDate(row.created_at) : '—'}
                        </td>
                        <td className="px-6 py-4 text-right">
                          {row.id === user?.id ? (
                            <span className="text-caption text-text-muted">You</span>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={roleMutation.isPending}
                              onClick={() =>
                                roleMutation.mutate({
                                  id: row.id,
                                  role: row.role === 'admin' ? 'client' : 'admin',
                                })
                              }
                            >
                              {row.role === 'admin' ? 'Make client' : 'Make admin'}
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === 'developers' && (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border-light">
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">Developer</th>
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">Skills</th>
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">Rate</th>
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">Workload</th>
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">Status</th>
                      <th className="text-right px-6 py-4 font-semibold text-text-secondary">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {devsLoading && (
                      <tr><td colSpan={6} className="px-6 py-12 text-center text-text-muted"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></td></tr>
                    )}
                    {!devsLoading && developers.length === 0 && (
                      <tr><td colSpan={6} className="px-6 py-12 text-center text-text-muted">No developers found</td></tr>
                    )}
                    {developers.map((dev) => (
                      <tr key={dev.id} className="border-b border-border-light/50 hover:bg-bg-tertiary/50">
                        <td className="px-6 py-4">
                          <p className="font-medium text-text-primary">{dev.full_name}</p>
                          <p className="text-body-sm text-text-muted">{dev.email}</p>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap gap-1">
                            {(dev.skills || []).slice(0, 4).map((skill) => (
                              <span key={skill} className="px-2 py-0.5 rounded bg-bg-tertiary text-caption text-text-secondary">{skill}</span>
                            ))}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-body-sm text-text-secondary">{formatCurrency(dev.hourly_rate_inr)}/hr</td>
                        <td className="px-6 py-4 text-body-sm text-text-secondary">
                          {dev.assigned_items} tasks · {dev.consultations} consults
                        </td>
                        <td className="px-6 py-4">
                          {dev.is_active ? (
                            <span className="inline-flex items-center gap-1 text-body-sm text-success"><CheckCircle className="w-4 h-4" />Active</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-body-sm text-error"><XCircle className="w-4 h-4" />Inactive</span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={developerMutation.isPending}
                            onClick={() => developerMutation.mutate({ id: dev.id, is_active: !dev.is_active })}
                          >
                            {dev.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === 'projects' && (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border-light">
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">Brief</th>
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">Owner</th>
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">Status</th>
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">Updated</th>
                      <th className="text-right px-6 py-4 font-semibold text-text-secondary">View</th>
                    </tr>
                  </thead>
                  <tbody>
                    {projectsLoading && (
                      <tr><td colSpan={5} className="px-6 py-12 text-center text-text-muted"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></td></tr>
                    )}
                    {!projectsLoading && projects.length === 0 && (
                      <tr><td colSpan={5} className="px-6 py-12 text-center text-text-muted">No briefs found</td></tr>
                    )}
                    {projects.map((project) => (
                      <tr key={project.id} className="border-b border-border-light/50 hover:bg-bg-tertiary/50">
                        <td className="px-6 py-4 font-medium text-text-primary">{project.title}</td>
                        <td className="px-6 py-4">
                          <p className="text-body-sm text-text-primary">{project.owner_name || 'Unknown'}</p>
                          <p className="text-caption text-text-muted">{project.owner_email}</p>
                        </td>
                        <td className="px-6 py-4">
                          <Badge variant={STATUS_COLORS[project.status] || 'pending'} dot>
                            {project.status}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 text-body-sm text-text-muted">
                          {project.updated_at ? formatDate(project.updated_at) : '—'}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <Button variant="ghost" size="sm" onClick={() => setSelectedProjectId(project.id)}>
                            <Eye className="w-4 h-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === 'consultations' && (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border-light">
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">Project</th>
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">Client</th>
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">Developer</th>
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">When</th>
                      <th className="text-left px-6 py-4 font-semibold text-text-secondary">Status</th>
                      <th className="text-right px-6 py-4 font-semibold text-text-secondary">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {consultationsLoading && (
                      <tr><td colSpan={6} className="px-6 py-12 text-center text-text-muted"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></td></tr>
                    )}
                    {!consultationsLoading && consultations.length === 0 && (
                      <tr><td colSpan={6} className="px-6 py-12 text-center text-text-muted">No consultations booked</td></tr>
                    )}
                    {consultations.map((consultation) => (
                      <tr key={consultation.id} className="border-b border-border-light/50 hover:bg-bg-tertiary/50">
                        <td className="px-6 py-4 font-medium text-text-primary">{consultation.project_title}</td>
                        <td className="px-6 py-4">
                          <p className="text-body-sm text-text-primary">{consultation.client_name || 'Unknown'}</p>
                          <p className="text-caption text-text-muted">{consultation.client_email}</p>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-body-sm text-text-primary">{consultation.developer_name || 'Unassigned'}</p>
                          <p className="text-caption text-text-muted">{consultation.developer_email || ''}</p>
                        </td>
                        <td className="px-6 py-4 text-body-sm text-text-muted">
                          {consultation.preferred_date
                            ? `${formatDate(consultation.preferred_date)} · ${consultation.preferred_time}`
                            : consultation.preferred_time}
                          {consultation.meeting_link && (
                            <a
                              href={consultation.meeting_link}
                              target="_blank"
                              rel="noreferrer"
                              className="block text-caption text-accent-gold hover:underline mt-1"
                            >
                              Meeting link
                            </a>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <Badge variant={consultation.status === 'completed' || consultation.status === 'confirmed' ? 'confirmed' : consultation.status === 'declined' || consultation.status === 'cancelled' ? 'missing' : 'pending'}>
                            {consultation.status === 'requested' ? 'pending' : consultation.status}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex justify-end gap-2">
                            {consultation.status === 'requested' && (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={consultationMutation.isPending}
                                  onClick={() => consultationMutation.mutate({ id: consultation.id, status: 'confirmed' })}
                                >
                                  <CheckCircle className="w-4 h-4 mr-1" />
                                  Approve
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={consultationMutation.isPending}
                                  onClick={() => consultationMutation.mutate({ id: consultation.id, status: 'declined' })}
                                >
                                  <XCircle className="w-4 h-4 mr-1 text-error" />
                                  Reject
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      </main>

      <Footer />

      <Modal
        isOpen={!!selectedProjectId}
        onClose={() => setSelectedProjectId(null)}
        title={projectDetail?.title || 'Brief details'}
        description={projectDetail ? `Owner: ${projectDetail.owner?.name || 'Unknown'} (${projectDetail.owner?.email || ''})` : undefined}
        size="lg"
      >
        {detailLoading || !projectDetail ? (
          <div className="py-12 text-center"><Loader2 className="w-8 h-8 animate-spin mx-auto text-accent-gold" /></div>
        ) : (
          <div className="space-y-6 max-h-[65vh] overflow-y-auto pr-1">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <Badge variant={STATUS_COLORS[projectDetail.status] || 'pending'} dot>
                  {projectDetail.status}
                </Badge>
              </div>
              <h3 className="font-semibold text-text-primary mb-1">Original request</h3>
              <p className="text-body-sm text-text-secondary whitespace-pre-wrap">{projectDetail.original_request}</p>
            </div>

            {projectDetail.extracted_items?.length > 0 && (
              <div>
                <h3 className="font-semibold text-text-primary mb-2">Extracted requirements</h3>
                <div className="space-y-2">
                  {projectDetail.extracted_items.map((item: any) => (
                    <div key={item.id} className="rounded-lg bg-bg-tertiary p-3">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-caption uppercase tracking-wide text-accent-gold">{item.category}</span>
                        <span className="text-caption text-text-muted">· {item.label}</span>
                      </div>
                      <p className="text-body-sm text-text-secondary">{item.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {projectDetail.checklist_items?.length > 0 && (
              <div>
                <h3 className="font-semibold text-text-primary mb-2">Checklist</h3>
                <div className="space-y-2">
                  {projectDetail.checklist_items.map((item: any) => (
                    <div key={item.id} className="rounded-lg bg-bg-tertiary p-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-body-sm text-text-primary">{item.title}</p>
                          {item.description && <p className="text-caption text-text-muted">{item.description}</p>}
                        </div>
                        <span className="text-caption text-text-secondary">{item.status}</span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <Select
                          value={item.assigned_dev_id || ''}
                          onChange={(developerId) => {
                            if (developerId) {
                              assignMutation.mutate({ itemId: item.id, developerId })
                            }
                          }}
                          options={developers.map((dev) => ({ value: dev.id, label: dev.full_name }))}
                          placeholder={item.assigned_developer_name ? `Assigned: ${item.assigned_developer_name}` : 'Assign developer'}
                          className="w-56"
                        />
                        {item.assigned_developer_name && (
                          <span className="text-caption text-text-muted">Current: {item.assigned_developer_name}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {projectDetail.questions?.length > 0 && (
              <div>
                <h3 className="font-semibold text-text-primary mb-2">Client questions</h3>
                <div className="space-y-2">
                  {projectDetail.questions.map((question: any) => (
                    <div key={question.id} className="rounded-lg bg-bg-tertiary p-3">
                      <p className="text-body-sm text-text-primary">{question.question_text}</p>
                      <p className="text-caption text-text-muted mt-1">
                        {question.answer ? `Answer: ${question.answer}` : 'Not answered yet'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
