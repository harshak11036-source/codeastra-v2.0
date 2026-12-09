import {
  type AnalysisResult,
  type ChecklistItem,
  type ConsultationBooking,
  type ConsultationRequest,
  type ExportFormat,
  type ProjectBrief,
  type ProjectSummary,
  type ReferenceSite,
  type Requirement,
  type ServiceTier,
  type VagueTerm,
} from "@/types";

// Use VITE_API_BASE_URL when set (Vercel/Supabase/separate-host deployments),
// otherwise fall back to same-origin "/api" (Vite proxy in dev, nginx in Docker).
const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") || "/api";

// ---------------------------------------------------------------------------
// Optional API keys (stored only in this browser, sent per request)
// ---------------------------------------------------------------------------

export interface ApiKeySettings {
  apiKey?: string;
  apiBase?: string;
  model?: string;
  searchKey?: string;
}

const API_KEYS_STORAGE = "briefready:apiKeys";

export function getApiKeySettings(): ApiKeySettings {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(API_KEYS_STORAGE);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ApiKeySettings;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveApiKeySettings(settings: ApiKeySettings): void {
  if (typeof window === "undefined") return;
  const cleaned: ApiKeySettings = {};
  if (settings.apiKey?.trim()) cleaned.apiKey = settings.apiKey.trim();
  if (settings.apiBase?.trim()) cleaned.apiBase = settings.apiBase.trim();
  if (settings.model?.trim()) cleaned.model = settings.model.trim();
  if (settings.searchKey?.trim()) cleaned.searchKey = settings.searchKey.trim();
  window.localStorage.setItem(API_KEYS_STORAGE, JSON.stringify(cleaned));
}

function apiHeaders(extra?: Record<string, string>): Headers {
  const headers = new Headers({ "Content-Type": "application/json" });
  const keys = getApiKeySettings();
  if (keys.apiKey) headers.set("x-llm-api-key", keys.apiKey);
  if (keys.apiBase) headers.set("x-llm-api-base", keys.apiBase);
  if (keys.model) headers.set("x-llm-model", keys.model);
  if (keys.searchKey) headers.set("x-search-api-key", keys.searchKey);
  Object.entries(extra || {}).forEach(([key, value]) => headers.set(key, value));
  return headers;
}

/**
 * FastAPI returns `detail` as a string for HTTPException, but as an array of
 * validation-error objects for 422s. Stringify both into a readable message.
 */
function toErrorMessage(error: { detail?: unknown }, fallback: string): string {
  const detail = error?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    const parts = detail
      .map((item) => {
        if (typeof item === "string") return item;
        const msg = (item as { msg?: string }).msg ?? "Invalid value";
        const loc = (item as { loc?: unknown[] }).loc;
        const field = Array.isArray(loc) ? loc.filter((p) => p !== "body").join(".") : "";
        return field ? `${msg} (${field})` : msg;
      })
      .filter(Boolean);
    if (parts.length) return parts.join("; ");
  }
  if (detail && typeof detail === "object") return fallback;
  return fallback;
}

interface AnalyseRequest {
  request_text: string;
  project_name?: string;
  client_budget?: number;
  currency?: string;
  client_cpk?: string;
}

/**
 * Analyze a client request and extract structured requirements.
 * This is the main entry point for the BriefReady analysis pipeline.
 */
export async function analyseRequest(
  data: AnalyseRequest,
  onProgress?: (progress: number) => void,
): Promise<AnalysisResult> {
  const response = await fetch(`${API_BASE}/analyse`, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify({
      request_text: data.request_text,
      project_name: data.project_name,
      client_budget: data.client_budget,
      currency: data.currency || "USD",
      client_cpk: data.client_cpk,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to analyse request"));
  }

  const result = await response.json();

  // Map backend response to frontend types
  return {
    id: result.id,
    projectName: result.projectName,
    originalRequest: result.originalRequest,
    requirements: result.requirements?.map(mapRequirement) || [],
    vagueTerms: result.vagueTerms?.map(mapVagueTerm) || [],
    checklist: result.checklist || [],
    questions: result.questions || [],
    estimatedPrice: result.estimatedPrice,
    estimatedTimeline: result.estimatedTimeline,
    references: result.references?.map(mapReference) || [],
    glossary: result.glossary || [],
    complexity: result.complexity,
  };
}

/**
 * Get a project by ID (returns full brief with service tiers)
 */
export async function getProject(projectId: string): Promise<ProjectBrief> {
  const response = await fetch(`${API_BASE}/projects/${projectId}`);

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to fetch project"));
  }

  const result = await response.json();
  return {
    id: result.id,
    projectName: result.projectName,
    originalRequest: result.originalRequest,
    requirements: result.requirements?.map(mapRequirement) || [],
    vagueTerms: result.vagueTerms?.map(mapVagueTerm) || [],
    checklist: result.checklist || [],
    questions: result.questions || [],
    serviceTiers: result.serviceTiers?.map(mapServiceTier) || [],
    budgetAlignment: result.budgetAlignment,
    createdAt: result.createdAt,
    updatedAt: result.updatedAt,
    version: result.version,
    isClientView: result.isClientView || false,
    clientAnswers: result.clientAnswers || {},
    selectedTier: result.selectedTier || undefined,
    clientBudget: result.clientBudget ?? undefined,
    currency: result.currency || undefined,
    clientCpk: result.clientCpk || undefined,
    references: result.references?.map(mapReference) || [],
    glossary: result.glossary || [],
    complexity: result.complexity,
    briefDocument: result.briefDocument || undefined,
    documentEdited: Boolean(result.documentEdited),
    consultation: result.consultation || undefined,
  };
}

/**
 * List recent projects (newest first) for the home-page history.
 */
export async function listProjects(limit = 20): Promise<ProjectSummary[]> {
  const response = await fetch(`${API_BASE}/projects?limit=${limit}`);

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to list projects"));
  }

  const result = await response.json();
  return Array.isArray(result) ? result : [];
}

/**
 * Submit a client answer to the questionnaire
 */
export async function submitClientAnswer(
  projectId: string,
  questionId: string,
  answer: string,
): Promise<void> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/answers`, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify({ questionId, answer }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to save answer"));
  }
}

/**
 * Export a project brief in various formats
 */
export async function exportBrief(
  projectId: string,
  format: ExportFormat,
): Promise<Blob> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/export/${format}`);

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to export brief"));
  }

  return response.blob();
}

/**
 * Record the service tier the user picked on the brief page.
 */
export async function selectServiceTier(
  projectId: string,
  tier: string,
): Promise<{ selectedTier: string }> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/service-tier`, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify({ tier }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to save selected tier"));
  }

  return response.json();
}

/**
 * Bulk-save all questionnaire answers in one request.
 */
export async function bulkSubmitAnswers(
  projectId: string,
  answers: Record<string, string>,
): Promise<{ count: number }> {
  const payload = Object.entries(answers)
    .filter(([, v]) => v?.trim())
    .map(([questionId, answer]) => ({ questionId, answer }));

  if (payload.length === 0) {
    return { count: 0 };
  }

  const response = await fetch(`${API_BASE}/projects/${projectId}/answers/bulk`, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify({ answers: payload }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to submit answers"));
  }

  const result = await response.json();
  return { count: result.count ?? payload.length };
}

/**
 * Save user edits to a project's requirements and checklist.
 */
export async function updateAnalysis(
  projectId: string,
  payload: {
    requirements: Array<{
      id: string;
      type: Requirement["type"];
      content: string;
      classification: Requirement["classification"];
      confidence: number;
      sourcePhrase?: string;
    }>;
    checklist: Array<{
      id: string;
      description: string;
      status: "confirmed" | "pending" | "missing";
      requirementId?: string;
    }>;
  },
): Promise<{ version: number }> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/analysis`, {
    method: "PUT",
    headers: apiHeaders(),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to save brief edits"));
  }

  return response.json();
}

// ---------------------------------------------------------------------------
// Checklist CRUD
// ---------------------------------------------------------------------------

export async function addChecklistItem(
  projectId: string,
  item: { description: string; status?: ChecklistItem["status"]; requirementId?: string },
): Promise<ChecklistItem> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/checklist`, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify(item),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to add checklist item"));
  }
  const result = await response.json();
  return result.item;
}

export async function updateChecklistItem(
  projectId: string,
  itemId: string,
  updates: { description?: string; status?: ChecklistItem["status"] },
): Promise<ChecklistItem> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/checklist/${itemId}`, {
    method: "PATCH",
    headers: apiHeaders(),
    body: JSON.stringify(updates),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to update checklist item"));
  }
  const result = await response.json();
  return result.item;
}

export async function deleteChecklistItem(
  projectId: string,
  itemId: string,
): Promise<void> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/checklist/${itemId}`, {
    method: "DELETE",
    headers: apiHeaders(),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to delete checklist item"));
  }
}

export async function reorderChecklist(
  projectId: string,
  ids: string[],
): Promise<ChecklistItem[]> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/checklist/reorder`, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify({ ids }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to reorder checklist"));
  }
  const result = await response.json();
  return result.checklist || [];
}

// ---------------------------------------------------------------------------
// Editable document
// ---------------------------------------------------------------------------

export async function updateDocument(
  projectId: string,
  html: string,
): Promise<{ html: string; version: number; documentEdited: boolean }> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/document`, {
    method: "PUT",
    headers: apiHeaders(),
    body: JSON.stringify({ html }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to save document"));
  }
  return response.json();
}

export async function resetDocument(
  projectId: string,
): Promise<{ html: string; version: number; documentEdited: boolean }> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/document/reset`, {
    method: "POST",
    headers: apiHeaders(),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to regenerate document"));
  }
  return response.json();
}

// ---------------------------------------------------------------------------
// References & consultations & settings
// ---------------------------------------------------------------------------

export async function refreshReferences(
  projectId: string,
  searchKey?: string,
): Promise<{ references: ReferenceSite[]; source: string }> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/references/refresh`, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify({ searchKey: searchKey || undefined }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to refresh references"));
  }
  const result = await response.json();
  return {
    references: (result.references || []).map(mapReference),
    source: result.source || "curated",
  };
}

export async function createConsultation(
  payload: ConsultationRequest,
): Promise<ConsultationBooking> {
  const response = await fetch(`${API_BASE}/consultations`, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to book consultation"));
  }
  return response.json();
}

export interface SettingsTestResult {
  llm: { ok: boolean; model?: string; message: string };
  search: { ok: boolean; message: string };
}

export async function testConnection(
  payload?: { apiKey?: string; apiBase?: string; model?: string; searchKey?: string },
): Promise<SettingsTestResult> {
  const response = await fetch(`${API_BASE}/settings/test`, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify(payload || {}),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new Error(toErrorMessage(error, "Failed to test connection"));
  }
  return response.json();
}

// Helper functions to map API responses to frontend types

function mapRequirement(backend: any): Requirement {
  return {
    id: backend.id,
    type: backend.type,
    content: backend.content,
    classification: backend.classification,
    sourcePhrase: backend.sourcePhrase,
    sourcePosition: backend.sourcePosition,
    confidence: backend.confidence,
  };
}

function mapVagueTerm(backend: any): VagueTerm {
  return {
    term: backend.term,
    location: backend.location,
    context: backend.context,
    whyUnclear: backend.whyUnclear,
    interpretations: backend.interpretations,
    suggestedQuestions: backend.suggestedQuestions,
    importance: backend.importance,
    definition: backend.definition || undefined,
  };
}

function mapServiceTier(backend: any): ServiceTier {
  return {
    name: backend.name,
    description: backend.description,
    includedFeatures: backend.includedFeatures,
    excludedFeatures: backend.excludedFeatures,
    estimatedPrice: backend.estimatedPrice,
    estimatedTimeline: backend.estimatedTimeline,
    isRecommended: backend.isRecommended,
    estimatedHours: backend.estimatedHours ?? undefined,
    tierNumber: backend.tierNumber ?? undefined,
  };
}

function mapReference(backend: any): ReferenceSite {
  return {
    id: backend.id,
    title: backend.title,
    url: backend.url,
    description: backend.description || "",
    source: backend.source || "curated",
  };
}
