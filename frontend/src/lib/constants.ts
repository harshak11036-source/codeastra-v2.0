export const APP_NAME = 'BriefReady'
export const APP_TAGLINE = 'Turn vague requests into clear, actionable briefs'

export const FOUNDERS = {
  md: 'G V Adithiyha',
  ceo: 'Harsha K',
}

export const NAV_ITEMS = [
  { href: '/', label: 'Home' },
  { href: '/features', label: 'Features' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
]

export const FOOTER_LINKS = {
  product: [
    { href: '/features', label: 'Features' },
    { href: '/pricing', label: 'Pricing' },
    { href: '/new-brief', label: 'Create a Brief' },
  ],
  company: [
    { href: '/about', label: 'About Us' },
    { href: '/contact', label: 'Contact' },
    { href: '/feedback', label: 'Feedback' },
  ],
}

export const SOCIAL_LINKS = {
  github: 'https://github.com/harshak11036-source/codeastra-v2.0',
  twitter: 'https://twitter.com/briefready',
  linkedin: 'https://linkedin.com/company/briefready',
  email: 'mailto:hello@briefready.in',
}

export const SAMPLE_TESTIMONIALS = [
  {
    name: 'Priya Sharma',
    role: 'Freelance Developer',
    company: 'Independent',
    content: 'Your feedback will appear here',
    avatar: null,
  },
  {
    name: 'Arjun Nair',
    role: 'Technical Lead',
    company: 'Tech Studio',
    content: 'Your feedback will appear here',
    avatar: null,
  },
  {
    name: 'Sneha Reddy',
    role: 'Agency Owner',
    company: 'Digital Agency',
    content: 'Your feedback will appear here',
    avatar: null,
  },
]

export const VAGUE_TERMS = [
  'modern', 'simple', 'clean', 'user-friendly', 'intuitive', 'professional',
  'scalable', 'robust', 'secure', 'reliable', 'performant', 'efficient',
  'seamless', 'smooth', 'polished', 'sophisticated', 'elegant', 'minimal',
  'best-in-class', 'world-class', 'enterprise-grade', 'production-ready',
  'cutting-edge', 'state-of-the-art', 'next-generation', 'innovative',
  'asap', 'quickly', 'fast', 'soon', 'urgent', 'immediately',
  'comprehensive', 'complete', 'full-featured', 'all-in-one', 'end-to-end',
  'affordable', 'reasonable', 'budget-friendly', 'cost-effective', 'cheap',
]

export const QUESTION_TYPES = [
  { value: 'multiple_choice', label: 'Multiple Choice' },
  { value: 'text', label: 'Free Text' },
  { value: 'budget', label: 'Budget Range' },
  { value: 'pages', label: 'Page Count' },
  { value: 'auth', label: 'Authentication' },
  { value: 'chatbot', label: 'Chatbot' },
  { value: 'custom', label: 'Custom' },
] as const

export const CHECKLIST_STATUSES = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'done', label: 'Done' },
  { value: 'blocked', label: 'Blocked' },
] as const

export const EXPORT_FORMATS = [
  { value: 'pdf', label: 'PDF', icon: 'file-text' },
  { value: 'docx', label: 'Word (DOCX)', icon: 'file-text' },
  { value: 'xlsx', label: 'Excel (XLSX)', icon: 'table' },
  { value: 'markdown', label: 'Markdown', icon: 'code' },
  { value: 'csv', label: 'CSV', icon: 'table' },
] as const

export const AI_PROVIDERS = [
  {
    id: 'openai',
    name: 'OpenAI',
    models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-3.5-turbo'],
    defaultModel: 'gpt-4o-mini',
    description: 'GPT-4o family for high-quality extraction and writing.',
    docs_url: 'https://platform.openai.com/api-keys',
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    models: ['claude-3-5-sonnet-20241022', 'claude-3-5-haiku-20241022', 'claude-3-opus-20240229'],
    defaultModel: 'claude-3-5-haiku-20241022',
    description: 'Claude models with strong reasoning and long context.',
    docs_url: 'https://console.anthropic.com/settings/keys',
  },
  {
    id: 'google',
    name: 'Google Gemini',
    models: ['gemini-1.5-pro', 'gemini-1.5-flash', 'gemini-1.0-pro'],
    defaultModel: 'gemini-1.5-flash',
    description: 'Gemini models with fast, cost-efficient responses.',
    docs_url: 'https://aistudio.google.com/app/apikey',
  },
  {
    id: 'groq',
    name: 'Groq',
    models: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'],
    defaultModel: 'openai/gpt-oss-120b',
    description: 'Very low-latency Llama inference on Groq hardware.',
    docs_url: 'https://console.groq.com/keys',
  },
  {
    id: 'together',
    name: 'Together AI',
    models: ['meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo', 'meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo'],
    defaultModel: 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo',
    description: 'Open-model hosting with broad Llama support.',
    docs_url: 'https://api.together.xyz/settings/api-keys',
  },
  {
    id: 'nvidia',
    name: 'NVIDIA',
    models: ['nvidia/nemotron-3-ultra-550b-a55b', 'nvidia/nemotron-3.5-lightning-30b-a3b', 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning', 'z-ai/glm-5.3-flash', 'minimaxai/minimax-m3.1-flash', 'mistralai/mistral-large-4-1t-a52b', 'google/gemma-3-12b-it'],
    defaultModel: 'nvidia/nemotron-3-ultra-550b-a55b',
    description: 'NVIDIA NIM endpoints, including Nemotron and Llama models.',
    docs_url: 'https://build.nvidia.com/explore/reasoning',
  },
] as const

export const REGISTRARS = [
  { id: 'godaddy', name: 'GoDaddy', url: 'https://www.godaddy.com' },
  { id: 'namecheap', name: 'Namecheap', url: 'https://www.namecheap.com' },
  { id: 'hostinger', name: 'Hostinger', url: 'https://www.hostinger.in' },
  { id: 'bigrock', name: 'BigRock', url: 'https://www.bigrock.in' },
  { id: 'cloudflare', name: 'Cloudflare Registrar', url: 'https://www.cloudflare.com/products/registrar/' },
  { id: 'porkbun', name: 'Porkbun', url: 'https://porkbun.com' },
] as const

export const SKILL_LEVELS = [
  { value: 'junior', label: 'Junior (0-2 years)', color: 'green' },
  { value: 'mid', label: 'Mid (2-5 years)', color: 'blue' },
  { value: 'senior', label: 'Senior (5-8 years)', color: 'purple' },
  { value: 'lead', label: 'Lead (8+ years)', color: 'orange' },
  { value: 'architect', label: 'Architect (10+ years)', color: 'red' },
] as const

export const COMPLEXITY_LEVELS = [
  { value: 'low', label: 'Low', multiplier: 0.7 },
  { value: 'medium', label: 'Medium', multiplier: 1.0 },
  { value: 'high', label: 'High', multiplier: 1.5 },
] as const

export const MAINTENANCE_RECURRENCE = [
  { value: 'once', label: 'One Time' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
] as const

export const PROJECT_STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'review', label: 'Under Review' },
  { value: 'clarification', label: 'Clarification' },
  { value: 'planning', label: 'Planning' },
  { value: 'matching', label: 'Developer Matching' },
  { value: 'complete', label: 'Complete' },
] as const

export const FEEDBACK_CATEGORIES = [
  { value: 'bug', label: 'Bug Report' },
  { value: 'feature', label: 'Feature Request' },
  { value: 'improvement', label: 'Improvement' },
  { value: 'other', label: 'Other' },
] as const

export const FEEDBACK_STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'in_review', label: 'In Review' },
  { value: 'planned', label: 'Planned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'done', label: 'Done' },
  { value: 'rejected', label: 'Rejected' },
] as const