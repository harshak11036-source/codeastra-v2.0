export interface User {
  id: string
  email: string
  full_name: string
  role: 'client' | 'developer' | 'admin'
  company?: string
  created_at: string
}

export interface Project {
  id: string
  user_id: string
  title: string
  original_request: string
  status: ProjectStatus
  created_at: string
  updated_at: string
  extracted_items?: ExtractedItem[]
  questions?: Question[]
  checklist_items?: ChecklistItem[]
  constraints?: Constraint[]
  consultations?: Consultation[]
  voice_transcripts?: VoiceTranscript[]
  estimator_configs?: EstimatorConfig[]
  maintenance_reminders?: MaintenanceReminder[]
  chat_messages?: ChatMessage[]
}

export type ProjectStatus = 
  | 'draft' 
  | 'review' 
  | 'clarification' 
  | 'planning' 
  | 'matching' 
  | 'complete'

export interface ProjectCreate {
  title: string
  original_request: string
}

export interface ProjectUpdate {
  title?: string
  original_request?: string
  status?: ProjectStatus
}

export interface ExtractedItem {
  id: string
  project_id: string
  category: 'deliverable' | 'feature' | 'constraint' | 'date' | 'responsibility'
  label: 'confirmed' | 'unclear' | 'missing'
  content: string
  source_quote?: string
  source_type: 'original' | 'client_answer' | 'voice_transcript'
  position: number
  created_at: string
}

export interface VagueTermDetection {
  term: string
  location: number
  context: string
  why_unclear: string
  interpretations: string[]
  suggested_questions: string[]
  importance: 'low' | 'medium' | 'high'
}

export interface ExtractionResponse {
  project_id: string
  items: ExtractedItem[]
  vague_terms: VagueTermDetection[]
  original_text: string
}

export interface QuestionOption {
  label: string
  value: string
}

export interface Question {
  id: string
  project_id: string
  question_text: string
  question_type: 'multiple_choice' | 'text' | 'budget' | 'pages' | 'auth' | 'chatbot' | 'custom'
  options?: QuestionOption[]
  answer?: string
  answered_at?: string
  created_at: string
}

export interface GenerateQuestionsRequest {
  project_id: string
}

export interface ClientAnswerRequest {
  question_id: string
  answer: string
}

export interface ChecklistItem {
  id: string
  project_id: string
  title: string
  description?: string
  status: 'pending' | 'in_progress' | 'done' | 'blocked'
  priority: number
  estimated_hours?: number
  assigned_dev_id?: string
  created_at: string
  updated_at: string
}

export interface ChecklistItemCreate {
  project_id: string
  title: string
  description?: string
  status?: 'pending' | 'in_progress' | 'done' | 'blocked'
  priority?: number
  estimated_hours?: number
  assigned_dev_id?: string
}

export interface ReorderRequest {
  item_orders: { id: string; priority: number }[]
}

export interface Constraint {
  id: string
  project_id: string
  constraint_text: string
  type: 'technical' | 'budget' | 'timeline' | 'regulatory' | 'other'
  severity: 'low' | 'medium' | 'high' | 'critical'
  created_at: string
}

export interface Developer {
  id: string
  full_name: string
  email: string
  phone?: string
  portfolio_url?: string
  linkedin_url?: string
  github_url?: string
  skill_level: 'junior' | 'mid' | 'senior' | 'lead' | 'architect'
  hourly_rate_inr: number
  skills: string[]
  bio?: string
  avatar_url?: string
  is_active: boolean
  created_at: string
}

export interface DeveloperMatchResponse {
  recommended_developer: Developer
  reason: string
  estimated_cost_inr: number
  cost_breakdown: {
    development_cost: number
    testing_cost: number
    infrastructure_estimate: number
    total: number
    [key: string]: number
  }
  skill_level_reason: string
}

export interface Consultation {
  id: string
  project_id: string
  developer_id?: string
  client_id: string
  preferred_date: string
  preferred_time: string
  timezone: string
  status: 'requested' | 'confirmed' | 'completed' | 'cancelled' | 'declined'
  meeting_link?: string
  notes?: string
  created_at: string
  updated_at: string
}

export interface ConsultationCreate {
  project_id: string
  developer_id: string
  preferred_date: string
  preferred_time: string
  timezone?: string
  notes?: string
}

export interface AIProviderKey {
  id: string
  user_id: string
  provider: 'openai' | 'anthropic' | 'google' | 'groq' | 'together' | 'nvidia'
  model?: string
  masked_key: string
  is_default: boolean
  is_valid: boolean
  created_at: string
}

export interface AIProviderInfo {
  provider: 'openai' | 'anthropic' | 'google' | 'groq' | 'together' | 'nvidia'
  name: string
  models: string[]
  defaultModel: string
  description: string
  website: string
  docs_url: string
}

export interface VoiceTranscript {
  id: string
  project_id: string
  user_id: string
  audio_url?: string
  transcript: string
  corrected_transcript?: string
  status: 'processing' | 'ready' | 'corrected' | 'extracted'
  duration_seconds?: number
  created_at: string
}

export interface VoiceUploadResponse {
  transcript_id: string
  upload_url: string
  expires_in: number
}

export interface EstimatorConfig {
  id: string
  project_id: string
  module_name: string
  complexity: 'low' | 'medium' | 'high'
  feature_count: number
  developer_hours?: number
  team_size: number
  testing_hours: number
  infrastructure_monthly_inr: number
  created_at: string
  updated_at: string
}

export interface EstimatorConfigCreate {
  project_id: string
  module_name: string
  complexity?: 'low' | 'medium' | 'high'
  feature_count?: number
  developer_hours?: number
  team_size?: number
  testing_hours?: number
  infrastructure_monthly_inr?: number
}

export interface EstimatorBreakdownItem {
  module_name: string
  complexity: string
  feature_count: number
  developer_hours: number
  team_size: number
  testing_hours: number
  infrastructure_monthly_inr: number
  duration_months: number
  rate_per_hour: number
  development_cost: number
  testing_cost: number
  infrastructure_cost: number
  total_cost: number
}

export interface EstimatorBreakdownResponse {
  items: EstimatorBreakdownItem[]
  total_development_cost: number
  total_testing_cost: number
  total_infrastructure_cost: number
  grand_total: number
  formula: string
  assumptions: string[]
}

export interface Feedback {
  id: string
  user_id?: string
  title: string
  description?: string
  category: 'bug' | 'feature' | 'improvement' | 'other'
  status: 'open' | 'in_review' | 'planned' | 'in_progress' | 'done' | 'rejected'
  votes: number
  is_public: boolean
  created_at: string
  user_name?: string
  user_avatar?: string
  has_voted?: boolean
}

export interface FeedbackCreate {
  title: string
  description?: string
  category: 'bug' | 'feature' | 'improvement' | 'other'
  is_public?: boolean
}

export interface FeedbackComment {
  id: string
  feedback_id: string
  user_id?: string
  content: string
  created_at: string
  user_name?: string
  user_avatar?: string
}

export interface MaintenanceReminder {
  id: string
  project_id: string
  user_id: string
  title: string
  description?: string
  due_date: string
  recurrence: 'once' | 'weekly' | 'monthly' | 'quarterly' | 'yearly'
  status: 'upcoming' | 'sent' | 'completed' | 'snoozed'
  notified_at?: string
  created_at: string
}

export interface MaintenanceReminderCreate {
  project_id: string
  title: string
  description?: string
  due_date: string
  recurrence?: 'once' | 'weekly' | 'monthly' | 'quarterly' | 'yearly'
}

export interface ChatMessage {
  id: string
  project_id: string
  user_id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  metadata?: Record<string, unknown>
  created_at: string
}

export interface ChatRequest {
  project_id: string
  message: string
}

export interface ChatResponse {
  message: ChatMessage
  sources: Array<{ type: string; [key: string]: unknown }>
  confidence: number
  disclaimer: string
}

export interface ExportRequest {
  project_id: string
  format: 'pdf' | 'docx' | 'markdown' | 'csv'
  include_original?: boolean
  include_checklist?: boolean
  include_questions?: boolean
  include_estimates?: boolean
}

export interface RegistrarLink {
  name: string
  url: string
  verified: boolean
}

export interface DomainResult {
  domain: string
  tld: string
  available?: boolean
  price_inr?: number
  registrar_links: Record<string, string>
}