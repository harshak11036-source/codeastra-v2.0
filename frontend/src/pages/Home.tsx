import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, Zap, Shield, Users, Code, FileText, Star } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { SAMPLE_TESTIMONIALS, FOUNDERS } from '../lib/constants'
import { cn } from '../lib/utils'

const features = [
  {
    icon: Zap,
    title: 'AI-Powered Extraction',
    description: 'Paste any client request and get structured requirements with Confirmed/Unclear/Missing classifications.',
  },
  {
    icon: FileText,
    title: 'Side-by-Side Review',
    description: 'View original request alongside analysis with exact source quotes for every confirmed item.',
  },
  {
    icon: Shield,
    title: 'Vague Term Detection',
    description: 'Automatically flag terms like "modern", "ASAP", "simple" with context-specific explanations and follow-up questions.',
  },
  {
    icon: Users,
    title: 'Client Questionnaires',
    description: 'Generate shareable clarification forms with plain-language tech explanations. Answers sync back to your brief.',
  },
  {
    icon: Code,
    title: 'Dynamic Estimator',
    description: 'Transparent cost breakdown with editable inputs — no black box pricing. Formula and assumptions shown.',
  },
  {
    icon: Star,
    title: 'Multi-Provider AI',
    description: 'Bring your own API keys (OpenAI, Anthropic, Gemini, Groq). Encrypted at rest, never logged.',
  },
]

const improvements = [
  'Voice-to-Project Brief: Record → Transcribe → Correct → Extract with quote verification',
  'Dynamic Estimator: Transparent formula, editable inputs, real-time cost breakdown',
  'Multi-Provider AI Keys: User brings own keys, encrypted, tested providers only',
]

export const Home: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      
      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative py-20 lg:py-32 overflow-hidden">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto">
              <Badge variant="estimate" className="mb-6 inline-flex" dot>
                Now in Final Release
              </Badge>
              <h1 className="text-display-xl lg:text-display-lg font-bold text-text-primary mb-6 text-balance">
                Turn vague requests into{' '}
                <span className="gradient-text-gold">clear, actionable briefs</span>
              </h1>
              <p className="text-body-lg text-text-secondary mb-10 max-w-2xl mx-auto">
                BriefReady helps freelancers and agencies transform messy client messages like{' '}
                <code className="bg-bg-tertiary px-2 py-1 rounded">"Build a modern website quickly"</code>{' '}
                into structured briefs with confirmed requirements, flagged ambiguities, and client-ready questionnaires.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link to="/register">
                  <Button size="lg" rightIcon={<ArrowRight className="w-5 h-5" />}>
                    Get Started Free
                  </Button>
                </Link>
                <Link to="/about">
                  <Button size="lg" variant="outline">
                    Learn More
                  </Button>
                </Link>
              </div>
            </div>

            {/* Trust indicators */}
            <div className="mt-16 flex flex-wrap items-center justify-center gap-8 text-text-muted text-body-sm">
              <span className="flex items-center gap-2">
                <Check className="w-4 h-4 text-success" />
                500+ freelancers & agencies
              </span>
              <span className="flex items-center gap-2">
                <Check className="w-4 h-4 text-success" />
                Zero-setup, browser-based
              </span>
              <span className="flex items-center gap-2">
                <Check className="w-4 h-4 text-success" />
                Export to PDF, DOCX, CSV
              </span>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="py-20 lg:py-28 bg-bg-secondary">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <h2 className="text-display-md font-bold text-text-primary mb-4">How It Works</h2>
              <p className="text-body-lg text-text-secondary">
                From raw request to verified brief in 4 steps
              </p>
            </div>

            <div className="grid md:grid-cols-4 gap-6">
              {[
                { step: '01', title: 'Paste Request', description: 'Drop in an email, chat log, or meeting notes. We preserve the original text.' },
                { step: '02', title: 'AI Analysis', description: 'Extract deliverables, features, constraints, dates. Classify as Confirmed/Unclear/Missing with source quotes.' },
                { step: '03', title: 'Clarify', description: 'Generate prioritized questions. Client answers update the brief automatically. Tech terms explained inline.' },
                { step: '04', title: 'Export & Deliver', description: 'Professional DOCX/PDF/Markdown output. Dynamic estimator with transparent cost breakdown.' },
              ].map((item, index) => (
                <Card key={index} className="relative">
                  <div className="text-accent-gold text-4xl font-bold font-heading mb-4">{item.step}</div>
                  <h3 className="text-heading-md font-semibold text-text-primary mb-2">{item.title}</h3>
                  <p className="text-body text-text-secondary">{item.description}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Features */}
        <section className="py-20 lg:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <h2 className="text-display-md font-bold text-text-primary mb-4">Key Features</h2>
              <p className="text-body-lg text-text-secondary">
                Everything you need to go from vague request to verified brief
              </p>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {features.map((feature, index) => (
                <Card key={index} variant="interactive" className="group">
                  <div className="w-12 h-12 rounded-xl bg-accent-gold/10 flex items-center justify-center mb-4 group-hover:bg-accent-gold/20 transition-colors">
                    <feature.icon className="w-6 h-6 text-accent-gold" />
                  </div>
                  <h3 className="text-heading-md font-semibold text-text-primary mb-2">{feature.title}</h3>
                  <p className="text-body text-text-secondary">{feature.description}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Three Improvements */}
        <section className="py-20 lg:py-28 bg-bg-secondary">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <Badge variant="estimate" className="mb-4 inline-flex" dot>
                Three Declared Improvements
              </Badge>
              <h2 className="text-display-md font-bold text-text-primary mb-4">What Sets Us Apart</h2>
              <p className="text-body-lg text-text-secondary">
                Three genuine differentiators that define our approach
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {improvements.map((improvement, index) => (
                <Card key={index} variant="elevated" className="p-6">
                  <div className="w-10 h-10 rounded-lg bg-accent-gold/10 flex items-center justify-center mb-4">
                    <span className="text-accent-gold text-xl font-bold">{index + 1}</span>
                  </div>
                  <p className="text-body text-text-primary font-medium">{improvement}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Demo Test Case */}
        <section className="py-20 lg:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <h2 className="text-display-md font-bold text-text-primary mb-4">Try the Test Case</h2>
              <p className="text-body-lg text-text-secondary">
                Paste this exact request and see how BriefReady handles ambiguity
              </p>
            </div>

            <Card variant="elevated" className="max-w-3xl mx-auto p-8">
              <div className="bg-bg-tertiary rounded-lg p-6 mb-6 font-mono text-body text-text-secondary border-l-4 border-accent-gold">
                "Build a modern website quickly. Make it user-friendly and secure. We need it ASAP. Budget is around $5,000."
              </div>
              <div className="grid md:grid-cols-3 gap-4 text-center">
                <div className="p-4 rounded-lg bg-error/10 border border-error/20">
                  <Badge variant="missing" className="mb-2" dot>Missing</Badge>
                  <p className="text-body-sm text-text-secondary">No page count specified</p>
                </div>
                <div className="p-4 rounded-lg bg-warning/10 border border-warning/20">
                  <Badge variant="unclear" className="mb-2" dot>Unclear</Badge>
                  <p className="text-body-sm text-text-secondary">"modern" flagged as vague</p>
                </div>
                <div className="p-4 rounded-lg bg-warning/10 border border-warning/20">
                  <Badge variant="unclear" className="mb-2" dot>Unclear</Badge>
                  <p className="text-body-sm text-text-secondary">"quickly" & "ASAP" flagged</p>
                </div>
              </div>
              <div className="mt-6 text-center">
                <Link to="/new-brief">
                  <Button size="lg" rightIcon={<ArrowRight className="w-5 h-5" />}>
                    Try It Now
                  </Button>
                </Link>
              </div>
            </Card>
          </div>
        </section>

        {/* Sample Testimonials */}
        <section className="py-20 lg:py-28 bg-bg-secondary">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <Badge variant="default" className="mb-4 inline-flex bg-warning/10 text-warning border-warning/20">
                Sample, not real users
              </Badge>
              <h2 className="text-display-md font-bold text-text-primary mb-4">What Early Users Say</h2>
              <p className="text-body-lg text-text-secondary">
                Placeholder testimonials — real feedback will appear here with consent
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {SAMPLE_TESTIMONIALS.map((testimonial, index) => (
                <Card key={index} variant="elevated" className="relative">
                  <div className="absolute top-4 right-4">
                    <Badge variant="default" className="bg-warning/10 text-warning border-warning/20 text-[10px]">
                      Sample
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 rounded-full bg-accent-gold/10 flex items-center justify-center text-accent-gold font-semibold text-heading-sm">
                      {testimonial.name.split(' ').map(n => n[0]).join('')}
                    </div>
                    <div>
                      <p className="font-medium text-text-primary">{testimonial.name}</p>
                      <p className="text-body-sm text-text-muted">{testimonial.role} • {testimonial.company}</p>
                    </div>
                  </div>
                  <p className="text-body text-text-secondary">"{testimonial.content}"</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="py-20 lg:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
            <div className="max-w-2xl mx-auto">
              <h2 className="text-display-md font-bold text-text-primary mb-4">Ready to stop guessing?</h2>
              <p className="text-body-lg text-text-secondary mb-8">
                Join 500+ freelancers and agencies turning vague requests into verified briefs.
              </p>
              <Link to="/register">
                <Button size="lg" rightIcon={<ArrowRight className="w-5 h-5" />}>
                  Start Free — No Credit Card Required
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}