import React, { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Copy, Send, ExternalLink, HelpCircle, AlertTriangle, CheckCircle, Loader2, DollarSign, Bot, Shield, FileText } from 'lucide-react'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { Textarea } from '../components/ui/Textarea'
import { RadioGroup } from '../components/ui/Radio'
import { Select } from '../components/ui/Select'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { Tooltip } from '../components/ui/Tooltip'
import { toast } from 'react-hot-toast'
import { cn, copyToClipboard } from '../lib/utils'
import type { Question, QuestionOption } from '../types'

interface ClientQuestionsProps {
  projectId: string
  isPublic?: boolean
}

const ClientQuestionsContent: React.FC<ClientQuestionsProps> = ({ projectId, isPublic = false }) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [copiedQuestionId, setCopiedQuestionId] = useState<string | null>(null)
  const [showShareModal, setShowShareModal] = useState(false)
  const [shareLink, setShareLink] = useState('')
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  const { data: project, isLoading: projectLoading } = useQuery({
    queryKey: ['projects', projectId],
    queryFn: async () => {
      const response = await api.get(`/projects/${projectId}`)
      return response.data
    },
    enabled: !!projectId && !isPublic,
  })

  const { data: publicQuestionnaire, isLoading: publicLoading } = useQuery({
    queryKey: ['public-questionnaire', projectId],
    queryFn: async () => {
      const response = await api.get(`/questions/public/${projectId}`)
      return response.data
    },
    enabled: !!projectId && isPublic,
  })

  const { data: privateQuestions = [] } = useQuery({
    queryKey: ['questions', projectId],
    queryFn: async () => {
      const response = await api.get(`/questions/${projectId}`)
      return response.data
    },
    enabled: !!projectId && !isPublic,
  })

  const questions = isPublic ? (publicQuestionnaire?.questions ?? []) : privateQuestions
  const isLoading = isPublic ? publicLoading : projectLoading

  const answerMutation = useMutation({
    mutationFn: async ({ questionId, answer }: { questionId: string; answer: string }) => {
      const response = await api.post('/questions/answer', { question_id: questionId, answer })
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['questions', projectId] })
      queryClient.invalidateQueries({ queryKey: ['public-questionnaire', projectId] })
      toast.success('Answer saved')
    },
  })

  const sendQuestionsMutation = useMutation({
    mutationFn: async () => {
      const response = await api.post(`/questions/${projectId}/send`)
      return response.data
    },
    onSuccess: (data) => {
      setShareLink(data.share_token ? `${window.location.origin}/questionnaire/${data.share_token}` : '')
      setShowShareModal(true)
      toast.success('Questionnaire link generated')
    },
  })

  const generateQuestionsMutation = useMutation({
    mutationFn: async () => {
      const response = await api.post('/questions/generate', { project_id: projectId })
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['questions', projectId] })
      queryClient.invalidateQueries({ queryKey: ['projects', projectId] })
      toast.success('Questions ready')
    },
    onError: (error: any) => {
      const detail = error?.response?.data?.detail
      toast.error(typeof detail === 'string' ? detail : 'Could not generate questions')
    },
  })

  const renderQuestionInput = (question: Question, index: number) => {
    const isAnswered = !!question.answer
    const disabled = isPublic && isAnswered

    switch (question.question_type) {
      case 'multiple_choice':
        if (!question.options) return null
        return (
          <RadioGroup
            name={`question-${question.id}`}
            value={question.answer || ''}
            onChange={(value) => answerMutation.mutate({ questionId: question.id, answer: value })}
            options={question.options.map((opt: QuestionOption) => ({
              value: opt.value,
              label: opt.label,
            }))}
            disabled={disabled}
            orientation="vertical"
          />
        )

      case 'budget':
        return (
          <Select
            value={question.answer || ''}
            onChange={(value) => answerMutation.mutate({ questionId: question.id, answer: value })}
            options={[
              { value: 'under_50k', label: 'Under ₹50,000' },
              { value: '50k_1l', label: '₹50,000 - ₹1,00,000' },
              { value: '1l_3l', label: '₹1,00,000 - ₹3,00,000' },
              { value: '3l_5l', label: '₹3,00,000 - ₹5,00,000' },
              { value: '5l_plus', label: '₹5,00,000+' },
              { value: 'custom', label: 'Type your own answer' },
            ]}
            placeholder="Select budget range"
            disabled={disabled}
          />
        )

      case 'pages':
        return (
          <Select
            value={question.answer || ''}
            onChange={(value) => answerMutation.mutate({ questionId: question.id, answer: value })}
            options={[
              { value: '1-5', label: '1-5 pages' },
              { value: '6-10', label: '6-10 pages' },
              { value: '11-20', label: '11-20 pages' },
              { value: '20+', label: '20+ pages' },
              { value: 'custom', label: 'Type your own answer' },
            ]}
            placeholder="Select page count"
            disabled={disabled}
          />
        )

      case 'auth':
        return (
          <RadioGroup
            name={`question-${question.id}`}
            value={question.answer || ''}
            onChange={(value) => answerMutation.mutate({ questionId: question.id, answer: value })}
            options={[
              { value: 'email_password', label: 'Yes, with email/password' },
              { value: 'social', label: 'Yes, with social login (Google, GitHub)' },
              { value: 'none', label: 'No, public access only' },
              { value: 'explain', label: 'Not sure - explain options' },
            ]}
            disabled={disabled}
          />
        )

      case 'chatbot':
        return (
          <RadioGroup
            name={`question-${question.id}`}
            value={question.answer || ''}
            onChange={(value) => answerMutation.mutate({ questionId: question.id, answer: value })}
            options={[
              { value: 'yes', label: 'Yes, we need a chatbot' },
              { value: 'no', label: 'No chatbot needed' },
              { value: 'not_sure', label: 'Not sure - explain options' },
            ]}
            disabled={disabled}
          />
        )

      default:
        return (
          <div className="space-y-2">
            <Textarea
              value={drafts[question.id] ?? (question.answer || '')}
              onChange={(e) =>
                setDrafts((current) => ({ ...current, [question.id]: e.target.value }))
              }
              onBlur={() => {
                const draft = drafts[question.id]
                if (draft !== undefined && draft !== (question.answer || '')) {
                  answerMutation.mutate({ questionId: question.id, answer: draft })
                }
              }}
              rows={4}
              placeholder="Type your answer here..."
              disabled={disabled}
            />
            {!disabled && (
              <p className="text-caption text-text-muted">Your answer saves when you click away.</p>
            )}
          </div>
        )
    }
  }

  const getQuestionIcon = (type: string) => {
    switch (type) {
      case 'budget': return <DollarSign className="w-5 h-5" />
      case 'pages': return <FileText className="w-5 h-5" />
      case 'auth': return <Shield className="w-5 h-5" />
      case 'chatbot': return <Bot className="w-5 h-5" />
      default: return <HelpCircle className="w-5 h-5" />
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

  const techExplanations: Record<string, string> = {
    authentication: 'Verifying who a user is (login, signup, password reset, session management)',
    authorization: 'Controlling what a logged-in user can access (roles, permissions)',
    api: 'Application Programming Interface - how different software systems talk to each other',
    database: 'Where your data is stored (users, products, orders, content)',
    cms: 'Content Management System - lets you edit website content without code',
    responsive: 'Website automatically adjusts layout for mobile, tablet, desktop',
    seo: 'Search Engine Optimization - helps your site appear in Google search results',
    'ssl/tls': 'Encryption that makes your site secure (https:// instead of http://)',
    'pci dss': 'Security standard required if you accept credit card payments',
    webhook: 'Automated notifications sent from one system to another when something happens',
    'ci/cd': 'Continuous Integration/Continuous Deployment - automated testing and deployment',
    docker: 'Containerization - packages your app with all dependencies for consistent deployment',
    kubernetes: 'Orchestration system for managing containerized applications at scale',
    graphql: 'Query language for APIs - lets clients request exactly the data they need',
    rest: 'Standard architecture for web APIs using HTTP verbs (GET, POST, PUT, DELETE)',
    jwt: 'JSON Web Token - secure way to transmit user identity between systems',
    oauth: 'Open Authorization - lets users log in with Google, GitHub, etc. instead of creating new passwords',
  }

  return (
    <div className="min-h-screen flex flex-col bg-bg-primary">
      <Header />
      
      <main className="flex-1 py-8">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="mb-8">
            <nav className="flex items-center gap-2 text-body-sm text-text-muted mb-4" aria-label="Breadcrumb">
              {!isPublic && (
                <>
                  <Link to="/dashboard" className="hover:text-accent-gold">Dashboard</Link>
                  <span>/</span>
                  <Link to={`/brief-review/${projectId}`} className="hover:text-accent-gold">Review</Link>
                  <span>/</span>
                </>
              )}
              <span className="text-text-primary">Questions</span>
            </nav>
            <h1 className="text-display-sm font-bold text-text-primary">{project?.title || publicQuestionnaire?.title || 'Clarification Questions'}</h1>
            <p className="text-body text-text-muted mt-1">
              {isPublic
                ? 'Please answer these questions to help us clarify the project requirements.'
                : 'Review and answer questions, then send to your client.'}
            </p>
          </div>

          {/* Questions */}
          <div className="space-y-6">
            {questions.length === 0 ? (
              <Card className="text-center py-12">
                <HelpCircle className="w-12 h-12 mx-auto text-border-light mb-4" />
                <h3 className="text-heading-md font-semibold text-text-primary mb-2">No questions yet</h3>
                <p className="text-body text-text-muted mb-4">
                  {isPublic
                    ? 'The project owner hasn\'t generated questions yet.'
                    : 'Generate questions from the Brief Review page.'}
                </p>
                {!isPublic && (
                  <div className="flex flex-wrap justify-center gap-3">
                    <Button
                      onClick={() => generateQuestionsMutation.mutate()}
                      disabled={generateQuestionsMutation.isPending}
                      leftIcon={generateQuestionsMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : undefined}
                    >
                      {generateQuestionsMutation.isPending ? 'Generating...' : 'Generate Questions'}
                    </Button>
                    <Button variant="outline" onClick={() => navigate(`/brief-review/${projectId}`)}>
                      Back to Brief Review
                    </Button>
                  </div>
                )}
              </Card>
            ) : (
              questions.map((question, index) => (
                <Card key={question.id} variant="interactive" className="p-6">
                  <div className="flex gap-4">
                    <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-accent-gold/10 flex items-center justify-center text-accent-gold">
                      {getQuestionIcon(question.question_type)}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-start gap-2 mb-3">
                        <span className="text-heading-sm font-semibold text-text-primary">
                          Q{index + 1}. {question.question_text}
                        </span>
                        {isPublic && question.answer && (
                          <Badge variant="done" dot>Answered</Badge>
                        )}
                        {!isPublic && !question.answer && (
                          <Badge variant="pending" dot>Pending</Badge>
                        )}
                      </div>

                      {renderQuestionInput(question, index)}

                      {/* Tech term explanations */}
                      {Object.keys(techExplanations).some(term => 
                        question.question_text.toLowerCase().includes(term) ||
                        question.options?.some(opt => opt.label.toLowerCase().includes(term))
                      ) && (
                        <div className="mt-4 p-3 bg-bg-tertiary rounded-lg">
                          <p className="text-caption font-medium text-text-secondary mb-2">Technical terms explained:</p>
                          <div className="space-y-1">
                            {Object.entries(techExplanations)
                              .filter(([term]) => 
                                question.question_text.toLowerCase().includes(term) ||
                                question.options?.some(opt => opt.label.toLowerCase().includes(term))
                              )
                              .map(([term, explanation]) => (
                                <Tooltip key={term} content={explanation}>
                                  <span className="inline-block px-2 py-1 text-caption bg-accent-gold/10 text-accent-gold-dark rounded cursor-help border border-accent-gold/20">
                                    {term}
                                  </span>
                                </Tooltip>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </Card>
              ))
            )}

            {/* Actions */}
            {!isPublic && (
              <div className="flex flex-wrap gap-4 pt-4 border-t border-border-light">
                <Button
                  variant="primary"
                  leftIcon={<Send className="w-4 h-4" />}
                  onClick={() => sendQuestionsMutation.mutate()}
                  disabled={sendQuestionsMutation.isPending}
                >
                  {sendQuestionsMutation.isPending ? 'Generating Link...' : 'Send to Client'}
                </Button>
                <Button variant="outline" onClick={() => navigate(`/brief-review/${projectId}`)}>
                  Back to Review
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => generateQuestionsMutation.mutate()}
                  disabled={generateQuestionsMutation.isPending}
                  leftIcon={generateQuestionsMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : undefined}
                >
                  {generateQuestionsMutation.isPending ? 'Generating...' : 'Regenerate Questions'}
                </Button>
                <Button variant="ghost" onClick={() => navigate(`/checklist/${projectId}`)}>
                  Continue to Checklist →
                </Button>
              </div>
            )}

            {isPublic && (
              <div className="text-center pt-4 border-t border-border-light">
                <p className="text-body-sm text-text-muted">
                  Your answers will be sent to the project owner. You can close this window when done.
                </p>
                <p className="text-body-sm text-text-muted mt-2">
                  Want to see all your questionnaires?{' '}
                  <a href="/client-portal" className="text-accent-gold hover:underline">
                    Open Client Portal
                  </a>
                </p>
              </div>
            )}
          </div>
        </div>
      </main>

      <Footer />

      {/* Share Modal */}
      <Modal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        title="Share Questionnaire"
        description="Copy this link and send it to your client. They can answer without creating an account."
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={shareLink}
              readOnly
              className="input flex-1 font-mono text-body-sm"
            />
            <Button
              onClick={() => {
                copyToClipboard(shareLink)
                toast.success('Link copied!')
              }}
              variant="secondary"
            >
              <Copy className="w-4 h-4" />
            </Button>
          </div>
          <p className="text-body-sm text-text-muted">
            The link expires in 30 days. You can revoke it anytime from the project settings.
          </p>
          <div className="flex gap-3 justify-end">
            <Button variant="ghost" onClick={() => setShowShareModal(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export const ClientQuestions: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>()
  if (!projectId) return null
  return <ClientQuestionsContent projectId={projectId} />
}

export const PublicQuestionnaire: React.FC = () => {
  const { shareToken } = useParams<{ shareToken: string }>()
  if (!shareToken) return null
  return <ClientQuestionsContent projectId={shareToken} isPublic={true} />
}