import { ArrowUpRight, Phone } from "lucide-react";
import { Link } from "wouter";
import {
  CAREERS_EMAIL,
  PUBLIC_CONTACT_PHONE,
  PUBLIC_CONTACT_PHONE_HREF,
  SUPPORT_EMAIL,
} from "@/lib/contact";

export function SiteFooter({ candidateSignedIn = false }: { candidateSignedIn?: boolean }) {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-brand">
          <Link
            href="/"
            className="site-footer-wordmark"
            aria-label="SwiftJob home"
          >
            <img src="/swiftjob-mark-light.png?v=supplied-20260912" alt="" className="site-footer-logo" />
            <span>SwiftJob</span>
          </Link>
          <p>Find your next remote job. Free for candidates - we never ask candidates for money.</p>
          <div className="site-footer-contact-links">
            <a href={`mailto:${CAREERS_EMAIL}`} className="site-footer-email">
              {CAREERS_EMAIL}
            </a>
            <a
              href={PUBLIC_CONTACT_PHONE_HREF}
              className="site-footer-email site-footer-phone"
              aria-label={`Call SwiftJob at ${PUBLIC_CONTACT_PHONE}`}
            >
              <Phone size={13} aria-hidden="true" />
              {PUBLIC_CONTACT_PHONE}
            </a>
          </div>
        </div>

        <nav className="site-footer-column" aria-labelledby="site-footer-heading-explore">
          <h2 id="site-footer-heading-explore" className="site-footer-label">Explore</h2>
          <Link href="/careers">Jobs</Link>
          <a href="/#work">Categories</a>
          <a href="/#process">How it works</a>
          <Link href="/for-employers">For employers</Link>
          <a href="/#contact">Contact</a>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
        </nav>

        <nav className="site-footer-column" aria-labelledby="site-footer-heading-for-candidates">
          <h2 id="site-footer-heading-for-candidates" className="site-footer-label">For candidates</h2>
          <Link href="/careers">Browse jobs</Link>
          <Link href={candidateSignedIn ? "/candidate/applications" : "/login"}>
            {candidateSignedIn ? "My candidate portal" : "Sign in"}
          </Link>
          <a href={`mailto:${SUPPORT_EMAIL}`}>Candidate support</a>
        </nav>

        <div className="site-footer-column site-footer-cta-column">
          <h2 className="site-footer-label">For employers</h2>
          <p>Hiring remotely? Tell us about the role.</p>
          <Link href="/for-employers" className="site-footer-cta">
            For employers <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="site-footer-bottom">
        <span>
          (c) {new Date().getFullYear()} SwiftJob. All rights reserved.
        </span>
        <span>Remote jobs · Free for candidates</span>
        <span>LinkedIn</span>
      </div>
    </footer>
  );
}
