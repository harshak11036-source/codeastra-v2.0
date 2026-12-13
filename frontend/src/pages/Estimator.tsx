import React, { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2, Copy, Download, Calculator, Briefcase, Users, Clock, DollarSign, ArrowLeft, ArrowRight, Loader2, HelpCircle, Check, X, Edit } from 'lucide-react'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Dropdown } from '../components/ui/Dropdown'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { Modal } from '../components/ui/Modal'
import { toast } from 'react-hot-toast'
import { cn, formatCurrency } from '../lib/utils'
import type { Project, EstimatorConfig, EstimatorBreakdownResponse } from '../types'

interface EstimatorProps {
  projectId: string
}

const EstimatorContent: React.FC<EstimatorProps> = ({ projectId }) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [editingConfigId, setEditingConfigId] = useState<string | null>(null)
  const [newModule, setNewModule] = useState({
    module_name: '',
    complexity: 'medium' as 'low' | 'medium' | 'high',
    feature_count: 1,
    developer_hours: '',
    team_size: 1,
    testing_hours: 0,
    infrastructure_monthly_inr: 0,
  })

  const { data: project, isLoading: projectLoading } = useQuery({
    queryKey: ['projects', projectId],
    queryFn: async () => {
      const response = await api.get(`/projects/${projectId}`)
      return response.data
    },
    enabled: !!projectId,
  })

  const { data: configs = [], isLoading: configsLoading } = useQuery({
    queryKey: ['estimator-configs', projectId],
    queryFn: async () => {
      const response = await api.get(`/estimator/${projectId}/configs`)
      return response.data
    },
    enabled: !!projectId,
  })

  const { data: breakdown } = useQuery({
    queryKey: ['estimator-breakdown', projectId],
    queryFn: async () => {
      const response = await api.get<EstimatorBreakdownResponse>(`/estimator/${projectId}/breakdown`)
      return response.data
    },
    enabled: !!projectId && configs.length > 0,
  })

  const { data: suggestions } = useQuery({
    queryKey: ['estimator-suggestions', projectId],
    queryFn: async () => {
      const response = await api.post(`/estimator/${projectId}/suggest`)
      return response.data
    },
    enabled: !!projectId,
  })

  const createConfigMutation = useMutation({
    mutationFn: async (data: typeof newModule) => {
      const response = await api.post(`/estimator/${projectId}/configs`, {
        ...data,
        project_id: projectId,
        developer_hours: data.developer_hours ? parseFloat(data.developer_hours) : undefined,
      })
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['estimator-configs', projectId] })
      queryClient.invalidateQueries({ queryKey: ['estimator-breakdown', projectId] })
      setNewModule({ module_name: '', complexity: 'medium', feature_count: 1, developer_hours: '', team_size: 1, testing_hours: 0, infrastructure_monthly_inr: 0 })
      toast.success('Module added')
    },
  })

  const updateConfigMutation = useMutation({
    mutationFn: async ({ configId, data }: { configId: string; data: Partial<EstimatorConfig> }) => {
      const response = await api.patch(`/estimator/${projectId}/configs/${configId}`, data)
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['estimator-configs', projectId] })
      queryClient.invalidateQueries({ queryKey: ['estimator-breakdown', projectId] })
      setEditingConfigId(null)
      toast.success('Module updated')
    },
  })

  const deleteConfigMutation = useMutation({
    mutationFn: async (configId: string) => {
      await api.delete(`/estimator/${projectId}/configs/${configId}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['estimator-configs', projectId] })
      queryClient.invalidateQueries({ queryKey: ['estimator-breakdown', projectId] })
      toast.success('Module deleted')
    },
  })

  const exportMutation = useMutation({
    mutationFn: async (format: string) => {
      const response = await api.post(`/export/${projectId}/${format}`, null, { responseType: 'blob' })
      return { blob: response.data, format }
    },
    onSuccess: ({ blob, format }) => {
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${project?.title?.replace(/\s+/g, '_')}_estimate.${format === 'markdown' ? 'md' : format}`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.URL.revokeObjectURL(url)
      toast.success(`${format.toUpperCase()} exported`)
    },
  })

  if (projectLoading) {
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

  const complexityOptions = [
    { value: 'low', label: 'Low (0.7x)', multiplier: 0.7 },
    { value: 'medium', label: 'Medium (1.0x)', multiplier: 1.0 },
    { value: 'high', label: 'High (1.5x)', multiplier: 1.5 },
  ]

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
                <Link to={`/checklist/${projectId}`} className="hover:text-accent-gold">Checklist</Link>
                <span>/</span>
                <Link to={`/developer-estimate/${projectId}`} className="hover:text-accent-gold">Dev Matching</Link>
                <span>/</span>
                <span className="text-text-primary">Estimator</span>
              </nav>
              <h1 className="text-display-sm font-bold text-text-primary">{project.title}</h1>
              <p className="text-body text-text-muted mt-1">Build transparent cost estimates with editable inputs</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Dropdown
                trigger={
                  <Button variant="secondary" leftIcon={<Download className="w-4 h-4" />}>
                    Export
                  </Button>
                }
                options={[
                  { value: 'xlsx', label: 'Excel (XLSX)' },
                  { value: 'csv', label: 'CSV' },
                  { value: 'json', label: 'JSON' },
                ]}
                onSelect={(format) => exportMutation.mutate(format)}
              />
              <Button variant="outline" onClick={() => navigate(`/developer-estimate/${projectId}`)}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Matching
              </Button>
              <Button variant="primary" onClick={() => navigate(`/consultation/${projectId}`)}>
                Continue to Consultation <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </div>

          {/* Formula Transparency */}
          <Card className="mb-6">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-heading-md font-semibold text-text-primary flex items-center gap-2">
                  <Calculator className="w-5 h-5" />
                  Transparent Formula
                </h2>
                <Badge variant="estimate" className="text-body-sm" dot>
                  AI-generated — requires developer verification
                </Badge>
              </div>
              {breakdown && (
                <div className="space-y-3 text-body-sm">
                  <p className="font-medium text-text-primary">Formula:</p>
                  <pre className="bg-bg-tertiary p-4 rounded-lg text-text-secondary overflow-x-auto whitespace-pre-wrap text-sm">
{breakdown.formula}
                  </pre>
                  <p className="font-medium text-text-primary">Assumptions:</p>
                  <ul className="list-disc list-inside space-y-1 text-text-secondary">
                    {breakdown.assumptions.map((assumption, index) => (
                      <li key={index}>{assumption}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </Card>

          {/* Suggestions */}
          {suggestions?.suggestions?.length > 0 && configs.length === 0 && (
            <Card className="mb-6">
              <div className="p-6">
                <h3 className="text-heading-md font-semibold text-text-primary mb-4">Suggested Modules (from requirements)</h3>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {suggestions.suggestions.map((suggestion: any, index: number) => (
                    <Button
                      key={index}
                      variant="outline"
                      className="h-auto p-4 text-left"
                      onClick={() => {
                        setNewModule({
                          module_name: suggestion.module_name,
                          complexity: suggestion.complexity,
                          feature_count: suggestion.feature_count,
                          developer_hours: '',
                          team_size: suggestion.team_size || 1,
                          testing_hours: suggestion.testing_hours || 0,
                          infrastructure_monthly_inr: suggestion.infrastructure_monthly_inr || 0,
                        })
                      }}
                    >
                      <div className="font-medium text-text-primary">{suggestion.module_name}</div>
                      <div className="text-body-sm text-text-muted mt-1">
                        {suggestion.complexity} • {suggestion.feature_count} features • {suggestion.team_size} devs
                      </div>
                    </Button>
                  ))}
                </div>
              </div>
            </Card>
          )}

          {/* Add Module Form */}
          <Card className="mb-6">
            <div className="p-6">
              <h2 className="text-heading-md font-semibold text-text-primary mb-6">Project Modules</h2>

              {/* New Module Form */}
              <div className="mb-8 p-4 rounded-lg bg-bg-tertiary/50 border border-border-light">
                <h3 className="text-heading-sm font-semibold text-text-primary mb-4">Add Module</h3>
                <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                  <Input
                    label="Module Name"
                    value={newModule.module_name}
                    onChange={(e) => setNewModule({ ...newModule, module_name: e.target.value })}
                    placeholder="e.g., Frontend, Backend, Authentication"
                  />
                  <Select
                    label="Complexity"
                    value={newModule.complexity}
                    onChange={(value) => setNewModule({ ...newModule, complexity: value as any })}
                    options={complexityOptions.map(o => ({ value: o.value, label: o.label }))}
                  />
                  <Input
                    type="number"
                    label="Features"
                    value={String(newModule.feature_count)}
                    onChange={(e) => setNewModule({ ...newModule, feature_count: parseInt(e.target.value) || 1 })}
                    placeholder="1"
                    min="1"
                  />
                  <Input
                    type="number"
                    step="0.5"
                    label="Dev Hours (auto if empty)"
                    value={newModule.developer_hours}
                    onChange={(e) => setNewModule({ ...newModule, developer_hours: e.target.value })}
                    placeholder="Auto"
                  />
                  <Input
                    type="number"
                    label="Team Size"
                    value={String(newModule.team_size)}
                    onChange={(e) => setNewModule({ ...newModule, team_size: parseInt(e.target.value) || 1 })}
                    placeholder="1"
                    min="1"
                  />
                  <Input
                    type="number"
                    label="Testing Hours"
                    value={String(newModule.testing_hours)}
                    onChange={(e) => setNewModule({ ...newModule, testing_hours: parseInt(e.target.value) || 0 })}
                    placeholder="0"
                    min="0"
                  />
                  <Input
                    type="number"
                    label="Infra/Month (₹)"
                    value={String(newModule.infrastructure_monthly_inr)}
                    onChange={(e) => setNewModule({ ...newModule, infrastructure_monthly_inr: parseInt(e.target.value) || 0 })}
                    placeholder="0"
                    min="0"
                  />
                  <Button
                    onClick={() => createConfigMutation.mutate(newModule)}
                    disabled={!newModule.module_name.trim() || createConfigMutation.isPending}
                    className="h-10"
                  >
                    {createConfigMutation.isPending ? 'Adding...' : 'Add Module'}
                  </Button>
                </div>
              </div>

              {/* Existing Modules */}
              <div className="space-y-4">
                {configs.length === 0 ? (
                  <div className="text-center py-12">
                    <Briefcase className="w-12 h-12 mx-auto text-border-light mb-4" />
                    <p className="text-body text-text-muted">No modules configured yet</p>
                    <p className="text-body-sm text-text-muted mt-1">Add modules above or use suggestions from requirements</p>
                  </div>
                ) : (
                  configs.map((config) => (
                    <div key={config.id} className={cn(
                      'p-4 rounded-lg border transition-all duration-fast',
                      editingConfigId === config.id
                        ? 'border-accent-gold bg-accent-gold/5'
                        : 'border-border-light hover:border-accent-gold/30'
                    )}>
                      {editingConfigId === config.id ? (
                        <div className="space-y-4">
                          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
                            <Input
                              label="Module Name"
                              value={config.module_name}
                              onChange={(e) => updateConfigMutation.mutate({ configId: config.id, data: { module_name: e.target.value } })}
                            />
                            <Select
                              label="Complexity"
                              value={config.complexity}
                              onChange={(value) => updateConfigMutation.mutate({ configId: config.id, data: { complexity: value as any } })}
                              options={complexityOptions.map(o => ({ value: o.value, label: o.label }))}
                            />
                            <Input
                              type="number"
                              label="Features"
                              value={String(config.feature_count)}
                              onChange={(e) => updateConfigMutation.mutate({ configId: config.id, data: { feature_count: parseInt(e.target.value) } })}
                              min="1"
                            />
                            <Input
                              type="number"
                              step="0.5"
                              label="Dev Hours"
                              value={String(config.developer_hours || '')}
                              onChange={(e) => updateConfigMutation.mutate({ configId: config.id, data: { developer_hours: parseFloat(e.target.value) || undefined } })}
                              placeholder="Auto"
                            />
                            <Input
                              type="number"
                              label="Team Size"
                              value={String(config.team_size)}
                              onChange={(e) => updateConfigMutation.mutate({ configId: config.id, data: { team_size: parseInt(e.target.value) } })}
                              min="1"
                            />
                            <Input
                              type="number"
                              label="Testing Hours"
                              value={String(config.testing_hours)}
                              onChange={(e) => updateConfigMutation.mutate({ configId: config.id, data: { testing_hours: parseInt(e.target.value) } })}
                              min="0"
                            />
                            <Input
                              type="number"
                              label="Infra/Month (₹)"
                              value={String(config.infrastructure_monthly_inr)}
                              onChange={(e) => updateConfigMutation.mutate({ configId: config.id, data: { infrastructure_monthly_inr: parseInt(e.target.value) } })}
                              min="0"
                            />
                          </div>
                          <div className="flex gap-3 justify-end pt-4 border-t border-border-light">
                            <Button variant="ghost" size="sm" onClick={() => setEditingConfigId(null)}>
                              <X className="w-4 h-4 mr-2" />
                              Cancel
                            </Button>
                            <Button variant="primary" size="sm" onClick={() => {
                              updateConfigMutation.mutate({ configId: config.id, data: {} })
                            }}>
                              <Check className="w-4 h-4 mr-2" />
                              Save
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <h3 className="font-semibold text-text-primary">{config.module_name}</h3>
                              <Badge variant={config.complexity as 'low' | 'medium' | 'high'} className="text-caption">
                                {config.complexity}
                              </Badge>
                            </div>
                            <div className="flex flex-wrap gap-6 text-body-sm text-text-muted">
                              <span>{config.feature_count} features</span>
                              <span>{config.developer_hours || 'Auto'}h dev</span>
                              <span>{config.team_size} devs</span>
                              <span>{config.testing_hours}h testing</span>
                              <span>{formatCurrency(config.infrastructure_monthly_inr)}/mo infra</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button variant="ghost" size="sm" onClick={() => setEditingConfigId(config.id)}>
                              <Edit className="w-4 h-4" />
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => deleteConfigMutation.mutate(config.id)}>
                              <Trash2 className="w-4 h-4 text-error" />
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </Card>

          {/* Breakdown */}
          {breakdown && (
            <Card className="mb-6">
              <div className="p-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-heading-md font-semibold text-text-primary flex items-center gap-2">
                    <Calculator className="w-5 h-5" />
                    Cost Breakdown
                  </h2>
                  <Badge variant="estimate" className="text-body-sm" dot>
                    AI-generated — requires developer verification
                  </Badge>
                </div>

                <div className="overflow-x-auto mb-6">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border-light">
                        <th className="text-left pb-3 font-semibold text-text-secondary">Module</th>
                        <th className="text-right pb-3 font-semibold text-text-secondary">Complexity</th>
                        <th className="text-right pb-3 font-semibold text-text-secondary">Features</th>
                        <th className="text-right pb-3 font-semibold text-text-secondary">Dev Hours</th>
                        <th className="text-right pb-3 font-semibold text-text-secondary">Team</th>
                        <th className="text-right pb-3 font-semibold text-text-secondary">Testing</th>
                        <th className="text-right pb-3 font-semibold text-text-secondary">Infra/Month</th>
                        <th className="text-right pb-3 font-semibold text-text-secondary">Duration</th>
                        <th className="text-right pb-3 font-semibold text-text-secondary">Rate/hr</th>
                        <th className="text-right pb-3 font-semibold text-text-secondary">Dev Cost</th>
                        <th className="text-right pb-3 font-semibold text-text-secondary">Test Cost</th>
                        <th className="text-right pb-3 font-semibold text-text-secondary">Infra Cost</th>
                        <th className="text-right pb-3 font-semibold text-text-secondary">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {breakdown.items.map((item) => (
                        <tr key={item.module_name} className="border-b border-border-light/50 hover:bg-bg-tertiary/50">
                          <td className="py-3 font-medium text-text-primary">{item.module_name}</td>
                          <td className="py-3 text-right">
                            <Badge variant={item.complexity as 'low' | 'medium' | 'high'} className="text-caption">
                              {item.complexity}
                            </Badge>
                          </td>
                          <td className="py-3 text-right text-text-secondary">{item.feature_count}</td>
                          <td className="py-3 text-right text-text-secondary">{item.developer_hours}h</td>
                          <td className="py-3 text-right text-text-secondary">{item.team_size}</td>
                          <td className="py-3 text-right text-text-secondary">{item.testing_hours}h</td>
                          <td className="py-3 text-right text-text-secondary">{formatCurrency(item.infrastructure_monthly_inr)}</td>
                          <td className="py-3 text-right text-text-secondary">{item.duration_months}mo</td>
                          <td className="py-3 text-right text-text-secondary">{formatCurrency(item.rate_per_hour)}</td>
                          <td className="py-3 text-right font-medium text-text-primary">{formatCurrency(item.development_cost)}</td>
                          <td className="py-3 text-right text-text-secondary">{formatCurrency(item.testing_cost)}</td>
                          <td className="py-3 text-right text-text-secondary">{formatCurrency(item.infrastructure_cost)}</td>
                          <td className="py-3 text-right font-semibold text-text-primary">{formatCurrency(item.total_cost)}</td>
                        </tr>
                      ))}
                      <tr className="bg-bg-tertiary/50 font-semibold">
                        <td className="py-3 text-text-primary">TOTAL</td>
                        <td className="py-3 text-right"></td>
                        <td className="py-3 text-right"></td>
                        <td className="py-3 text-right"></td>
                        <td className="py-3 text-right"></td>
                        <td className="py-3 text-right"></td>
                        <td className="py-3 text-right"></td>
                        <td className="py-3 text-right"></td>
                        <td className="py-3 text-right"></td>
                        <td className="py-3 text-right text-text-primary">{formatCurrency(breakdown.total_development_cost)}</td>
                        <td className="py-3 text-right text-text-primary">{formatCurrency(breakdown.total_testing_cost)}</td>
                        <td className="py-3 text-right text-text-primary">{formatCurrency(breakdown.total_infrastructure_cost)}</td>
                        <td className="py-3 text-right font-bold text-text-primary text-lg">{formatCurrency(breakdown.grand_total)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap gap-4 justify-end">
                  <Button variant="outline" onClick={() => exportMutation.mutate('csv')}>
                    <Download className="w-4 h-4 mr-2" />
                    Export CSV
                  </Button>
                  <Button variant="primary" onClick={() => navigate(`/consultation/${projectId}`)}>
                    Continue to Consultation <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </div>
      </main>

      <Footer />
    </div>
  )
}

export const Estimator: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>()
  if (!projectId) return null
  return <EstimatorContent projectId={projectId} />
}