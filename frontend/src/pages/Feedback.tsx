import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, ThumbsUp, MessageSquare, Send, Loader2, Filter, X, ChevronDown } from 'lucide-react'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { Input } from '../components/ui/Input'
import { Textarea } from '../components/ui/Textarea'
import { Select } from '../components/ui/Select'
import { RadioGroup } from '../components/ui/Radio'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { toast } from 'react-hot-toast'
import { cn, formatDate } from '../lib/utils'
import { FEEDBACK_CATEGORIES, FEEDBACK_STATUSES } from '../lib/constants'
import { useAuth } from '../contexts/AuthContext'
import type { Feedback, FeedbackComment } from '../types'

export const FeedbackPage: React.FC = () => {
  const { user, isAuthenticated } = useAuth()
  const queryClient = useQueryClient()
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newFeedback, setNewFeedback] = useState({
    title: '',
    description: '',
    category: 'feature' as const,
    is_public: true,
  })
  const [viewingFeedback, setViewingFeedback] = useState<Feedback | null>(null)
  const [newComment, setNewComment] = useState('')

  const { data: feedbackList = [], isLoading } = useQuery({
    queryKey: ['feedback', categoryFilter, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams()
      if (categoryFilter !== 'all') params.append('category', categoryFilter)
      if (statusFilter !== 'all') params.append('status', statusFilter)
      params.append('public_only', 'true')
      params.append('limit', '50')
      const response = await api.get(`/feedback?${params.toString()}`)
      return response.data
    },
  })

  const { data: comments = [] } = useQuery({
    queryKey: ['feedback-comments', viewingFeedback?.id],
    queryFn: async () => {
      if (!viewingFeedback) return []
      const response = await api.get(`/feedback/${viewingFeedback.id}/comments`)
      return response.data
    },
    enabled: !!viewingFeedback,
  })

  const createFeedbackMutation = useMutation({
    mutationFn: async (data: typeof newFeedback) => {
      const response = await api.post('/feedback', data)
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feedback'] })
      setShowCreateModal(false)
      setNewFeedback({ title: '', description: '', category: 'feature', is_public: true })
      toast.success('Feedback submitted')
    },
  })

  const voteMutation = useMutation({
    mutationFn: async (feedbackId: string) => {
      const response = await api.post(`/feedback/${feedbackId}/vote`)
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feedback'] })
    },
  })

  const addCommentMutation = useMutation({
    mutationFn: async ({ feedbackId, content }: { feedbackId: string; content: string }) => {
      const response = await api.post(`/feedback/${feedbackId}/comments`, { content })
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feedback-comments', viewingFeedback?.id] })
      setNewComment('')
      toast.success('Comment added')
    },
  })

  const filteredFeedback = feedbackList.filter(f => {
    if (categoryFilter !== 'all' && f.category !== categoryFilter) return false
    if (statusFilter !== 'all' && f.status !== statusFilter) return false
    return true
  })

  return (
    <div className="min-h-screen flex flex-col bg-bg-primary">
      <Header />
      
      <main className="flex-1 py-8">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="mb-8">
            <Badge variant="estimate" className="mb-4 inline-flex" dot>
              Community Feedback
            </Badge>
            <h1 className="text-display-md font-bold text-text-primary mb-4">Help shape BriefReady</h1>
            <p className="text-body-lg text-text-secondary">
              Share ideas, report bugs, request features. Vote on what matters most.
            </p>
          </div>

          {/* Create Feedback Button */}
          <div className="mb-6 flex justify-end">
            <Button onClick={() => setShowCreateModal(true)} leftIcon={<Plus className="w-4 h-4" />}>
              Submit Feedback
            </Button>
          </div>

          {/* Filters */}
          <Card className="mb-6">
            <div className="p-4">
              <div className="flex flex-wrap gap-4">
                <Select
                  value={categoryFilter}
                  onChange={setCategoryFilter}
                  options={[{ value: 'all', label: 'All Categories' }, ...FEEDBACK_CATEGORIES]}
                  placeholder="Filter by category"
                  className="w-48"
                />
                <Select
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={[{ value: 'all', label: 'All Statuses' }, ...FEEDBACK_STATUSES]}
                  placeholder="Filter by status"
                  className="w-48"
                />
                <div className="flex-1" />
                <span className="text-body-sm text-text-muted self-center">
                  {filteredFeedback.length} item{filteredFeedback.length !== 1 ? 's' : ''}
                </span>
              </div>
            </div>
          </Card>

          {/* Feedback List */}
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
            ) : filteredFeedback.length === 0 ? (
              <Card className="text-center py-12">
                <MessageSquare className="w-12 h-12 mx-auto text-border-light mb-4" />
                <h3 className="text-heading-md font-semibold text-text-primary mb-2">No feedback yet</h3>
                <p className="text-body text-text-muted mb-4">Be the first to share your thoughts!</p>
                <Button onClick={() => setShowCreateModal(true)}>
                  <Plus className="w-4 h-4 mr-2" />
                  Submit Feedback
                </Button>
              </Card>
            ) : (
              filteredFeedback.map((feedback) => (
                <Card key={feedback.id} variant="interactive" className="p-6">
                  <div className="flex gap-4">
                    <div className="flex flex-col items-center gap-2 w-16 flex-shrink-0">
                      <Button
                        variant={feedback.has_voted ? 'primary' : 'ghost'}
                        size="sm"
                        className="w-full"
                        onClick={() => voteMutation.mutate(feedback.id)}
                        disabled={voteMutation.isPending || !isAuthenticated}
                      >
                        <ThumbsUp className="w-4 h-4 mr-1" />
                        <span>{feedback.votes}</span>
                      </Button>
                      {!isAuthenticated && (
                        <p className="text-caption text-text-muted text-center">Sign in to vote</p>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-4 mb-2">
                        <div>
                          <h3 className="font-semibold text-text-primary">{feedback.title}</h3>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge variant={feedback.category as 'bug' | 'feature' | 'improvement' | 'other'} className="text-caption">
                              {feedback.category}
                            </Badge>
                            <Badge variant={feedback.status as 'open' | 'in_review' | 'planned' | 'in_progress' | 'done' | 'rejected'} className="text-caption">
                              {feedback.status.replace('_', ' ')}
                            </Badge>
                          </div>
                        </div>
                        <span className="text-body-sm text-text-muted">{formatDate(feedback.created_at)}</span>
                      </div>
                      <p className="text-body text-text-secondary mb-4 line-clamp-3">{feedback.description}</p>
                      <div className="flex items-center gap-2 text-caption text-text-muted">
                        {feedback.user_name && (
                          <>
                            <span>{feedback.user_name}</span>
                            <span>•</span>
                          </>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setViewingFeedback(feedback)}
                        >
                          <MessageSquare className="w-4 h-4 mr-1" />
                          {feedback.votes > 0 || comments.length > 0 ? 'View Discussion' : 'Comment'}
                        </Button>
                      </div>
                    </div>
                  </div>
                </Card>
              ))
            )}
          </div>

          {/* Empty state for new users */}
          {feedbackList.length === 0 && !isLoading && (
            <Card className="text-center py-12">
              <MessageSquare className="w-12 h-12 mx-auto text-border-light mb-4" />
              <h3 className="text-heading-md font-semibold text-text-primary mb-2">No feedback yet</h3>
              <p className="text-body text-text-muted mb-4">Be the first to share your thoughts!</p>
              <Button onClick={() => setShowCreateModal(true)}>
                <Plus className="w-4 h-4 mr-2" />
                Submit Feedback
              </Button>
            </Card>
          )}
        </div>
      </main>

      <Footer />

      {/* Create Feedback Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Submit Feedback"
        description="Help us improve BriefReady by sharing your ideas, bugs, or feature requests"
        size="lg"
      >
        <form onSubmit={(e) => { e.preventDefault(); createFeedbackMutation.mutate(newFeedback) }} className="space-y-6">
          <Input
            label="Title"
            value={newFeedback.title}
            onChange={(e) => setNewFeedback({ ...newFeedback, title: e.target.value })}
            placeholder="Brief, descriptive title"
            required
          />
          <Textarea
            label="Description"
            value={newFeedback.description}
            onChange={(e) => setNewFeedback({ ...newFeedback, description: e.target.value })}
            placeholder="Describe your feedback in detail..."
            rows={5}
            required
          />
          <RadioGroup
            label="Category"
            name="feedback-category"
            value={newFeedback.category}
            onChange={(value) => setNewFeedback({ ...newFeedback, category: value as any })}
            options={FEEDBACK_CATEGORIES.map(c => ({ value: c.value, label: c.label }))}
            orientation="vertical"
          />
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="is-public"
              checked={newFeedback.is_public}
              onChange={(e) => setNewFeedback({ ...newFeedback, is_public: e.target.checked })}
              className="checkbox"
            />
            <label htmlFor="is-public" className="font-medium text-text-primary cursor-pointer">
              Make this feedback public (visible to community)
            </label>
          </div>
          <div className="flex gap-3 justify-end pt-4 border-t border-border-light">
            <Button variant="ghost" onClick={() => setShowCreateModal(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={createFeedbackMutation.isPending}
            >
              {createFeedbackMutation.isPending ? 'Submitting...' : 'Submit Feedback'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* View Feedback Modal */}
      {viewingFeedback && (
        <Modal
          isOpen={!!viewingFeedback}
          onClose={() => setViewingFeedback(null)}
          title={viewingFeedback.title}
          size="lg"
        >
          <div className="space-y-6">
            <div className="flex items-center gap-2">
              <Badge variant={viewingFeedback.category as 'bug' | 'feature' | 'improvement' | 'other'} className="text-caption">
                {viewingFeedback.category}
              </Badge>
              <Badge variant={viewingFeedback.status as 'open' | 'in_review' | 'planned' | 'in_progress' | 'done' | 'rejected'} className="text-caption">
                {viewingFeedback.status.replace('_', ' ')}
              </Badge>
              <span className="text-body-sm text-text-muted ml-auto">{formatDate(viewingFeedback.created_at)}</span>
            </div>
            <p className="text-body text-text-secondary">{viewingFeedback.description}</p>

            <div className="pt-6 border-t border-border-light">
              <h3 className="text-heading-sm font-semibold text-text-primary mb-4">Comments ({comments.length})</h3>
              <div className="space-y-4 max-h-64 overflow-y-auto">
                {comments.length === 0 ? (
                  <p className="text-body text-text-muted text-center py-8">No comments yet. Be the first to comment!</p>
                ) : (
                  comments.map((comment: FeedbackComment) => (
                    <div key={comment.id} className="p-4 rounded-lg bg-bg-tertiary/50 border border-border-light">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium text-text-primary">{comment.user_name || 'Anonymous'}</span>
                        <span className="text-caption text-text-muted">{formatDate(comment.created_at)}</span>
                      </div>
                      <p className="text-body text-text-secondary">{comment.content}</p>
                    </div>
                  ))
                )}
              </div>

              {isAuthenticated && (
                <form onSubmit={(e) => { e.preventDefault(); addCommentMutation.mutate({ feedbackId: viewingFeedback.id, content: newComment }); setNewComment('') }} className="mt-4">
                  <Textarea
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder="Add a comment..."
                    rows={3}
                  />
                  <div className="flex justify-end mt-2">
                    <Button type="submit" disabled={!newComment.trim() || addCommentMutation.isPending}>
                      {addCommentMutation.isPending ? 'Posting...' : 'Post Comment'}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}