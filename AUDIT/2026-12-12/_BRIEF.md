# SwiftJob — December 2026 audit brief (shared context for all auditors)

Date: 2026-12-12
Repo root: `C:\Users\USER\Desktop\SWIFT JOB-Systems`
Live site: https://swiftjob.online
Owner: non-technical founder. Wants an honest, specific, prioritised picture — not reassurance.

## What SwiftJob is becoming

SwiftJob is a **remote-first job platform for people looking for work**. Candidates are the
primary audience. Employers are secondary (they can also post/hire, but the brand, landing
page, onboarding and product language must lead with "find your next remote job", not
"we are an outsourcing company" and not "hire talent" first).

Target markets: **United States, United Kingdom, Canada, Ireland** and comparable markets.
**No African markets in the go-to-market.** Content, currency, spelling and legal copy should
read naturally to those audiences (US/UK/CA/IE English first).

Desired product traits:

- Modern, credible, calm, "2026 product" — not a generic Bootstrap-era job board.
- Clear journeys: land → browse jobs → apply → verify email → candidate dashboard →
  assessment / next step. Employer journey is secondary but must be coherent.
- Candidate can choose a **language** that persists across the site; country/locale drives
  **currency** automatically. Admin can choose their own language for admin and for outbound
  email.
- Full-funnel tracking: the owner wants to see everything that happens (job views, apply
  starts, submits, verification, logins, assessment, referral clicks, email events, admin
  actions) in a usable way.
- Billing/monetisation must exist and be trustworthy (likely employer job posting / featured
  listings; model still to be decided).
- Email must reliably land in the inbox, not spam. Resend is the current provider.

## Repo map (current)

- `artifacts/swiftjob-systems/` — React 19 + Vite SPA, wouter routing, Tailwind v4,
  shadcn/radix components. Entry `src/App.tsx`, tokens/styles `src/index.css`.
  - Public: `src/pages/LandingPage.tsx`, `CareersPage.tsx`, `JobPage.tsx`, `Legal.tsx`,
    `ApplicationSuccess.tsx`, `CampaignLanding.tsx`.
  - Candidate: `CandidateLogin.tsx`, `CandidateVerify.tsx`, `CandidateApplications.tsx`,
    `CandidateProfile.tsx`, `CandidateReferrals.tsx`, `CandidateReferralLanding.tsx`,
    `AssessmentPage.tsx`, `ReferralPage.tsx`.
  - Admin: `src/pages/Admin/*` (Overview, Applications, JobsAdmin, ReferralsAdmin,
    CandidateReferralRewardsAdmin, ContactsAdmin, MailAdmin, CampaignsAdmin, ActivityAdmin,
    Settings, AdminLayout, AdminLogin).
  - Shared site chrome: `src/components/site/*`.
  - Client helpers: `src/lib/*` (tracking, adminApi, jobsApi, campaignApi, contact, etc.).
  - Job seed content: `src/data/jobs.ts`, `src/lib/roleContent.ts`,
    `shared/role-content.ts`, `shared/role-application-prompts.ts`.
- `workers-api/` — Hono Worker on Cloudflare, Drizzle + Neon Postgres, R2 resumes, Resend email.
  - Routes/entry: `src/index.ts` (large — read in slices).
  - Services: `src/services/*` (email.ts, emailDelivery.ts, emailUnsubscribe.ts,
    applications.ts, jobs.ts, auth.ts, assessments.ts, assessmentAccess.ts, referrals.ts,
    campaigns.ts, techcheck.ts, storage.ts, schema.ts).
  - Schema: `src/schema.ts`; migrations `workers-api/migrations/001…018`.
  - Config: `wrangler.toml`, `.dev.vars.example` (never print secret values).
- `shared/` — role content, application questions, mail recipients.
- `AUDIT/` — **historical** audits (00–31) from earlier work. Useful leads, but revalidate
  every claim against current code; do not blindly repeat old findings.
- `reports/`, `deployments/`, `tools/`, `swiftjob-tracker-extension/` — recent untracked work;
  treat as owner work, do not delete or modify.

Current uncommitted changes exist. **Do not revert, format, or modify any tracked file.**

## Rules of engagement (hard)

1. **Read-only.** Do not modify code, config, migrations, or data. Do not run installs,
   migrations, deploys, `wrangler`, production email sends, or the Windows checker.
2. Never print secret values from `.dev.vars`, `.secrets/`, `.local/`, or environment output.
   Refer to secret *names* only.
3. Use the live site and public DNS where useful (read-only HTTP, `Resolve-DnsName`), but do
   not attempt auth bypass, load testing, or anything that writes production data.
4. Follow `AGENTS.md` in the repo root. Key constraints: applications are self-contained;
   portal access only after email verification; technical check ≠ role assessment; assessment
   only after admin shortlist; one-use tech-check tokens; no African-market positioning;
   schema changes are additive migrations.
5. Distinguish **verified** (you read/observed it) from **likely** (inference). Cite evidence:
   `path/to/file.ts:line` or URL/command output.
6. Prioritise ruthlessly: P0 = blocks revenue/trust/deliverability or leaks data;
   P1 = major journey/UX/brand problem; P2 = polish/scale/technical debt.
7. Every recommendation needs an **acceptance criterion** and an effort size (S/M/L), plus
   dependencies (owner access, keys, product decision).
8. Write for a smart non-engineer: plain language first, technical detail underneath.

## Output contract

Write **one** markdown report to `AUDIT/2026-12-12/<your file>.md` with this structure:

```
# <Area> audit — 2026-12-12

## 1. Executive verdict (5–8 bullets, blunt)
## 2. What exists today (map: routes/files/services/data)
## 3. Findings
   ### P0 / ### P1 / ### P2
   For each: ID, title, evidence (path:line), why it matters, recommended fix,
   acceptance criterion, effort (S/M/L), dependencies.
## 4. Gaps vs best-in-class (named benchmarks, what they do that we don't)
## 5. Recommended target state (concrete, opinionated)
## 6. Sequenced remediation plan (own phase suggestions, 2–6 weeks)
## 7. Owner inputs needed (access, keys, decisions) — exact list
## 8. Open questions
## 9. Appendix: evidence log (commands/queries/screens, file inventory)
```

Do not pad. A short, evidence-dense report beats a long generic one. If something is already
good, say so and move on. If a previous audit finding is stale, say that explicitly.
