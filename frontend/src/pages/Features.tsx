import React from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  Code,
  FileText,
  Mic,
  Shield,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'

const features = [
  {
    icon: Zap,
    title: 'AI-Powered Extraction',
    description:
      'Paste any client request and get structured requirements with Confirmed, Unclear, and Missing classifications.',
  },
  {
    icon: FileText,
    title: 'Side-by-Side Review',
    description:
      'View the original request next to the analysis, with an exact source quote for every confirmed item.',
  },
  {
    icon: Shield,
    title: 'Vague Term Detection',
    description:
      'Flag words like "modern", "ASAP", and "simple" with context-specific explanations and follow-up questions.',
  },
  {
    icon: Users,
    title: 'Client Questionnaires',
    description:
      'Generate shareable clarification forms in plain language. Client answers sync back to the brief.',
  },
  {
    icon: Code,
    title: 'Transparent Estimator',
    description:
      'Editable cost breakdowns with the formula and assumptions shown. No black-box pricing.',
  },
  {
    icon: Mic,
    title: 'Voice-to-Brief',
    description:
      'Record or upload a voice note, transcribe it, correct any mistakes, then extract the same structured brief.',
  },
  {
    icon: Sparkles,
    title: 'Multi-Provider AI',
    description:
      'Use the server key or bring your own OpenAI, Anthropic, Gemini, Groq, Together, or NVIDIA key.',
  },
  {
    icon: FileText,
    title: 'Professional Exports',
    description:
      'Download the finished brief and checklist as PDF, DOCX, Markdown, or CSV.',
  },
  {
    icon: Shield,
    title: 'Private by Default',
    description:
      'Projects are scoped to your account, AI keys are encrypted at rest, and uploads use expiring links.',
  },
]

const workflow = [
  {
    step: '01',
    title: 'Capture the request',
    description: 'Paste an email or chat log, or record a voice note.',
  },
  {
    step: '02',
    title: 'Analyze requirements',
    description: 'Extract deliverables, constraints, dates, and missing details.',
  },
  {
    step: '03',
    title: 'Clarify with the client',
    description: 'Send a questionnaire and fold the answers back into the brief.',
  },
  {
    step: '04',
    title: 'Estimate and export',
    description: 'Build a transparent estimate and deliver a polished document.',
  },
]

export const Features: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />

      <main className="flex-1">
        <section className="py-20 lg:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
            <Badge variant="estimate" className="mb-6 inline-flex" dot>
              Everything in one workspace
            </Badge>
            <h1 className="text-display-lg font-bold text-text-primary mb-6 text-balance">
              From vague request to{' '}
              <span className="gradient-text-gold">signed-off brief</span>
            </h1>
            <p className="text-body-lg text-text-secondary max-w-2xl mx-auto mb-10">
              BriefReady combines requirement extraction, ambiguity detection, client
              questionnaires, voice notes, and transparent estimates in one workflow.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link to="/register">
                <Button size="lg" rightIcon={<ArrowRight className="w-5 h-5" />}>
                  Start Free
                </Button>
              </Link>
              <Link to="/pricing">
                <Button size="lg" variant="outline">
                  View Pricing
                </Button>
              </Link>
            </div>
          </div>
        </section>

        <section className="py-20 lg:py-24 bg-bg-secondary">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <h2 className="text-display-md font-bold text-text-primary mb-4">
                Built for real client work
              </h2>
              <p className="text-body-lg text-text-secondary">
                Every feature is designed to remove guesswork and scope creep.
              </p>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {features.map((feature) => (
                <Card key={feature.title} variant="interactive" className="group">
                  <div className="w-12 h-12 rounded-xl bg-accent-gold/10 flex items-center justify-center mb-4 group-hover:bg-accent-gold/20 transition-colors">
                    <feature.icon className="w-6 h-6 text-accent-gold" />
                  </div>
                  <h3 className="text-heading-md font-semibold text-text-primary mb-2">
                    {feature.title}
                  </h3>
                  <p className="text-body text-text-secondary">{feature.description}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        <section className="py-20 lg:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <h2 className="text-display-md font-bold text-text-primary mb-4">
                One workflow, four steps
              </h2>
              <p className="text-body-lg text-text-secondary">
                Keep the original request, the analysis, and the client answers together.
              </p>
            </div>

            <div className="grid md:grid-cols-4 gap-6">
              {workflow.map((item) => (
                <Card key={item.step}>
                  <div className="text-accent-gold text-4xl font-bold font-heading mb-4">
                    {item.step}
                  </div>
                  <h3 className="text-heading-md font-semibold text-text-primary mb-2">
                    {item.title}
                  </h3>
                  <p className="text-body text-text-secondary">{item.description}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        <section className="py-20 lg:py-24 bg-bg-secondary">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <Card variant="elevated" className="p-8 lg:p-12">
              <h2 className="text-display-sm font-bold text-text-primary mb-6">
                What every brief includes
              </h2>
              <div className="grid sm:grid-cols-2 gap-4">
                {[
                  'Confirmed requirements with source quotes',
                  'Unclear and missing items separated',
                  'Vague terms flagged with context',
                  'Prioritized client questions',
                  'Editable checklist and estimate',
                  'PDF, DOCX, Markdown, and CSV export',
                ].map((item) => (
                  <div key={item} className="flex items-start gap-3">
                    <Check className="w-5 h-5 text-success flex-shrink-0 mt-0.5" />
                    <span className="text-body text-text-secondary">{item}</span>
                  </div>
                ))}
              </div>
              <div className="mt-8 pt-6 border-t border-border-light">
                <Link to="/register">
                  <Button size="lg" rightIcon={<ArrowRight className="w-5 h-5" />}>
                    Create Your First Brief
                  </Button>
                </Link>
              </div>
            </Card>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
