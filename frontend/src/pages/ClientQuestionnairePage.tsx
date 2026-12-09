import * as React from "react";
import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Card, CardHeader, CardTitle, CardContent, CardFooter, CardDescription } from "@/components/ui/Card";
import { StatusChip } from "@/components/ui/StatusChip";
import { StepFlow } from "@/components/ui/StepFlow";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { TextArea } from "@/components/ui/TextArea";
import { Label } from "@/components/ui/Label";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/Alert";
import { getProject, submitClientAnswer, bulkSubmitAnswers } from "@/lib/api";
import { ClientQuestion, GlossaryTerm, VagueTerm } from "@/types";
import { ExplainText } from "@/components/ui/ExplainText";
import { cn } from "@/lib/utils";

export function ClientQuestionnairePage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [submittingBulk, setSubmittingBulk] = useState(false);
  const bulkInFlight = useRef(false);
  const [submitted, setSubmitted] = useState(false);
  const [currentQuestion, setCurrentQuestion] = useState(0);

  const [questions, setQuestions] = useState<ClientQuestion[]>([]);
  const [glossary, setGlossary] = useState<GlossaryTerm[]>([]);
  const [vagueTerms, setVagueTerms] = useState<VagueTerm[]>([]);
  const [projectName, setProjectName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    getProject(projectId)
      .then((data) => {
        setQuestions(data.questions);
        setProjectName(data.projectName);
        setGlossary(data.glossary || []);
        setVagueTerms(data.vagueTerms || []);
        // Pre-fill answers from clientAnswers if available
        if (data.clientAnswers) {
          setAnswers((prev) => ({ ...data.clientAnswers, ...prev }));
        }
      })
      .catch((err) => setError(err.message || "Failed to load project"))
      .finally(() => setLoading(false));
  }, [projectId]);

  const handleAnswerChange = (questionId: string, answer: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: answer }));
  };

  const handleSubmitAnswer = async (questionId: string, answer: string) => {
    if (!projectId || !answer.trim()) return;
    setSubmitting(questionId);
    try {
      await submitClientAnswer(projectId, questionId, answer);
      setAnswers((prev) => ({ ...prev, [questionId]: answer }));
    } catch (err) {
      console.error("Failed to save answer:", err);
      alert("Failed to save answer. Please try again.");
    } finally {
      setSubmitting(null);
    }
  };

  const handleInputBlur = (questionId: string, value: string) => {
    handleAnswerChange(questionId, value);
    handleSubmitAnswer(questionId, value);
  };

  const handleRadioChange = (questionId: string, value: string) => {
    handleAnswerChange(questionId, value);
    handleSubmitAnswer(questionId, value);
  };

  const handleSelectChange = (questionId: string, value: string) => {
    handleAnswerChange(questionId, value);
    handleSubmitAnswer(questionId, value);
  };

  const answeredCount = Object.keys(answers).filter(k => answers[k]?.trim()).length;
  const allAnswered = questions.length > 0 && questions.every((q) => answers[q.id]?.trim());
  // Allow submitting what the client has so far; unanswered questions can be
  // filled in later (answers auto-save individually as well).
  const canSubmit = answeredCount > 0;
  const remainingCount = Math.max(0, questions.length - answeredCount);
  const progressPercent = questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

  const goToQuestion = (index: number) => {
    const targetIndex = Math.max(0, Math.min(index, questions.length - 1));
    setCurrentQuestion(targetIndex);
    // Scroll the question into view after state updates
    requestAnimationFrame(() => {
      const element = document.getElementById(`question-${targetIndex}`);
      element?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  if (loading) {
    return (
      <div className="page">
        <main className="page-main">
          <div className="container py-8 lg:py-12 flex items-center justify-center min-h-[50vh]">
            <div className="text-center">
              <div className="w-12 h-12 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin mx-auto mb-4" />
              <p className="text-slate-600 font-medium">Loading questionnaire…</p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (error || questions.length === 0) {
    return (
      <div className="page">
        <main className="page-main">
          <div className="container py-8 lg:py-12">
            <Alert variant="error">
              <AlertTitle>Failed to load questionnaire</AlertTitle>
              <AlertDescription>{error || "No questions found for this project"}</AlertDescription>
            </Alert>
            <Button variant="outline" className="mt-4" onClick={() => navigate(`/brief/${projectId}`)}>
              Back to Brief
            </Button>
          </div>
        </main>
      </div>
    );
  }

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
                <Link to={`/brief/${projectId}`} className="breadcrumbs-separator">{projectName}</Link>
                <span className="breadcrumbs-separator" aria-hidden="true">/</span>
                <span className="breadcrumbs-current">Questionnaire</span>
              </nav>
              <h1 className="text-3xl font-extrabold tracking-tight mb-1">Quick Questions</h1>
              <p className="text-slate-600">
                {questions.length} questions · {answeredCount} done · {progressPercent}% complete
              </p>
            </div>
            <Link to={`/brief/${projectId}`}>
              <Button variant="outline" size="sm">Back to Brief</Button>
            </Link>
          </div>

          {/* Progress */}
          <div className="mb-8">
            <StepFlow currentStep={2} />
            <div className="mt-4 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-brand-600 transition-all duration-500 ease-out"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="text-sm text-slate-500 mt-2 text-right">{progressPercent}% complete</p>
          </div>

          <div className="grid gap-8 lg:grid-cols-12">
            {/* Main Form */}
            <div className="lg:col-span-8">
              <Card className="h-full">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle>Quick Questions</CardTitle>
                      <CardDescription>Your answers help us nail the brief</CardDescription>
                    </div>
                    {submitted && (
                      <StatusChip status="confirmed">Submitted</StatusChip>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-8">
                  {/* Question Navigation - Mobile */}
                  <div className="lg:hidden mb-4">
                    <Label htmlFor="question-select" className="block mb-2">Jump to Question</Label>
                    <select
                      id="question-select"
                      value={currentQuestion}
                      onChange={(e) => goToQuestion(Number(e.target.value))}
                      className="w-full select"
                    >
                      {questions.map((q, i) => (
                        <option key={q.id} value={i}>
                          Q{i + 1}: {q.question.slice(0, 50)}...
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-6">
                    {questions.map((question, index) => {
                      const otherOption =
                        question.options?.find((o) => /other|your own/i.test(o));
                      const rawAnswer = answers[question.id] || "";
                      const isOtherAnswer =
                        otherOption !== undefined &&
                        (rawAnswer === otherOption || rawAnswer.startsWith(otherOption + ":"));
                      const customText = isOtherAnswer ? rawAnswer.slice(otherOption!.length + 2) : "";
                      return (
                      <div
                        id={`question-${index}`}
                        key={question.id}
                        className={cn(
                          "question-card",
                          index > 0 && "pt-6 border-t border-slate-200"
                        )}
                      >
                        <div className="flex items-start gap-4">
                          <span className="question-number text-slate-400 font-mono text-sm shrink-0 mt-1">
                            Q{index + 1}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="question-label block mb-2">
                              <ExplainText
                                text={question.question}
                                glossary={glossary}
                                vagueTerms={vagueTerms}
                                emphasizeVague
                                className="font-medium text-slate-900"
                              />
                            </div>
                            {question.explanation && (
                              <p className="question-hint text-sm text-slate-500 mb-4">
                                <ExplainText
                                  text={question.explanation}
                                  glossary={glossary}
                                  vagueTerms={vagueTerms}
                                />
                              </p>
                            )}

                            {question.type === "multiple-choice" && question.options && (
                              <div className="question-options space-y-2" role="radiogroup" aria-label={question.question}>
                                {question.options.map((option) => (
                                  <label
                                    key={option}
                                    className={cn(
                                      "question-option flex items-center gap-3 p-4 border rounded-lg cursor-pointer transition-all",
                                      answers[question.id] === option && "selected border-brand-500 bg-brand-50",
                                      submitting === question.id && "opacity-50 cursor-not-allowed"
                                    )}
                                  >
                                    <input
                                      type="radio"
                                      name={question.id}
                                      value={option}
                                      className="question-option-input radio h-4 w-4 text-brand-600 border-slate-300 focus:ring-brand-500"
                                      checked={
                                        answers[question.id] === option ||
                                        (otherOption !== undefined &&
                                          option === otherOption &&
                                          answers[question.id]?.startsWith(otherOption + ":"))
                                      }
                                      onChange={() => handleRadioChange(question.id, option)}
                                      disabled={submitting === question.id}
                                    />
                                    <span className="question-option-label text-slate-700">{option}</span>
                                  </label>
                                ))}
                              </div>
                            )}

                            {otherOption !== undefined && isOtherAnswer && (
                              <div className="mt-3">
                                <Label
                                  htmlFor={`${question.id}-other`}
                                  className="block mb-2 text-sm font-medium text-slate-600"
                                >
                                  Type your own answer
                                </Label>
                                <TextArea
                                  id={`${question.id}-other`}
                                  placeholder="Describe it in your own words..."
                                  value={customText}
                                  onChange={(e) =>
                                    handleAnswerChange(
                                      question.id,
                                      e.target.value.trim()
                                        ? `${otherOption}: ${e.target.value}`
                                        : otherOption
                                    )
                                  }
                                  onBlur={(e) => {
                                    const full = e.target.value.trim()
                                      ? `${otherOption}: ${e.target.value.trim()}`
                                      : otherOption;
                                    handleAnswerChange(question.id, full);
                                    handleSubmitAnswer(question.id, full);
                                  }}
                                  rows={2}
                                  className="question-textarea w-full"
                                  disabled={submitting === question.id}
                                />
                              </div>
                            )}

                            {question.type === "multi-select" && question.options && (
                              <div
                                className="question-options space-y-2"
                                id={`options-${question.id}`}
                              >
                                {question.options.map((option) => (
                                  <label
                                    key={option}
                                    className={cn(
                                      "flex items-center gap-3 p-3 border rounded-lg cursor-pointer transition-all",
                                      answers[question.id]?.includes(option) && "border-brand-500 bg-brand-50"
                                    )}
                                  >
                                    <input
                                      type="checkbox"
                                      value={option}
                                      className="h-4 w-4 text-brand-600 border-slate-300 rounded focus:ring-brand-500"
                                      checked={answers[question.id]?.split(",").includes(option) || false}
                                      onChange={() => {
                                        // Read the live checkbox group so rapid
                                        // clicks don't drop earlier selections.
                                        const container = document.getElementById(`options-${question.id}`);
                                        const selected = container
                                          ? Array.from(
                                              container.querySelectorAll<HTMLInputElement>(
                                                'input[type="checkbox"]:checked'
                                              )
                                            ).map((input) => input.value)
                                          : [];
                                        handleSelectChange(question.id, selected.join(","));
                                      }}
                                      disabled={submitting === question.id}
                                    />
                                    <span className="text-slate-700">{option}</span>
                                  </label>
                                ))}
                              </div>
                            )}

                            {question.type === "yes-no" && (
                              <div className="flex gap-3" role="radiogroup" aria-label={question.question}>
                                {["Yes", "No"].map((opt) => (
                                  <label
                                    key={opt}
                                    className={cn(
                                      "flex-1 flex items-center justify-center gap-2 px-4 py-4 border rounded-lg cursor-pointer transition-all",
                                      answers[question.id] === opt.toLowerCase()
                                        ? "border-brand-500 bg-brand-50 text-brand-700"
                                        : "border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50",
                                      submitting === question.id && "opacity-50 cursor-not-allowed"
                                    )}
                                  >
                                    <input
                                      type="radio"
                                      name={question.id}
                                      value={opt.toLowerCase()}
                                      className="radio h-4 w-4 text-brand-600 border-slate-300 focus:ring-brand-500"
                                      checked={answers[question.id] === opt.toLowerCase()}
                                      onChange={() => handleRadioChange(question.id, opt.toLowerCase())}
                                      disabled={submitting === question.id}
                                    />
                                    <span className="font-medium">{opt}</span>
                                  </label>
                                ))}
                              </div>
                            )}

                            {question.type === "text" && (
                              <TextArea
                                id={question.id}
                                placeholder="Your answer..."
                                value={answers[question.id] || ""}
                                onChange={(e) => handleAnswerChange(question.id, e.target.value)}
                                onBlur={(e) => handleInputBlur(question.id, e.target.value)}
                                rows={4}
                                className="question-textarea w-full"
                                disabled={submitting === question.id}
                              />
                            )}

                            {question.type === "number" && (
                              <Input
                                id={question.id}
                                type="number"
                                placeholder="Enter a number"
                                value={answers[question.id] || ""}
                                onChange={(e) => handleAnswerChange(question.id, e.target.value)}
                                onBlur={(e) => handleInputBlur(question.id, e.target.value)}
                                className="question-input max-w-xs"
                                disabled={submitting === question.id}
                              />
                            )}

                            {question.type === "date" && (
                              <Input
                                id={question.id}
                                type="date"
                                value={answers[question.id] || ""}
                                onChange={(e) => handleAnswerChange(question.id, e.target.value)}
                                onBlur={(e) => handleInputBlur(question.id, e.target.value)}
                                className="question-input max-w-xs"
                                disabled={submitting === question.id}
                              />
                            )}

                            {submitting === question.id && (
                              <div className="question-saving flex items-center gap-2 mt-3 text-sm text-slate-500">
                                <span className="spinner w-5 h-5 border-2 border-slate-200 border-t-brand-600 rounded-full" />
                                <span>Saving...</span>
                              </div>
                            )}

                            {answers[question.id]?.trim() && submitting !== question.id && (
                              <div className="question-saved flex items-center gap-2 mt-3 text-sm text-emerald-600">
                                <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/></svg>
                                <span>Saved</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </CardContent>
                <CardFooter className="flex flex-col sm:flex-row gap-3 justify-end border-t pt-4">
                  <Link to={`/brief/${projectId}`}>
                    <Button variant="outline">Back to Brief</Button>
                  </Link>
                  {canSubmit && !allAnswered && (
                    <p className="text-xs text-slate-500 sm:mr-auto self-center">
                      {remainingCount} question{remainingCount === 1 ? "" : "s"} left — you can still submit now.
                    </p>
                  )}
                  <Button
                    variant="primary"
                    size="lg"
                    className="btn-full sm:btn-auto"
                    disabled={!canSubmit || submitting !== null || submittingBulk}
                    onClick={async () => {
                      if (!projectId || !canSubmit || bulkInFlight.current) return;
                      bulkInFlight.current = true;
                      setSubmittingBulk(true);
                      try {
                        await bulkSubmitAnswers(projectId, answers);
                        setSubmitted(true);
                        // Advance to step 3: the updated brief/proposal
                        navigate(`/brief/${projectId}`);
                      } catch (err) {
                        console.error("Bulk submit failed:", err);
                        alert("Failed to submit answers. Please try again.");
                      } finally {
                        bulkInFlight.current = false;
                        setSubmittingBulk(false);
                      }
                    }}
                  >
                    {submittingBulk
                      ? "Submitting…"
                      : allAnswered
                      ? "Submit All Answers"
                      : "Submit Answers & View Step 3"}
                  </Button>
                </CardFooter>
              </Card>
            </div>

            {/* Sidebar - Progress & Help */}
            <div className="lg:col-span-4">
              <div className="sticky top-24 space-y-6">
                {/* Progress Overview */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Progress</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="text-center">
                      <div className="relative w-24 h-24 mx-auto mb-4">
                        <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                          <circle
                            cx="50"
                            cy="50"
                            r="45"
                            fill="none"
                            stroke="#e2e8f0"
                            strokeWidth="8"
                          />
                          <circle
                            cx="50"
                            cy="50"
                            r="45"
                            fill="none"
                            stroke="#6366f1"
                            strokeWidth="8"
                            strokeDasharray={283}
                            strokeDashoffset={283 - (progressPercent / 100) * 283}
                            strokeLinecap="round"
                            className="transition-all duration-500"
                          />
                        </svg>
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="text-3xl font-bold text-slate-900">{progressPercent}%</span>
                        </div>
                      </div>
                      <p className="text-sm text-slate-500">{answeredCount} of {questions.length} done</p>
                    </div>

                    <div className="space-y-2">
                      {questions.map((q, i) => (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => goToQuestion(i)}
                          className={cn(
                            "w-full flex items-center gap-3 p-3 rounded-lg text-left transition-colors",
                            i === currentQuestion
                              ? "bg-brand-50 border border-brand-200"
                              : answers[q.id]?.trim()
                              ? "bg-emerald-50 border border-emerald-100 hover:bg-emerald-100"
                              : "bg-slate-50 border border-slate-100 hover:bg-slate-100",
                          )}
                        >
                          <div className={cn(
                            "flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold",
                            i === currentQuestion
                              ? "bg-brand-500 text-white"
                              : answers[q.id]?.trim()
                              ? "bg-emerald-500 text-white"
                              : "bg-slate-200 text-slate-400"
                          )}>
                            {i + 1}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className={cn(
                              "text-sm font-medium truncate",
                              i === currentQuestion ? "text-brand-700" : "text-slate-700"
                            )}>
                              Q{i + 1}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {q.question.slice(0, 60)}...
                            </p>
                          </div>
                          {answers[q.id]?.trim() && (
                            <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" className="text-emerald-500 flex-shrink-0">
                              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/>
                            </svg>
                          )}
                        </button>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Help & Tips */}
                <Card className="bg-slate-50 border-slate-200">
                  <CardContent className="space-y-4">
                    <div className="flex items-center gap-3 p-3 bg-white border border-slate-200 rounded-lg">
                      <div className="w-8 h-8 rounded-lg bg-brand-100 flex items-center justify-center flex-shrink-0">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-brand-600">
                          <circle cx="12" cy="12" r="10" />
                          <path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3M12 17h.01" />
                        </svg>
                      </div>
                      <div>
                        <p className="font-medium text-sm text-slate-900">Click-to-explain</p>
                        <p className="text-xs text-slate-500">Underlined terms open a plain-language definition — no jargon left behind</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 p-3 bg-white border border-slate-200 rounded-lg">
                      <div className="w-8 h-8 rounded-lg bg-brand-100 flex items-center justify-center flex-shrink-0">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-brand-600">
                          <circle cx="12" cy="12" r="10" />
                          <path d="M12 16v-4M12 8h.01" />
                        </svg>
                      </div>
                      <div>
                        <p className="font-medium text-sm text-slate-900">Auto-save on</p>
                        <p className="text-xs text-slate-500">Answers save as you type — no submit button needed per question</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 p-3 bg-white border border-slate-200 rounded-lg">
                      <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center flex-shrink-0">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-emerald-600">
                          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                        </svg>
                      </div>
                      <div>
                        <p className="font-medium text-sm text-slate-900">Skip around</p>
                        <p className="text-xs text-slate-500">Jump between questions using the list on the left</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 p-3 bg-white border border-slate-200 rounded-lg">
                      <div className="w-8 h-8 rounded-lg bg-warning-100 flex items-center justify-center flex-shrink-0">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-warning">
                          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                          <line x1="12" y1="9" x2="12" y2="13" />
                          <line x1="12" y1="17" x2="12.01" y2="17" />
                        </svg>
                      </div>
                      <div>
                        <p className="font-medium text-sm text-slate-900">Details help</p>
                        <p className="text-xs text-slate-500">More context = fewer follow-up emails</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Quick Actions */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Quick Actions</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <Link to={`/brief/${projectId}`}>
                      <Button variant="outline" className="w-full justify-start">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mr-2">
                          <path d="M19 12H5M12 19l-7-7 7-7" />
                        </svg>
                        Back to Brief
                      </Button>
                    </Link>
                    <Link to="/analyze">
                      <Button variant="outline" className="w-full justify-start">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mr-2">
                          <path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                        New Analysis
                      </Button>
                    </Link>
                    <Button variant="outline" className="w-full justify-start" onClick={() => window.print()}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mr-2">
                        <polyline points="6 9 6 2 18 2 18 9" />
                        <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                        <rect x="6" y="14" width="12" height="8" />
                      </svg>
                      Print
                    </Button>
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
