import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Search, Filter, Calendar, FileText, Users, DollarSign, Settings, Bell, LogOut, ChevronDown, MoreVertical, Edit, Trash2, Download, Clock, CheckCircle, AlertTriangle, Loader2 } from 'lucide-react'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Textarea } from '../components/ui/Textarea'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { Dropdown } from '../components/ui/Dropdown'
import { useAuth } from '../contexts/AuthContext'
import { toast } from 'react-hot-toast'
import { cn, formatDate, formatCurrency } from '../lib/utils'
import { useNavigate, Link } from 'react-router-dom'
import type { Project } from '../types'

export const Dashboard: React.FC = () => {
  const { user, logout, refreshUser } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newProject, setNewProject] = useState({ title: '', original_request: '' })

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: async () => {
      const response = await api.get<Project[]>('/projects')
      return response.data
    },
    // Keep the client's brief list in sync with developer/admin activity.
    refetchInterval: 20000,
  })

  const createProjectMutation = useMutation({
    mutationFn: async (data: { title: string; original_request: string }) => {
      const response = await api.post<Project>('/projects', data)
      return response.data
    },
    onSuccess: (project) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      setShowCreateModal(false)
      setNewProject({ title: '', original_request: '' })
      navigate(`/brief-review/${project.id}`)
    },
  })

  const deleteProjectMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/projects/${id}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      toast.success('Project deleted')
    },
  })

  const [exportProjectId, setExportProjectId] = useState<string | null>(null)
  const [showExportModal, setShowExportModal] = useState(false)

  const exportMutation = useMutation({
    mutationFn: async ({ projectId, format }: { projectId: string; format: string }) => {
      const response = await api.post(`/export/${projectId}/${format}`, null, {
        responseType: 'blob',
      })
      return { blob: response.data, format }
    },
    onSuccess: ({ blob, format }) => {
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `brief_${format === 'markdown' ? 'md' : format}`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.URL.revokeObjectURL(url)
      toast.success(`${format.toUpperCase()} exported`)
      setShowExportModal(false)
      setExportProjectId(null)
    },
    onError: () => {
      toast.error('Export failed')
      setShowExportModal(false)
      setExportProjectId(null)
    },
  })

  const filteredProjects = projects
    .filter(p => p.title.toLowerCase().includes(searchQuery.toLowerCase()))
    .filter(p => statusFilter === 'all' || p.status === statusFilter)

  const statusLabels: Record<string, string> = {
    draft: 'Draft',
    review: 'Under Review',
    clarification: 'Clarification',
    planning: 'Planning',
    matching: 'Dev Matching',
    complete: 'Complete',
  }

  const statusColors: Record<string, 'confirmed' | 'unclear' | 'missing' | 'pending' | 'in_progress' | 'done' | 'blocked'> = {
    draft: 'pending',
    review: 'unclear',
    clarification: 'unclear',
    planning: 'in_progress',
    matching: 'in_progress',
    complete: 'confirmed',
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

  return (
    <div className="min-h-screen flex flex-col bg-bg-primary">
      <Header />
      
      <main className="flex-1 py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
            <div>
              <h1 className="text-display-sm font-bold text-text-primary">Dashboard</h1>
              <p className="text-body text-text-muted mt-1">Welcome back, {user?.full_name || user?.email?.split('@')[0]}!</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" onClick={() => navigate('/settings')}>
                <Settings className="w-4 h-4 mr-2" />
                Settings
              </Button>
              <Button variant="primary" onClick={() => setShowCreateModal(true)}>
                <Plus className="w-4 h-4 mr-2" />
                New Brief
              </Button>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <Card className="p-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-accent-gold/10 flex items-center justify-center text-accent-gold">
                  <FileText className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-heading-lg font-bold text-text-primary">{projects.length}</p>
                  <p className="text-body-sm text-text-muted">Total Briefs</p>
                </div>
              </div>
            </Card>
            <Card className="p-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500">
                  <Clock className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-heading-lg font-bold text-text-primary">
                    {projects.filter(p => p.status !== 'complete').length}
                  </p>
                  <p className="text-body-sm text-text-muted">Active Briefs</p>
                </div>
              </div>
            </Card>
            <Card className="p-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-warning/10 flex items-center justify-center text-warning">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-heading-lg font-bold text-text-primary">
                    {projects.filter(p => p.status === 'clarification').length}
                  </p>
                  <p className="text-body-sm text-text-muted">Awaiting Client</p>
                </div>
              </div>
            </Card>
            <Card className="p-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-success/10 flex items-center justify-center text-success">
                  <CheckCircle className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-heading-lg font-bold text-text-primary">
                    {projects.filter(p => p.status === 'complete').length}
                  </p>
                  <p className="text-body-sm text-text-muted">Completed</p>
                </div>
              </div>
            </Card>
          </div>

          {/* Search and Filters */}
          <Card className="mb-6">
            <div className="p-6">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" />
                  <input
                    type="text"
                    placeholder="Search briefs..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="input pl-10"
                  />
                </div>
                <Select
                  value={statusFilter}
                  onChange={(value) => setStatusFilter(value)}
                  options={[
                    { value: 'all', label: 'All Statuses' },
                    { value: 'draft', label: 'Draft' },
                    { value: 'review', label: 'Under Review' },
                    { value: 'clarification', label: 'Clarification' },
                    { value: 'planning', label: 'Planning' },
                    { value: 'matching', label: 'Dev Matching' },
                    { value: 'complete', label: 'Complete' },
                  ]}
                  placeholder="Filter by status"
                  className="w-48"
                />
              </div>
            </div>
          </Card>

          {/* Projects List */}
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border-light">
                    <th className="text-left px-6 py-4 font-semibold text-text-secondary">Brief</th>
                    <th className="text-left px-6 py-4 font-semibold text-text-secondary">Status</th>
                    <th className="text-left px-6 py-4 font-semibold text-text-secondary">Updated</th>
                    <th className="text-right px-6 py-4 font-semibold text-text-secondary">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProjects.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-6 py-12 text-center text-text-muted">
                        <FileText className="w-12 h-12 mx-auto text-border-light mb-4" />
                        <p className="text-body">No briefs found</p>
                        <p className="text-body-sm mt-1">{searchQuery || statusFilter !== 'all' ? 'Try adjusting your search or filter' : 'Create your first brief to get started'}</p>
                      </td>
                    </tr>
                  ) : (
                    filteredProjects.map((project) => (
                      <tr key={project.id} className="border-b border-border-light/50 hover:bg-bg-tertiary/50">
                        <td className="px-6 py-4">
                          <div>
                            <Link to={`/brief-review/${project.id}`} className="font-medium text-text-primary hover:text-accent-gold">
                              {project.title}
                            </Link>
                            <p className="text-body-sm text-text-muted truncate max-w-xs">{project.original_request}</p>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <Badge variant={statusColors[project.status] || 'pending'} dot>
                            {statusLabels[project.status] || project.status}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 text-body-sm text-text-muted">
                          {formatDate(project.updated_at)}
                        </td>
                        <td className="px-6 py-4">
                          <Dropdown
                            trigger={
                              <Button variant="ghost" size="sm" className="p-2">
                                <MoreVertical className="w-5 h-5" />
                              </Button>
                            }
                            options={[
                              { value: 'review', label: 'Review Brief', icon: <FileText className="w-4 h-4" /> },
                              { value: 'checklist', label: 'Checklist', icon: <CheckCircle className="w-4 h-4" /> },
                              { value: 'estimate', label: 'Estimate', icon: <DollarSign className="w-4 h-4" /> },
                              { value: 'consultation', label: 'Consultation', icon: <Users className="w-4 h-4" /> },
                              { value: 'export', label: 'Export', icon: <Download className="w-4 h-4" /> },
                              { value: 'delete', label: 'Delete', icon: <Trash2 className="w-4 h-4" />, danger: true },
                            ]}
                            onSelect={(action) => {
                              switch (action) {
                                case 'review':
                                  navigate(`/brief-review/${project.id}`)
                                  break
                                case 'checklist':
                                  navigate(`/checklist/${project.id}`)
                                  break
                                case 'estimate':
                                  navigate(`/developer-estimate/${project.id}`)
                                  break
                                case 'consultation':
                                  navigate(`/consultation/${project.id}`)
                                  break
                                case 'export':
                                  setExportProjectId(project.id)
                                  setShowExportModal(true)
                                  break
                                case 'delete':
                                  if (confirm('Delete this brief? This cannot be undone.')) {
                                    deleteProjectMutation.mutate(project.id)
                                  }
                                  break
                              }
                            }}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Empty state for new users */}
          {projects.length === 0 && (
            <Card className="mt-8 text-center py-16">
              <FileText className="w-16 h-16 mx-auto text-border-light mb-6" />
              <h2 className="text-heading-lg font-semibold text-text-primary mb-3">No briefs yet</h2>
              <p className="text-body text-text-muted mb-6 max-w-md mx-auto">
                Create your first brief by pasting a client request. We'll extract requirements, flag ambiguities, and generate a structured brief.
              </p>
              <Button size="lg" onClick={() => setShowCreateModal(true)}>
                <Plus className="w-4 h-4 mr-2" />
                Create Your First Brief
              </Button>
            </Card>
          )}
        </div>
      </main>

      <Footer />

      {/* Create Project Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create New Brief"
        description="Paste a client request and we'll analyze it for you"
        size="lg"
      >
        <div className="space-y-6">
          <Input
            label="Brief Title (optional)"
            value={newProject.title}
            onChange={(e) => setNewProject({ ...newProject, title: e.target.value })}
            placeholder="e.g., E-commerce Website Redesign"
          />
          <Textarea
            label="Client Request"
            value={newProject.original_request}
            onChange={(e) => setNewProject({ ...newProject, original_request: e.target.value })}
            placeholder="Paste the client's request here..."
            rows={8}
          />
          <div className="flex gap-3 justify-end">
            <Button variant="ghost" onClick={() => setShowCreateModal(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => createProjectMutation.mutate(newProject)}
              disabled={!newProject.original_request.trim() || createProjectMutation.isPending}
            >
              {createProjectMutation.isPending ? 'Creating...' : 'Create & Analyze'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Export Modal */}
      <Modal
        isOpen={showExportModal}
        onClose={() => { setShowExportModal(false); setExportProjectId(null); }}
        title="Export Brief"
        description="Choose a format to export your brief"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-body text-text-secondary">Select export format:</p>
          <div className="grid grid-cols-2 gap-3">
            {['pdf', 'docx', 'xlsx', 'markdown', 'csv'].map((format) => (
              <Button
                key={format}
                variant="outline"
                className="h-12"
                onClick={() => exportMutation.mutate({ projectId: exportProjectId!, format })}
                disabled={exportMutation.isPending}
              >
                {exportMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    Exporting...
                  </>
                ) : (
                  format.toUpperCase()
                )}
              </Button>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  )
}