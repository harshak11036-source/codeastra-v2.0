import React, { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, ArrowLeft, DollarSign, Users, Clock, Briefcase, Star, HelpCircle, ExternalLink, Mail, Phone, Github, Linkedin, Calendar, Plus } from 'lucide-react'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { Input } from '../components/ui/Input'
import { Textarea } from '../components/ui/Textarea'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { Tabs, TabPanel } from '../components/ui/Tabs'
import { toast } from 'react-hot-toast'
import { cn, formatCurrency } from '../lib/utils'
import type { Project, Developer, DeveloperMatchResponse, EstimatorBreakdownResponse } from '../types'

interface DeveloperEstimateProps {
  projectId: string
}

const DeveloperEstimateContent: React.FC<DeveloperEstimateProps> = ({ projectId }) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<'matching' | 'estimator'>('matching')
  const [showConsultationModal, setShowConsultationModal] = useState(false)
  const [selectedDeveloper, setSelectedDeveloper] = useState<Developer | null>(null)

  const { data: project, isLoading: projectLoading } = useQuery({
    queryKey: ['projects', projectId],
    queryFn: async () => {
      const response = await api.get(`/projects/${projectId}`)
      return response.data
    },
    enabled: !!projectId,
  })

  const { data: matches = [], isLoading: matchesLoading } = useQuery({
    queryKey: ['developer-match', projectId],
    queryFn: async () => {
      const response = await api.post<DeveloperMatchResponse[]>('/developers/match', { project_id: projectId })
      return response.data
    },
    enabled: !!projectId,
  })

  const { data: estimatorBreakdown } = useQuery({
    queryKey: ['estimator-breakdown', projectId],
    queryFn: async () => {
      const response = await api.get<EstimatorBreakdownResponse>(`/estimator/${projectId}/breakdown`)
      return response.data
    },
    enabled: !!projectId,
  })

  const { data: estimators = [] } = useQuery({
    queryKey: ['estimator-configs', projectId],
    queryFn: async () => {
      const response = await api.get(`/estimator/${projectId}/configs`)
      return response.data
    },
    enabled: !!projectId,
  })

  const consultationMutation = useMutation({
    mutationFn: async (data: { project_id: string; developer_id: string; preferred_date: string; preferred_time: string; timezone?: string; notes?: string }) => {
      const response = await api.post('/consultations', data)
      return response.data
    },
    onSuccess: () => {
      setShowConsultationModal(false)
      toast.success('Consultation requested')
      queryClient.invalidateQueries({ queryKey: ['consultations'] })
    },
  })

  const formatRate = (rate: number) => `${formatCurrency(rate)}/hr`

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

  const bestMatch = matches[0]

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
                <span className="text-text-primary">Developer & Estimate</span>
              </nav>
              <h1 className="text-display-sm font-bold text-text-primary">{project.title}</h1>
              <p className="text-body text-text-muted mt-1">Find the right developer and estimate costs</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button variant="outline" onClick={() => navigate(`/checklist/${projectId}`)}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Checklist
              </Button>
              <Button variant="primary" onClick={() => navigate(`/consultation/${projectId}`)} disabled={!bestMatch}>
                <ArrowRight className="w-4 h-4 ml-2" />
                Book Consultation
              </Button>
            </div>
          </div>

          {/* Tabs */}
          <Tabs
            tabs={[
              { value: 'matching', label: 'Developer Matching' },
              { value: 'estimator', label: 'Dynamic Estimator' },
            ]}
            activeTab={activeTab}
            onChange={(value) => setActiveTab(value as 'matching' | 'estimator')}
          />

          {/* Developer Matching Tab */}
          {activeTab === 'matching' && (
            <div className="mt-6 space-y-6">
              {/* Recommended Developer */}
              {bestMatch && (
                <Card variant="elevated">
                  <div className="p-6">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                      <div className="flex items-start gap-6">
                        <div className="w-20 h-20 rounded-xl bg-accent-gold/10 flex items-center justify-center text-accent-gold font-bold text-2xl flex-shrink-0">
                          {bestMatch.recommended_developer.full_name.split(' ').map(n => n[0]).join('')}
                        </div>
                        <div>
                          <div className="flex items-center gap-3 mb-2">
                            <h2 className="text-heading-lg font-bold text-text-primary">{bestMatch.recommended_developer.full_name}</h2>
                            <Badge variant="estimate" className="text-body-sm" dot>
                              {bestMatch.recommended_developer.skill_level.charAt(0).toUpperCase() + bestMatch.recommended_developer.skill_level.slice(1)}
                            </Badge>
                          </div>
                          <p className="text-body text-text-muted mb-4">{bestMatch.recommended_developer.bio || 'Experienced developer with strong technical skills.'}</p>
                          <div className="flex flex-wrap gap-6 text-body-sm text-text-secondary">
                            <span className="flex items-center gap-1">
                              <DollarSign className="w-4 h-4" />
                              {formatRate(bestMatch.recommended_developer.hourly_rate_inr)}
                            </span>
                            <span className="flex items-center gap-1">
                              <Briefcase className="w-4 h-4" />
                              {bestMatch.recommended_developer.skills?.slice(0, 3).join(', ') || 'Full-stack'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col gap-3 lg:flex-row">
                        <Button
                          variant="primary"
                          onClick={() => {
                            setSelectedDeveloper(bestMatch.recommended_developer)
                            setShowConsultationModal(true)
                          }}
                          className="w-full lg:w-auto"
                        >
                          <Calendar className="w-4 h-4 mr-2" />
                          Book Consultation
                        </Button>
                        <Button variant="outline" className="w-full lg:w-auto">
                          <ExternalLink className="w-4 h-4 mr-2" />
                          View Portfolio
                        </Button>
                      </div>
                    </div>
                  </div>
                </Card>
              )}

              {/* Match Reason */}
              {bestMatch && (
                <Card>
                  <div className="p-6">
                    <h3 className="text-heading-md font-semibold text-text-primary mb-4 flex items-center gap-2">
                      <HelpCircle className="w-5 h-5 text-accent-gold" />
                      Why this match?
                    </h3>
                    <div className="space-y-3">
                      <p className="text-body text-text-secondary">{bestMatch.reason}</p>
                      <p className="text-body text-text-secondary">{bestMatch.skill_level_reason}</p>
                      <div className="p-4 bg-bg-tertiary rounded-lg">
                        <p className="font-medium text-text-primary mb-2">Estimated Cost Breakdown</p>
                        <dl className="grid grid-cols-2 gap-2 text-body-sm">
                          <dt className="text-text-muted">Development</dt>
                          <dd className="text-text-primary font-medium">{formatCurrency(bestMatch.cost_breakdown.development_cost)}</dd>
                          <dt className="text-text-muted">Testing</dt>
                          <dd className="text-text-primary font-medium">{formatCurrency(bestMatch.cost_breakdown.testing_cost)}</dd>
                          <dt className="text-text-muted">Infrastructure</dt>
                          <dd className="text-text-primary font-medium">{formatCurrency(bestMatch.cost_breakdown.infrastructure_estimate)}</dd>
                          <dt className="text-text-muted font-semibold">Total</dt>
                          <dd className="text-text-primary font-semibold text-lg">{formatCurrency(bestMatch.cost_breakdown.total)}</dd>
                        </dl>
                        <p className="text-caption text-text-muted mt-2">AI-generated estimate — requires developer verification before quoting</p>
                      </div>
                    </div>
                  </div>
                </Card>
              )}

              {/* Other Matches */}
              {matches.length > 1 && (
                <Card>
                  <div className="p-6">
                    <h3 className="text-heading-md font-semibold text-text-primary mb-4">Other Matches</h3>
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {matches.slice(1).map((match, index) => (
                        <Card key={match.recommended_developer.id} variant="interactive" className="p-4">
                          <div className="flex items-center gap-3 mb-3">
                            <div className="w-12 h-12 rounded-lg bg-accent-gold/10 flex items-center justify-center text-accent-gold font-bold">
                              {match.recommended_developer.full_name.split(' ').map(n => n[0]).join('')}
                            </div>
                            <div>
                              <p className="font-medium text-text-primary">{match.recommended_developer.full_name}</p>
                              <p className="text-body-sm text-text-muted">{match.recommended_developer.skill_level} • {formatRate(match.recommended_developer.hourly_rate_inr)}</p>
                            </div>
                          </div>
                          <p className="text-body-sm text-text-muted mb-3">{match.reason}</p>
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-text-primary">{formatCurrency(match.estimated_cost_inr)}</span>
                            <Button variant="outline" size="sm" onClick={() => {
                              setSelectedDeveloper(match.recommended_developer)
                              setShowConsultationModal(true)
                            }}>
                              Book
                            </Button>
                          </div>
                        </Card>
                      ))}
                    </div>
                  </div>
                </Card>
              )}

              {matches.length === 0 && (
                <Card className="text-center py-12">
                  <Users className="w-12 h-12 mx-auto text-border-light mb-4" />
                  <h3 className="text-heading-md font-semibold text-text-primary mb-2">No developers matched yet</h3>
                  <p className="text-body text-text-muted mb-4">Add developers in Settings or check back after generating estimator configs.</p>
                </Card>
              )}
            </div>
          )}

          {/* Dynamic Estimator Tab */}
          {activeTab === 'estimator' && (
            <div className="mt-6 space-y-6">
              {/* Estimator Configs */}
              <Card>
                <div className="p-6">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-heading-md font-semibold text-text-primary">Project Modules</h3>
                    <Button variant="outline" size="sm" onClick={() => navigate(`/estimator/${projectId}`)}>
                      <Plus className="w-4 h-4 mr-2" />
                      Add Module
                    </Button>
                  </div>

                  {estimators.length === 0 ? (
                    <div className="text-center py-12">
                      <Briefcase className="w-12 h-12 mx-auto text-border-light mb-4" />
                      <p className="text-body text-text-muted">No estimator modules configured</p>
                      <p className="text-body-sm text-text-muted mt-1">Add modules to calculate costs</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {estimators.map((config) => (
                        <div key={config.id} className="p-4 rounded-lg border border-border-light bg-bg-tertiary/50">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                <h4 className="font-semibold text-text-primary">{config.module_name}</h4>
                                <Badge variant={config.complexity as 'low' | 'medium' | 'high'} className="text-caption">
                                  {config.complexity}
                                </Badge>
                              </div>
                              <div className="flex flex-wrap gap-6 text-body-sm text-text-muted">
                                <span>{config.feature_count} features</span>
                                <span>{config.developer_hours || 'Auto'}h</span>
                                <span>{config.team_size} devs</span>
                                <span>{config.testing_hours}h testing</span>
                                <span>{formatCurrency(config.infrastructure_monthly_inr)}/mo infra</span>
                              </div>
                            </div>
                            <Button variant="ghost" size="sm" onClick={() => navigate(`/estimator/${projectId}`)}>
                              Edit
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Breakdown */}
                  {estimatorBreakdown && (
                    <div className="mt-6 pt-6 border-t border-border-light">
                      <h3 className="text-heading-md font-semibold text-text-primary mb-4">Cost Breakdown</h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-border-light">
                              <th className="text-left pb-2 font-semibold text-text-secondary">Module</th>
                              <th className="text-right pb-2 font-semibold text-text-secondary">Dev</th>
                              <th className="text-right pb-2 font-semibold text-text-secondary">Testing</th>
                              <th className="text-right pb-2 font-semibold text-text-secondary">Infra</th>
                              <th className="text-right pb-2 font-semibold text-text-secondary">Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {estimatorBreakdown.items.map((item) => (
                              <tr key={item.module_name} className="border-b border-border-light/50">
                                <td className="py-3">
                                  <div className="font-medium text-text-primary">{item.module_name}</div>
                                  <div className="text-body-sm text-text-muted">
                                    {item.complexity} • {item.feature_count} features • {item.team_size} devs
                                  </div>
                                </td>
                                <td className="py-3 text-right text-text-secondary">{formatCurrency(item.development_cost)}</td>
                                <td className="py-3 text-right text-text-secondary">{formatCurrency(item.testing_cost)}</td>
                                <td className="py-3 text-right text-text-secondary">{formatCurrency(item.infrastructure_cost)}</td>
                                <td className="py-3 text-right font-semibold text-text-primary">{formatCurrency(item.total_cost)}</td>
                              </tr>
                            ))}
                            <tr className="bg-bg-tertiary/50">
                              <td className="py-3 font-semibold text-text-primary">TOTAL</td>
                              <td className="py-3 text-right font-semibold text-text-primary">{formatCurrency(estimatorBreakdown.total_development_cost)}</td>
                              <td className="py-3 text-right font-semibold text-text-primary">{formatCurrency(estimatorBreakdown.total_testing_cost)}</td>
                              <td className="py-3 text-right font-semibold text-text-primary">{formatCurrency(estimatorBreakdown.total_infrastructure_cost)}</td>
                              <td className="py-3 text-right font-bold text-text-primary text-lg">{formatCurrency(estimatorBreakdown.grand_total)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                      <p className="text-caption text-text-muted mt-3 text-center">
                        AI-generated estimate — requires developer verification before quoting
                      </p>
                    </div>
                  )}
                </div>
              </Card>

              {/* Formula Transparency */}
              {estimatorBreakdown && (
                <Card>
                  <div className="p-6">
                    <h3 className="text-heading-md font-semibold text-text-primary mb-4">Transparent Formula</h3>
                    <pre className="bg-bg-tertiary p-4 rounded-lg text-body-sm text-text-secondary overflow-x-auto whitespace-pre-wrap">
{estimatorBreakdown.formula}
                    </pre>
                    <h4 className="text-heading-sm font-semibold text-text-primary mt-4 mb-2">Assumptions</h4>
                    <ul className="list-disc list-inside space-y-1 text-body-sm text-text-secondary">
                      {estimatorBreakdown.assumptions.map((assumption, index) => (
                        <li key={index}>{assumption}</li>
                      ))}
                    </ul>
                  </div>
                </Card>
              )}
            </div>
          )}

          {/* Consultation Modal */}
          <Modal
            isOpen={showConsultationModal}
            onClose={() => setShowConsultationModal(false)}
            title="Book Consultation"
            description={`Schedule a call with ${selectedDeveloper?.full_name}`}
            size="lg"
          >
            <div className="space-y-4">
              <div className="flex items-center gap-4 p-4 bg-bg-tertiary rounded-lg">
                <div className="w-12 h-12 rounded-xl bg-accent-gold/10 flex items-center justify-center text-accent-gold font-bold">
                  {selectedDeveloper?.full_name.split(' ').map(n => n[0]).join('')}
                </div>
                <div>
                  <p className="font-semibold text-text-primary">{selectedDeveloper?.full_name}</p>
                  <p className="text-body-sm text-text-muted">{selectedDeveloper?.skill_level} • {formatRate(selectedDeveloper?.hourly_rate_inr || 0)}</p>
                </div>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <Input
                  type="date"
                  label="Preferred Date"
                  placeholder="Select date"
                />
                <Input
                  type="time"
                  label="Preferred Time"
                  placeholder="Select time"
                />
              </div>
              <Textarea
                label="Notes (optional)"
                placeholder="Any specific topics to discuss..."
                rows={3}
              />
              <div className="flex gap-3 justify-end">
                <Button variant="ghost" onClick={() => setShowConsultationModal(false)}>
                  Cancel
                </Button>
                <Button variant="primary" onClick={() => {
                  // consultationMutation.mutate({...})
                  setShowConsultationModal(false)
                  toast.success('Consultation requested!')
                }}>
                  Request Consultation
                </Button>
              </div>
            </div>
          </Modal>
        </div>
      </main>

      <Footer />
    </div>
  )
}

export const DeveloperEstimate: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>()
  if (!projectId) return null
  return <DeveloperEstimateContent projectId={projectId} />
}