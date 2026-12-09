export interface Requirement {
  id: string;
  type: "feature" | "constraint" | "deadline" | "responsibility" | "budget" | "deliverable";
  content: string;
  classification: "confirmed" | "unclear" | "missing";
  sourcePhrase?: string;
  sourcePosition?: {
    start: number;
    end: number;
  };
  confidence: number;
}

export interface VagueTerm {
  term: string;
  location: {
    start: number;
    end: number;
  };
  context: string;
  whyUnclear: string;
  interpretations: string[];
  suggestedQuestions: string[];
  importance: "low" | "medium" | "high";
  definition?: string;
}

export interface GlossaryTerm {
  term: string;
  definition: string;
  category?: string;
}

export interface ChecklistItem {
  id: string;
  description: string;
  status: "confirmed" | "pending" | "missing";
  requirementId?: string;
}

export interface ClientQuestion {
  id: string;
  requirementId?: string;
  question: string;
  type: "multiple-choice" | "text" | "yes-no" | "date" | "number" | "multi-select";
  options?: string[];
  answer?: string;
  explanation?: string;
}

export interface ServiceTier {
  name: "starter" | "professional" | "enterprise";
  description: string;
  includedFeatures: string[];
  excludedFeatures: string[];
  estimatedPrice: {
    min: number;
    max: number;
    currency: string;
  };
  estimatedTimeline: {
    min: string;
    max: string;
  };
  isRecommended: boolean;
  estimatedHours?: number;
  tierNumber?: number;
}

export interface ReferenceSite {
  id: string;
  title: string;
  url: string;
  description?: string;
  source?: string;
}

export interface ComplexityEstimate {
  score: number;
  level: string;
  estimatedHours: number;
  drivers: string[];
}

export interface ConsultationBooking {
  id: string;
  name: string;
  email: string;
  preferredDate: string;
  preferredTime: string;
  timezone: string;
  platform: "google-meet" | "zoom";
  notes?: string;
  projectId?: string;
  status: string;
  meetingUrl?: string;
  calendarUrl?: string;
  createdAt: string;
}

export interface ConsultationRequest {
  name: string;
  email: string;
  preferredDate: string;
  preferredTime: string;
  timezone: string;
  platform: "google-meet" | "zoom";
  notes?: string;
  projectId?: string;
}

export interface ProjectBrief {
  id: string;
  projectName: string;
  originalRequest: string;
  requirements: Requirement[];
  vagueTerms: VagueTerm[];
  checklist: ChecklistItem[];
  questions: ClientQuestion[];
  serviceTiers: ServiceTier[];
  estimatedPrice?: {
    min: number;
    max: number;
    currency: string;
  };
  estimatedTimeline?: {
    min: string;
    max: string;
  };
  budgetAlignment?: {
    recommendedTier: string;
    suggestions: string[];
  };
  createdAt: string;
  updatedAt: string;
  version: number;
  isClientView?: boolean;
  clientAnswers?: Record<string, string>;
  selectedTier?: string;
  clientBudget?: number;
  currency?: string;
  clientCpk?: string;
  references?: ReferenceSite[];
  glossary?: GlossaryTerm[];
  complexity?: ComplexityEstimate;
  briefDocument?: string;
  documentEdited?: boolean;
  consultation?: ConsultationBooking;
}

export interface ProjectSummary {
  id: string;
  projectName: string;
  createdAt?: string;
  updatedAt?: string;
  version: number;
  clientBudget?: number;
  selectedTier?: string;
  requirementCount?: number;
  questionCount?: number;
  answeredCount?: number;
}

export interface AnalysisResult
  extends Omit<
    ProjectBrief,
    "createdAt" | "updatedAt" | "version" | "serviceTiers"
  > {}

export type ExportFormat = "docx" | "pdf" | "md" | "csv" | "xlsx";
