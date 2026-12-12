# SwiftJob — Master plan: job-platform rebuild

**Date:** 2026-12-12 · **Status:** audit complete, implementation NOT started (nothing deployed, no data changed)
**Live site audited:** https://swiftjob.online · **Repo:** `C:\Users\USER\Desktop\SWIFT JOB-Systems`

> **Agents note (honest):** 8 specialist sub-agents were spawned as requested. All 8 failed on the
> free-usage limit before producing reports. This plan therefore rests on a direct, single-session
> evidence sweep of the live site, DNS, and codebase by the main agent — same 8 workstreams, same
> evidence standard, no invented findings. Where a claim is an inference rather than verified, it is
> marked *(inference)*.

Companion file: `01_DECISIONS_AND_ACCESS.md` — the exact decisions, keys and accounts only you can supply.
**Please reply to that file; the build cannot finish billing/email/legal work without it.**

---

## 1. Executive verdict (blunt)

1. **The website currently sells the wrong thing.** Live title/meta: *"Remote staffing for support,
   admin & tech"* / *"remote-first staffing and BPO partner"* (`index.html`, live HTML verified 12 Dec).
   Hero: *"Remote talent. For your team."* + CTA **"Build your team"** (`LandingPage.tsx:172-189`).
   A jobseeker landing here feels like a bystander at someone else's hiring pitch. This is the #1 defect.
2. **The "Loading…" screenshot is a real code defect, not polish.** Every route is `lazy()` and one
   `Suspense` fallback renders an unstyled `Loading…` div (`App.tsx:118-123`); `.page-loading` has
   **zero CSS rules** in `index.css`. On slow networks the whole chrome vanishes. Fix is hours of work (P0).
3. **Email authentication is actually decent** (SPF, DKIM, DMARC `p=reject` all present — verified via DNS).
   Inbox placement will be won/lost on **stream separation, list hygiene, content, and monitoring** — not
   by swapping SMTP first. There is **no BIMI**, no physical postal address in the email footer, and
   admin outreach goes through the same stream/identity as magic links (`email.ts:833-992`).
4. **The candidate dashboard works but reads like a 2018 internal tool.** One 733-line file
   (`CandidateApplications.tsx`) mixes status, tech-check, assessment, meeting room, referrals and
   password forms. No saved jobs, no job alerts, no profile completeness, free-text country/timezone
   on the profile (`CandidateProfile.tsx:18`). Candidates cannot answer "what do I do next?" at a glance.
5. **Tracking cannot see most of the funnel.** Client tracking is Meta-Pixel-only, on by default only if
   `VITE_META_PIXEL_ID` is set (`tracking.ts`), with 6 event types. Server-side you have footprints,
   campaign visits, referral clicks and email delivery events — but **no pageviews, no job impressions,
   no apply-start/abandonment, no UTM/source capture, no locale/currency, no revenue events**. "Nothing
   gets past my eyes" is currently the opposite for anonymous visitors.
6. **There is no billing at all** (no Stripe/Paddle/checkout code anywhere — verified by grep) and
   **no i18n/currency layer** (one hard-coded `en-GB` date format, `expectedSalary` labelled "(USD)").
   Candidates are told "SwiftJob is paid by the companies we staff" (`CareersPage.tsx:485`) but employers
   currently have no way to pay.
7. **The jobs catalogue is broad but thin.** 95 roles in `data/jobs.ts`; many share templated
   responsibilities/qualifications/benefits (e.g. Actuary, `jobs.ts:37-92` — generic "lead strategy…"
   bullets). You cannot honestly claim "aligned to several companies" until roles are real, verified,
   and carry a company. *(Verified templating; whether each role is mock or real needs your answer — D10.)*
8. **Performance debt is visible to users:** 324 KB JS + 243 KB CSS live bundles, 215 KB / 10,045-line
   `index.css`, PNG hero images up to 2.26 MB, Google Fonts via print-media swap, plus AdSense **and**
   Perch ad scripts on a trust-critical job platform.
9. **Good bones worth keeping:** scan — Hono Worker + Neon + R2 + Resend, hashed one-use magic tokens
   with atomic consume (`auth.ts:65-76`), PBKDF2 passwords, rate limiters + optional Turnstile,
   per-application self-contained data, assessment gated behind shortlist, idempotent email sends with
   suppression lists, schema guard, CI typechecks. **This is a reposition + rebuild-the-experience job,
   not a rewrite.**

**North-star for the next 90 days:** a candidate in the US/UK/CA/IE lands, searches real remote jobs,
applies in <3 minutes on a phone, verifies by magic link, and always knows their next step — while you
see every step in one dashboard and employers can pay to post.

---

## 2. Verified snapshot (12 Dec 2026)

| Area | Verified fact | Evidence |
|---|---|---|
| Live title/meta | "Remote staffing for support, admin & tech", BPO-partner description | Live HTML fetch 12 Dec 2026 |
| Local (uncommitted) title | "People for the work ahead" — still agency-flavoured, still no job-search promise | `index.html:6-10` (working tree differs from live) |
| DNS email auth | MX = Cloudflare routing; SPF root `~all`; DMARC `p=reject; rua=mailto:dmarc@swiftjob.online; adkim=r; aspf=r`; `send.` SPF `include:amazonses.com ~all`; DKIM `resend._domainkey` present; **no BIMI** | `Resolve-DnsName` this session |
| Email code | Single `EMAIL_FROM` (must be `@swiftjob.online`), `replyTo` = support, plain-text auto-generated, List-Unsubscribe only on outreach, 3× retry + idempotency key, suppression respected, tags per category, **no postal address in footer** | `email.ts:98-230, 825-992` |
| Email events | sent/delivered/bounced/complained/delayed/failed/suppressed stored 90 days; webhook signature verified (Svix, 5-min window) | `emailDelivery.ts:9-62,230-260` |
| API surface | ~114 routes in one 3,799-line `workers-api/src/index.ts` | grep this session |
| DB tables | applications, jobs, magic_tokens, sessions, profiles, referrals ×3, contacts, campaigns, footprints, activities, email_unsubscriptions/delivery/suppressions… | `schema.ts`, `services/schema.ts` guard |
| Jobs | 95 static roles fallback; API is source of truth; hidden ≠ public; compensation is free text ("$3,000–$6,500/month") | `data/jobs.ts`, `jobsApi.ts`, `schema.ts:102-141` |
| Candidate flow | Apply (long form + CV) → confirmation email → magic link (15 min) → dashboard: status + tech-check + gated assessment + meeting room; optional password | `JobPage.tsx`, `CandidateApplications.tsx:531-602` |
| Admin | 10 sections (Overview, Applications, Referrals, Rewards, Contacts, Jobs, Campaigns, Mail, Activity, Settings); Overview loads **all** applications to count them | `AdminLayout.tsx`, `index.ts:2111-2145` |
| Tracking | Meta pixel only (6 events) + server footprints/campaign/referral/email events; no GA/PostHog, no session/UTM model | `tracking.ts`, grep this session |
| Frontend | React lazy routes, `.page-loading` unstyled, 324 KB JS / 243 KB CSS live, 2.26 MB PNG heroes, Inter via Google Fonts | `App.tsx`, live asset fetch |
| Billing / i18n | **Absent.** No payment code; no locale/currency system; salary field hard-coded USD | grep this session |

---

## 3. Positioning: from staffing agency to remote job platform

### 3.1 The one-sentence identity (use everywhere)

> **SwiftJob is a remote job platform for people looking for work. Candidates browse real remote
> openings from US/UK/Canada/Ireland-facing employers (and comparable markets), apply in minutes,
> and track everything in one place — free for candidates, paid for employers who post.**

Markets: **US, UK, Canada, Ireland first; no African-market positioning.** (AGENTS.md already says
this; the copy currently contradicts §3.2.)

### 3.2 Strings to kill (verified in repo/live)

| Where | Current | Problem |
|---|---|---|
| Live `<title>` | "Remote staffing for support, admin & tech" | Agency, employer-first |
| Live meta description | "remote-first staffing and BPO partner… vetted professionals" | BPO = outsourcing |
| Hero H1 | "Remote talent. For your team." | Speaks to hirers |
| Hero primary CTA | "Build your team" → `#contact` | Candidates are the text-link afterthought |
| Hero eyebrow | "Remote staffing, done properly" | Agency |
| Steps 01–03 | "Tell us the role / Meet a vetted shortlist / Onboard" | Employer journey is the *main* journey |
| Nav (SiteLayout) | About · What we do · How it works · Careers · Contact; CTA "Start a conversation" | No Jobs/Search entry point |
| Categories copy | "support teams… keep your customers looked after" | Written to buyers, not applicants |
| Footer/alt texts | "Remote staffing and BPO for support, admin…" (`index.html:35,49`) | Same |
| README/replit.md | "referral recruiting platform… private referral briefings" / template stubs | Registration documents misdescribe the business |

### 3.3 Target landing architecture (Jobberman-grade, competitor-clean)

Benchmark read (jobberman.com, 12 Dec): hero headline *"Find your next job opportunity, faster."* +
job **search box** in the hero, experience-level tiles with live counts, "Who's hiring", job alerts,
sign-up in seconds. Take the *pattern*, not the brand/content (and note Jobberman is Nigeria-first —
the opposite of your market policy).

**SwiftJob landing, in order:**
1. **Header:** logo · Jobs · Categories · How it works · For employers (secondary) · **Sign in** · locale/currency selector · primary CTA **"Browse jobs"**.
2. **Hero:** H1 *"Find your next remote job."* Sub: "Real remote roles in support, admin, tech and more — free to browse and apply. No fees for candidates, ever." **Search box** (keyword + category) → `/careers?q=`; secondary link "How applying works". Trust line only if true (no invented numbers).
3. **Popular right now:** 6–9 real job cards (title, company if verified, region, pay band, type) → job pages.
4. **Browse by category / level:** tiles with **real counts** from the API (never hard-coded).
5. **How it works (candidate):** 1 Browse → 2 Apply (CV + 3 questions) → 3 Verify email (magic link) → 4 Track + complete checks. Employer version lives on `/for-employers`, linked from footer, not the hero.
6. **Why SwiftJob:** free for candidates (explicit anti-scam promise — keep your strong "never ask for money" line), transparent pay/hours, one dashboard.
7. **Job alerts email capture** (consented, double opt-in) — feeds the separate marketing stream (§4).
8. **FAQ** (fees, remote regions, tech-check honesty, timelines) → also powers FAQ schema.
9. **Employer band (secondary, below the fold):** "Hiring remotely? Post a role" → pricing page (§10).
10. **Footer:** Jobs, Categories, For employers, Privacy/Terms, contact, registered legal name + address (once supplied).

New titles: `SwiftJob — Find remote jobs | Apply free` · Job pages: `{Title} — {Company} | SwiftJob`.
OG image: candidate-facing ("Find your next remote job"), not "Build what's next".

### 3.4 Copy rules (apply to every page, email, admin label, README)

- Candidate is the subject of sentences ("Find…", "Apply…", "Track your application…").
- Employers are "companies hiring on SwiftJob", never the hero audience.
- Never invent: client/company names, *"affiliated"*, headcounts, salaries, benefits, "guaranteed", testimonials (your `testimonials.ts` correctly ships 30 nulls — keep it that way until real, consented quotes exist).
- US/UK spelling by locale; dates via `Intl.DateTimeFormat(locale)`; money via `Intl.NumberFormat(locale,{style:'currency'})`.
- "Free for candidates. We never ask candidates for money at any stage." — keep, it's your best trust asset.

---

## 4. Workstream A — Email & inbox placement (P0, owner-named #1)

### 4.1 What exists (better than you think)

- Auth: SPF ✔ · DKIM ✔ (`resend._domainkey.swiftjob.online`, ~1024-bit key — ask Resend if a 2048-bit rotation is offered; do not hand-roll) · DMARC `p=reject` with strict alignment ✔ (DKIM `d=swiftjob.online` aligns; this is why strict mode passes).
- Sending: retries with one idempotency key, suppression on permanent bounce/complaint, unsubscribe table + RFC 8058 one-click on outreach, signed Resend webhooks, 90-day event store, category tags.
- Templates: shared layout, preheaders, plain-text parts, dark-mode + Outlook (`[data-ogsc]`) handling — unusually thorough already.

### 4.2 What actually lands you in spam (findings)

| # | Sev | Finding | Evidence |
|---|---|---|---|
| E1 | **P0** | Transactional (magic links, application confirmations) and admin outreach/broadcast share **one From identity and stream**. One bad campaign poisons sign-in mail. | `email.ts:833-992` single `getFromAddress()` |
| E2 | **P0** | No postal address / legal sender identity in footer. Gmail/Yahoo bulk rules expect sender ID + address; CAN-SPAM/UK PECR/CASL optics suffer. | footer `email.ts:~375-385` |
| E3 | P1 | Root SPF ends `~all` (softfail). Fine during inventory, weak long-term. `send.` SPF also `~all`. | DNS 12 Dec |
| E4 | P1 | **No BIMI** record (`default._bimi` does not exist). With DMARC reject you qualify technically; logo checkmark is a trust/placement plus at Gmail. | DNS 12 Dec |
| E5 | P1 | `dmarc@swiftjob.online` (aggregate reports) — deliverability of that mailbox is **unverified by me**; if it's a dead Cloudflare-routed alias, you are blind. Reports are XML — need a digest reader. | DNS + repo |
| E6 | P1 | Custom-mail preheader = subject repeated (`email.ts:408`). Wasted preview space; also admin can blast 100 recipients with no test-send/schedule/segment discipline in MailAdmin | `MailAdmin.tsx:55-396` |
| E7 | P1 | No seed-test programme, no Google Postmaster / Microsoft SNDS wiring in repo, no weekly deliverability review artefact. | grep |
| E8 | P2 | Logo image hosted on site with query cache-buster — fine, but at 220px wide / 170 KB PNG it's heavy for email; ship a ≤600px/≤50 KB version. | `public/swiftjob-email-lockup.png` |
| E9 | P2 | Engagement (opens/clicks) events are named in code but summary only counts sent/delivered/bounced/complained — check Resend dashboard settings enable open/click tracking per domain. *(Provider-side, needs your Resend access.)* | `emailDelivery.ts:13-16` |

### 4.3 Provider decision (prices verified 12 Dec 2026)

| Provider | Cost (verified) | Verdict for SwiftJob |
|---|---|---|
| **Resend (current)** | Pro $20/mo = 50k, $35 = 100k, overage $0.90/1k; Scale $90+; **dedicated IP $30/mo on Scale, >3,000/day, managed warmup**; marketing plans priced per contact ($40/5k…) | **Keep for transactional.** Cheapest at volume, already integrated (tags, webhooks, idempotency in code). |
| Postmark | $15–18/mo per 10k, overage $1.20–1.80/1k; dedicated IP $50+/mo only ≥300k/mo; DMARC digests $14/domain/mo | Best-in-class transactional reputation. **Hold as fallback** if seed tests fail after fixes — switching is an afternoon's API work (same shape), not step 1. |
| Amazon SES | Pennies/1k, DIY everything | Not for a solo operator without deliverability staff. *(inference from product model)* |
| Mailgun | Mid-market, more complex | No advantage here. |

**Decision:** stay on Resend; **split streams**:
- **Transactional** (magic link, application received/status, tech-check): `careers@swiftjob.online` (or keep current From) — untouched reputation, no marketing ever.
- **Outreach/broadcast** (referral invites, admin mail, job alerts): new authenticated subdomain `news.swiftjob.online` with its own SPF/DKIM/DMARC, `List-Unsubscribe` mandatory, double-opt-in list.
- Dedicated IP: only when >3k/day sustained (Resend rule) or seed data demands it — warm-up takes weeks, budget for it then.

### 4.4 Inbox-placement programme (acceptance-gated)

**Week 1 — foundations (needs your Cloudflare + Resend access, §01 file):**
1. Confirm where `dmarc@` lands; forward to a real mailbox you read; enable a DMARC digest (Postmark DMARC Digests $14/mo or equivalent) and review 14 days of reports.
2. Inventory every sender (root, `send.`, Cloudflare routing) → move root SPF `~all` → `-all`; same for `send.` after Resend domain check passes.
3. Create `news.swiftjob.online` in Resend (SPF/DKIM/MX as provider directs), DMARC `p=reject` with reports to same digest.
4. Add legal footer: registered name + postal address + "why you received this" line (you supply address — D9).
5. Confirm Resend domain settings: open/click tracking ON for transactional, custom tracking subdomain if offered; 2048-bit DKIM if offered.

**Week 2 — content & list:**
6. Preheader discipline: distinct, benefit-led preview text per template (never duplicate subject); subject review pass (kill ALL-CAPS/excess punctuation — current subjects are actually fine).
7. Lists: export audit — suppress role accounts (info@, support@…), typosquat domains, never-mailed >12 months; double opt-in for job-alert signups; hard-bounce/complaint auto-suppress already works — verify end-to-end with a test.
8. Admin Mail guardrails: mandatory test-send to yourself, recipient-count warning, saved segments (candidates by status/job, contacts), send-now only (no schedule until volume justifies).

**Weeks 3–4 — prove it (seed matrix, all must land Inbox, Primary tab at Gmail):**
Gmail · Outlook.com · Microsoft 365 · Yahoo · Apple iCloud · Proton — plus one UK corporate mailbox if available. Send each template type. Record: inbox/spam, DMARC pass, alignment, rendering (light/dark). Repeat after any stream change.
Weekly metrics in admin (§6): delivered %, hard-bounce %, complaint % (**act >0.1%**), unsubscribe %, Gmail Postmaster domain/IP reputation (**act on anything below "High"**), blocklist checks (Spamhaus etc.).
BIMI: once VMC trademark cert + SVG logo are affordable, publish `default._bimi` — optional polish, not a blocker.

---

## 5. Workstream B — Candidate journey & dashboard rebuild (P0/P1)

### 5.1 Today (verified map)

`/` → `/careers` (search+filters ✔) → `/careers/:slug` (detail + **long apply form**: contact, country, city, timezone, LinkedIn, portfolio, years, education, English level, notice, expected salary **USD**, start date, skills, experience, cover letter, role questions, CV upload) → success → magic-link email → `/candidate/applications` (status cards + tech-check + gated assessment + meeting room + password form) → `/candidate/profile` (all free-text) → `/candidate/referrals`.

Good: apply-before-account ✔, verification binding ✔, assessment only after shortlist (server-checked) ✔, duplicate-application guard ✔, saved progress ✔. **Keep all invariants (AGENTS.md).**

### 5.2 Friction (P0/P1)

| # | Finding | Fix |
|---|---|---|
| C1 | **P0** Apply form asks for everything up front incl. salary in USD only. Non-US candidates bounce. | 3-step apply: (1) email+CV (2) 3 role questions (3) optional details. Salary: numeric + currency selector defaulted from locale. Everything else → profile, asked once. |
| C2 | **P0** Dashboard answers "what is my status?" but not "**what do I do now?**" — tech-check, assessment, meeting, password all compete. | One primary "Next step" card per application (state machine §5.3); everything else visually demoted. |
| C3 | P1 | No saved jobs / job alerts / "recommended for you" — retention features absent. | Add saves + alerts (consented email, §4 stream) in rebuild. |
| C4 | P1 | Profile: country/timezone/skills are free text; no completeness; CV only via applications. | Selects (country list US/UK/CA/IE-first, IANA timezones), skills chips, completeness %, one profile CV reused per application (self-contained copy per AGENTS.md). |
| C5 | P1 | Status colours are raw Tailwind (blue/yellow/purple/red) + "Moved to next stage" euphemism for Shortlisted reads evasive. | Plain-language status model below; colour from design tokens. |
| C6 | P1 | Mobile: dashboard + apply are desktop-shaped; sticky apply exists on job page sidebar but form is a wall. | Mobile-first rebuild; sticky bottom CTA; `inputmode`/autocomplete attributes. |
| C7 | P2 | No notification preferences, no "sign in with…" convenience. | Preferences in profile; keep magic-link-first (D12 default). |

### 5.3 Target dashboard

**Sidebar/top-nav:** Overview · My applications · Saved jobs · Job alerts · Profile · Referrals · Settings (language, currency, notifications).
**Overview:** greeting, profile completeness ring, "1 thing needs you" stack, recent activity, recommended jobs.
**Application card/thread:** role + company, **plain status timeline** — Received → In review → Shortlisted (assessment unlocked) → Interview/next step → Decision — each with date + what happens next + expected timeframe ("We aim to reply within 5 working days" only if you commit to it). Separate, clearly-labelled tracks: Technical check (your device/connection) ≠ Role assessment (your skills) ≠ Meeting. Progress saved indicators.
**Empty states:** "No applications yet → Browse jobs" with category shortcuts (Jobberman pattern).

---

## 6. Workstream C — Admin & total tracking (P0/P1)

### 6.1 Admin today

10 siloed sections; Overview shows totals-by-status (computed by loading every application — `index.ts:2111`) and referral-limit meter. No funnel, no source, no email health panel (delivery summary API exists at `index.ts:2147` but is not surfaced in Overview), no search across candidates, no SLA/aging.

### 6.2 Tracking redesign ("nothing gets past my eyes" — properly)

**Principle:** server-side events in Postgres (source of truth, survives ad-blockers) + optional PostHog/GA4 client layer behind consent. Meta pixel alone is not analytics.

**New `events` table** (additive migration 019): `id, occurred_at, received_at, actor_type (anonymous/candidate/admin/system), actor_id/email_hash, session_id, event_name, entity_type/id (job/application/campaign), source, medium, campaign, referrer, path, job_slug, locale, currency, country (from CF header), device, utm_*, properties jsonb, consent_state`. Weekly rollup job (existing cron `17 3 * * *`) + retention policy.

**Event taxonomy (launch set, ~45):**
`page_view, job_impression, job_search, job_filter, job_view, job_save, job_unsave, apply_start, apply_step, apply_field_error, apply_submit, apply_duplicate_blocked, email_verification_sent/viewed_link_clicked? (careful: magic-link open ≠ click — track verify_success), login_magic_sent, login_success, login_password, logout, profile_viewed/updated, cv_uploaded, techcheck_started/downloaded/submitted/completed/failed, assessment_unlocked/started/answered/completed/scored, status_changed (by admin), meeting_room_revealed, referral_link_created/clicked/converted/reward_approved/paid, campaign_visit/cta_click, contact_submitted, job_alert_created/confirmed/unsubscribed, email_sent/delivered/bounced/complained/opened/clicked/unsubscribed, admin_login, admin_action (typed), job_created/published/hidden, checkout_started/payment_succeeded/refunded, locale_changed, currency_changed`.

UTM capture on first touch → persisted to candidate on signup (first-touch + last-touch attribution).

### 6.3 Owner dashboards (build in this order)

1. **Today:** applications, verifications, check completions, emails delivered/bounced/complained, revenue — vs yesterday.
2. **Funnel (by job / source / locale):** visit → job view → apply start → submit → verified → tech-check → assessment → shortlist → hire. Where do people drop?
3. **Email health:** 30-day delivered/bounce/complaint/unsub by stream + Postmaster reputation status (manual field until API).
4. **Pipeline aging:** applications waiting >5/<5 days per status; tech-checks started-not-finished (nudge list — careful, consent).
5. **Campaigns & referrals:** visits→applies→hires→revenue per campaign; referral fraud flags (velocity, same-device).
6. **Revenue:** MRR/one-off, conversion by price/currency, refunds/chargebacks.

**Admin IA:** collapse to Overview · Pipeline · Jobs · Candidates · Campaigns · Mail · Money · Insights · Settings. Every mutation writes an `activities` row (already exists — enforce coverage).

---

## 7. Workstream D — Jobs catalogue (P0/P1)

**Verified:** 95 fallback roles; API/DB is truth; `isActive` live/hidden works; `domain` (department) + level + arrangement filters work; compensation free-text.
**Problems:** templated boilerplate across roles (generic responsibilities/qualifications — sample verified `jobs.ts:37-92`); no company/employer entity on a job (schema has no company field — *"affiliated to several companies"* is currently unsayable); no region (US/UK/CA/IE) field — filtering by market impossible; no expiry/freshness; salary not structured (no amount/currency/period/band) so locale conversion (§9) is impossible; sitemap is generated from the *static* file (`generate-sitemap.mjs`) so DB-only jobs are invisible to Google.

**Target model (additive migration 020):** `companies` table (name, slug, logo, verified_at) → `jobs.company_id`; `jobs.region` (US/UK/CA/IE/Global-remote), `salary_min/max` int + `salary_currency` + `salary_period`, `expires_at`, `employer_id` (nullable until §9), `featured` bool. Keep free-text `compensation` as display fallback during migration.

**Content system:** one job template (delivers / responsibilities / must-have vs nice-to-have / tools-if-verified / schedule+timezone / pay / arrangement / hiring stages / equal-opportunity). QA gate before publish: real employer? real pay band or "Competitive — tell us your expectation"? no invented benefits. Rewrite the 95 templated roles **only where a real hiring need exists**; retire the rest to hidden. Honest target: **30 real roles beats 95 templates.**

**90-day supply plan (needs D10):** Week 1–2: confirm which current roles are real. Week 3–6: employer outreach (your existing client relationships first), verify→publish pipeline in Jobs editor. Ongoing: expiry 45 days, auto-hide, re-verify. Programmatic SEO later: `/jobs/{category}`, `/jobs/{category}/{region}` only when each page has ≥3 real roles.

---

## 8. Workstream E — Platform, design system, performance (P0/P1)

### 8.1 Loading-screen defect (P0, your screenshot)

Root cause: all routes `lazy()` (`App.tsx:11-109`) under one `Suspense` (`:118-123`) whose fallback is `<div className="page-loading">Loading…</div>` with **no CSS**. SiteLayout (header/footer) lives *inside* each page, so navigation = blank page + bare text.
**Fix spec (M):** (1) hoist a persistent `AppShell` (header/footer) outside Suspense; (2) per-route skeleton fallbacks matching layout (jobs list skeleton, dashboard skeleton); (3) top progress bar on route change >150 ms; (4) prefetch likely chunks on hover/viewport (wouter + `import()` prefetch); (5) eager-load Landing/Careers (small); (6) View Transitions API fade/slide 180 ms with `prefers-reduced-motion` off-switch; (7) error boundary per route. Acceptance: throttle-to-Slow-4G test — header never disappears, skeleton ≤100 ms perceived, no bare text anywhere.

### 8.2 Design system

Today: Tailwind v4 + shadcn/Radix **plus** a 10,045-line hand-rolled `index.css` (landing-v2-* classes, two nav systems: `SiteLayout` vs landing's own header — verified duplication). One font (Inter via Google Fonts). Status colours ad-hoc.
**Target:** single token layer (colour incl. dark, type ramp, spacing, radius, motion) → rebuild landing/careers/job/dashboard on it; delete superseded CSS in slices; keep Inter but **self-host variable font** (privacy + speed + no Google dependency); signature moments: search-first hero, job cards with pay/region chips, calm status timeline. Calibrate against Linear/Stripe/Jobberman-density — none copied.

### 8.3 Performance budget (acceptance)

LCP <2.5 s on Moto-class 4G · JS initial <200 KB gzip · CSS <60 KB gzip · images WebP/AVIF ≤150 KB hero · CLS <0.1.
Current offenders to fix first: 2.26 MB / 1.63 MB / 1.40 MB PNGs in `public/` → compress+responsive; 324 KB JS / 243 KB CSS live → code-split already started, finish it + prune `index.css`; AdSense + Perch scripts → **remove from all funnel pages** (D7; keep off candidate/admin entirely — trust + INP).

### 8.4 Backend/security (keep the good, fix the fragile)

Keep: hashed one-use tokens, PBKDF2, rate limiters, schema guard, signed webhooks, idempotent sends.
Fix, in order: ① in-memory rate limits are per-isolate (easy to bypass at edge scale) → move auth/apply limits to a durable store (Durable Objects/KV/DB counters) or Cloudflare Rate Limiting rules; ② Turnstile is optional-off when secret unset — **turn it on** for apply/magic-link/admin-login (verify in prod env); ③ admin stats loads all applications → SQL aggregates; ④ split monolith `index.ts` (3,799 lines) into route modules as surfaces change (don't big-bang refactor); ⑤ add indexes from §6 queries; ⑥ test coverage: email/auth/assessment-access have tests — add tracking, billing (§9), apply-idempotency regression tests. ⑦ CSP/security headers audit on Pages (`_headers`) — partial today (HSTS etc. verified live; no CSP found live).

---

## 9. Workstream F — Billing, locale, currency (P0 decision, P1 build)

### 9.1 Model (recommendation — confirm D1)

**Candidates free forever. Employers pay per post.** Launch: *30-day post* in USD/GBP/CAD/EUR (private price points per locale — **not** FX-converted at checkout). Later: Featured (+7 days pinned), Urgent, multi-packs, employer subscription. Pricing page shows tax-inclusive display where required (UK/EU VAT-inclusive B2C rules don't bind B2B, but show "excl. VAT" clearly for UK/EU employers; Canada: show GST/HST treatment by province).

### 9.2 Provider (verified Dec 2026 — note the Lemon Squeezy trap)

| Provider | Price | Notes |
|---|---|---|
| **Paddle (recommended MoR)** | **5% + 50¢** per checkout | Global tax/VAT/GST handled, payouts worldwide, no monthly fee. Pick if your entity/payout country can't use Stripe directly. |
| **Stripe Managed Payments** | **3.5%** per transaction | Cheaper; requires Stripe-supported country eligibility. |
| Stripe direct + Tax | ~1.5–3.5% + 0.5% Tax | Cheapest if eligible, but *you* own registrations/filing in US/UK/CA/IE/EU. |
| ~~Lemon Squeezy~~ | was 5% + 50¢ | **Excluded:** no new sign-ups, shutdown 31 Mar 2027 ✓ verified. |

Architecture regardless of choice: `employers`, `subscriptions/orders`, `payments` (provider ids, status, currency, amount) tables; webhook-first (never trust browser redirect); refunds/chargeback states; admin Money view (§6). **Gate: D2 (incorporation + payout country/currency) decides the column.**

### 9.3 Locale & currency (your "choose language, currency follows country")

- **Launch locales:** `en-US, en-GB, en-CA, en-IE` — real locale handling (spelling variants for chrome strings, `Intl` dates/numbers, £/€/$/C$ formatting) **before** full translations; add `fr-CA`, then ES/DE/PT only on proven demand (D3).
- **Detection:** Cloudflare country header → default locale+currency; `Accept-Language` tie-break; visitor override in header; persist cookie + (logged-in) account pref; URL stays clean (no `/en/` prefixes at launch — revisit if translations launch).
- **Currency display:** job salaries converted for *display* with original + "approx." label (needs §7 structured salary); checkout always in the locale's price currency.
- **Admin:** independent admin locale (your choice doesn't change candidate emails); mail composer gets a **language selector per send** binding template locale (§4 streams keep unsubscribes per-list).
- i18n stack: extract strings to `locales/en/*.json` with typed keys (i18next or FormatJS — pick in build ADR; keep ICU plural/select).

---

## 10. Sequenced 90-day roadmap

| Phase | Weeks | Deliverable | Owner gate |
|---|---|---|---|
| **0. Unblock** | Wk 1 | D1–D12 answered; scoped keys in `01_…` handed over; Resend/Cloudflare/Postmaster access | 🔴 You |
| **1. Trust fast-wins** | Wk 1–2 | Loading fix (§8.1); SPF→`-all`; DMARC mailbox+digest live; email footer legal line; AdSense/Perch off funnel; Turnstile ON; sponsored-claims sweep | Cloudflare/Resend access |
| **2. Reposition** | Wk 2–4 | Candidate-first landing + nav + titles/meta (§3.3); careers/job pages on new tokens; honest catalogue triage (real vs retire) | D9/D10 facts |
| **3. Email proof** | Wk 3–5 | `news.` stream split; lists cleaned; seed matrix green; weekly deliverability dashboard | Seed inboxes |
| **4. Candidate rebuild** | Wk 4–8 | 3-step apply; dashboard with next-step state machine; saved jobs/alerts; profile selects | — |
| **5. Tracking + admin** | Wk 5–9 | Events pipeline (§6.2); owner dashboards; admin IA collapse; SQL aggregates | — |
| **6. Money** | Wk 7–12 | Companies/employers schema; Paddle/Stripe checkout; pricing page; employer self-serve posting (review-then-publish); refunds | 🔴 D1/D2 |
| **7. Scale content** | Wk 8–13 | 30+ verified roles with companies/regions/structured pay; sitemap from DB; category/region pages at threshold; JobPosting schema | 🔴 D10 supply |

Explicitly **not** in 90 days: mobile apps, AI matching, full translations beyond fr-CA, dedicated IP (until volume triggers), programmatic SEO sprawl.

---

## 11. Risks & open questions

1. **Job supply is the existential risk.** If current roles are illustrative, the public catalogue must shrink before launch publicity — ads to fake jobs burn trust and ad accounts.
2. Gmail/Yahoo bulk-sender rules (500+/day) impose one-click unsubscribe + spam-rate <0.3% — your outreach volume today is unknown to me; §4 gates cover it.
3. CASL (Canada) is consent-strict: job-alert/marketing sends to Canadians need express or implied consent records — capture `consent_source/at` in events table.
4. UK/EU: PECR/GDPR — Meta pixel/PostHog need consent gating before DE/IE traffic; server events still need a lawful-basis note in Privacy (§Legal page update in Phase 2).
5. Tech-check/native checker (AGENTS.md): keep disclosure + consent wording untouched by the redesign; do not let marketing copy overpromise device detection.
6. Uncommitted working-tree changes exist (10 files) — Phase 1 starts by committing/stashing them deliberately with you; live ≠ local today (title differs).

---

## Appendix — evidence log (12 Dec 2026)

Live: homepage HTML/headers fetched (title/meta old copy; HSTS present; no CSP); JS 324,746 B / CSS 243,227 B timed fetches.
DNS: `Resolve-DnsName` MX/SPF/DMARC/DKIM/BIMI on apex, `send.`, `_dmarc`, `resend._domainkey`, `default._bimi` (absent).
Code: `App.tsx:11-123` lazy+Suspense, `.page-loading` = 0 rules in `index.css` (10,045 lines, 215 KB); `LandingPage.tsx:22-193` employer-first hero/steps; `SiteLayout.tsx:26-67` agency meta/nav; `CandidateApplications.tsx` (733 lines) status/techcheck/assessment logic lines 69-602; `CandidateProfile.tsx:18` free-text form; `tracking.ts` Meta-only 6 events; `email.ts:98-992` single-stream sends, footer without address; `emailDelivery.ts` event taxonomy/retention; `schema.ts` tables + jobs shape; `validators/index.ts` ~114 routes/3,799 lines; `JobsAdmin` live/hidden + free-text compensation; `MailAdmin` 100-recipient cap, no language/segment/test-send discipline found; `generate-sitemap.mjs` static-file sitemap; `public/` images 2.26 MB PNG max.
External (fetched 12 Dec 2026): resend.com/pricing · postmarkapp.com/pricing · paddle.com/pricing · stripe.com/pricing · lemonsqueezy.com (shutdown notice) · jobberman.com homepage benchmark.
Not done (needs your access, §01 file): Resend domain/tracking settings, DMARC report contents, Postmaster reputation, Neon data volumes, prod Turnstile status, per-isolate rate-limit behaviour under load.
