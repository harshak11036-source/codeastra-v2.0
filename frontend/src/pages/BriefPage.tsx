import * as React from "react";
import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { StatusChip } from "@/components/ui/StatusChip";
import { StepFlow } from "@/components/ui/StepFlow";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/Alert";
import { TextArea } from "@/components/ui/TextArea";
import { getProject, exportBrief, selectServiceTier, updateAnalysis } from "@/lib/api";
import { ProjectBrief } from "@/types";
import { RequirementTag } from "@/components/ui/Image";
import { cn } from "@/lib/utils";

export function BriefPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [expandedTerms, setExpandedTerms] = useState<Set<string>>(new Set());
  const [brief, setBrief] = useState<ProjectBrief | null>(null);
  const [selectedTier, setSelectedTier] = useState<string | undefined>(undefined);
  const [editingReqId, setEditingReqId] = useState<string | null>(null);
  const [editingReqContent, setEditingReqContent] = useState("");
  const [editingChecklistId, setEditingChecklistId] = useState<string | null>(null);
  const [editingChecklistDesc, setEditingChecklistDesc] = useState("");
  const [saving, setSaving] = useState(false);
  const saveInFlight = useRef(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    getProject(projectId)
      .then((data) => {
        setBrief(data);
        setSelectedTier(data.selectedTier);
      })
      .catch((err) => setError(err.message || "Failed to load project"))
      .finally(() => setLoading(false));
  }, [projectId]);

  const handleSaveEdits = async () => {
    if (!brief || !projectId || saveInFlight.current) return;
    saveInFlight.current = true;
    setSaving(true);
    try {
      await updateAnalysis(projectId, {
        requirements: brief.requirements.map((r) => ({
          id: r.id,
          type: r.type,
          content: r.id === editingReqId ? editingReqContent : r.content,
          classification: r.classification,
          confidence: r.confidence,
          sourcePhrase: r.sourcePhrase,
        })),
        checklist: brief.checklist.map((c) => ({
          id: c.id,
          description: c.id === editingChecklistId ? editingChecklistDesc : c.description,
          status: c.status,
          requirementId: c.requirementId,
        })),
      });
      // Refresh the brief from server
      const fresh = await getProject(projectId);
      setBrief(fresh);
      setIsEditing(false);
      setEditingReqId(null);
      setEditingChecklistId(null);
    } catch (err) {
      console.error("Failed to save edits:", err);
      alert("Failed to save edits. Please try again.");
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  };

  const cancelEditing = () => {
    setEditingReqId(null);
    setEditingReqContent("");
    setEditingChecklistId(null);
    setEditingChecklistDesc("");
    setIsEditing(false);
  };

  const handleExport = async (format: "docx" | "pdf" | "md" | "csv") => {
    if (!projectId) return;
    setExporting(format);
    try {
      const blob = await exportBrief(projectId, format);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(brief?.projectName || "project").replace(/\s+/g, "_")}_brief.${format}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      console.error("Export failed:", err);
      alert(`Failed to export as ${format.toUpperCase()}`);
    } finally {
      setExporting(null);
    }
  };

  const toggleTerm = (term: string) => {
    setExpandedTerms((prev) => {
      const next = new Set(prev);
      if (next.has(term)) next.delete(term);
      else next.add(term);
      return next;
    });
  };

  const handleCopyClientLink = async () => {
    if (!projectId) return;
    const url = `${window.location.origin}/client/${projectId}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        // Fallback for older browsers / non-secure contexts.
        const textarea = document.createElement("textarea");
        textarea.value = url;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopyState("copied");
    } catch (err) {
      console.error("Failed to copy client link:", err);
      setCopyState("error");
    }
    window.setTimeout(() => setCopyState("idle"), 2500);
  };

  if (loading) {
    return (
      <div className="page">
        <main className="page-main">
          <div className="container py-8 lg:py-12 flex items-center justify-center min-h-[50vh]">
            <div className="text-center">
              <div className="w-12 h-12 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin mx-auto mb-4" />
              <p className="text-slate-600 font-medium">Loading your project brief…</p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (error || !brief) {
    return (
      <div className="page">
        <main className="page-main">
          <div className="container py-8 lg:py-12">
            <Alert variant="error">
              <AlertTitle>Failed to load project</AlertTitle>
              <AlertDescription>{error || "Project not found"}</AlertDescription>
            </Alert>
            <Button variant="outline" className="mt-4" onClick={() => navigate("/analyze")}>
              Try Again
            </Button>
          </div>
        </main>
      </div>
    );
  }

  // Step 3 = final brief once the client has submitted any answers.
  const hasClientAnswers = brief.questions.some((question) => {
    const answer = brief.clientAnswers?.[question.id];
    return typeof answer === "string" && answer.trim() !== "";
  });
  const currentStep = hasClientAnswers ? 3 : 1;

  const confirmedCount = brief.requirements.filter(r => r.classification === "confirmed").length;
  const unclearCount = brief.requirements.filter(r => r.classification === "unclear").length;
  const missingCount = brief.requirements.filter(r => r.classification === "missing").length;
  const completedChecklist = brief.checklist.filter(c => c.status === "confirmed").length;
  const totalChecklist = brief.checklist.length;

  const answeredQuestions = brief.questions.filter((question) => {
    const answer = brief.clientAnswers?.[question.id];
    return typeof answer === "string" && answer.trim() !== "";
  });
  const unansweredCount = Math.max(0, brief.questions.length - answeredQuestions.length);

  return (
    <div className="page">
      <main className="page-main">
        <div className="container py-8 lg:py-12">
          {/* Header */}
          <div className="mb-8 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>
              <nav className="breadcrumbs mb-4" aria-label="Breadcrumb">
                <Link to="/" className="breadcrumbs-separator">Home</Link>
                <span className="breadcrumbs-separator" aria-hidden="true">/</span>
                <Link to="/analyze" className="breadcrumbs-separator">Analyze</Link>
                <span className="breadcrumbs-separator" aria-hidden="true">/</span>
                <span className="breadcrumbs-current">{brief.projectName}</span>
              </nav>
              <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight mb-1">
                {brief.projectName}
              </h1>
              <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
                <span>Brief v{brief.version}</span>
                <span className="px-2 py-0.5 bg-slate-100 rounded-full">{brief.requirements.length} requirements</span>
                <span className="px-2 py-0.5 bg-slate-100 rounded-full">{brief.vagueTerms.length} vague terms</span>
                <span className="px-2 py-0.5 bg-slate-100 rounded-full">{brief.checklist.length} checklist items</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isEditing ? (
                <>
                  <Button variant="primary" size="sm" onClick={handleSaveEdits} disabled={saving}>
                    {saving ? "Saving…" : "Save Changes"}
                  </Button>
                  <Button variant="outline" size="sm" onClick={cancelEditing}>
                    Cancel
                  </Button>
                </>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
                  Edit Brief
                </Button>
              )}
              <Link to={`/client/${projectId}`}>
                <Button variant="secondary" size="sm" disabled={isEditing}>Client Questionnaire</Button>
              </Link>
              <Button variant="outline" size="sm" onClick={handleCopyClientLink} disabled={isEditing}>
                {copyState === "copied"
                  ? "Link Copied!"
                  : copyState === "error"
                  ? "Copy Failed"
                  : "Copy Client Link"}
              </Button>
              <div className="hidden sm:block w-px h-8 bg-slate-200 mx-1" />
              <Button variant="primary" size="sm" onClick={() => handleExport("pdf")} disabled={exporting !== null || isEditing}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mr-2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                Export PDF
              </Button>
            </div>
          </div>

          {/* Progress */}
          <StepFlow currentStep={currentStep} />

          {/* Quick Stats */}
          <div className="grid gap-4 md:grid-cols-4 mb-8">
            <Card className="p-4 bg-emerald-50 border-emerald-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center">
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" className="text-emerald-600">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"/>
                  </svg>
                </div>
                <div>
                  <p className="text-2xl font-bold text-emerald-700">{confirmedCount}</p>
                  <p className="text-xs text-emerald-600">Confirmed</p>
                </div>
              </div>
            </Card>
            <Card className="p-4 bg-warning-50 border-warning-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-warning-100 flex items-center justify-center">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-warning">
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>
                </div>
                <div>
                  <p className="text-2xl font-bold text-warning">{unclearCount}</p>
                  <p className="text-xs text-warning">Needs Clarification</p>
                </div>
              </div>
            </Card>
            <Card className="p-4 bg-error-50 border-error-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-error-100 flex items-center justify-center">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-error">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="15" y1="9" x2="9" y2="15" />
                    <line x1="9" y1="9" x2="15" y2="15" />
                  </svg>
                </div>
                <div>
                  <p className="text-2xl font-bold text-error">{missingCount}</p>
                  <p className="text-xs text-error">Missing</p>
                </div>
              </div>
            </Card>
            <Card className="p-4 bg-brand-50 border-brand-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-100 flex items-center justify-center">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-brand-600">
                    <path d="M9 11l3 3L22 4" />
                    <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" />
                  </svg>
                </div>
                <div>
                  <p className="text-2xl font-bold text-brand-700">{completedChecklist}/{totalChecklist}</p>
                  <p className="text-xs text-brand-600">Checklist Complete</p>
                </div>
              </div>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Main Content */}
            <div className="lg:col-span-8 space-y-6">
              {/* Requirements */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Requirements</CardTitle>
                    <CardDescription>{brief.requirements.length} pulled from the request</CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    {confirmedCount > 0 && <Badge variant="success" className="text-xs">{confirmedCount} solid</Badge>}
                    {unclearCount > 0 && <Badge variant="warning" className="text-xs">{unclearCount} need clarification</Badge>}
                    {missingCount > 0 && <Badge variant="error" className="text-xs">{missingCount} missing</Badge>}
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {brief.requirements.map((req) => (
                      <div
                        key={req.id}
                        className="p-4 border border-slate-200 rounded-lg bg-slate-25 hover:bg-white hover:border-slate-300 transition-colors"
                      >
                        {isEditing && editingReqId === req.id ? (
                          <div className="flex gap-2">
                            <TextArea
                              value={editingReqContent}
                              onChange={(e) => setEditingReqContent(e.target.value)}
                              rows={3}
                              className="flex-1"
                              placeholder="Edit requirement..."
                              autoFocus
                            />
                            <Button size="sm" onClick={() => setEditingReqId(null)}>
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-start gap-3">
                            <RequirementTag type={req.type}>{req.content}</RequirementTag>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mt-1 text-xs text-slate-500 flex-wrap">
                                <StatusChip status={req.classification as "confirmed" | "unclear" | "missing"}>
                                  {req.classification}
                                </StatusChip>
                                <span className="flex items-center gap-1">
                                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-slate-400">
                                    <circle cx="12" cy="12" r="10" />
                                    <path d="M12 6v6l4 2" />
                                  </svg>
                                  Confidence: {Math.round(req.confidence * 100)}%
                                </span>
                                {req.sourcePhrase && (
                                  <span className="font-mono text-xs bg-white border border-slate-200 px-2 py-0.5 rounded">
                                    "{req.sourcePhrase}"
                                  </span>
                                )}
                              </div>
                              {isEditing && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="mt-2"
                                  onClick={() => {
                                    setEditingReqId(req.id);
                                    setEditingReqContent(req.content);
                                  }}
                                >
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mr-1"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                                  Edit
                                </Button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Vague Terms */}
              {brief.vagueTerms.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Vague Terms</CardTitle>
                    <CardDescription>{brief.vagueTerms.length} terms that need clarification before you start</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {brief.vagueTerms.map((term) => {
                        const isExpanded = expandedTerms.has(term.term);
                        return (
                          <div
                            key={term.term}
                            className="p-4 border border-slate-200 rounded-lg bg-white hover:border-slate-300 transition-colors"
                          >
                            <div className="vague-term-header flex items-start justify-between gap-4 mb-3">
                              <div className="flex items-center gap-3">
                                <span className="font-medium text-slate-900 text-lg">"{term.term}"</span>
                                <Badge
                                  variant={term.importance === "high" ? "error" : term.importance === "medium" ? "warning" : "default"}
                                  className="text-xs"
                                >
                                  {term.importance} priority
                                </Badge>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => toggleTerm(term.term)}
                                aria-expanded={isExpanded}
                                aria-controls={`term-${term.term}`}
                              >
                                {isExpanded ? (
                                  <>
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mr-1">
                                      <path d="M18 15l-6-6-6 6" />
                                    </svg>
                                    Hide Details
                                  </>
                                ) : (
                                  <>
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mr-1">
                                      <path d="M6 9l6 6 6-6" />
                                    </svg>
                                    View Details
                                  </>
                                )}
                              </Button>
                            </div>
                            <p className="text-sm text-slate-600 mb-3">{term.whyUnclear}</p>

                            <div
                              id={`term-${term.term}`}
                              className="space-y-4"
                              style={{ display: isExpanded ? "block" : "none" }}
                            >
                              <div className="p-3 bg-slate-50 rounded-lg">
                                <p className="font-medium text-sm text-slate-900 mb-2">Possible Interpretations:</p>
                                <ul className="space-y-1 text-sm text-slate-700 list-disc list-inside">
                                  {term.interpretations.map((interp, i) => <li key={i}>{interp}</li>)}
                                </ul>
                              </div>
                              {term.suggestedQuestions && term.suggestedQuestions.length > 0 && (
                                <div className="p-3 bg-brand-50 rounded-lg border border-brand-100">
                                  <p className="font-medium text-sm text-brand-900 mb-2">Suggested Clarifying Questions:</p>
                                  <ul className="space-y-1 text-sm text-brand-800 list-disc list-inside">
                                    {term.suggestedQuestions.map((q, i) => <li key={i}>{q}</li>)}
                                  </ul>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Checklist */}
              <Card>
                <CardHeader>
                  <CardTitle>Checklist</CardTitle>
                  <CardDescription>{completedChecklist}/{totalChecklist} done — these are your action items</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {brief.checklist.map((item) => (
                      <div
                        key={item.id}
                        className="checklist-item flex items-center gap-3 p-4 border border-slate-200 rounded-lg bg-slate-25 hover:bg-white hover:border-slate-300 transition-colors"
                      >
                        {isEditing && editingChecklistId === item.id ? (
                          <div className="flex gap-2 flex-1">
                            <TextArea
                              value={editingChecklistDesc}
                              onChange={(e) => setEditingChecklistDesc(e.target.value)}
                              rows={2}
                              className="flex-1"
                              placeholder="Edit checklist item..."
                              autoFocus
                            />
                            <Button size="sm" onClick={() => setEditingChecklistId(null)}>
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
                            </Button>
                          </div>
                        ) : (
                          <>
                            <StatusChip
                              status={
                                item.status === "pending" ? "pending" :
                                item.status === "missing" ? "missing" :
                                "confirmed"
                              }
                            >
                              {item.status}
                            </StatusChip>
                            <p className="checklist-description flex-1 text-slate-700">{item.description}</p>
                            {item.requirementId && (
                              <Badge variant="default" className="checklist-ref">
                                Req #{item.requirementId}
                              </Badge>
                            )}
                            {isEditing && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setEditingChecklistId(item.id);
                                  setEditingChecklistDesc(item.description);
                                }}
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mr-1"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                                Edit
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Client Answers */}
              {hasClientAnswers && (
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle>Client Answers</CardTitle>
                        <CardDescription>
                          {answeredQuestions.length} of {brief.questions.length} answered
                          {unansweredCount > 0
                            ? ` · ${unansweredCount} still open`
                            : " · all questions answered"}
                        </CardDescription>
                      </div>
                      <Link to={`/client/${projectId}`}>
                        <Button variant="ghost" size="sm">Edit Answers</Button>
                      </Link>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {answeredQuestions.map((question) => (
                        <div
                          key={question.id}
                          className="rounded-lg border border-slate-200 bg-slate-25 p-4"
                        >
                          <p className="text-sm font-medium text-slate-900">{question.question}</p>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                            {brief.clientAnswers?.[question.id]}
                          </p>
                        </div>
                      ))}
                      {unansweredCount > 0 && (
                        <p className="text-xs text-slate-500">
                          {unansweredCount} question{unansweredCount === 1 ? "" : "s"} still
                          unanswered —{" "}
                          <Link
                            to={`/client/${projectId}`}
                            className="font-medium text-brand-600 hover:underline"
                          >
                            open the questionnaire
                          </Link>
                          .
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Questions Preview */}
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle>Client Questions</CardTitle>
                      <CardDescription>{brief.questions.length} questions the client needs to answer</CardDescription>
                    </div>
                    <Link to={`/client/${projectId}`}>
                      <Button variant="secondary" size="sm">Open Questionnaire</Button>
                    </Link>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {brief.questions.slice(0, 3).map((question) => (
                      <div key={question.id} className="p-3 border border-slate-200 rounded-lg bg-slate-25">
                        <p className="font-medium text-sm text-slate-900">{question.question}</p>
                        <p className="text-xs text-slate-500 mt-1">{question.explanation}</p>
                        <Badge variant="default" className="mt-2 capitalize">{question.type.replace("-", " ")}</Badge>
                      </div>
                    ))}
                    {brief.questions.length > 3 && (
                      <div className="text-center py-2">
                        <Link to={`/client/${projectId}`}>
                          <Button variant="ghost" size="sm">
                            View all {brief.questions.length} questions
                          </Button>
                        </Link>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Sidebar - Service Tiers */}
            <div className="lg:col-span-4">
              <div className="sticky top-24 space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Service Tiers</CardTitle>
                    <CardDescription>Pick the one that matches scope and budget</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {brief.serviceTiers.map((tier) => (
                        <div
                          key={tier.name}
                          className={cn(
                            "tier-card relative p-5 rounded-xl border-2 transition-all",
                            tier.isRecommended
                              ? "border-brand-500 bg-brand-50 shadow-brand"
                              : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-md"
                          )}
                        >
                          {tier.isRecommended && (
                            <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                              <Badge variant="success" className="text-xs px-2 py-1">Recommended</Badge>
                            </div>
                          )}
                          <h4 className="tier-name font-bold text-slate-900 capitalize mb-1">{tier.name}</h4>
                          <p className="tier-description text-sm text-slate-600 mb-4">{tier.description}</p>
                          <div className="space-y-2 mb-4">
                            <div className="tier-price flex items-baseline gap-1">
                              <span className="text-3xl font-bold text-slate-950">${tier.estimatedPrice.min.toLocaleString()}</span>
                              <span className="text-slate-500">- ${tier.estimatedPrice.max.toLocaleString()}</span>
                            </div>
                            <p className="tier-timeline text-sm text-slate-600">
                              {tier.estimatedTimeline.min} - {tier.estimatedTimeline.max}
                            </p>
                          </div>
                          <div className="tier-features mb-5">
                            <p className="text-xs font-medium text-emerald-700 mb-2">Included:</p>
                            <ul className="tier-feature-list space-y-1.5">
                              {tier.includedFeatures.map((f, i) => (
                                <li key={i} className="flex items-center gap-2 text-xs text-slate-700">
                                  <span className="tier-feature-check flex-shrink-0 w-4 h-4 text-emerald-500">
                                    <svg width="12" height="12" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/></svg>
                                  </span>
                                  {f}
                                </li>
                              ))}
                            </ul>
                            {tier.excludedFeatures.length > 0 && (
                              <>
                                <p className="text-xs font-medium text-slate-500 mt-3 mb-1">Not Included:</p>
                                <ul className="space-y-1.5">
                                  {tier.excludedFeatures.map((f, i) => (
                                    <li key={i} className="flex items-center gap-2 text-xs text-slate-400">
                                      <span className="tier-feature-cross flex-shrink-0 w-4 h-4">
                                        <svg width="12" height="12" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd"/></svg>
                                      </span>
                                      {f}
                                    </li>
                                  ))}
                                </ul>
                              </>
                            )}
                          </div>
                          <Button
                            className="w-full"
                            variant={tier.isRecommended ? "primary" : "outline"}
                            disabled={selectedTier === tier.name}
                            onClick={async () => {
                              if (!projectId) return;
                              try {
                                await selectServiceTier(projectId, tier.name);
                                setSelectedTier(tier.name);
                              } catch (err) {
                                console.error("Failed to save tier:", err);
                                alert("Failed to save tier selection. Please try again.");
                              }
                            }}
                          >
                            {selectedTier === tier.name
                              ? "Selected"
                              : tier.isRecommended
                              ? "Select This Tier"
                              : "Select"}
                          </Button>
                        </div>
                      ))}
                    </div>
                    {brief.budgetAlignment && (
                      <Alert variant="info" className="mt-4 space-y-2">
                        <div className="flex items-center gap-2">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-brand-600 flex-shrink-0">
                            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                          </svg>
                          <AlertTitle>Budget Check</AlertTitle>
                        </div>
                        <AlertDescription>
                          Your range points to <strong className="capitalize">{brief.budgetAlignment.recommendedTier}</strong>
                        </AlertDescription>
                        <ul className="text-sm text-brand-800 space-y-1 list-disc list-inside">
                          {brief.budgetAlignment.suggestions.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      </Alert>
                    )}
                  </CardContent>
                </Card>

                {/* Export Actions */}
                <Card>
                  <CardHeader>
                    <CardTitle>Export</CardTitle>
                    <CardDescription>Grab the brief in whatever format you need</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="export-group space-y-2">
                      <Button variant="outline" className="w-full justify-start" onClick={() => handleExport("pdf")} disabled={exporting !== null}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mr-2">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                          <polyline points="7 10 12 15 17 10" />
                          <line x1="12" y1="15" x2="12" y2="3" />
                        </svg>
                        PDF
                      </Button>
                      <Button variant="outline" className="w-full justify-start" onClick={() => handleExport("docx")} disabled={exporting !== null}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mr-2">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                          <polyline points="14 2 14 8 20 8" />
                          <line x1="16" y1="13" x2="8" y2="13" />
                          <line x1="16" y1="17" x2="8" y2="17" />
                          <polyline points="10 9 9 9 8 9" />
                        </svg>
                        DOCX
                      </Button>
                      <Button variant="outline" className="w-full justify-start" onClick={() => handleExport("md")} disabled={exporting !== null}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mr-2">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                          <polyline points="14 2 14 8 20 8" />
                        </svg>
                        Markdown
                      </Button>
                      <Button variant="outline" className="w-full justify-start" onClick={() => handleExport("csv")} disabled={exporting !== null}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mr-2">
                          <rect x="3" y="3" width="18" height="18" rx="2" />
                          <line x1="3" y1="9" x2="21" y2="9" />
                          <line x1="9" y1="3" x2="9" y2="21" />
                          <line x1="15" y1="3" x2="15" y2="21" />
                        </svg>
                        CSV
                      </Button>
                    </div>
                    <p className="text-xs text-slate-500 mt-3 text-center">
                      Everything included: requirements, vague terms, checklist, tiers, budget notes.
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
