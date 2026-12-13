import React from 'react'
import { Link } from 'react-router-dom'
import { Github, Heart } from 'lucide-react'
import { FOOTER_LINKS, SOCIAL_LINKS, FOUNDERS, APP_NAME } from '../../lib/constants'
import { cn } from '../../lib/utils'

export const Footer: React.FC = () => {
  const currentYear = new Date().getFullYear()

  return (
    <footer className="bg-bg-secondary border-t border-border-light">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          {/* Brand */}
          <div className="col-span-2 md:col-span-2">
            <Link to="/" className="flex items-center gap-2 mb-4" aria-label="BriefReady Home">
              <span className="text-heading-lg font-semibold gradient-text-gold">{APP_NAME}</span>
            </Link>
            <p className="text-body-sm text-text-muted mb-6 max-w-sm">
              Turn vague requests into clear, actionable briefs with AI-powered analysis.
            </p>
            <div className="flex gap-4">
              <a
                href={SOCIAL_LINKS.github}
                target="_blank"
                rel="noopener noreferrer"
                className="text-text-muted hover:text-accent-gold transition-colors"
                aria-label="GitHub"
              >
                <Github className="w-5 h-5" />
              </a>
            </div>
          </div>

          {/* Product */}
          <nav aria-label="Product links">
            <h3 className="text-heading-sm font-semibold text-text-primary mb-4">Product</h3>
            <ul className="space-y-3">
              {FOOTER_LINKS.product.map((link) => (
                <li key={link.href}>
                  <Link
                    to={link.href}
                    className="text-body-sm text-text-secondary hover:text-accent-gold transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Company */}
          <nav aria-label="Company links">
            <h3 className="text-heading-sm font-semibold text-text-primary mb-4">Company</h3>
            <ul className="space-y-3">
              {FOOTER_LINKS.company.map((link) => (
                <li key={link.href}>
                  <Link
                    to={link.href}
                    className="text-body-sm text-text-secondary hover:text-accent-gold transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        {/* Bottom bar */}
        <div className="mt-12 pt-8 border-t border-border-light">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-body-sm text-text-muted">
              © {currentYear} {APP_NAME}. All rights reserved.
            </p>
            <div className="flex items-center gap-2 text-body-sm text-text-muted">
              <span>Built with</span>
              <Heart className="w-4 h-4 text-error" aria-hidden="true" />
              <span>by {FOUNDERS.md} (MD) & {FOUNDERS.ceo} (CEO)</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  )
}