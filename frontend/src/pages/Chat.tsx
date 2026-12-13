import React, { useState, useRef, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Send, Loader2, Copy, AlertTriangle, Info, Link as LinkIcon, X, RefreshCw, ArrowLeft, Bot, FileText } from 'lucide-react'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { toast } from 'react-hot-toast'
import { cn, formatDateTime } from '../lib/utils'
import type { ChatMessage, ChatResponse, Project } from '../types'

interface ChatProps {
  projectId: string
}

const ChatContent: React.FC<ChatProps> = ({ projectId }) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [message, setMessage] = useState('')
  const [showSources, setShowSources] = useState<string | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const { data: project } = useQuery({
    queryKey: ['projects', projectId],
    queryFn: async () => {
      const response = await api.get(`/projects/${projectId}`)
      return response.data
    },
    enabled: !!projectId,
  })

  const { data: messages = [] } = useQuery({
    queryKey: ['chat', projectId],
    queryFn: async () => {
      const response = await api.get(`/chat/${projectId}`)
      return response.data
    },
    enabled: !!projectId,
    refetchInterval: 5000,
  })

  const sendMutation = useMutation({
    mutationFn: async (msg: string) => {
      const response = await api.post<ChatResponse>(`/chat/${projectId}`, { message: msg })
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat', projectId] })
      setMessage('')
    },
    onError: () => {
      toast.error('Failed to send message')
    },
  })

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (message.trim() && !sendMutation.isPending) {
      sendMutation.mutate(message.trim())
    }
  }

  const copySource = (source: any) => {
    const text = JSON.stringify(source, null, 2)
    navigator.clipboard.writeText(text)
    toast.success('Source copied')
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
      
      <main className="flex-1 flex flex-col">
        <div className="mx-auto max-w-4xl w-full px-4 sm:px-6 lg:px-8 flex-1 flex flex-col">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 pb-4 border-b border-border-light">
            <div>
              <nav className="flex items-center gap-2 text-body-sm text-text-muted mb-2" aria-label="Breadcrumb">
                <Link to="/dashboard" className="hover:text-accent-gold">Dashboard</Link>
                <span>/</span>
                <Link to={`/brief-review/${projectId}`} className="hover:text-accent-gold">Review</Link>
                <span>/</span>
                <span className="text-text-primary">AI Assistant</span>
              </nav>
              <h1 className="text-heading-lg font-bold text-text-primary">Chat with Project</h1>
              <p className="text-body text-text-muted">Ask questions about this brief. AI answers are based only on project data.</p>
            </div>
            <Link to={`/brief-review/${projectId}`}>
              <Button variant="outline" leftIcon={<ArrowLeft className="w-4 h-4" />}>
                Back to Brief
              </Button>
            </Link>
          </div>

          {/* Disclaimer */}
          <div className="mb-4 p-4 bg-warning/10 border border-warning/20 rounded-lg">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-warning flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-warning">AI Assistant Disclaimer</p>
                <p className="text-body-sm text-text-secondary mt-1">
                  Responses are generated from project data only. Always verify before acting.
                  AI may not know about recent changes. <span className="text-accent-gold font-medium">"I don't know"</span> is a valid answer.
                </p>
              </div>
            </div>
          </div>

          {/* Chat Messages */}
          <div className="flex-1 overflow-y-auto space-y-4 pb-4" role="log" aria-live="polite">
            {messages.length === 0 ? (
              <div className="text-center py-12 text-text-muted">
                <Info className="w-12 h-12 mx-auto text-border-light mb-4" />
                <h3 className="text-heading-md font-semibold text-text-primary mb-2">Start a conversation</h3>
                <p className="text-body text-text-secondary">Ask about requirements, estimates, clarification questions, or anything in this project.</p>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                  {[
                    'What are the confirmed deliverables?',
                    'What vague terms were flagged?',
                    'What is the estimated cost?',
                    'What questions are pending client answers?',
                  ].map((suggestion, index) => (
                    <Button key={index} variant="outline" size="sm" onClick={() => sendMutation.mutate(suggestion)}>
                      {suggestion}
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                <div key={msg.id} className={cn('flex gap-3', msg.role === 'user' && 'flex-row-reverse')}>
                  <div className={cn('w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0', msg.role === 'user' ? 'bg-accent-gold text-bg-primary' : 'bg-bg-tertiary text-text-secondary')}>
                    {msg.role === 'user' ? (
                      <span className="font-medium text-sm">{project?.title?.charAt(0) || 'U'}</span>
                    ) : (
                      <Info className="w-5 h-5" />
                    )}
                  </div>
                  <div className={cn('flex-1 max-w-[80%]', msg.role === 'user' ? 'text-right' : '')}>
                    <div className={cn('p-4 rounded-2xl', msg.role === 'user' ? 'bg-accent-gold text-bg-primary' : 'bg-bg-tertiary text-text-primary')}>
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    </div>
                    <div className={cn('flex items-center gap-2 mt-1 text-caption text-text-muted', msg.role === 'user' ? 'justify-end' : '')}>
                      <span>{formatDateTime(msg.created_at)}</span>
                      {msg.metadata?.provider && (
                        <Badge variant="default" className="text-[10px]">
                          {msg.metadata.provider}
                        </Badge>
                      )}
                      {msg.role === 'assistant' && msg.metadata?.sources && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-caption p-1"
                          onClick={() => setShowSources(msg.id)}
                        >
                          <LinkIcon className="w-3 h-3 mr-1" />
                          Sources ({msg.metadata.sources.length})
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
                ))}
                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          {/* Input */}
          <div className="border-t border-border-light pt-4">
            <form onSubmit={handleSubmit} className="flex gap-3">
              <Input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Ask about this project..."
                className="flex-1"
                disabled={sendMutation.isPending}
              />
              <Button
                type="submit"
                size="lg"
                disabled={!message.trim() || sendMutation.isPending}
              >
                {sendMutation.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
              </Button>
            </form>
            <p className="text-caption text-text-muted mt-2 text-center">
              AI responses are based on project data only. No external knowledge.
            </p>
          </div>
        </div>
      </main>

      <Footer />

      {/* Sources Modal */}
      {showSources && (
        <Modal
          isOpen={!!showSources}
          onClose={() => setShowSources(null)}
          title="Sources"
          size="lg"
        >
          <div>
            {messages.find(m => m.id === showSources)?.metadata?.sources?.map((source: any, index: number) => (
              <div key={index} className="p-4 mb-4 rounded-lg bg-bg-tertiary/50 border border-border-light">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-medium text-text-primary capitalize">{source.type}</span>
                  <Button variant="ghost" size="sm" onClick={() => copySource(source)}>
                    <Copy className="w-4 h-4" />
                  </Button>
                </div>
                <pre className="text-body-sm text-text-secondary overflow-x-auto whitespace-pre-wrap max-h-64">
                  {JSON.stringify(source, null, 2)}
                </pre>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}

export const Chat: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>()
  if (!projectId) return <ChatLanding />
  return <ChatContent projectId={projectId} />
}

const ChatLanding: React.FC = () => {
  const { data: projects = [], isLoading } = useQuery<Project[]>({
    queryKey: ['projects'],
    queryFn: async () => {
      const response = await api.get<Project[]>('/projects')
      return response.data
    },
  })

  return (
    <div className="min-h-screen flex flex-col bg-bg-primary">
      <Header />

      <main className="flex-1 py-8">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4 mb-8">
            <div className="w-12 h-12 rounded-xl bg-accent-gold/10 flex items-center justify-center text-accent-gold">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-display-sm font-bold text-text-primary">AI Assistant</h1>
              <p className="text-body text-text-muted">
                Choose a project to ask questions about its brief, scope, and estimate.
              </p>
            </div>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="w-8 h-8 animate-spin text-accent-gold" />
            </div>
          ) : projects.length === 0 ? (
            <Card className="text-center py-12">
              <FileText className="w-12 h-12 mx-auto text-border-light mb-4" />
              <h3 className="text-heading-md font-semibold text-text-primary mb-2">
                No projects yet
              </h3>
              <p className="text-body text-text-muted mb-6">
                Create a brief first, then the assistant can answer questions about it.
              </p>
              <Link to="/new-brief">
                <Button>Create a Brief</Button>
              </Link>
            </Card>
          ) : (
            <div className="space-y-3">
              {projects.map((project) => (
                <Link key={project.id} to={`/chat/${project.id}`}>
                  <Card variant="interactive">
                    <div className="p-5 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-lg bg-accent-gold/10 flex items-center justify-center text-accent-gold">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-heading-sm font-semibold text-text-primary">
                            {project.title}
                          </h3>
                          <p className="text-body-sm text-text-muted">{project.status}</p>
                        </div>
                      </div>
                      <ArrowLeft className="w-5 h-5 text-text-muted rotate-180" />
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  )
}