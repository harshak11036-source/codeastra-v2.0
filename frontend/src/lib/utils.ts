import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(amount: number, currency = 'INR'): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}

export function formatNumber(num: number): string {
  return new Intl.NumberFormat('en-IN').format(num)
}

export function formatDate(date: string | Date, options?: Intl.DateTimeFormatOptions): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...options,
  })
}

export function formatDateTime(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function truncate(str: string, length: number): string {
  if (str.length <= length) return str
  return str.slice(0, length) + '...'
}

export function slugify(str: string): string {
  return str
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map(part => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

export function debounce<T extends (...args: unknown[]) => unknown>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: ReturnType<typeof setTimeout> | null = null
  return (...args: Parameters<T>) => {
    if (timeout) clearTimeout(timeout)
    timeout = setTimeout(() => func(...args), wait)
  }
}

export function generateId(): string {
  return Math.random().toString(36).substring(2, 15)
}

export function parseError(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'response' in error) {
    const axiosError = error as { response?: { data?: { detail?: string } } }
    return axiosError.response?.data?.detail || 'An error occurred'
  }
  return 'An unexpected error occurred'
}

export function copyToClipboard(text: string): Promise<void> {
  return navigator.clipboard.writeText(text)
}

export function downloadFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    confirmed: 'success',
    unclear: 'warning',
    missing: 'error',
    pending: 'muted',
    in_progress: 'blue',
    done: 'success',
    blocked: 'error',
    requested: 'warning',
    completed: 'success',
    cancelled: 'muted',
    processing: 'warning',
    ready: 'success',
    corrected: 'blue',
    extracted: 'success',
    upcoming: 'warning',
    sent: 'blue',
    snoozed: 'muted',
    open: 'blue',
    in_review: 'warning',
    planned: 'blue',
    rejected: 'muted',
  }
  return colors[status] || 'muted'
}

export function getStatusLabel(status: string): string {
  return status
    .split('_')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export function getPriorityLabel(priority: number): string {
  if (priority >= 80) return 'Critical'
  if (priority >= 60) return 'High'
  if (priority >= 40) return 'Medium'
  if (priority >= 20) return 'Low'
  return 'None'
}

export function getSkillLevelColor(level: string): string {
  const colors: Record<string, string> = {
    junior: 'green',
    mid: 'blue',
    senior: 'purple',
    lead: 'orange',
    architect: 'red',
  }
  return colors[level] || 'muted'
}

// Meeting link generators
export type MeetingPlatform = 'google-meet' | 'zoom' | 'teams' | 'custom'

export interface MeetingLinkOptions {
  platform: MeetingPlatform
  title?: string
  description?: string
  startTime?: Date
  durationMinutes?: number
  attendees?: string[]
  customUrl?: string
}

export function generateMeetingLink(options: MeetingLinkOptions): string {
  const { platform, title, description, startTime, durationMinutes = 60, attendees = [], customUrl } = options

  switch (platform) {
    case 'google-meet':
      // Google Meet creates a new meeting space automatically
      // For calendar integration, you'd use Google Calendar API
      return 'https://meet.google.com/new'

    case 'zoom':
      // Zoom personal meeting link format
      // In production, you'd use Zoom API to create a meeting
      const zoomParams = new URLSearchParams()
      if (title) zoomParams.set('topic', title)
      if (description) zoomParams.set('agenda', description)
      if (startTime) zoomParams.set('start_time', startTime.toISOString())
      zoomParams.set('duration', durationMinutes.toString())
      return `https://zoom.us/start?${zoomParams.toString()}`

    case 'teams':
      // Microsoft Teams meeting link
      // In production, use Microsoft Graph API
      return 'https://teams.microsoft.com/l/meeting/new'

    case 'custom':
      return customUrl || ''

    default:
      return 'https://meet.google.com/new'
  }
}

export function generateCalendarEventLink(options: MeetingLinkOptions): {
  googleCalendar: string
  outlook: string
  ics: string
} {
  const { title = 'BriefReady Consultation', description = '', startTime, durationMinutes = 60, attendees = [] } = options

  const start = startTime || new Date()
  const end = new Date(start.getTime() + durationMinutes * 60000)

  const formatDate = (date: Date) => date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'

  const googleParams = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    details: description,
    dates: `${formatDate(start)}/${formatDate(end)}`,
    add: attendees.join(','),
  })

  const outlookParams = new URLSearchParams({
    subject: title,
    body: description,
    startdt: start.toISOString(),
    enddt: end.toISOString(),
    attendees: attendees.join(';'),
  })

  // ICS content
  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BriefReady//Consultation//EN',
    'BEGIN:VEVENT',
    `UID:${generateId()}@briefready`,
    `DTSTAMP:${formatDate(new Date())}`,
    `DTSTART:${formatDate(start)}`,
    `DTEND:${formatDate(end)}`,
    `SUMMARY:${title}`,
    `DESCRIPTION:${description}`,
    attendees.map(a => `ATTENDEE;CN=${a}:mailto:${a}`).join('\n'),
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')

  return {
    googleCalendar: `https://calendar.google.com/calendar/render?${googleParams.toString()}`,
    outlook: `https://outlook.live.com/calendar/0/deeplink/compose?${outlookParams.toString()}`,
    ics: `data:text/calendar;charset=utf8,${encodeURIComponent(icsContent)}`,
  }
}