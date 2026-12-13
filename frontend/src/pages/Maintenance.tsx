import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams, Link } from 'react-router-dom'
import { Plus, Calendar, Clock, Bell, CheckCircle, XCircle, Loader2, AlarmClock, Trash2, Edit, AlertTriangle, Filter } from 'lucide-react'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { Input } from '../components/ui/Input'
import { Textarea } from '../components/ui/Textarea'
import { Select } from '../components/ui/Select'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { toast } from 'react-hot-toast'
import { cn, formatDate, formatDateTime } from '../lib/utils'
import { MAINTENANCE_RECURRENCE } from '../lib/constants'
import type { MaintenanceReminder, Project } from '../types'

interface MaintenanceProps {
  projectId?: string
}

const MaintenanceContent: React.FC<MaintenanceProps> = ({ projectId: initialProjectId }) => {
  const { projectId } = useParams<{ projectId: string }>()
  const currentProjectId = initialProjectId || projectId
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null)
  const [newReminder, setNewReminder] = useState({
    project_id: '',
    title: '',
    description: '',
    due_date: new Date().toISOString().split('T')[0],
    recurrence: 'once' as const,
  })
  const [editData, setEditData] = useState({
    title: '',
    description: '',
    due_date: '',
    recurrence: 'once' as const,
    status: 'upcoming' as const,
  })

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: async () => {
      const response = await api.get<Project[]>('/projects')
      return response.data
    },
    enabled: !currentProjectId,
  })

  const { data: project } = useQuery({
    queryKey: ['projects', currentProjectId],
    queryFn: async () => {
      const response = await api.get(`/projects/${currentProjectId}`)
      return response.data
    },
    enabled: !!currentProjectId,
  })

  const { data: reminders = [], isLoading } = useQuery({
    queryKey: ['maintenance', currentProjectId, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams()
      if (currentProjectId) params.append('project_id', currentProjectId)
      if (statusFilter !== 'all') params.append('status', statusFilter)
      const response = await api.get(`/maintenance?${params.toString()}`)
      return response.data
    },
  })

  const createReminderMutation = useMutation({
    mutationFn: async (data: typeof newReminder) => {
      const projectId = currentProjectId || data.project_id
      if (!projectId) {
        throw new Error('Please select a project')
      }
      const response = await api.post('/maintenance', {
        title: data.title,
        description: data.description,
        due_date: data.due_date,
        recurrence: data.recurrence,
        project_id: projectId,
      })
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] })
      setShowCreateModal(false)
      setNewReminder({ project_id: '', title: '', description: '', due_date: new Date().toISOString().split('T')[0], recurrence: 'once' })
      toast.success('Reminder created')
    },
    onError: (error: any) => {
      const detail = error?.response?.data?.detail || error?.message || 'Failed to create reminder'
      toast.error(typeof detail === 'string' ? detail : 'Failed to create reminder')
    },
  })

  const updateReminderMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<MaintenanceReminder> }) => {
      const response = await api.patch(`/maintenance/${id}`, data)
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] })
      setEditingReminderId(null)
      toast.success('Reminder updated')
    },
  })

  const completeReminderMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post(`/maintenance/${id}/complete`)
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] })
      toast.success('Reminder completed')
    },
  })

  const snoozeReminderMutation = useMutation({
    mutationFn: async ({ id, days }: { id: string; days: number }) => {
      const response = await api.post(`/maintenance/${id}/snooze`, { days })
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] })
      toast.success('Reminder snoozed')
    },
  })

  const deleteReminderMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/maintenance/${id}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] })
      toast.success('Reminder deleted')
    },
  })

  const filteredReminders = reminders.filter(r => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false
    return true
  })

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-success/10 text-success border-success/20'
      case 'sent': return 'bg-blue-500/10 text-blue-500 border-blue-500/20'
      case 'snoozed': return 'bg-warning/10 text-warning border-warning/20'
      default: return 'bg-text-muted/10 text-text-muted border-text-muted/20'
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-bg-primary">
      <Header />
      
      <main className="flex-1 py-8">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="mb-8">
            <nav className="flex items-center gap-2 text-body-sm text-text-muted mb-4" aria-label="Breadcrumb">
              {currentProjectId && (
                <>
                  <Link to="/dashboard" className="hover:text-accent-gold">Dashboard</Link>
                  <span>/</span>
                  <Link to={`/brief-review/${currentProjectId}`} className="hover:text-accent-gold">Review</Link>
                  <span>/</span>
                </>
              )}
              <Link to="/maintenance" className="hover:text-accent-gold">Maintenance</Link>
            </nav>
            <div className="flex items-center gap-3">
              <h1 className="text-display-sm font-bold text-text-primary">Maintenance Reminders</h1>
              {currentProjectId && project && (
                <Badge variant="estimate" className="text-body-sm">{project.title}</Badge>
              )}
            </div>
            <p className="text-body text-text-muted mt-1">
              Set reminders for project maintenance, updates, renewals, and reviews.
            </p>
          </div>

          {/* Stats */}
          <div className="grid sm:grid-cols-4 gap-4 mb-6">
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center text-warning">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-heading-lg font-bold text-text-primary">
                    {reminders.filter(r => r.status === 'upcoming').length}
                  </p>
                  <p className="text-body-sm text-text-muted">Upcoming</p>
                </div>
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-500">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-heading-lg font-bold text-text-primary">
                    {reminders.filter(r => r.status === 'sent').length}
                  </p>
                  <p className="text-body-sm text-text-muted">Sent</p>
                </div>
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center text-success">
                  <CheckCircle className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-heading-lg font-bold text-text-primary">
                    {reminders.filter(r => r.status === 'completed').length}
                  </p>
                  <p className="text-body-sm text-text-muted">Completed</p>
                </div>
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-text-muted/10 flex items-center justify-center text-text-muted">
                  <AlarmClock className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-heading-lg font-bold text-text-primary">
                    {reminders.filter(r => r.status === 'snoozed').length}
                  </p>
                  <p className="text-body-sm text-text-muted">Snoozed</p>
                </div>
              </div>
            </Card>
          </div>

          {/* Filters and Create */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'all', label: 'All' },
                { value: 'upcoming', label: 'Upcoming' },
                { value: 'sent', label: 'Sent' },
                { value: 'completed', label: 'Completed' },
                { value: 'snoozed', label: 'Snoozed' },
              ]}
              placeholder="Filter by status"
              className="w-40"
            />
            <div className="flex-1" />
            <Button onClick={() => setShowCreateModal(true)} leftIcon={<Plus className="w-4 h-4" />}>
              New Reminder
            </Button>
          </div>

          {/* Reminders List */}
          <div className="space-y-4">
            {isLoading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <Card key={i} className="animate-pulse">
                    <div className="p-6 space-y-3">
                      <div className="h-6 bg-bg-tertiary rounded w-1/4" />
                      <div className="h-4 bg-bg-tertiary rounded w-3/4" />
                      <div className="h-4 bg-bg-tertiary rounded w-1/2" />
                    </div>
                  </Card>
                ))}
              </div>
            ) : filteredReminders.length === 0 ? (
              <Card className="text-center py-12">
                <Calendar className="w-12 h-12 mx-auto text-border-light mb-4" />
                <h3 className="text-heading-md font-semibold text-text-primary mb-2">No reminders</h3>
                <p className="text-body text-text-muted mb-4">Create your first maintenance reminder.</p>
                <Button onClick={() => setShowCreateModal(true)}>
                  <Plus className="w-4 h-4 mr-2" />
                  Create Reminder
                </Button>
              </Card>
            ) : (
              filteredReminders.map((reminder) => (
                <Card key={reminder.id} variant="interactive" className="p-6">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-accent-gold/10 flex items-center justify-center text-accent-gold flex-shrink-0">
                        <Calendar className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="flex items-center gap-3 mb-1">
                          <h3 className="font-semibold text-text-primary">{reminder.title}</h3>
                          <Badge variant={reminder.recurrence as 'once' | 'weekly' | 'monthly' | 'quarterly' | 'yearly'} className="text-caption">
                            {reminder.recurrence}
                          </Badge>
                          <Badge variant="default" className={cn('text-caption', getStatusColor(reminder.status))}>
                            {reminder.status}
                          </Badge>
                        </div>
                        {reminder.description && (
                          <p className="text-body-sm text-text-muted">{reminder.description}</p>
                        )}
                        <div className="flex items-center gap-4 text-body-sm text-text-muted mt-2">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-4 h-4" />
                            Due: {formatDate(reminder.due_date)}
                          </span>
                          {reminder.notified_at && (
                            <span className="flex items-center gap-1">
                              <Clock className="w-4 h-4" />
                              Notified: {formatDateTime(reminder.notified_at)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {reminder.status === 'upcoming' && (
                        <>
                          <Button variant="primary" size="sm" onClick={() => completeReminderMutation.mutate(reminder.id)}>
                            <CheckCircle className="w-4 h-4 mr-2" />
                            Complete
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => snoozeReminderMutation.mutate({ id: reminder.id, days: 7 })}>
                            <AlarmClock className="w-4 h-4 mr-2" />
                            Snooze 7d
                          </Button>
                        </>
                      )}
                      {reminder.status === 'sent' && (
                        <>
                          <Button variant="primary" size="sm" onClick={() => completeReminderMutation.mutate(reminder.id)}>
                            <CheckCircle className="w-4 h-4 mr-2" />
                            Complete
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => snoozeReminderMutation.mutate({ id: reminder.id, days: 7 })}>
                            <AlarmClock className="w-4 h-4 mr-2" />
                            Snooze 7d
                          </Button>
                        </>
                      )}
                      {reminder.status === 'snoozed' && (
                        <Button variant="primary" size="sm" onClick={() => completeReminderMutation.mutate(reminder.id)}>
                          <CheckCircle className="w-4 h-4 mr-2" />
                          Complete
                        </Button>
                      )}
                      <Button variant="ghost" size="sm" onClick={() => {
                        setEditingReminderId(reminder.id)
                        setEditData({
                          title: reminder.title,
                          description: reminder.description || '',
                          due_date: reminder.due_date.split('T')[0],
                          recurrence: reminder.recurrence,
                          status: reminder.status,
                        })
                      }}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => deleteReminderMutation.mutate(reminder.id)}>
                        <Trash2 className="w-4 h-4 text-error" />
                      </Button>
                    </div>
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>
      </main>

      <Footer />

      {/* Create Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create Maintenance Reminder"
        size="lg"
      >
        <form onSubmit={(e) => { e.preventDefault(); createReminderMutation.mutate(newReminder) }} className="space-y-6">
          {!currentProjectId && (
            <Select
              label="Project"
              value={newReminder.project_id}
              onChange={(value) => setNewReminder({ ...newReminder, project_id: value })}
              options={projects.map((p) => ({ value: p.id, label: p.title }))}
              placeholder="Select a project"
              required
            />
          )}
          <Input
            label="Title"
            value={newReminder.title}
            onChange={(e) => setNewReminder({ ...newReminder, title: e.target.value })}
            placeholder="e.g., SSL Certificate Renewal"
            required
          />
          <Textarea
            label="Description (optional)"
            value={newReminder.description}
            onChange={(e) => setNewReminder({ ...newReminder, description: e.target.value })}
            placeholder="Details about what needs to be done..."
            rows={3}
          />
          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              type="date"
              label="Due Date"
              value={newReminder.due_date}
              onChange={(e) => setNewReminder({ ...newReminder, due_date: e.target.value })}
              required
            />
            <Select
              label="Recurrence"
              value={newReminder.recurrence}
              onChange={(value) => setNewReminder({ ...newReminder, recurrence: value as any })}
              options={MAINTENANCE_RECURRENCE}
            />
          </div>
          <div className="flex gap-3 justify-end pt-4 border-t border-border-light">
            <Button variant="ghost" onClick={() => setShowCreateModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={createReminderMutation.isPending || (!currentProjectId && !newReminder.project_id)}>
              {createReminderMutation.isPending ? 'Creating...' : 'Create Reminder'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Modal */}
      {editingReminderId && (
        <Modal
          isOpen={!!editingReminderId}
          onClose={() => setEditingReminderId(null)}
          title="Edit Reminder"
          size="lg"
        >
          <form onSubmit={(e) => { e.preventDefault(); updateReminderMutation.mutate({ id: editingReminderId, data: editData }) }} className="space-y-6">
            <Input
              label="Title"
              value={editData.title}
              onChange={(e) => setEditData({ ...editData, title: e.target.value })}
              required
            />
            <Textarea
              label="Description"
              value={editData.description}
              onChange={(e) => setEditData({ ...editData, description: e.target.value })}
              rows={3}
            />
            <div className="grid sm:grid-cols-2 gap-4">
              <Input
                type="date"
                label="Due Date"
                value={editData.due_date}
                onChange={(e) => setEditData({ ...editData, due_date: e.target.value })}
                required
              />
              <Select
                label="Recurrence"
                value={editData.recurrence}
                onChange={(value) => setEditData({ ...editData, recurrence: value as any })}
                options={MAINTENANCE_RECURRENCE}
              />
            </div>
            <Select
              label="Status"
              value={editData.status}
              onChange={(value) => setEditData({ ...editData, status: value as any })}
              options={[
                { value: 'upcoming', label: 'Upcoming' },
                { value: 'sent', label: 'Sent' },
                { value: 'completed', label: 'Completed' },
                { value: 'snoozed', label: 'Snoozed' },
              ]}
            />
            <div className="flex gap-3 justify-end pt-4 border-t border-border-light">
              <Button variant="ghost" onClick={() => setEditingReminderId(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={updateReminderMutation.isPending}>
                {updateReminderMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}

export const Maintenance: React.FC = () => {
  return <MaintenanceContent />
}