import * as React from "react";
import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { TextArea } from "@/components/ui/TextArea";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { ProgressView } from "@/components/ui/ProgressView";
import { StepFlow } from "@/components/ui/StepFlow";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/Alert";
import { Modal } from "@/components/ui/Modal";
import { Image, FeatureIllustration } from "@/components/ui/Image";
import { analyseRequest, createConsultation } from "@/lib/api";
import { AnalysisResult, ConsultationBooking } from "@/types";

const exampleRequests = [
  "We need a complete redesign of our e-commerce platform. It should be fast, scalable, and user-friendly. Must support SSO login and integrate with our existing ERP system. Budget is around $50k-100k. Timeline is 3-6 months.",
  "Build a mobile app for our field service technicians. Needs offline capability, photo capture, GPS tracking, and sync with our CRM. Should work on iOS and Android. Budget $30k-50k.",
  "Create a customer portal for our SaaS product. Features: dashboard, billing history, usage analytics, team management, API access. Must be white-labelable. Timeline: 8 weeks.",
];

export function AnalyzePage() {
  const navigate = useNavigate();
  const [requestText, setRequestText] = useState("");
  const [projectName, setProjectName] = useState("");
  const [clientBudget, setClientBudget] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [clientCpk, setClientCpk] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [showExamples, setShowExamples] = useState(false);
  const [consultOpen, setConsultOpen] = useState(false);
  const [booked, setBooked] = useState<ConsultationBooking | null>(null);
  const [booking, setBooking] = useState(false);
  const [consultError, setConsultError] = useState<string | null>(null);
  const [consultForm, setConsultForm] = useState({
    name: "",
    email: "",
    preferredDate: "",
    preferredTime: "10:00",
    timezone:
      typeof Intl !== "undefined"
        ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
        : "UTC",
    platform: "google-meet" as "google-meet" | "zoom",
    notes: "",
  });
  const analyzeInFlight = useRef(false);

  const steps = [
    { label: "Reading request", description: "Making sense of what you pasted" },
    { label: "Pulling requirements", description: "Features, constraints, budgets, deadlines" },
    { label: "Flagging vague terms", description: "Catching 'fast,' 'scalable,' etc." },
    { label: "Building checklist", description: "Action items for you and the client" },
    { label: "Writing questions", description: "Clarifications the client needs to answer" },
    { label: "Putting it together", description: "Structuring the final brief" },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (analyzeInFlight.current) return;
    analyzeInFlight.current = true;
    setError(null);
    setIsAnalyzing(true);
    setProgress(0);
    setCurrentStep(0);
    setAnalysisResult(null);

    const progressInterval = setInterval(() => {
      setProgress((prev) => Math.min(prev + 12, 90));
    }, 600);

    try {
      const result = await analyseRequest(
        {
          request_text: requestText,
          project_name: projectName || undefined,
          client_budget: clientBudget ? Number(clientBudget) : undefined,
          currency,
          client_cpk: clientCpk || undefined,
        },
        (p) => {
          setProgress(p);
          setCurrentStep(Math.min(Math.floor(p / 17), steps.length - 1));
        }
      );

      clearInterval(progressInterval);
      setProgress(100);
      setCurrentStep(steps.length - 1);
      setAnalysisResult(result);

      // Navigate to the real project the API just created.
      setTimeout(() => {
        navigate(`/brief/${result.id}`);
      }, 600);
    } catch (err) {
      clearInterval(progressInterval);
      analyzeInFlight.current = false;
      setIsAnalyzing(false);
      setProgress(0);
      setCurrentStep(0);
      setError(err instanceof Error ? err.message : "Something went wrong. Try again?");
    }
  };

  const handleReset = () => {
    setRequestText("");
    setProjectName("");
    setClientBudget("");
    setCurrency("USD");
    setClientCpk("");
    setError(null);
    setAnalysisResult(null);
    setIsAnalyzing(false);
    setProgress(0);
    setCurrentStep(0);
  };

  const handleExampleSelect = (example: string) => {
    setRequestText(example);
    setShowExamples(false);
  };

  const handleBookConsultation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (booking) return;
    setBooking(true);
    setConsultError(null);
    try {
      const confirmation = await createConsultation({
        name: consultForm.name,
        email: consultForm.email,
        preferredDate: consultForm.preferredDate,
        preferredTime: consultForm.preferredTime,
        timezone: consultForm.timezone,
        platform: consultForm.platform,
        notes: consultForm.notes || undefined,
      });
      setBooked(confirmation);
      setConsultOpen(false);
    } catch (err) {
      console.error("Failed to book consultation:", err);
      setConsultError(
        err instanceof Error ? err.message : "Failed to book the consultation."
      );
    } finally {
      setBooking(false);
    }
  };

  const charCount = requestText.length;
  const wordCount = requestText.trim() ? requestText.trim().split(/\s+/).length : 0;

  return (
    <div className="page">
      <main className="page-main">
        <div className="container py-12 lg:py-20">
          <header className="page-header text-center max-w-3xl mx-auto mb-12">
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-brand-50 border border-brand-200 rounded-full text-sm font-medium text-brand-700 mb-6">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-500"></span>
              </span>
              <span>AI-Powered Analysis</span>
            </div>
            <h1 className="page-title">Analyze a Request</h1>
            <p className="page-subtitle">
              Drop in a client email, Slack thread, meeting notes — whatever you have. 
              We'll pull out requirements, flag the vague stuff, and give you a brief you can actually use.
            </p>
          </header>

          <StepFlow currentStep={1} />

          <div className="grid gap-8 lg:grid-cols-4">
            {/* Main Form */}
            <div className="lg:col-span-3">
              <Card className="h-full">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle>Client Request</CardTitle>
                      <CardDescription>
                        More context = better results. Paste the whole conversation if you've got it.
                      </CardDescription>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowExamples(!showExamples)}
                      aria-expanded={showExamples}
                    >
                      {showExamples ? "Hide examples" : "Show examples"}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-6">
                  {error && (
                    <Alert variant="error">
                      <AlertTitle>Didn't work</AlertTitle>
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  )}

                  <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="space-y-2">
                      <Label htmlFor="requestText" className="flex items-center gap-2">
                        The Request
                        <span className="text-error" aria-hidden="true">*</span>
                        <span className="text-xs text-slate-400 font-normal">
                          ({charCount} chars, {wordCount} words)
                        </span>
                      </Label>
                      <TextArea
                        id="requestText"
                        value={requestText}
                        onChange={(e) => setRequestText(e.target.value)}
                        placeholder="Paste the client's raw request, email, or conversation here..."
                        rows={10}
                        required
                        disabled={isAnalyzing}
                        className="font-mono text-sm"
                      />
                      {showExamples && (
                        <div className="space-y-2" role="list" aria-label="Example requests">
                          {exampleRequests.map((example, index) => (
                            <button
                              key={index}
                              type="button"
                              onClick={() => handleExampleSelect(example)}
                              className="w-full text-left p-3 text-sm border border-slate-200 rounded-lg bg-slate-50 hover:bg-slate-100 transition-colors flex items-start gap-3"
                              role="listitem"
                            >
                              <span className="flex-shrink-0 w-6 h-6 rounded bg-brand-100 text-brand-600 flex items-center justify-center text-xs font-medium">
                                {index + 1}
                              </span>
                              <span className="text-slate-600 line-clamp-2">{example}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <Label htmlFor="projectName">Project Name (Optional)</Label>
                        <Input
                          id="projectName"
                          value={projectName}
                          onChange={(e) => setProjectName(e.target.value)}
                          placeholder="E-commerce Platform Redesign"
                          disabled={isAnalyzing}
                          icon={
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                              <path d="M21 13.255A23.931 23.931 0 0 1 12 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
                              <rect x="2" y="6" width="20" height="14" rx="2" />
                            </svg>
                          }
                        />
                      </div>
                      <div>
                        <Label htmlFor="clientCpk">Client CPK (Optional)</Label>
                        <Input
                          id="clientCpk"
                          value={clientCpk}
                          onChange={(e) => setClientCpk(e.target.value)}
                          placeholder="Client reference code"
                          disabled={isAnalyzing}
                          icon={
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                              <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                              <line x1="12" y1="22.08" x2="12" y2="12" />
                            </svg>
                          }
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <Label htmlFor="clientBudget">Client Budget (Optional)</Label>
                        <Input
                          id="clientBudget"
                          type="number"
                          value={clientBudget}
                          onChange={(e) => setClientBudget(e.target.value)}
                          placeholder="50000"
                          disabled={isAnalyzing}
                          icon={
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                              <line x1="12" y1="1" x2="12" y2="23" />
                              <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                            </svg>
                          }
                        />
                      </div>
                      <div>
                        <Label htmlFor="currency">Currency</Label>
                        <Select
                          id="currency"
                          value={currency}
                          onChange={(e) => setCurrency(e.target.value)}
                          disabled={isAnalyzing}
                        >
                          <option value="USD">USD ($)</option>
                          <option value="EUR">EUR (€)</option>
                          <option value="GBP">GBP (£)</option>
                          <option value="CAD">CAD ($)</option>
                          <option value="AUD">AUD ($)</option>
                          <option value="JPY">JPY (¥)</option>
                        </Select>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3 pt-4 border-t">
                      <Button
                        type="submit"
                        className="btn-full sm:btn-auto btn-lg"
                        disabled={isAnalyzing || !requestText.trim()}
                      >
                        {isAnalyzing ? "Analyzing..." : "Analyze it"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleReset}
                        disabled={isAnalyzing}
                        className="sm:btn-auto"
                      >
                        Clear
                      </Button>
                    </div>
                  </form>

                  {isAnalyzing && (
                    <div className="space-y-6 pt-6 border-t">
                      <ProgressView
                        state={{
                          currentStep: currentStep + 1,
                          totalSteps: steps.length,
                          label: "Progress",
                        }}
                      />
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-brand-50 flex items-center justify-center">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-brand-600 animate-spin">
                              <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
                              <path d="M12 2a10 10 0 0 1 10 10" strokeLinecap="round" />
                            </svg>
                          </div>
                          <div>
                            <p className="font-medium text-slate-900">{steps[currentStep].label}</p>
                            <p className="text-sm text-slate-500">{steps[currentStep].description}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-3xl font-bold text-brand-600">{progress}%</p>
                          <p className="text-xs text-slate-500">done</p>
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" role="list" aria-label="Analysis steps">
                        {steps.map((step, index) => (
                          <div
                            key={step.label}
                            className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${
                              index < currentStep
                                ? "bg-emerald-50 border border-emerald-200"
                                : index === currentStep
                                ? "bg-brand-50 border border-brand-200"
                                : "bg-slate-50 border border-slate-200"
                            }`}
                            role="listitem"
                          >
                            <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                              index < currentStep
                                ? "bg-emerald-500 text-white"
                                : index === currentStep
                                ? "bg-brand-500 text-white animate-pulse"
                                : "bg-slate-200 text-slate-400"
                            }`}>
                              {index < currentStep ? (
                                <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor">
                                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/>
                                </svg>
                              ) : (
                                index + 1
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className={`text-sm font-medium truncate ${
                                index < currentStep ? "text-emerald-700" : index === currentStep ? "text-brand-700" : "text-slate-600"
                              }`}>
                                {step.label}
                              </p>
                              <p className={`text-xs truncate ${
                                index < currentStep ? "text-emerald-600" : index === currentStep ? "text-brand-600" : "text-slate-400"
                              }`}>
                                {step.description}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {analysisResult && !isAnalyzing && (
                    <Alert variant="success" className="space-y-3 animate-slideUp">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center flex-shrink-0">
                          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" className="text-emerald-600">
                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"/>
                          </svg>
                        </div>
                        <div>
                          <AlertTitle>Done</AlertTitle>
                          <AlertDescription>
                            Found <strong>{analysisResult.requirements.length}</strong> requirements,
                            <strong>{analysisResult.vagueTerms.length}</strong> vague terms,
                            <strong>{analysisResult.checklist.length}</strong> checklist items, and
                            <strong>{analysisResult.questions.length}</strong> client questions.
                          </AlertDescription>
                        </div>
                      </div>
                      <p className="text-sm text-emerald-700">Taking you to the brief…</p>
                    </Alert>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Sidebar - Tips & Info */}
            <div className="lg:col-span-1">
              <Card className="mb-4 border-brand-200 bg-brand-50/60">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg">Prefer to talk first?</CardTitle>
                  <CardDescription className="text-xs">
                    Start with a Google Meet or Zoom call before you paste anything.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {booked ? (
                    <>
                      <Alert variant="success">
                        <AlertTitle>Call booked</AlertTitle>
                        <AlertDescription>
                          {booked.preferredDate} at {booked.preferredTime} ({booked.timezone}) via{" "}
                          {booked.platform === "zoom" ? "Zoom" : "Google Meet"}.
                        </AlertDescription>
                      </Alert>
                      {booked.meetingUrl && (
                        <a
                          href={booked.meetingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-primary btn-sm w-full"
                        >
                          Join meeting
                        </a>
                      )}
                      {booked.calendarUrl && (
                        <a
                          href={booked.calendarUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-outline btn-sm w-full"
                        >
                          Add to calendar
                        </a>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full"
                        onClick={() => setBooked(null)}
                      >
                        Book another slot
                      </Button>
                    </>
                  ) : (
                    <>
                      <p className="text-xs text-slate-600">
                        Join and calendar links are generated instantly.
                      </p>
                      <Button
                        variant="outline"
                        className="w-full"
                        onClick={() => setConsultOpen(true)}
                      >
                        Book a kickoff call
                      </Button>
                    </>
                  )}
                </CardContent>
              </Card>

              <Card className="sticky top-24 space-y-4">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg">Tips for better results</CardTitle>
                  <CardDescription className="text-xs">
                    Not rules, just what works
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-lg">
                    <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-brand-100 flex items-center justify-center">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-brand-600">
                        <circle cx="12" cy="12" r="10" />
                        <path d="M12 16v-4M12 8h.01" />
                      </svg>
                    </div>
                    <div>
                      <p className="font-medium text-sm text-slate-900">Be specific</p>
                      <p className="text-xs text-slate-500">&quot;Page load &lt; 2s&quot; beats &quot;make it fast&quot; every time</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-lg">
                    <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-emerald-600">
                        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                        <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                        <line x1="12" y1="22.08" x2="12" y2="12" />
                      </svg>
                    </div>
                    <div>
                      <p className="font-medium text-sm text-slate-900">List constraints</p>
                      <p className="text-xs text-slate-500">Tech stack, compliance, integrations, team size — the stuff that boxes you in</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-lg">
                    <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-warning-100 flex items-center justify-center">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-warning">
                        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                        <line x1="12" y1="9" x2="12" y2="13" />
                        <line x1="12" y1="17" x2="12.01" y2="17" />
                      </svg>
                    </div>
                    <div>
                      <p className="font-medium text-sm text-slate-900">Budget & timeline</p>
                      <p className="text-xs text-slate-500">Even rough ranges help us suggest the right tier</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-lg">
                    <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-purple-100 flex items-center justify-center">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-purple-600">
                        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                        <circle cx="9" cy="7" r="4" />
                        <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                      </svg>
                    </div>
                    <div>
                      <p className="font-medium text-sm text-slate-900">Who decides</p>
                      <p className="text-xs text-slate-500">Note the stakeholders — saves back-and-forth later</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="sticky top-24 mt-4 bg-gradient-brand text-white">
                <CardContent className="p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      </svg>
                    </div>
                    <div>
                      <p className="font-bold">Self-hosted by default</p>
                      <p className="text-sm text-white/70">Your requests stay on your machine</p>
                    </div>
                  </div>
                  <ul className="space-y-2 text-sm text-white/90">
                    <li className="flex items-center gap-2">
                      <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/></svg>
                      Runs locally on port 8000
                    </li>
                    <li className="flex items-center gap-2">
                      <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/></svg>
                      Bring your own LLM key
                    </li>
                    <li className="flex items-center gap-2">
                      <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/></svg>
                      File-backed persistence
                    </li>
                    <li className="flex items-center gap-2">
                      <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/></svg>
                      Open API at /api/docs
                    </li>
                  </ul>
                  <a
                    href="mailto:enterprise@briefready.dev?subject=Enterprise%20plans"
                    className="btn btn-secondary btn-full mt-4"
                  >
                    Ask about deployment
                  </a>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>

        <Modal
          isOpen={consultOpen}
          onClose={() => setConsultOpen(false)}
          title="Book a kickoff call"
          size="md"
        >
          <form onSubmit={handleBookConsultation} className="space-y-3">
            <Input
              value={consultForm.name}
              onChange={(e) => setConsultForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="Your name"
              aria-label="Your name"
              required
            />
            <Input
              type="email"
              value={consultForm.email}
              onChange={(e) => setConsultForm((prev) => ({ ...prev, email: e.target.value }))}
              placeholder="you@company.com"
              aria-label="Email"
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="date"
                value={consultForm.preferredDate}
                onChange={(e) =>
                  setConsultForm((prev) => ({ ...prev, preferredDate: e.target.value }))
                }
                aria-label="Preferred date"
                required
              />
              <Input
                type="time"
                value={consultForm.preferredTime}
                onChange={(e) =>
                  setConsultForm((prev) => ({ ...prev, preferredTime: e.target.value }))
                }
                aria-label="Preferred time"
                required
              />
            </div>
            <Input
              value={consultForm.timezone}
              onChange={(e) => setConsultForm((prev) => ({ ...prev, timezone: e.target.value }))}
              placeholder="Timezone"
              aria-label="Timezone"
            />
            <select
              className="select"
              value={consultForm.platform}
              onChange={(e) =>
                setConsultForm((prev) => ({
                  ...prev,
                  platform: e.target.value as "google-meet" | "zoom",
                }))
              }
              aria-label="Meeting platform"
            >
              <option value="google-meet">Google Meet</option>
              <option value="zoom">Zoom</option>
            </select>
            <TextArea
              value={consultForm.notes}
              onChange={(e) => setConsultForm((prev) => ({ ...prev, notes: e.target.value }))}
              placeholder="Anything you want to cover? (optional)"
              aria-label="Notes"
              rows={2}
            />
            {consultError && <p className="text-xs font-medium text-error">{consultError}</p>}
            <Button type="submit" className="w-full" disabled={booking}>
              {booking ? "Booking…" : "Confirm booking"}
            </Button>
          </form>
        </Modal>
      </main>
    </div>
  );
}