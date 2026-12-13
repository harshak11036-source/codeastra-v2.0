import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, HelpCircle } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'

const plans = [
  {
    name: 'Starter',
    price: 'Free',
    cadence: 'during launch',
    description: 'For freelancers who want to try the full workflow.',
    cta: 'Start Free',
    href: '/register',
    highlighted: true,
    badge: 'Available now',
    features: [
      'Unlimited briefs during launch',
      'AI requirement extraction',
      'Vague term detection',
      'Client questionnaires',
      'Voice notes and transcription',
      'PDF, DOCX, Markdown, and CSV exports',
      'Bring your own AI key or use the server key',
    ],
  },
  {
    name: 'Professional',
    price: '$19',
    cadence: 'per month, coming soon',
    description: 'For independent consultants who want more capacity and branding.',
    cta: 'Join the Waitlist',
    href: '/contact',
    highlighted: false,
    badge: 'Coming soon',
    features: [
      'Everything in Starter',
      'Higher voice upload limits',
      'Custom logo on exported briefs',
      'Priority AI processing',
      'Saved estimate templates',
    ],
  },
  {
    name: 'Agency',
    price: 'Custom',
    cadence: 'talk to us',
    description: 'For teams that need shared workspaces and onboarding.',
    cta: 'Contact Us',
    href: '/contact',
    highlighted: false,
    badge: 'Contact us',
    features: [
      'Everything in Professional',
      'Shared team workspace',
      'Centralized billing',
      'Guided onboarding',
      'Priority support',
    ],
  },
]

const faqs = [
  {
    question: 'Do I need my own AI API key?',
    answer:
      'No. The server can use its configured AI key. You can also add your own OpenAI, Anthropic, Gemini, Groq, Together, or NVIDIA key in Settings.',
  },
  {
    question: 'Is my data used for training?',
    answer:
      'No. Your projects and uploads are used only to produce your brief. AI provider keys are encrypted at rest.',
  },
  {
    question: 'Can I export the finished brief?',
    answer:
      'Yes. Briefs and checklists can be exported as PDF, DOCX, Markdown, or CSV.',
  },
  {
    question: 'What happens when I delete my account?',
    answer:
      'Your profile, projects, extracted items, and stored voice uploads are deleted. This action cannot be undone.',
  },
]

export const Pricing: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />

      <main className="flex-1">
        <section className="py-20 lg:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
            <Badge variant="estimate" className="mb-6 inline-flex" dot>
              Simple launch pricing
            </Badge>
            <h1 className="text-display-lg font-bold text-text-primary mb-6 text-balance">
              Start free. Upgrade when your{' '}
              <span className="gradient-text-gold">client work grows</span>
            </h1>
            <p className="text-body-lg text-text-secondary max-w-2xl mx-auto">
              Every plan includes the complete brief workflow. Paid plans are being
              prepared and are not billed yet.
            </p>
          </div>
        </section>

        <section className="pb-20 lg:pb-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid lg:grid-cols-3 gap-6 items-stretch">
              {plans.map((plan) => (
                <Card
                  key={plan.name}
                  variant={plan.highlighted ? 'elevated' : 'default'}
                  className={
                    plan.highlighted
                      ? 'relative p-8 border-2 border-accent-gold flex flex-col'
                      : 'relative p-8 flex flex-col'
                  }
                >
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-heading-lg font-semibold text-text-primary">
                      {plan.name}
                    </h2>
                    <Badge
                      variant={plan.highlighted ? 'confirmed' : 'default'}
                      className={plan.highlighted ? '' : 'bg-bg-tertiary text-text-muted'}
                    >
                      {plan.badge}
                    </Badge>
                  </div>
                  <div className="mb-4">
                    <span className="text-display-md font-bold text-text-primary">
                      {plan.price}
                    </span>
                    <span className="text-body-sm text-text-muted ml-2">
                      {plan.cadence}
                    </span>
                  </div>
                  <p className="text-body text-text-secondary mb-6">{plan.description}</p>
                  <ul className="space-y-3 mb-8 flex-1">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-3">
                        <Check className="w-5 h-5 text-success flex-shrink-0 mt-0.5" />
                        <span className="text-body-sm text-text-secondary">{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <Link to={plan.href} className="block">
                    <Button
                      variant={plan.highlighted ? 'primary' : 'outline'}
                      className="w-full justify-center"
                      rightIcon={<ArrowRight className="w-4 h-4" />}
                    >
                      {plan.cta}
                    </Button>
                  </Link>
                </Card>
              ))}
            </div>

            <p className="text-body-sm text-text-muted text-center mt-8">
              Prices are indicative launch pricing. No payment is collected today.
            </p>
          </div>
        </section>

        <section className="py-20 lg:py-24 bg-bg-secondary">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-12">
              <h2 className="text-display-md font-bold text-text-primary mb-4">
                Pricing questions
              </h2>
              <p className="text-body-lg text-text-secondary">
                The practical answers before you create an account.
              </p>
            </div>
            <div className="space-y-4">
              {faqs.map((faq) => (
                <Card key={faq.question} className="p-6">
                  <div className="flex items-start gap-3">
                    <HelpCircle className="w-5 h-5 text-accent-gold flex-shrink-0 mt-0.5" />
                    <div>
                      <h3 className="font-semibold text-text-primary mb-2">{faq.question}</h3>
                      <p className="text-body text-text-secondary">{faq.answer}</p>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
