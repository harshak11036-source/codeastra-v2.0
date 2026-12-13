import React, { useState } from 'react'
import { ArrowLeft, Calendar, Clock, MapPin, Video, CheckCircle, XCircle, Loader2, Send, ExternalLink, Download, Bell } from 'lucide-react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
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
import { toast } from 'react-hot-toast'
import { cn, formatDate, formatCurrency, generateMeetingLink, generateCalendarEventLink, MeetingPlatform } from '../lib/utils'
import type { Consultation as ConsultationType, Project } from '../types'

interface ConsultationPageProps {
  projectId: string
}

const ConsultationContent: React.FC<ConsultationPageProps> = ({ projectId }) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [showBookingModal, setShowBookingModal] = useState(false)
  const [editingConsultationId, setEditingConsultationId] = useState<string | null>(null)
  const [editData, setEditData] = useState<{ status: ConsultationType['status']; meeting_link: string; notes: string }>({ status: 'requested', meeting_link: '', notes: '' })
  const [bookingData, setBookingData] = useState({
    developer_id: '',
    preferred_date: '',
    preferred_time: '',
    timezone: 'Asia/Kolkata',
    notes: '',
    meeting_platform: 'google-meet' as MeetingPlatform,
    meeting_link: '',
  })
  const [showCalendarLinks, setShowCalendarLinks] = useState(false)
  const [calendarLinks, setCalendarLinks] = useState<{ googleCalendar: string; outlook: string; ics: string } | null>(null)

  const { data: project, isLoading: projectLoading } = useQuery({
    queryKey: ['projects', projectId],
    queryFn: async () => {
      const response = await api.get(`/projects/${projectId}`)
      return response.data
    },
    enabled: !!projectId,
  })

  const { data: consultations = [], isLoading: consultationsLoading } = useQuery({
    queryKey: ['consultations', projectId],
    queryFn: async () => {
      const response = await api.get(`/consultations?project_id=${projectId}`)
      return response.data
    },
    enabled: !!projectId,
    // Poll so developer/admin responses (accept, decline, reschedule, link)
    // show up here without a page refresh.
    refetchInterval: 15000,
  })

  const { data: developers = [] } = useQuery({
    queryKey: ['developers'],
    queryFn: async () => {
      const response = await api.get('/developers')
      return response.data
    },
  })

  const createConsultationMutation = useMutation({
    mutationFn: async (data: { project_id: string; developer_id: string; preferred_date: string; preferred_time: string; timezone?: string; notes?: string; meeting_link?: string }) => {
      const response = await api.post('/consultations', data)
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['consultations', projectId] })
      setShowBookingModal(false)
      toast.success('Consultation requested')
    },
  })

  const updateConsultationMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<ConsultationType> }) => {
      const response = await api.patch(`/consultations/${id}`, data)
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['consultations', projectId] })
      setEditingConsultationId(null)
      toast.success('Consultation updated')
    },
  })

  const deleteConsultationMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/consultations/${id}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['consultations', projectId] })
      toast.success('Consultation cancelled')
    },
  })

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'confirmed': return <Badge variant="confirmed" dot>Confirmed</Badge>
      case 'completed': return <Badge variant="done" dot>Completed</Badge>
      case 'cancelled': return <Badge variant="missing" dot>Cancelled</Badge>
      case 'declined': return <Badge variant="missing" dot>Declined</Badge>
      default: return <Badge variant="pending" dot>Pending</Badge>
    }
  }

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

  const upcomingConsultations = consultations.filter(c => c.status === 'requested' || c.status === 'confirmed')
  const pastConsultations = consultations.filter(c => c.status === 'completed' || c.status === 'cancelled' || c.status === 'declined')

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
                <Link to={`/developer-estimate/${projectId}`} className="hover:text-accent-gold">Estimate</Link>
                <span>/</span>
                <span className="text-text-primary">Consultation</span>
              </nav>
              <h1 className="text-display-sm font-bold text-text-primary">{project.title}</h1>
              <p className="text-body text-text-muted mt-1">Schedule and manage developer consultations</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button variant="outline" onClick={() => navigate(`/developer-estimate/${projectId}`)}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Estimate
              </Button>
              <Button variant="primary" onClick={() => setShowBookingModal(true)}>
                <Calendar className="w-4 h-4 mr-2" />
                Book Consultation
              </Button>
            </div>
          </div>

          {/* Upcoming Consultations */}
          <section className="mb-8">
            <h2 className="text-heading-md font-semibold text-text-primary mb-4">Upcoming Consultations</h2>
            {upcomingConsultations.length === 0 ? (
              <Card className="text-center py-12">
                <Calendar className="w-12 h-12 mx-auto text-border-light mb-4" />
                <h3 className="text-heading-md font-semibold text-text-primary mb-2">No upcoming consultations</h3>
                <p className="text-body text-text-muted mb-4">Book your first consultation with a matched developer.</p>
                <Button onClick={() => setShowBookingModal(true)}>
                  <Calendar className="w-4 h-4 mr-2" />
                  Book Consultation
                </Button>
              </Card>
            ) : (
              <div className="space-y-4">
                {upcomingConsultations.map((consultation) => {
                  const developer = developers.find(d => d.id === consultation.developer_id)
                  return (
                    <Card key={consultation.id} variant="interactive">
                      <div className="p-6">
                        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                          <div className="flex items-center gap-4">
                            <div className="w-14 h-14 rounded-xl bg-accent-gold/10 flex items-center justify-center text-accent-gold font-bold text-xl flex-shrink-0">
                              {developer?.full_name.split(' ').map(n => n[0]).join('') || '?'}
                            </div>
                            <div>
                              <div className="flex items-center gap-3 mb-2">
                                <h3 className="text-heading-md font-semibold text-text-primary">
                                  {developer?.full_name || 'Developer'}
                                </h3>
                                {getStatusBadge(consultation.status)}
                              </div>
                              <div className="flex flex-wrap gap-6 text-body-sm text-text-muted">
                                <span className="flex items-center gap-1">
                                  <Calendar className="w-4 h-4" />
                                  {formatDate(consultation.preferred_date)}
                                </span>
                                <span className="flex items-center gap-1">
                                  <Clock className="w-4 h-4" />
                                  {consultation.preferred_time} {consultation.timezone}
                                </span>
                                {consultation.meeting_link && (
                                  <a
                                    href={consultation.meeting_link}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-1 text-accent-gold hover:underline"
                                  >
                                    <Video className="w-4 h-4" />
                                    Meeting Link
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-3">
                            {consultation.status === 'requested' && (
                              <>
                                <Button variant="outline" size="sm" onClick={() => {
                                  setEditingConsultationId(consultation.id)
                                  setEditData({ status: 'confirmed', meeting_link: '', notes: '' })
                                }}>
                                  <CheckCircle className="w-4 h-4 mr-2" />
                                  Confirm
                                </Button>
                                <Button variant="ghost" size="sm" onClick={() => deleteConsultationMutation.mutate(consultation.id)}>
                                  <XCircle className="w-4 h-4 mr-2 text-error" />
                                  Cancel
                                </Button>
                              </>
                            )}
                            {consultation.status === 'confirmed' && (
                              <>
                                <Button variant="primary" size="sm" onClick={() => {
                                  setEditingConsultationId(consultation.id)
                                  setEditData({ status: 'completed', meeting_link: '', notes: '' })
                                }}>
                                  <CheckCircle className="w-4 h-4 mr-2" />
                                  Mark Complete
                                </Button>
                                <Button variant="ghost" size="sm" onClick={() => deleteConsultationMutation.mutate(consultation.id)}>
                                  <XCircle className="w-4 h-4 mr-2 text-error" />
                                  Cancel
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </Card>
                  )
                })}
              </div>
            )}
          </section>

          {/* Past Consultations */}
          {pastConsultations.length > 0 && (
            <section className="mb-8">
              <h2 className="text-heading-md font-semibold text-text-primary mb-4">Past Consultations</h2>
              <div className="space-y-4">
                {pastConsultations.map((consultation) => {
                  const developer = developers.find(d => d.id === consultation.developer_id)
                  return (
                    <Card key={consultation.id} variant="default">
                      <div className="p-6">
                        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                          <div className="flex items-center gap-4">
                            <div className="w-14 h-14 rounded-xl bg-text-muted/10 flex items-center justify-center text-text-muted font-bold text-xl flex-shrink-0">
                              {developer?.full_name.split(' ').map(n => n[0]).join('') || '?'}
                            </div>
                            <div>
                              <div className="flex items-center gap-3 mb-2">
                                <h3 className="text-heading-md font-semibold text-text-primary">
                                  {developer?.full_name || 'Developer'}
                                </h3>
                                {getStatusBadge(consultation.status)}
                              </div>
                              <div className="flex flex-wrap gap-6 text-body-sm text-text-muted">
                                <span className="flex items-center gap-1">
                                  <Calendar className="w-4 h-4" />
                                  {formatDate(consultation.preferred_date)}
                                </span>
                                <span className="flex items-center gap-1">
                                  <Clock className="w-4 h-4" />
                                  {consultation.preferred_time} {consultation.timezone}
                                </span>
                              </div>
                            </div>
                          </div>
                          {consultation.notes && (
                            <div className="mt-4 p-4 bg-bg-tertiary rounded-lg">
                              <p className="text-body-sm text-text-secondary">{consultation.notes}</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </Card>
                  )
                })}
              </div>
            </section>
          )}

          {/* Book Consultation Modal */}
          <Modal
            isOpen={showBookingModal}
            onClose={() => { setShowBookingModal(false); setShowCalendarLinks(false); }}
            title="Book Consultation"
            description="Schedule a call with a matched developer"
            size="lg"
          >
            <div className="space-y-6">
              <div className="grid md:grid-cols-2 gap-4">
                <Select
                  label="Select Developer"
                  value={bookingData.developer_id}
                  onChange={(value) => setBookingData({ ...bookingData, developer_id: value })}
                  options={developers.map((dev) => ({
                    value: dev.id,
                    label: `${dev.full_name} (${dev.skill_level}) - ${formatCurrency(dev.hourly_rate_inr)}/hr`,
                  }))}
                  placeholder="Choose a developer"
                  required
                />
                <Input
                  type="date"
                  label="Preferred Date"
                  value={bookingData.preferred_date}
                  onChange={(e) => setBookingData({ ...bookingData, preferred_date: e.target.value })}
                  placeholder="Select date"
                  required
                  min={new Date().toISOString().split('T')[0]}
                />
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <Input
                  type="time"
                  label="Preferred Time"
                  value={bookingData.preferred_time}
                  onChange={(e) => setBookingData({ ...bookingData, preferred_time: e.target.value })}
                  placeholder="Select time"
                  required
                />
                <Input
                  label="Timezone"
                  value={bookingData.timezone}
                  onChange={(e) => setBookingData({ ...bookingData, timezone: e.target.value })}
                  placeholder="Asia/Kolkata"
                />
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <Select
                  label="Meeting Platform"
                  value={bookingData.meeting_platform}
                  onChange={(value) => setBookingData({ ...bookingData, meeting_platform: value as MeetingPlatform })}
                  options={[
                    { value: 'google-meet', label: 'Google Meet' },
                    { value: 'zoom', label: 'Zoom' },
                    { value: 'teams', label: 'Microsoft Teams' },
                    { value: 'custom', label: 'Custom URL' },
                  ]}
                />
                {bookingData.meeting_platform === 'custom' && (
                  <Input
                    label="Custom Meeting URL"
                    value={bookingData.meeting_link}
                    onChange={(e) => setBookingData({ ...bookingData, meeting_link: e.target.value })}
                    placeholder="https://..."
                  />
                )}
              </div>
              <Textarea
                label="Notes (optional)"
                value={bookingData.notes}
                onChange={(e) => setBookingData({ ...bookingData, notes: e.target.value })}
                placeholder="Any specific topics to discuss..."
                rows={3}
              />
              <div className="flex gap-3 justify-end">
                <Button variant="ghost" onClick={() => { setShowBookingModal(false); setShowCalendarLinks(false); }}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={async () => {
                    const selectedDev = developers.find(d => d.id === bookingData.developer_id)
                    const startTime = bookingData.preferred_date && bookingData.preferred_time
                      ? new Date(`${bookingData.preferred_date}T${bookingData.preferred_time}`)
                      : new Date()

                    // Generate meeting link
                    const meetingLink = generateMeetingLink({
                      platform: bookingData.meeting_platform,
                      title: `Consultation: ${project?.title}`,
                      description: bookingData.notes,
                      startTime,
                      durationMinutes: 60,
                      attendees: selectedDev ? [selectedDev.email] : [],
                      customUrl: bookingData.meeting_platform === 'custom' ? bookingData.meeting_link : undefined,
                    })

                    // Generate calendar links
                    const calLinks = generateCalendarEventLink({
                      platform: bookingData.meeting_platform,
                      title: `Consultation: ${project?.title}`,
                      description: bookingData.notes,
                      startTime,
                      durationMinutes: 60,
                      attendees: selectedDev ? [selectedDev.email] : [],
                    })
                    setCalendarLinks(calLinks)

                    // Create consultation
                    await createConsultationMutation.mutateAsync({
                      project_id: projectId,
                      developer_id: bookingData.developer_id,
                      preferred_date: bookingData.preferred_date,
                      preferred_time: bookingData.preferred_time,
                      timezone: bookingData.timezone,
                      notes: bookingData.notes,
                      meeting_link: meetingLink,
                    })

                    setShowBookingModal(false)
                    setShowCalendarLinks(true)
                    toast.success('Consultation requested!')
                  }}
                  disabled={createConsultationMutation.isPending || !bookingData.developer_id || !bookingData.preferred_date || !bookingData.preferred_time}
                >
                  {createConsultationMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4 mr-2" />
                      Request Consultation
                    </>
                  )}
                </Button>
              </div>
            </div>
          </Modal>

          {/* Calendar Links Modal */}
          {showCalendarLinks && calendarLinks && (
            <Modal
              isOpen={showCalendarLinks}
              onClose={() => setShowCalendarLinks(false)}
              title="Add to Calendar"
              description="Save this consultation to your calendar"
              size="md"
            >
              <div className="space-y-4">
                <p className="text-body text-text-secondary">Click a button below to add the event to your calendar:</p>
                <div className="grid sm:grid-cols-3 gap-3">
                  <Button
                    variant="outline"
                    onClick={() => {
                      window.open(calendarLinks.googleCalendar, '_blank')
                      setShowCalendarLinks(false)
                    }}
                    leftIcon={<ExternalLink className="w-4 h-4" />}
                    className="h-12"
                  >
                    Google Calendar
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      window.open(calendarLinks.outlook, '_blank')
                      setShowCalendarLinks(false)
                    }}
                    leftIcon={<ExternalLink className="w-4 h-4" />}
                    className="h-12"
                  >
                    Outlook
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      const a = document.createElement('a')
                      a.href = calendarLinks.ics
                      a.download = `consultation-${project?.title.replace(/\s+/g, '-')}.ics`
                      document.body.appendChild(a)
                      a.click()
                      document.body.removeChild(a)
                      setShowCalendarLinks(false)
                    }}
                    leftIcon={<Download className="w-4 h-4" />}
                    className="h-12"
                  >
                    Download .ics
                  </Button>
                </div>
                <p className="text-caption text-text-muted">
                  The .ics file works with Apple Calendar, Google Calendar, Outlook, and others.
                </p>
              </div>
            </Modal>
          )}

          {/* Edit Consultation Modal */}
          {editingConsultationId && (
            <Modal
              isOpen={!!editingConsultationId}
              onClose={() => setEditingConsultationId(null)}
              title="Update Consultation"
              size="lg"
            >
              <div className="space-y-4">
                <Select
                  label="Status"
                  value={editData.status}
                  onChange={(value) => setEditData({ ...editData, status: value as ConsultationType['status'] })}
                  options={[
                    { value: 'requested', label: 'Requested' },
                    { value: 'confirmed', label: 'Confirmed' },
                    { value: 'completed', label: 'Completed' },
                    { value: 'cancelled', label: 'Cancelled' },
                  ]}
                />
                <Input
                  label="Meeting Link"
                  value={editData.meeting_link}
                  onChange={(e) => setEditData({ ...editData, meeting_link: e.target.value })}
                  placeholder="https://meet.google.com/..."
                />
                <Textarea
                  label="Notes"
                  value={editData.notes}
                  onChange={(e) => setEditData({ ...editData, notes: e.target.value })}
                  rows={3}
                  placeholder="Meeting notes..."
                />
                <div className="flex gap-3 justify-end">
                  <Button variant="ghost" onClick={() => setEditingConsultationId(null)}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => {
                      updateConsultationMutation.mutate({ id: editingConsultationId, data: editData })
                    }}
                  >
                    Save Changes
                  </Button>
                </div>
              </div>
            </Modal>
          )}
        </div>
      </main>

      <Footer />
    </div>
  )
}

export const Consultation: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>()
  if (!projectId) return null
  return <ConsultationContent projectId={projectId} />
}