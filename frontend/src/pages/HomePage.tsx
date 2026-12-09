import * as React from "react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Image, FeatureIllustration, LogoCloudItem } from "@/components/ui/Image";
import { listProjects } from "@/lib/api";
import { ProjectSummary } from "@/types";

function formatProjectDate(value?: string) {
  if (!value) return "recently";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "recently";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const features = [
  {
    title: "Requirement Extraction",
    description: "Pulls features, constraints, deadlines, budgets, and deliverables out of messy emails, Slack threads, and meeting notes. You'd be surprised how much gets lost in translation.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
        <polyline points="10 9 9 9 8 9" />
      </svg>
    ),
    iconBg: "brand" as const,
  },
  {
    title: "Vague Term Detection",
    description: "Catches words like 'fast,' 'scalable,' 'user-friendly' — the stuff that sounds good in a pitch but means nothing to engineers. Gives you the questions to ask so you don't find out mid-sprint.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
    ),
    iconBg: "emerald" as const,
  },
  {
    title: "Editable Project Briefs",
    description: "Not a black box. You see every requirement with a confidence score, the exact phrase it came from, and a confirmed/unclear/missing tag. Edit anything before it goes to the client.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
      </svg>
    ),
    iconBg: "purple" as const,
  },
  {
    title: "Client Questionnaires",
    description: "Generates the clarifying questions you'd forget to ask. Multiple choice, text, yes/no, numbers — clients fill it out, you get structured answers. Auto-saves so nothing gets lost.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    ),
    iconBg: "pink" as const,
  },
  {
    title: "Service Tier Recommendations",
    description: "Spits out Starter/Professional/Enterprise tiers with actual feature lists, timelines, and price ranges based on what the brief says. Helps you have the budget conversation earlier.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <line x1="12" y1="1" x2="12" y2="23" />
        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
      </svg>
    ),
    iconBg: "warning" as const,
  },
  {
    title: "Export & Share",
    description: "DOCX for the client, PDF for the archive, Markdown for your wiki, CSV for Jira. Questionnaires get their own shareable link — no account needed for the client.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" y1="15" x2="12" y2="3" />
      </svg>
    ),
    iconBg: "error" as const,
  },
];

export function HomePage() {
  const [recentProjects, setRecentProjects] = useState<ProjectSummary[]>([]);

  useEffect(() => {
    let cancelled = false;
    listProjects(6)
      .then((projects) => {
        if (!cancelled) setRecentProjects(projects);
      })
      .catch((err) => {
        // History is a convenience; never block the marketing page on it.
        console.warn("Could not load recent projects:", err);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="page">
      {/* Hero Section */}
      <section className="hero bg-gradient-mesh">
        <div className="container">
          <div className="hero-content">
            <div className="hero-badge" aria-label="New release">
              <span className="hero-badge-icon" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
              </span>
              <span>AI-powered requirement analysis</span>
            </div>

            <h1 className="hero-title">
              Stop guessing what clients <br />
              <span className="hero-title-highlight">actually want</span>
            </h1>

            <p className="hero-description">
              Paste a messy client request. Get a structured brief with requirements, flagged ambiguities,
              clarification questions, and tiered pricing.
            </p>

            <div className="hero-actions">
              <Link to="/analyze">
                <Button variant="primary" size="lg" className="btn-xl">
                  Start an analysis
                </Button>
              </Link>
              <a href="#how-it-works">
                <Button variant="secondary" size="lg" className="btn-xl">
                  See how it works
                </Button>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Recent Projects */}
      {recentProjects.length > 0 && (
        <section className="section bg-slate-50">
          <div className="container">
            <header className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-3xl font-extrabold tracking-tight mb-2">
                  Recent Projects
                </h2>
                <p className="text-slate-600">
                  Pick up where you left off — every brief is saved on the server.
                </p>
              </div>
              <Link to="/analyze">
                <Button variant="outline">New analysis</Button>
              </Link>
            </header>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {recentProjects.map((project) => (
                <Link key={project.id} to={`/brief/${project.id}`} className="group">
                  <Card className="h-full p-5 transition-all group-hover:border-brand-300 group-hover:shadow-md">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold text-slate-900 group-hover:text-brand-700">
                          {project.projectName}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          Updated {formatProjectDate(project.updatedAt || project.createdAt)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {project.answeredCount && project.answeredCount > 0
                          ? "Final brief"
                          : `v${project.version}`}
                      </span>
                    </div>
                    <p className="mt-4 text-xs text-slate-500">
                      {project.requirementCount != null
                        ? `${project.requirementCount} requirements`
                        : "Open project"}
                      {project.questionCount != null
                        ? ` · ${project.questionCount} questions`
                        : ""}
                      {project.answeredCount != null && project.answeredCount > 0
                        ? ` · ${project.answeredCount} answered`
                        : ""}
                    </p>
                  </Card>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Features */}
      <section className="section bg-white">
        <div className="container">
          <header className="text-center max-w-2xl mx-auto mb-16">
            <h2 className="text-4xl font-extrabold tracking-tight mb-4">
              What it actually does
            </h2>
            <p className="text-lg text-slate-600">
              Built for product teams, agencies, and consultancies who are tired of scope creep.
            </p>
          </header>

          <div className="feature-grid">
            {features.map((feature, index) => (
              <Card key={index} className="feature-card">
                <CardContent>
                  <FeatureIllustration
                    icon={feature.icon}
                    iconBg={feature.iconBg}
                  />
                  <CardTitle className="feature-title">{feature.title}</CardTitle>
                  <p className="feature-description">{feature.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="section bg-slate-50">
        <div className="container">
          <header className="text-center max-w-2xl mx-auto mb-16">
            <h2 className="text-4xl font-extrabold tracking-tight mb-4">
              Three steps, <span className="text-brand">no magic</span>
            </h2>
            <p className="text-lg text-slate-600">
              Paste. Review. Share. That's it.
            </p>
          </header>

          <div className="grid gap-8 md:grid-cols-3">
            {[
              {
                step: "01",
                title: "Paste the request",
                description: "Email, Slack export, meeting transcript, napkin sketch — whatever you got. No formatting required.",
                icon: (
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <path d="M9 9h6v6H9z" />
                    <path d="M9 13h4" />
                  </svg>
                ),
              },
              {
                step: "02",
                title: "Review the brief",
                description: "Every requirement tagged with confidence, source phrase, and status. Edit anything. Flag what's missing.",
                icon: (
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M12 2a10 10 0 1 0 10 10" />
                    <path d="M12 6v6l4 2" />
                    <circle cx="17" cy="17" r="3" />
                  </svg>
                ),
              },
              {
                step: "03",
                title: "Send & export",
                description: "Questionnaire link to the client. DOCX/PDF/MD/CSV for your team. Done.",
                icon: (
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                    <polyline points="10 9 9 9 8 9" />
                  </svg>
                ),
              },
            ].map((step, index) => (
              <Card key={index} className="text-center p-8 feature-card">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-brand-50 text-brand-600 mb-6">
                  {step.icon}
                </div>
                <span className="badge badge-primary mb-4">{step.step}</span>
                <CardTitle className="text-xl">{step.title}</CardTitle>
                <p className="text-slate-600 mt-2">{step.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="section bg-slate-950">
        <div className="container">
          <div className="cta-section">
            <div className="cta-content">
              <h2 className="cta-title">
                Worth a shot?
              </h2>
              <p className="cta-description">
                Paste a client request and get a structured brief in one pass.
                No account required.
              </p>
              <div className="cta-actions">
                <Link to="/analyze">
                  <Button variant="primary" size="lg" className="btn-xl">
                    Start an analysis
                  </Button>
                </Link>
              </div>
              <p className="mt-6 text-sm text-slate-400">
                Runs locally · Your requests stay on this machine
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}