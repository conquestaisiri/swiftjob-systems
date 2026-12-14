import type { ReactNode } from "react";
import { Link } from "wouter";
import { LogOut } from "lucide-react";

export type CandidateSection = "overview" | "applications" | "profile" | "referrals";

const NAV: { section: CandidateSection; label: string; href: string }[] = [
  { section: "overview", label: "Overview", href: "/candidate" },
  { section: "applications", label: "Applications", href: "/candidate/applications" },
  { section: "profile", label: "Profile", href: "/candidate/profile" },
  { section: "referrals", label: "Referrals", href: "/candidate/referrals" },
];

function initialsOf(name?: string, email?: string): string {
  const source = (name || email || "").trim();
  if (!source) return "?";
  const parts = source.replace(/@.*$/, "").split(/[\s._-]+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Shared shell for every signed-in candidate page: Candidate Access header
 * (top-left), personalized identity chip, and section navigation. The
 * signed-in candidate is recognized on every page — name + initials avatar
 * always visible, exactly like a real account area.
 */
export function CandidateLayout({
  active,
  candidateName,
  email,
  onSignOut,
  children,
}: {
  active: CandidateSection;
  candidateName?: string;
  email?: string;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const emailDisplayName = email
    ? email.split("@")[0].replace(/[._-]+/g, " ").trim()
    : "";
  const displayName =
    candidateName?.trim() ||
    (emailDisplayName
      ? emailDisplayName.charAt(0).toUpperCase() + emailDisplayName.slice(1)
      : "");
  const firstName = displayName.split(/\s+/)[0] ?? "";

  return (
    <div className="cand-shell">
      <a className="sj-skip-link" href="#main-content">
        Skip to main content
      </a>
      <header className="cand-header">
        <div className="cand-header-inner">
          <Link href="/" className="cand-brand" aria-label="SwiftJob home">
            <img
              src="/swiftjob-mark-light.png?v=supplied-20260912"
              alt=""
              aria-hidden="true"
              className="cand-logo"
            />
            <span className="cand-brand-name">SwiftJob</span>
            <span className="cand-brand-label">Candidate Access</span>
          </Link>
          <div className="cand-header-right">
            {displayName && (
              <span className="cand-user-chip" title={email ?? displayName}>
                <span className="cand-avatar" aria-hidden="true">
                  {initialsOf(candidateName, email)}
                </span>
                <span className="cand-user-name">{firstName}</span>
              </span>
            )}
            <button
              type="button"
              className="button button-ghost button-sm"
              onClick={onSignOut}
            >
              <LogOut size={14} aria-hidden="true" /> Sign out
            </button>
          </div>
        </div>
        <nav className="cand-nav" aria-label="Candidate portal">
          {NAV.map((item) => (
            <Link
              key={item.section}
              href={item.href}
              className={active === item.section ? "cand-nav-link active" : "cand-nav-link"}
              aria-current={active === item.section ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main id="main-content" tabIndex={-1} className="cand-main">
        {children}
      </main>
    </div>
  );
}
