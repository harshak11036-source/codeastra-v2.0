import * as React from "react";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";

export function Header() {
  const location = useLocation();

  const navItems = [
    { href: "/", label: "Home" },
    { href: "/analyze", label: "Analyze" },
    { href: "/settings", label: "API Keys" },
  ];

  return (
    <header className="header">
      <div className="header-inner">
        <div className="flex items-center gap-10">
          <Link to="/" className="header-logo" aria-label="BriefReady Home">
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

          <nav className="header-nav" aria-label="Main navigation">
            {navItems.map((item) => (
              <Link
                key={item.href}
                to={item.href}
                className={cn(
                  "header-nav-link",
                  location.pathname === item.href && "active",
                )}
                aria-current={location.pathname === item.href ? "page" : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="header-actions">
          <Link to="/analyze" className="btn btn-primary btn-sm">
            Start Analysis
          </Link>
        </div>
      </div>
    </header>
  );
}