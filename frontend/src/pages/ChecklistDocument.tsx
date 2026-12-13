import React, { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, GripVertical, Trash2, Edit, Save, X, Download, ArrowRight, ArrowLeft, Check, ChevronDown, ChevronUp } from 'lucide-react'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { Textarea } from '../components/ui/Textarea'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { Tabs, TabPanel } from '../components/ui/Tabs'
import { Dropdown } from '../components/ui/Dropdown'
import { TipTapEditor } from '../components/ui/TipTapEditor'
import { toast } from 'react-hot-toast'
import { cn, formatCurrency, copyToClipboard } from '../lib/utils'
import type { Project, ChecklistItem, Question } from '../types'

interface ChecklistDocumentProps {
  projectId: string
}

const ChecklistDocumentContent: React.FC<ChecklistDocumentProps> = ({ projectId }) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<'checklist' | 'document'>('checklist')
  const [editingItemId, setEditingItemId] = useState<string | null>(null)
  const [newItem, setNewItem] = useState({ title: '', description: '', priority: 0, estimated_hours: '' })
  const [documentContent, setDocumentContent] = useState('')
  const [showExportModal, setShowExportModal] = useState(false)

  const { data: project, isLoading } = useQuery({
    queryKey: ['projects', projectId],
    queryFn: async () => {
      const response = await api.get(`/projects/${projectId}`)
      return response.data
    },
    enabled: !!projectId,
  })

  const { data: checklistItems = [] } = useQuery({
    queryKey: ['checklist', projectId],
    queryFn: async () => {
      const response = await api.get(`/checklist/${projectId}`)
      return response.data
    },
    enabled: !!projectId,
    // Developer task updates and admin assignments appear without a refresh.
    refetchInterval: 15000,
  })

  // Sort by priority descending
  const sortedItems = [...checklistItems].sort((a, b) => b.priority - a.priority)

  const createItemMutation = useMutation({
    mutationFn: async (data: typeof newItem) => {
      const response = await api.post(`/checklist/${projectId}`, {
        ...data,
        project_id: projectId,
        estimated_hours: data.estimated_hours ? parseFloat(data.estimated_hours) : undefined,
      })
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklist', projectId] })
      setNewItem({ title: '', description: '', priority: 0, estimated_hours: '' })
      toast.success('Item added')
    },
  })

  const updateItemMutation = useMutation({
    mutationFn: async ({ itemId, data }: { itemId: string; data: Partial<ChecklistItem> }) => {
      const response = await api.patch(`/checklist/${projectId}/items/${itemId}`, data)
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklist', projectId] })
      setEditingItemId(null)
      toast.success('Item updated')
    },
  })

  const deleteItemMutation = useMutation({
    mutationFn: async (itemId: string) => {
      await api.delete(`/checklist/${projectId}/items/${itemId}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklist', projectId] })
      toast.success('Item deleted')
    },
  })

  const reorderMutation = useMutation({
    mutationFn: async (itemOrders: { id: string; priority: number }[]) => {
      await api.post(`/checklist/${projectId}/reorder`, { item_orders: itemOrders })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklist', projectId] })
    },
  })

  const exportMutation = useMutation({
    mutationFn: async (format: string) => {
      const response = await api.post(`/export/${projectId}/${format}`, null, {
        responseType: 'blob',
      })
      return { blob: response.data, format }
    },
    onSuccess: ({ blob, format }) => {
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${project?.title?.replace(/\s+/g, '_')}_brief.${format === 'markdown' ? 'md' : format}`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.URL.revokeObjectURL(url)
      toast.success(`${format.toUpperCase()} exported`)
      setShowExportModal(false)
    },
  })

  const handleDragStart = (e: React.DragEvent, itemId: string) => {
    e.dataTransfer.setData('itemId', itemId)
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }

  const handleDrop = (e: React.DragEvent, targetItemId: string) => {
    e.preventDefault()
    const draggedItemId = e.dataTransfer.getData('itemId')
    if (draggedItemId && draggedItemId !== targetItemId) {
      const draggedIndex = sortedItems.findIndex(item => item.id === draggedItemId)
      const targetIndex = sortedItems.findIndex(item => item.id === targetItemId)
      
      const newItems = [...sortedItems]
      const [draggedItem] = newItems.splice(draggedIndex, 1)
      newItems.splice(targetIndex, 0, draggedItem)
      
      const itemOrders = newItems.map((item, index) => ({
        id: item.id,
        priority: newItems.length - index,
      }))
      
      reorderMutation.mutate(itemOrders)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'done': return 'bg-success/10 text-success border-success/20'
      case 'in_progress': return 'bg-blue-500/10 text-blue-500 border-blue-500/20'
      case 'blocked': return 'bg-error/10 text-error border-error/20'
      default: return 'bg-text-muted/10 text-text-muted border-text-muted/20'
    }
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

  if (!project) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center">
          <Card className="max-w-md text-center">
            <h2 className="text-heading-lg font-semibold text-text-primary mb-2">Project not found</h2>
            <Link to="/dashboard">
              <Button>Go to Dashboard</Button>
            </Link>
          </Card>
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
              <nav className="flex items-center gap-2 text-body-sm text-text-muted mb-2" aria-label="Breadcrumb">
                <Link to="/dashboard" className="hover:text-accent-gold">Dashboard</Link>
                <span>/</span>
                <Link to={`/brief-review/${projectId}`} className="hover:text-accent-gold">Review</Link>
                <span>/</span>
                <span className="text-text-primary">Checklist & Document</span>
              </nav>
              <h1 className="text-display-sm font-bold text-text-primary">{project.title}</h1>
              <p className="text-body text-text-muted mt-1">
                {sortedItems.length} item{sortedItems.length !== 1 ? 's' : ''} • {sortedItems.filter(i => i.status === 'done').length} completed
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Dropdown
                trigger={
                  <Button variant="secondary" leftIcon={<Download className="w-4 h-4" />}>
                    Export
                  </Button>
                }
                options={[
                  { value: 'pdf', label: 'PDF' },
                  { value: 'docx', label: 'Word (DOCX)' },
                  { value: 'xlsx', label: 'Excel (XLSX)' },
                  { value: 'markdown', label: 'Markdown' },
                  { value: 'csv', label: 'CSV' },
                ]}
                onSelect={(format) => exportMutation.mutate(format)}
              />
              <Button variant="outline" onClick={() => navigate(`/brief-review/${projectId}`)}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Review
              </Button>
              <Button variant="primary" onClick={() => navigate(`/developer-estimate/${projectId}`)}>
                Continue to Estimate <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </div>

          {/* Tabs */}
          <Tabs tabs={[
            { value: 'checklist', label: 'Checklist', badge: sortedItems.length },
            { value: 'document', label: 'Document', badge: project.questions?.length || 0 },
          ]} activeTab={activeTab} onChange={(value) => setActiveTab(value as 'checklist' | 'document')} />

          {activeTab === 'checklist' && (
            <Card className="mt-6">
              {/* Add new item */}
              <div className="p-6 border-b border-border-light">
                <h3 className="text-heading-sm font-semibold text-text-primary mb-4">Add Checklist Item</h3>
                <div className="grid md:grid-cols-4 gap-4">
                  <Input
                    value={newItem.title}
                    onChange={(e) => setNewItem({ ...newItem, title: e.target.value })}
                    placeholder="Task title"
                    className="md:col-span-2"
                  />
                  <Input
                    type="number"
                    value={newItem.estimated_hours}
                    onChange={(e) => setNewItem({ ...newItem, estimated_hours: e.target.value })}
                    placeholder="Est. hours"
                  />
                  <Select
                    value={String(newItem.priority)}
                    onChange={(value) => setNewItem({ ...newItem, priority: parseInt(value) })}
                    options={[
                      { value: '100', label: 'Critical (100)' },
                      { value: '80', label: 'High (80)' },
                      { value: '60', label: 'Medium (60)' },
                      { value: '40', label: 'Low (40)' },
                      { value: '20', label: 'None (20)' },
                    ]}
                    placeholder="Priority"
                  />
                  <Button
                    onClick={() => createItemMutation.mutate(newItem)}
                    disabled={!newItem.title.trim() || createItemMutation.isPending}
                    className="h-10"
                  >
                    {createItemMutation.isPending ? 'Adding...' : 'Add Item'}
                  </Button>
                </div>
              </div>

              {/* Checklist items */}
              <div className="divide-y divide-border-light">
                {sortedItems.length === 0 ? (
                  <div className="p-12 text-center text-text-muted">
                    <Check className="w-12 h-12 mx-auto text-border-light mb-4" />
                    <p className="text-body">No checklist items yet</p>
                    <p className="text-body-sm mt-1">Add items above or generate from confirmed requirements</p>
                  </div>
                ) : (
                  sortedItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-4"
                      draggable
                      onDragStart={(e) => handleDragStart(e, item.id)}
                      onDragOver={handleDragOver}
                      onDrop={(e) => handleDrop(e, item.id)}
                    >
                      {editingItemId === item.id ? (
                        <div className="flex gap-4">
                          <Input
                            value={item.title}
                            onChange={(e) => updateItemMutation.mutate({ itemId: item.id, data: { title: e.target.value } })}
                            className="flex-1"
                          />
                          <Input
                            type="number"
                            value={item.estimated_hours || ''}
                            onChange={(e) => updateItemMutation.mutate({ itemId: item.id, data: { estimated_hours: parseFloat(e.target.value) || undefined } })}
                            placeholder="Hours"
                            className="w-24"
                          />
                          <Select
                            value={item.status}
                            onChange={(value) => updateItemMutation.mutate({ itemId: item.id, data: { status: value as any } })}
                            options={[
                              { value: 'pending', label: 'Pending' },
                              { value: 'in_progress', label: 'In Progress' },
                              { value: 'done', label: 'Done' },
                              { value: 'blocked', label: 'Blocked' },
                            ]}
                            className="w-36"
                          />
                          <Button variant="ghost" size="sm" onClick={() => updateItemMutation.mutate({ itemId: item.id, data: { description: item.description } })}>
                            <Save className="w-4 h-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setEditingItemId(null)}>
                            <X className="w-4 h-4" />
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-4">
                          <button
                            className="p-2 hover:bg-bg-tertiary rounded-lg transition-colors cursor-grab active:cursor-grabbing"
                            aria-label="Drag to reorder"
                          >
                            <GripVertical className="w-5 h-5 text-text-muted" />
                          </button>
                          <input
                            type="checkbox"
                            checked={item.status === 'done'}
                            onChange={() => updateItemMutation.mutate({ 
                              itemId: item.id, 
                              data: { status: item.status === 'done' ? 'pending' : 'done' } 
                            })}
                            className="checkbox w-5 h-5"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-text-primary truncate">{item.title}</span>
                              <Badge
                                variant={item.status as 'pending' | 'in_progress' | 'done' | 'blocked'}
                                className={cn(getStatusColor(item.status), 'text-caption')}
                              >
                                {item.status.replace('_', ' ')}
                              </Badge>
                              {item.priority > 0 && (
                                <Badge variant="default" className="text-caption">
                                  P{item.priority}
                                </Badge>
                              )}
                            </div>
                            {item.description && (
                              <p className="text-body-sm text-text-muted mt-1">{item.description}</p>
                            )}
                            {item.estimated_hours && (
                              <p className="text-body-sm text-text-muted mt-1">
                                Est. {item.estimated_hours}h
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <Button variant="ghost" size="sm" onClick={() => setEditingItemId(item.id)}>
                              <Edit className="w-4 h-4" />
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => deleteItemMutation.mutate(item.id)}>
                              <Trash2 className="w-4 h-4 text-error" />
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </Card>
          )}

          {activeTab === 'document' && (
            <Card className="mt-6">
              <TipTapEditor
                content={documentContent}
                onChange={setDocumentContent}
                placeholder="Edit the generated document..."
                className="min-h-[500px]"
              />
            </Card>
          )}
        </div>
      </main>

      <Footer />
    </div>
  )
}

export const ChecklistDocument: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>()
  if (!projectId) return null
  return <ChecklistDocumentContent projectId={projectId} />
}