import React from 'react'
import { Link } from 'react-router-dom'
import { Heart, Users, Code, Shield, Zap, Lightbulb, Target, Award, Rocket, Globe, Coffee, BookOpen } from 'lucide-react'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { FOUNDERS, APP_NAME, APP_TAGLINE } from '../lib/constants'
import { cn } from '../lib/utils'

const values = [
  {
    icon: Heart,
    title: 'Human-first',
    description: 'We prioritize human clarity over AI assumptions. Every ambiguous term is flagged, never guessed.',
  },
  {
    icon: Users,
    title: 'Client education',
    description: 'Technical terms explained inline. Clients learn while answering, not interrogated.',
  },
  {
    icon: Code,
    title: 'Transparency',
    description: 'Source quotes for every claim. Transparent formulas for estimates. No black boxes.',
  },
  {
    icon: Shield,
    title: 'Privacy by design',
    description: 'Your data stays yours. No training on your briefs. Encrypted keys. GDPR ready.',
  },
]

const team = [
  {
    name: FOUNDERS.md,
    role: 'Managing Director',
    bio: 'Product vision, requirements engineering, and stakeholder management.',
    skills: ['Product Strategy', 'Requirements Engineering', 'Client Relations'],
  },
  {
    name: FOUNDERS.ceo,
    role: 'Chief Executive Officer',
    bio: 'Technical architecture, backend systems, AI integration, and team leadership.',
    skills: ['System Architecture', 'FastAPI', 'AI/ML Integration', 'DevOps'],
  },
]

const milestones = [
  { year: '2026 Q1', title: 'Problem Discovery', description: 'Interviewed 50+ freelancers and agencies. Validated the "vague brief" problem.' },
  { year: '2026 Q2', title: 'Core Design', description: 'Comprehensive plan with research, architecture, and three declared improvements.' },
  { year: '2026 Q3', title: 'Core Build', description: 'Built core workflow: paste → extract → classify → questionnaire → export.' },
  { year: '2026 Q4', title: 'Full Release', description: 'Delivered voice input, dynamic estimator, multi-provider AI keys, and full Phase 3 features.' },
]

export const About: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col bg-bg-primary">
      <Header />
      
      <main className="flex-1">
        {/* Hero */}
        <section className="py-20 lg:py-32 bg-bg-secondary">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center">
            <Badge variant="estimate" className="mb-6 inline-flex" dot>
              The Brief-First Workflow Engine
            </Badge>
            <h1 className="text-display-xl lg:text-display-lg font-bold text-text-primary mb-6 text-balance">
              About <span className="gradient-text-gold">{APP_NAME}</span>
            </h1>
            <p className="text-body-lg text-text-secondary mb-10 max-w-2xl mx-auto">
              {APP_TAGLINE} Built by freelancers, for freelancers — to end the cycle of vague requirements and scope creep.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <Link to="/register">
                <Button size="lg" rightIcon={<ArrowRight className="w-5 h-5" />}>
                  Try BriefReady Free
                </Button>
              </Link>
              <Link to="/contact">
                <Button size="lg" variant="outline">
                  Contact Us
                </Button>
              </Link>
            </div>
          </div>
        </section>

        {/* The Problem */}
        <section className="py-20 lg:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
              <div>
                <Badge variant="unclear" className="mb-4 inline-flex" dot>
                  The Problem We're Solving
                </Badge>
                <h2 className="text-display-md font-bold text-text-primary mb-6">
                  Clients don't speak in requirements. They speak in outcomes.
                </h2>
                <p className="text-body-lg text-text-secondary mb-6">
                  Every freelancer knows this conversation: <code className="bg-bg-tertiary px-2 py-1 rounded">"Build a modern website quickly. Make it user-friendly and secure. We need it ASAP. Budget $5k."</code>
                </p>
                <p className="text-body text-text-secondary mb-6">
                  That's not a brief. That's a wish list. No page count, no features, no definition of "modern" or "user-friendly," no real deadline, no clue what "secure" entails.
                </p>
                <div className="space-y-3">
                  {[
                    '66% of software projects fail or are challenged (Standish CHAOS)',
                    '#1 cause: incomplete requirements',
                    'Developers spend 30%+ time clarifying scope (Atlassian)',
                    'Scope creep, timeline overruns, relationship damage follow',
                  ].map((item, index) => (
                    <div key={index} className="flex items-center gap-3 p-3 bg-bg-tertiary rounded-lg">
                      <span className="w-2 h-2 rounded-full bg-accent-gold flex-shrink-0" />
                      <span className="text-body text-text-secondary">{item}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="relative">
                <div className="bg-bg-tertiary rounded-2xl p-8 border border-border-light">
                  <pre className="whitespace-pre-wrap font-mono text-body-sm text-text-primary leading-relaxed">
{`"Build a modern website quickly.
Make it user-friendly and secure.
We need it ASAP.
Budget is around $5,000."`}</pre>
                </div>
                <div className="absolute -bottom-6 -right-6 lg:-bottom-10 lg:-right-10 w-64 h-64 bg-accent-gold/5 rounded-full blur-3xl" />
              </div>
            </div>
          </div>
        </section>

        {/* Our Values */}
        <section className="py-20 lg:py-28 bg-bg-secondary">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <h2 className="text-display-md font-bold text-text-primary mb-4">Our Values</h2>
              <p className="text-body-lg text-text-secondary">
                Three principles that guide every feature we build
              </p>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
              {values.map((value, index) => (
                <Card key={index} variant="elevated" className="p-6 h-full">
                  <div className="w-12 h-12 rounded-xl bg-accent-gold/10 flex items-center justify-center text-accent-gold mb-4">
                    <value.icon className="w-6 h-6" />
                  </div>
                  <h3 className="text-heading-md font-semibold text-text-primary mb-2">{value.title}</h3>
                  <p className="text-body text-text-secondary">{value.description}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Founders */}
        <section className="py-20 lg:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <h2 className="text-display-md font-bold text-text-primary mb-4">Founders</h2>
              <p className="text-body-lg text-text-secondary">
                Built by experienced builders who've lived the problem
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-8">
              {team.map((founder, index) => (
                <Card key={index} variant="elevated" className="p-8">
                  <div className="flex items-start gap-6">
                    <div className="w-20 h-20 rounded-xl bg-accent-gold/10 flex items-center justify-center text-accent-gold font-bold text-2xl flex-shrink-0">
                      {founder.name.split(' ').map(n => n[0]).join('')}
                    </div>
                    <div>
                      <h3 className="text-heading-lg font-bold text-text-primary mb-1">{founder.name}</h3>
                      <p className="text-accent-gold font-medium mb-4">{founder.role}</p>
                      <p className="text-body text-text-secondary mb-4">{founder.bio}</p>
                      <div className="flex flex-wrap gap-2">
                        {founder.skills.map((skill, i) => (
                          <Badge key={i} variant="default" className="text-caption">
                            {skill}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Journey */}
        <section className="py-20 lg:py-28 bg-bg-secondary">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <h2 className="text-display-md font-bold text-text-primary mb-4">Our Journey</h2>
              <p className="text-body-lg text-text-secondary">
                From problem discovery to full release
              </p>
            </div>

            <div className="relative max-w-3xl mx-auto">
              <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-border-light -translate-x-1/2" />
              {milestones.map((milestone, index) => (
                <div key={index} className="relative flex mb-12">
                  <div className="w-1/2 pr-8 lg:pr-12 text-right">
                    <div className="flex justify-end items-start gap-4">
                      <div className="relative flex-1">
                        <Card variant="elevated" className="p-6">
                          <div className="flex items-center gap-2 mb-2">
                            <Badge variant="estimate" className="text-caption">{milestone.year}</Badge>
                          </div>
                          <h3 className="text-heading-md font-semibold text-text-primary mb-1">{milestone.title}</h3>
                          <p className="text-body text-text-secondary">{milestone.description}</p>
                        </Card>
                      </div>
                      <div className="absolute left-full top-4 w-4 h-4 rounded-full bg-accent-gold border-4 border-bg-primary" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Tech Stack */}
        <section className="py-20 lg:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <h2 className="text-display-md font-bold text-text-primary mb-4">Tech Stack</h2>
              <p className="text-body-lg text-text-secondary">
                Modern, reliable tools we trust
              </p>
            </div>

            <div className="grid md:grid-cols-3 lg:grid-cols-5 gap-6">
              {[
                { name: 'React 18', category: 'Frontend', icon: Code },
                { name: 'TypeScript', category: 'Language', icon: Code },
                { name: 'Tailwind CSS', category: 'Styling', icon: Zap },
                { name: 'FastAPI', category: 'Backend', icon: Rocket },
                { name: 'Python 3.11', category: 'Language', icon: Rocket },
                { name: 'Pydantic v2', category: 'Validation', icon: Shield },
                { name: 'PostgreSQL 16', category: 'Database', icon: Globe },
                { name: 'Local JWT Auth', category: 'Security', icon: Shield },
                { name: 'Gemini/OpenAI/NVIDIA', category: 'AI', icon: Zap },
                { name: 'Docker/Nginx', category: 'Deployment', icon: Rocket },
              ].map((tech, index) => (
                <Card key={index} variant="interactive" className="p-6 text-center">
                  <div className="w-12 h-12 rounded-xl bg-accent-gold/10 flex items-center justify-center text-accent-gold mx-auto mb-3">
                    <tech.icon className="w-6 h-6" />
                  </div>
                  <h3 className="text-heading-sm font-semibold text-text-primary mb-1">{tech.name}</h3>
                  <p className="text-caption text-text-muted">{tech.category}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="py-20 lg:py-28 bg-bg-secondary">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 text-center">
            <h2 className="text-display-md font-bold text-text-primary mb-4">Ready to stop guessing?</h2>
            <p className="text-body-lg text-text-secondary mb-8">
              Join freelancers and agencies turning vague requests into verified briefs.
            </p>
            <Link to="/register">
              <Button size="lg" rightIcon={<ArrowRight className="w-5 h-5" />}>
                Start Free — No Credit Card Required
              </Button>
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}

// Need to import ArrowRight
import { ArrowRight } from 'lucide-react'