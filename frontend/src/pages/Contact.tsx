import React, { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Mail, MapPin, Phone, Send, MessageSquare, Github, Twitter, Linkedin, CheckCircle, Loader2 } from 'lucide-react'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Textarea } from '../components/ui/Textarea'
import { Select } from '../components/ui/Select'
import { Badge } from '../components/ui/Badge'
import { Card } from '../components/ui/Card'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { toast } from 'react-hot-toast'
import { SOCIAL_LINKS, FOUNDERS, APP_NAME } from '../lib/constants'
import { cn } from '../lib/utils'

export const Contact: React.FC = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  })
  const [submitted, setSubmitted] = useState(false)

  const submitMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const response = await api.post('/contact', data)
      return response.data
    },
    onSuccess: () => {
      setSubmitted(true)
      setFormData({ name: '', email: '', subject: '', message: '' })
      toast.success('Message sent! We\'ll get back to you soon.')
    },
    onError: () => {
      toast.error('Failed to send message. Please try again.')
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    submitMutation.mutate(formData)
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex flex-col bg-bg-primary">
        <Header />
        <main className="flex-1 flex items-center justify-center py-20 px-4">
          <Card className="max-w-md text-center p-12">
            <div className="w-16 h-16 rounded-full bg-success/10 flex items-center justify-center text-success mx-auto mb-6">
              <CheckCircle className="w-8 h-8" />
            </div>
            <h1 className="text-heading-lg font-bold text-text-primary mb-3">Message Sent!</h1>
            <p className="text-body text-text-secondary mb-6">
              Thanks for reaching out. We'll get back to you within 24 hours.
            </p>
            <Button onClick={() => setSubmitted(false)} variant="outline">
              Send Another Message
            </Button>
          </Card>
        </main>
        <Footer />
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col bg-bg-primary">
      <Header />
      
      <main className="flex-1 py-12 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12">
            {/* Contact Info */}
            <div>
              <Badge variant="estimate" className="mb-4 inline-flex" dot>
                Get in Touch
              </Badge>
              <h1 className="text-display-md font-bold text-text-primary mb-6">
                We'd love to hear from you
              </h1>
              <p className="text-body-lg text-text-secondary mb-10">
                Whether you have a question about BriefReady, want to report a bug, or just want to say hi — we're all ears.
              </p>

              <div className="space-y-6">
                <div className="flex items-start gap-4 p-4 rounded-xl bg-bg-tertiary/50 border border-border-light">
                  <div className="w-10 h-10 rounded-lg bg-accent-gold/10 flex items-center justify-center text-accent-gold flex-shrink-0">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-text-primary">Email</h3>
                    <a href={SOCIAL_LINKS.email} className="text-text-secondary hover:text-accent-gold transition-colors">
                      hello@briefready.in
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-4 p-4 rounded-xl bg-bg-tertiary/50 border border-border-light">
                  <div className="w-10 h-10 rounded-lg bg-accent-gold/10 flex items-center justify-center text-accent-gold flex-shrink-0">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-text-primary">Location</h3>
                    <p className="text-text-secondary">Bangalore, India (Remote-first)</p>
                  </div>
                </div>

                <div className="flex items-start gap-4 p-4 rounded-xl bg-bg-tertiary/50 border border-border-light">
                  <div className="w-10 h-10 rounded-lg bg-accent-gold/10 flex items-center justify-center text-accent-gold flex-shrink-0">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-text-primary">Availability</h3>
                    <p className="text-text-secondary">Mon-Fri, 9AM-6PM IST</p>
                  </div>
                </div>
              </div>

              {/* Social Links */}
              <div className="mt-10 pt-8 border-t border-border-light">
                <h3 className="font-semibold text-text-primary mb-4">Follow Us</h3>
                <div className="flex gap-4">
                  <a
                    href={SOCIAL_LINKS.twitter}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-10 h-10 rounded-lg bg-bg-tertiary border border-border-light flex items-center justify-center text-text-secondary hover:bg-accent-gold/10 hover:border-accent-gold hover:text-accent-gold transition-all"
                    aria-label="Twitter"
                  >
                    <Twitter className="w-5 h-5" />
                  </a>
                  <a
                    href={SOCIAL_LINKS.github}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-10 h-10 rounded-lg bg-bg-tertiary border border-border-light flex items-center justify-center text-text-secondary hover:bg-accent-gold/10 hover:border-accent-gold hover:text-accent-gold transition-all"
                    aria-label="GitHub"
                  >
                    <Github className="w-5 h-5" />
                  </a>
                  <a
                    href={SOCIAL_LINKS.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-10 h-10 rounded-lg bg-bg-tertiary border border-border-light flex items-center justify-center text-text-secondary hover:bg-accent-gold/10 hover:border-accent-gold hover:text-accent-gold transition-all"
                    aria-label="LinkedIn"
                  >
                    <Linkedin className="w-5 h-5" />
                  </a>
                </div>
              </div>
            </div>

            {/* Contact Form */}
            <Card className="p-8 h-full">
              <h2 className="text-heading-lg font-bold text-text-primary mb-6">Send us a message</h2>
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid sm:grid-cols-2 gap-4">
                  <Input
                    label="Name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Your name"
                    required
                  />
                  <Input
                    label="Email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="you@example.com"
                    required
                  />
                </div>
                <Select
                  label="Subject"
                  value={formData.subject}
                  onChange={(value) => setFormData({ ...formData, subject: value })}
                  options={[
                    { value: 'general', label: 'General Inquiry' },
                    { value: 'support', label: 'Technical Support' },
                    { value: 'bug', label: 'Bug Report' },
                    { value: 'feature', label: 'Feature Request' },
                    { value: 'partnership', label: 'Partnership' },
                    { value: 'press', label: 'Press/Media' },
                    { value: 'other', label: 'Other' },
                  ]}
                  placeholder="Select a topic"
                  required
                />
                <Textarea
                  label="Message"
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  placeholder="Tell us what's on your mind..."
                  rows={5}
                  required
                />
                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  disabled={submitMutation.isPending}
                >
                  {submitMutation.isPending ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin mr-2" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="w-5 h-5 mr-2" />
                      Send Message
                    </>
                  )}
                </Button>
              </form>
            </Card>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}
