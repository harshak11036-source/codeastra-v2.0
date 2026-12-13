import React, { useState } from 'react'
import { Globe, Search, ExternalLink, Loader2 } from 'lucide-react'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { toast } from 'react-hot-toast'

interface DomainSuggestion {
  domain: string
  registrar_links: Record<string, string>
}

interface DomainCheckResult {
  domain: string
  tld: string
  available: boolean | null
  price_inr: number | null
  registrar_links: Record<string, string>
}

const registrarLabel = (key: string) =>
  key.charAt(0).toUpperCase() + key.slice(1)

const RegistrarLinks: React.FC<{ links: Record<string, string> }> = ({ links }) => (
  <div className="flex flex-wrap gap-2">
    {Object.entries(links).map(([registrar, url]) => (
      <a
        key={registrar}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 rounded-md border border-border-light px-2.5 py-1 text-caption text-text-secondary hover:border-accent-gold hover:text-accent-gold transition-colors"
      >
        {registrarLabel(registrar)}
        <ExternalLink className="w-3 h-3" />
      </a>
    ))}
  </div>
)

export const DomainExplorer: React.FC = () => {
  const [keyword, setKeyword] = useState('')
  const [exactDomain, setExactDomain] = useState('')
  const [suggestions, setSuggestions] = useState<DomainSuggestion[]>([])
  const [checkResults, setCheckResults] = useState<DomainCheckResult[]>([])
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)
  const [loadingCheck, setLoadingCheck] = useState(false)

  const findSuggestions = async (e: React.FormEvent) => {
    e.preventDefault()
    const value = keyword.trim().toLowerCase()
    if (!value) return
    setLoadingSuggestions(true)
    try {
      const response = await api.get(`/domains/suggestions/${encodeURIComponent(value)}`)
      setSuggestions(response.data.suggestions ?? [])
      if ((response.data.suggestions ?? []).length === 0) {
        toast.error('No suggestions returned')
      }
    } catch {
      toast.error('Could not fetch domain suggestions')
    } finally {
      setLoadingSuggestions(false)
    }
  }

  const checkExact = async (e: React.FormEvent) => {
    e.preventDefault()
    const value = exactDomain.trim().toLowerCase()
    if (!value) return
    setLoadingCheck(true)
    try {
      const response = await api.get(`/domains/check/${encodeURIComponent(value)}`)
      setCheckResults(response.data.results ?? [])
    } catch {
      toast.error('Enter a valid domain, for example acme.com')
    } finally {
      setLoadingCheck(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-bg-primary">
      <Header />

      <main className="flex-1 py-8">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-accent-gold/10 flex items-center justify-center text-accent-gold">
              <Globe className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-display-sm font-bold text-text-primary">Domain Explorer</h1>
              <p className="text-body text-text-muted">
                Find a name and jump straight to verified registrar search pages. We never guess
                availability or pricing.
              </p>
            </div>
          </div>

          <Card className="p-6">
            <form onSubmit={findSuggestions} className="space-y-4">
              <Input
                label="Find name ideas"
                placeholder="e.g. acme"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                leftIcon={<Search className="w-4 h-4" />}
                hint="We combine your keyword with common prefixes, suffixes, and TLDs."
              />
              <Button type="submit" loading={loadingSuggestions}>
                Suggest Domains
              </Button>
            </form>
          </Card>

          {suggestions.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-heading-md font-semibold text-text-primary">
                Suggestions for “{keyword.trim()}”
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {suggestions.map((suggestion) => (
                  <Card key={suggestion.domain} className="p-4">
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <span className="font-mono text-body-sm font-semibold text-text-primary">
                        {suggestion.domain}
                      </span>
                      <span className="text-caption text-text-muted">Check at</span>
                    </div>
                    <RegistrarLinks links={suggestion.registrar_links} />
                  </Card>
                ))}
              </div>
            </div>
          )}

          <Card className="p-6">
            <form onSubmit={checkExact} className="space-y-4">
              <Input
                label="Check an exact domain"
                placeholder="e.g. acme.com"
                value={exactDomain}
                onChange={(e) => setExactDomain(e.target.value)}
                leftIcon={<Globe className="w-4 h-4" />}
                hint="We build the registrar links; availability is confirmed on the registrar site."
              />
              <Button type="submit" variant="secondary" loading={loadingCheck}>
                Build Checker Links
              </Button>
            </form>
          </Card>

          {loadingCheck && (
            <div className="flex justify-center py-6">
              <Loader2 className="w-6 h-6 animate-spin text-accent-gold" />
            </div>
          )}

          {checkResults.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-heading-md font-semibold text-text-primary">
                Registrar links
              </h2>
              {checkResults.map((result) => (
                <Card key={`${result.domain}.${result.tld}`} className="p-4">
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <span className="font-mono text-body-sm font-semibold text-text-primary">
                      {result.domain}.{result.tld}
                    </span>
                    <span className="text-caption text-text-muted">
                      Availability checked on the registrar site
                    </span>
                  </div>
                  <RegistrarLinks links={result.registrar_links} />
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  )
}
