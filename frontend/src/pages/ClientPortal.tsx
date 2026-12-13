import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { LayoutDashboard, FileText, ArrowLeft, Mail, Loader2 } from 'lucide-react'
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
import { toast } from 'react-hot-toast'
import { formatDate } from '../lib/utils'

interface ClientPortalQuestion {
  id: string
  question_text: string
  question_type: string
  options?: Array<{ label: string; value: string }> | null
  answer?: string | null
  answered_at?: string | null
}

interface ClientQuestionnaire {
  project_id: string
  project_title: string
  status: string
  sent_at: string
  total_questions: number
  answered_count: number
  completion_percent: number
  questions: ClientPortalQuestion[]
}

interface ClientPortalContentProps {
  email: string
  onChangeEmail: () => void
}

const getStatusBadge = (status: string) => {
  switch (status) {
    case 'complete':
      return <Badge variant="done" dot>Complete</Badge>
    case 'planning':
      return <Badge variant="pending" dot>Planning</Badge>
    case 'clarification':
      return <Badge variant="pending" dot>Clarifying</Badge>
    case 'matching':
      return <Badge variant="pending" dot>Matching</Badge>
    case 'review':
      return <Badge variant="pending" dot>In Review</Badge>
    default:
      return <Badge variant="missing" dot>Draft</Badge>
  }
}

const ClientPortalContent: React.FC<ClientPortalContentProps> = ({ email, onChangeEmail }) => {
  const queryClient = useQueryClient()
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  const {
    data: questionnaires = [],
    isLoading,
    isError,
  } = useQuery<ClientQuestionnaire[]>({
    queryKey: ['client-questionnaires', email],
    queryFn: async () => {
      const response = await api.get<ClientQuestionnaire[]>(
        `/questions/client/${encodeURIComponent(email)}`
      )
      return response.data
    },
    enabled: !!email,
  })

  const answerMutation = useMutation({
    mutationFn: async ({ questionId, answer }: { questionId: string; answer: string }) => {
      const response = await api.post('/questions/answer', { question_id: questionId, answer })
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['client-questionnaires', email] })
      toast.success('Answer saved')
    },
    onError: () => {
      toast.error('Could not save the answer')
    },
  })

  const selectedQuestionnaire =
    questionnaires.find((q) => q.project_id === selectedProjectId) ?? null

  const closeQuestionnaire = () => {
    setSelectedProjectId(null)
    setDrafts({})
  }

  const renderQuestionInput = (question: ClientPortalQuestion) => {
    const answer = question.answer ?? ''

    switch (question.question_type) {
      case 'multiple_choice':
        if (!question.options?.length) return null
        return (
          <RadioGroup
            name={`question-${question.id}`}
            value={answer}
            onChange={(value) => answerMutation.mutate({ questionId: question.id, answer: value })}
            options={question.options.map((opt) => ({ value: opt.value, label: opt.label }))}
            orientation="vertical"
          />
        )

      case 'budget':
        return (
          <Select
            value={answer}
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
          />
        )

      case 'pages':
        return (
          <Select
            value={answer}
            onChange={(value) => answerMutation.mutate({ questionId: question.id, answer: value })}
            options={[
              { value: '1-5', label: '1-5 pages' },
              { value: '6-10', label: '6-10 pages' },
              { value: '11-20', label: '11-20 pages' },
              { value: '20+', label: '20+ pages' },
              { value: 'custom', label: 'Type your own answer' },
            ]}
            placeholder="Select page count"
          />
        )

      case 'auth':
        return (
          <RadioGroup
            name={`question-${question.id}`}
            value={answer}
            onChange={(value) => answerMutation.mutate({ questionId: question.id, answer: value })}
            options={[
              { value: 'email_password', label: 'Yes, with email/password' },
              { value: 'social', label: 'Yes, with social login (Google, GitHub)' },
              { value: 'none', label: 'No, public access only' },
              { value: 'explain', label: 'Not sure - explain options' },
            ]}
            orientation="vertical"
          />
        )

      case 'chatbot':
        return (
          <RadioGroup
            name={`question-${question.id}`}
            value={answer}
            onChange={(value) => answerMutation.mutate({ questionId: question.id, answer: value })}
            options={[
              { value: 'yes', label: 'Yes, we need a chatbot' },
              { value: 'no', label: 'No chatbot needed' },
              { value: 'not_sure', label: 'Not sure - explain options' },
            ]}
            orientation="vertical"
          />
        )

      default:
        return (
          <div className="space-y-2">
            <Textarea
              value={drafts[question.id] ?? answer}
              onChange={(e) =>
                setDrafts((current) => ({ ...current, [question.id]: e.target.value }))
              }
              onBlur={() => {
                const draft = drafts[question.id]
                if (draft !== undefined && draft !== answer) {
                  answerMutation.mutate({ questionId: question.id, answer: draft })
                }
              }}
              rows={4}
              placeholder="Type your answer here..."
            />
            <p className="text-caption text-text-muted">Your answer saves when you click away.</p>
          </div>
        )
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

  return (
    <div className="min-h-screen flex flex-col bg-bg-primary">
      <Header />

      <main className="flex-1 py-8">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-accent-gold/10 flex items-center justify-center text-accent-gold">
                  <LayoutDashboard className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-display-sm font-bold text-text-primary">Client Portal</h1>
                  <p className="text-body text-text-muted">{email}</p>
                </div>
              </div>
              <Button variant="ghost" onClick={onChangeEmail}>
                Change email
              </Button>
            </div>
          </div>

          {isError ? (
            <Card className="text-center py-12">
              <p className="text-body text-text-muted">
                We could not load your questionnaires. Please try again.
              </p>
            </Card>
          ) : questionnaires.length === 0 ? (
            <Card className="text-center py-12">
              <FileText className="w-12 h-12 mx-auto text-border-light mb-4" />
              <h3 className="text-heading-md font-semibold text-text-primary mb-2">
                No questionnaires yet
              </h3>
              <p className="text-body text-text-muted">
                No questionnaires are linked to this email yet. If you received a share link from
                your developer, open that link instead.
              </p>
            </Card>
          ) : (
            <div className="space-y-4">
              {questionnaires.map((q) => (
                <Card
                  key={q.project_id}
                  variant="interactive"
                  onClick={() => setSelectedProjectId(q.project_id)}
                >
                  <div className="p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-accent-gold/10 flex items-center justify-center text-accent-gold">
                          <FileText className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="text-heading-md font-semibold text-text-primary">
                            {q.project_title}
                          </h3>
                          <p className="text-body-sm text-text-muted">
                            Sent on {q.sent_at ? formatDate(q.sent_at) : 'unknown date'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        {getStatusBadge(q.status)}
                        <div className="text-right">
                          <p className="text-body-sm font-medium text-text-primary">
                            {q.answered_count} / {q.total_questions} answered
                          </p>
                          <p className="text-caption text-text-muted">
                            {q.completion_percent}% complete
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="mt-4 pt-4 border-t border-border-light flex items-center justify-between">
                      <span className="text-body-sm text-text-muted">
                        Click to view and answer questions
                      </span>
                      <ArrowLeft className="w-5 h-5 text-text-muted" />
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>

      <Footer />

      <Modal
        isOpen={!!selectedQuestionnaire}
        onClose={closeQuestionnaire}
        title={selectedQuestionnaire?.project_title}
        description="Answer questions for this project"
        size="xl"
      >
        {selectedQuestionnaire && (
          <div className="space-y-6 max-h-[70vh] overflow-y-auto">
            {selectedQuestionnaire.questions.length === 0 ? (
              <div className="text-center py-12 text-text-muted">
                <FileText className="w-12 h-12 mx-auto text-border-light mb-4" />
                <p className="text-body">No questions in this questionnaire</p>
              </div>
            ) : (
              selectedQuestionnaire.questions.map((question, index) => (
                <Card key={question.id} className="p-6">
                  <div className="flex gap-4">
                    <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-accent-gold/10 flex items-center justify-center text-accent-gold">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-start gap-2 mb-3">
                        <span className="text-heading-sm font-semibold text-text-primary">
                          Q{index + 1}. {question.question_text}
                        </span>
                        {question.answer ? (
                          <Badge variant="done" dot>Answered</Badge>
                        ) : (
                          <Badge variant="pending" dot>Pending</Badge>
                        )}
                      </div>
                      {renderQuestionInput(question)}
                    </div>
                  </div>
                </Card>
              ))
            )}

            <div className="flex gap-3 justify-end pt-4 border-t border-border-light">
              <Button variant="ghost" onClick={closeQuestionnaire}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

export const ClientPortal: React.FC = () => {
  const [email, setEmail] = useState('')
  const [submittedEmail, setSubmittedEmail] = useState('')

  if (!submittedEmail) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center py-20">
          <Card className="max-w-md w-full mx-4">
            <form
              className="p-8 text-center"
              onSubmit={(e) => {
                e.preventDefault()
                const trimmed = email.trim().toLowerCase()
                if (trimmed) setSubmittedEmail(trimmed)
              }}
            >
              <div className="w-16 h-16 rounded-full bg-accent-gold/10 flex items-center justify-center mx-auto mb-6 text-accent-gold">
                <Mail className="w-8 h-8" />
              </div>
              <h2 className="text-heading-lg font-semibold text-text-primary mb-2">
                Access Client Portal
              </h2>
              <p className="text-body text-text-muted mb-6">
                Enter the email on your account to view your questionnaires
              </p>
              <div className="space-y-4">
                <input
                  type="email"
                  placeholder="your@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input text-center"
                  autoFocus
                  required
                />
                <Button className="w-full" size="lg" type="submit" disabled={!email.trim()}>
                  Access Portal
                </Button>
              </div>
              <p className="text-caption text-text-muted mt-4">
                Received a questionnaire link? You can answer directly from that link without
                signing in.
              </p>
            </form>
          </Card>
        </main>
        <Footer />
      </div>
    )
  }

  return <ClientPortalContent email={submittedEmail} onChangeEmail={() => setSubmittedEmail('')} />
}
