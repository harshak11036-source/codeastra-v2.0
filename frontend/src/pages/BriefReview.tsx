import React, { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Edit, Copy, Download, ArrowRight, ChevronDown, ChevronUp, AlertTriangle, CheckCircle, XCircle, HelpCircle, Calendar, Users, Shield, Zap, FileText, Globe, Loader2, ExternalLink, Info, Search } from 'lucide-react'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { Textarea } from '../components/ui/Textarea'
import { Input } from '../components/ui/Input'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { Tooltip } from '../components/ui/Tooltip'
import { Tabs, TabPanel } from '../components/ui/Tabs'
import { Dropdown } from '../components/ui/Dropdown'
import { toast } from 'react-hot-toast'
import { cn, formatDate, getStatusColor } from '../lib/utils'
import type { Project, ExtractedItem, VagueTermDetection } from '../types'

interface Reference {
  title: string
  url: string
  snippet: string
  score?: number
  thumbnail?: string | null
}

// Safe hostname extraction - new URL() throws on empty/invalid URLs
const getHostname = (url: string): string => {
  try {
    return new URL(url).hostname
  } catch {
    return url || 'link'
  }
}

const ReferenceCard: React.FC<{ reference: Reference; index: number }> = ({ reference, index }) => (
  <a
    key={index}
    href={reference.url}
    target="_blank"
    rel="noopener noreferrer"
    className="group p-4 rounded-lg border border-border-light hover:border-accent-gold/50 hover:bg-bg-tertiary/50 transition-all duration-fast"
  >
    {reference.thumbnail && (
      <div className="mb-3 h-32 bg-bg-tertiary rounded-lg overflow-hidden">
        <img
          src={reference.thumbnail}
          alt=""
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
        />
      </div>
    )}
    <h3 className="font-semibold text-text-primary group-hover:text-accent-gold transition-colors line-clamp-2">
      {reference.title || 'Untitled'}
    </h3>
    <p className="mt-2 text-body-sm text-text-muted line-clamp-3">
      {reference.snippet}
    </p>
    <div className="mt-3 flex items-center gap-2 text-caption text-text-muted">
      <ExternalLink className="w-3.5 h-3.5" />
      <span className="truncate">{getHostname(reference.url)}</span>
      {reference.score && (
        <span className="ml-auto px-2 py-0.5 bg-accent-gold/10 text-accent-gold rounded text-[10px]">
          Relevance: {(reference.score * 100).toFixed(0)}%
        </span>
      )}
    </div>
  </a>
)

interface BriefReviewProps {
  projectId: string
}

const BriefReviewContent: React.FC<BriefReviewProps> = ({ projectId }) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [editingItemId, setEditingItemId] = useState<string | null>(null)
  const [editContent, setEditContent] = useState('')
  const [showGenerateQuestions, setShowGenerateQuestions] = useState(false)
  const [copiedItemId, setCopiedItemId] = useState<string | null>(null)

  const { data: project, isLoading } = useQuery({
    queryKey: ['projects', projectId],
    queryFn: async () => {
      const response = await api.get<Project>(`/projects/${projectId}`)
      return response.data
    },
    enabled: !!projectId,
  })

  const updateItemMutation = useMutation({
    mutationFn: async ({ itemId, data }: { itemId: string; data: Partial<ExtractedItem> }) => {
      const response = await api.patch(`/extraction/${projectId}/items/${itemId}`, data)
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', projectId] })
      setEditingItemId(null)
      toast.success('Item updated')
    },
  })

  const generateQuestionsMutation = useMutation({
    mutationFn: async () => {
      const response = await api.post('/questions/generate', { project_id: projectId })
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', projectId] })
      setShowGenerateQuestions(false)
      toast.success('Questions ready')
      navigate(`/client-questions/${projectId}`)
    },
    onError: (error: any) => {
      const detail = error?.response?.data?.detail
      toast.error(typeof detail === 'string' ? detail : 'Could not generate questions')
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
    },
  })

  // References feature
  const [showReferences, setShowReferences] = useState(false)
  const [referencesQuery, setReferencesQuery] = useState('')

  const { data: references = [], isLoading: referencesLoading, refetch: refetchReferences } = useQuery({
    queryKey: ['project-references', projectId, referencesQuery],
    queryFn: async () => {
      const params = referencesQuery ? { query: referencesQuery } : {}
      const response = await api.get<Reference[]>(`/projects/${projectId}/references`, { params })
      return response.data
    },
    enabled: !!projectId && showReferences,
  })

  const fetchReferences = async () => {
    setShowReferences(true)
    await refetchReferences()
  }

  // Render References section content
  const referencesSection = (
    <Card className="mt-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-heading-md font-semibold text-text-primary flex items-center gap-2">
          <Globe className="w-5 h-5 text-accent-gold" />
          Reference Websites
        </h2>
        <div className="flex items-center gap-2">
          {!showReferences ? (
            <Button
              variant="outline"
              leftIcon={<Globe className="w-4 h-4" />}
              onClick={fetchReferences}
              disabled={referencesLoading}
            >
              {referencesLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  Fetching...
                </>
              ) : (
                'Fetch References'
              )}
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowReferences(false)}
            >
              Hide
            </Button>
          )}
        </div>
      </div>

      {showReferences && (
        <div className="mb-4 flex gap-2">
          <Input
            type="search"
            placeholder="Custom search query (optional)"
            value={referencesQuery}
            onChange={(e) => setReferencesQuery(e.target.value)}
            className="flex-1"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetchReferences()}
            disabled={referencesLoading}
            leftIcon={<Search className="w-4 h-4" />}
          >
            Search
          </Button>
        </div>
      )}

      {showReferences && referencesLoading && (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-8 h-8 animate-spin text-accent-gold" />
          <span className="ml-3 text-text-secondary">Searching for reference websites...</span>
        </div>
      )}

      {showReferences && !referencesLoading && references.length === 0 && (
        <div className="text-center py-8 text-text-muted">
          <Globe className="w-12 h-12 mx-auto text-border-light mb-4" />
          <p className="text-body">No reference websites found</p>
          <p className="text-body-sm mt-1">Try a different search query or check your API keys</p>
        </div>
      )}

      {showReferences && !referencesLoading && references.length > 0 && (
        <>
          <div className="mb-4 p-3 bg-accent-gold/10 border border-accent-gold/20 rounded-lg">
            <p className="text-sm text-accent-gold/90 flex items-center gap-2">
              <Info className="w-4 h-4 flex-shrink-0" />
              Using template references. 
              <a 
                href="https://tavily.com" 
                target="_blank" 
                rel="noopener noreferrer"
                className="underline hover:text-accent-gold"
              >
                Configure Tavily
              </a>
              or 
              <a 
                href="https://serpapi.com" 
                target="_blank" 
                rel="noopener noreferrer"
                className="underline hover:text-accent-gold"
              >
                SerpAPI
              </a>
              for live search results.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {references.map((reference, index) => (
              <ReferenceCard key={index} reference={reference} index={index} />
            ))}
          </div>
        </>
      )}

      {showReferences && references.length > 0 && (
        <div className="mt-4 pt-4 border-t border-border-light">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Globe className="w-4 h-4" />}
            onClick={fetchReferences}
          >
            Refresh References
          </Button>
        </div>
      )}
    </Card>
  );

  const copyToClipboard = (text: string, itemId: string) => {
    navigator.clipboard.writeText(text)
    setCopiedItemId(itemId)
    setTimeout(() => setCopiedItemId(null), 2000)
  }

  const handleEdit = (item: ExtractedItem) => {
    setEditingItemId(item.id)
    setEditContent(item.content)
  }

  const handleSaveEdit = (itemId: string) => {
    updateItemMutation.mutate({ itemId, data: { content: editContent } })
  }

  const getLabelIcon = (label: string) => {
    switch (label) {
      case 'confirmed': return <CheckCircle className="w-4 h-4 text-success" />
      case 'unclear': return <HelpCircle className="w-4 h-4 text-warning" />
      case 'missing': return <XCircle className="w-4 h-4 text-error" />
      default: return null
    }
  }

  const getLabelText = (label: string) => {
    return label.charAt(0).toUpperCase() + label.slice(1)
  }

  // Group items by category
  const categories = [
    { key: 'deliverable', label: 'Deliverables', icon: <FileText className="w-5 h-5" /> },
    { key: 'feature', label: 'Features', icon: <Zap className="w-5 h-5" /> },
    { key: 'constraint', label: 'Constraints', icon: <Shield className="w-5 h-5" /> },
    { key: 'date', label: 'Dates & Deadlines', icon: <Calendar className="w-5 h-5" /> },
    { key: 'responsibility', label: 'Responsibilities', icon: <Users className="w-5 h-5" /> },
  ]

  // Render loading state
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

  // Render project not found
  if (!project) {
    return (
      <div className="min-h-screen flex flex-col bg-bg-primary">
        <Header />
        <main className="flex-1 flex items-center justify-center">
          <Card className="max-w-md text-center">
            <h2 className="text-heading-lg font-semibold text-text-primary mb-2">Project not found</h2>
            <p className="text-body text-text-muted mb-6">The brief you're looking for doesn't exist or you don't have access.</p>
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
    <>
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
              </nav>
              <h1 className="text-display-sm font-bold text-text-primary">{project.title}</h1>
              <p className="text-body text-text-muted mt-1">
                Status: <span className="capitalize">{project.status.replace('_', ' ')}</span> • Updated {formatDate(project.updated_at)}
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
              <Button variant="outline" onClick={() => navigate(`/checklist/${projectId}`)}>
                <ArrowRight className="w-4 h-4 mr-2" />
                Continue to Checklist
              </Button>
            </div>
          </div>

          {/* Alert if vague terms exist */}
          {/* Note: Vague terms would come from the extraction response */}

          {/* Side-by-side view */}
          <div className="grid lg:grid-cols-2 gap-6">
            {/* Original Request */}
            <Card className="lg:col-span-1 h-full">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-heading-md font-semibold text-text-primary flex items-center gap-2">
                  <FileText className="w-5 h-5" />
                  Original Request
                </h2>
                <Button variant="ghost" size="sm" onClick={() => copyToClipboard(project.original_request, 'original')}>
                  <Copy className="w-4 h-4" />
                </Button>
              </div>
              <div className="bg-bg-tertiary rounded-lg p-6 max-h-[70vh] overflow-y-auto">
                <pre className="whitespace-pre-wrap font-mono text-body-sm text-text-primary leading-relaxed">
                  {project.original_request}
                </pre>
              </div>
            </Card>

            {/* Extracted Brief */}
            <Card className="lg:col-span-1 h-full">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-heading-md font-semibold text-text-primary flex items-center gap-2">
                  <CheckCircle className="w-5 h-5" />
                  Extracted Brief
                </h2>
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setShowGenerateQuestions(true)}>
                    Generate Questions
                  </Button>
                  <Button variant="primary" size="sm" onClick={() => navigate(`/checklist/${projectId}`)}>
                    <ArrowRight className="w-4 h-4 mr-2" />
                    Checklist
                  </Button>
                </div>
              </div>

              <div className="space-y-6 max-h-[70vh] overflow-y-auto pr-2">
                {categories.map((category) => {
                  const items = project.extracted_items?.filter(
                    (item) => item.category === category.key
                  ) || []

                  if (items.length === 0) return null

                  return (
                    <div key={category.key} className="space-y-3">
                      <div className="flex items-center gap-2 text-heading-sm font-semibold text-text-primary">
                        {category.icon}
                        {category.label}
                        <span className="ml-auto text-body-sm text-text-muted">
                          {items.length} item{items.length !== 1 ? 's' : ''}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {items.map((item) => (
                          <div
                            key={item.id}
                            className={cn(
                              'p-4 rounded-lg border transition-all duration-fast',
                              editingItemId === item.id
                                ? 'border-accent-gold bg-accent-gold/5'
                                : 'border-border-light hover:border-accent-gold/30'
                            )}
                          >
                            {editingItemId === item.id ? (
                              <div className="space-y-3">
                                <Textarea
                                  value={editContent}
                                  onChange={(e) => setEditContent(e.target.value)}
                                  rows={3}
                                  className="font-mono text-body-sm"
                                />
                                <div className="flex gap-2">
                                  <Button size="sm" onClick={() => handleSaveEdit(item.id)}>
                                    Save
                                  </Button>
                                  <Button size="sm" variant="ghost" onClick={() => setEditingItemId(null)}>
                                    Cancel
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex gap-3">
                                <div className="flex-shrink-0 mt-1">
                                  {getLabelIcon(item.label)}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-start gap-2">
                                    <span className="font-mono text-body-sm text-text-primary">{item.content}</span>
                                    <Badge
                                      variant={item.label as 'confirmed' | 'unclear' | 'missing' | 'estimate'}
                                      className="flex-shrink-0 mt-0.5"
                                      dot
                                    >
                                      {getLabelText(item.label)}
                                    </Badge>
                                  </div>
                                  {item.source_quote && (
                                    <Tooltip content="Click to copy source quote">
                                      <blockquote className="mt-2 pl-3 border-l-2 border-accent-gold/30 text-body-sm text-text-muted italic">
                                        "{item.source_quote}"
                                      </blockquote>
                                    </Tooltip>
                                  )}
                                </div>
                                <div className="flex items-center gap-1">
                                  <Tooltip content="Copy content">
                                    <button
                                      onClick={() => copyToClipboard(item.content, item.id)}
                                      className="p-2 rounded-lg hover:bg-bg-tertiary transition-colors"
                                      aria-label="Copy content"
                                    >
                                      <Copy className={cn('w-4 h-4 text-text-muted', copiedItemId === item.id && 'text-accent-gold')} />
                                    </button>
                                  </Tooltip>
                                  <Tooltip content="Edit">
                                    <button
                                      onClick={() => handleEdit(item)}
                                      className="p-2 rounded-lg hover:bg-bg-tertiary transition-colors"
                                      aria-label="Edit item"
                                    >
                                      <Edit className="w-4 h-4 text-text-muted" />
                                    </button>
                                  </Tooltip>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })}

                {(!project.extracted_items || project.extracted_items.length === 0) && (
                  <div className="text-center py-12 text-text-muted">
                    <FileText className="w-12 h-12 mx-auto text-border-light mb-4" />
                    <p className="text-body">No extracted items yet</p>
                    <p className="text-body-sm mt-1">Analyze a request to see requirements here</p>
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* Vague Terms Section */}
          {/* Would display if vague terms were stored in project */}

          {/* Quick Actions */}
          <Card className="mt-6">
            <div className="flex flex-wrap gap-4">
              <Button variant="outline" onClick={() => navigate(`/client-questions/${projectId}`)}>
                View Questions
              </Button>
              <Button variant="outline" onClick={() => navigate(`/checklist/${projectId}`)}>
                View Checklist
              </Button>
              <Button variant="outline" onClick={() => navigate(`/developer-estimate/${projectId}`)}>
                Developer Matching
              </Button>
              <Button variant="outline" onClick={() => navigate(`/consultation/${projectId}`)}>
                Book Consultation
              </Button>
            </div>
          </Card>
        </div>

        {referencesSection}
      </main>
      <Footer />

      {/* Generate Questions Modal */}
      <Modal
        isOpen={showGenerateQuestions}
        onClose={() => setShowGenerateQuestions(false)}
        title="Generate Clarification Questions"
        description="Turn unclear or missing requirements into questions your client can answer."
      >
        <div className="space-y-4">
          <p className="text-body text-text-secondary">
            AI reads the original request and extracted requirements, then proposes up to 10
            questions focused on unclear or missing details. If no AI provider is available,
            baseline questions are generated locally. Regenerating replaces unanswered
            questions; answered ones are kept.
          </p>
          <p className="text-body-sm text-text-muted">
            Questions are saved to this project. Send the public link from the Questions page
            so your client can answer without an account.
          </p>
          <div className="flex gap-3 justify-end">
            <Button variant="ghost" onClick={() => setShowGenerateQuestions(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => generateQuestionsMutation.mutate()}
              disabled={generateQuestionsMutation.isPending}
            >
              {generateQuestionsMutation.isPending ? 'Generating...' : 'Generate Questions'}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}

export const BriefReview: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>()
  if (!projectId) return null
  return <BriefReviewContent projectId={projectId} />
}