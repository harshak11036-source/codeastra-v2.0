import * as React from "react";
import { Outlet, Link } from "react-router-dom";
import { Header } from "./Header";
import { cn } from "@/lib/utils";

interface LayoutProps {
  className?: string;
}

export function Layout({ className }: LayoutProps) {
  return (
    <div className={cn("page", className)}>
      <Header />
      <main className="page-main container">
        <Outlet />
      </main>
      <footer className="footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <Link to="/" className="footer-logo" aria-label="BriefReady Home">
              <svg
                className="h-8 w-8"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                />
              </svg>
              <span>BriefReady</span>
            </Link>
            <p className="footer-description">
              Turn messy client requests into clear project briefs.
            </p>
          </div>
          <nav>
            <ul className="footer-links">
              <li>
                <Link to="/" className="footer-link">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/analyze" className="footer-link">
                  Analyze
                </Link>
              </li>
              <li>
                <a
                  href="/api/docs"
                  className="footer-link"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  API Docs
                </a>
              </li>
              <li>
                <a
                  href="mailto:hello@briefready.dev"
                  className="footer-link"
                >
                  Contact
                </a>
              </li>
            </ul>
          </nav>
          <p className="footer-copyright">
            © {new Date().getFullYear()} BriefReady. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}