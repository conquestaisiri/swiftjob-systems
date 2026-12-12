# SwiftJob — decisions and access needed

Date: 2026-12-12
Purpose: unblock the 90-day product plan. Each item has a recommended default so work can
start even if you only reply "use the defaults".

---

## A. Decisions only you can make

### D1. Who pays, and for what? (blocks billing)

Recommended default: **candidates are free forever. Employers pay to publish a job.**
Start with a single 30-day job post, then add featured/urgent placement and multi-post packs.

- [ ] Employer pay-per-post
- [ ] Employer subscription (monthly posting allowance)
- [ ] Featured/urgent listing upgrades only
- [ ] Something else: __________

If pay-per-post, choose a launch price hypothesis (we will test it, not carve it in stone):

- [ ] $99 / £79 / C$129 / €89 per 30-day post (recommended starting point)
- [ ] Lower ($49–$69) to seed supply
- [ ] Higher ($149–$249) to signal quality
- [ ] I will decide after seeing employer demand

### D2. Where is the business registered, and where do payouts go? (blocks provider choice)

This determines whether we can use Stripe directly or need a merchant-of-record such as
Paddle or Stripe Managed Payments. (Do **not** choose Lemon Squeezy: it stopped accepting
new sign-ups and shuts down 31 Mar 2027 — verified on lemonsqueezy.com, Dec 2026.)

- Country of incorporation: __________
- Payout bank country: __________
- Currency you want to be paid in: __________
- VAT/GST/sales-tax registrations you already hold: __________

If you are not in a Stripe-supported country, the recommended path is a merchant-of-record
(Paddle at 5% + 50¢, or Stripe Managed Payments at 3.5%) so they handle global tax and
payouts. Do not guess — this is a hard eligibility question.

### D3. Launch languages

Recommended default: **English only at launch, but built properly for four English locales**
(en-US, en-GB, en-CA, en-IE) with locale-aware spelling, dates, numbers, currency and
salary display. Add full translations after the core funnel is stable.

- [ ] Four English locales, no full translations yet (recommended)
- [ ] Add French (Canada) at launch
- [ ] Add Spanish, French, German, Portuguese at launch
- [ ] Other: __________

Which languages must the **admin** be able to use, and which languages must **outbound email**
support at launch? __________

### D4. Currency behaviour

Recommended default: detect country from Cloudflare/`Accept-Language`, default to USD/GBP/CAD/EUR,
let the visitor override, persist the choice, and always show the **original salary currency**
alongside any converted estimate (clearly labelled "approx.").

- [ ] Convert salaries for display, show original too (recommended)
- [ ] Show original currency only
- [ ] Convert only prices (job posts), never salaries
- [ ] Other: __________

### D5. Employer side at launch

Recommended default: **a lightweight employer flow** — employer creates an account, submits a
company profile and job draft, an admin reviews it, the employer pays, and the job publishes.
Do not build a full ATS.

- [ ] Lightweight employer accounts + self-serve posting (recommended)
- [ ] Admin posts every job on the employer's behalf for now
- [ ] Full employer dashboard with candidate pipeline at launch
- [ ] Employers are not part of the launch; candidates only

### D6. What is the "website editor" you mentioned?

The repo has a Jobs editor and a Mail/content editor, but no general page builder. Please point
to the screen (screenshot or route) so we fix the right thing.

- [ ] Jobs editor (`/admin/jobs`)
- [ ] Mail editor (`/admin/mail`)
- [ ] Campaign editor (`/admin/campaigns`)
- [ ] A page builder that is not in this repo
- [ ] Other: __________

### D7. AdSense

Recommended default: **remove AdSense from the landing page, job pages, application flow and
candidate portal.** Ads on a job platform undermine trust and slow the page. If ads must stay,
restrict them to editorial/guide pages only.

- [ ] Remove site-wide (recommended)
- [ ] Keep only on guide/content pages
- [ ] Keep as-is

### D8. Email provider strategy

Recommended default: **keep Resend for transactional email**, add a separate marketing stream on
a dedicated subdomain (e.g. `news.swiftjob.online`), and move to a dedicated IP only when volume
and seed-test evidence justify it. Switching providers is not the first fix — authentication,
list hygiene, content and reputation are.

- [ ] Keep Resend + separate marketing stream (recommended)
- [ ] Move everything to Postmark
- [ ] Move everything to Amazon SES
- [ ] Evaluate after the audit report

### D9. Domain and legal identity

- Primary domain: `swiftjob.online` — keep, or buy `swiftjob.com`? __________
- Registered legal name: __________
- Registered address (required in marketing email footers): __________
- Support hours and response promise: __________
- Are you willing to publish a real company address and entity details? Y/N

### D10. Job supply

This is the existential question. A job platform with no real jobs cannot convert.

- Where will the first 50–100 real roles come from? __________
- Do you have employer agreements, recruiter partnerships, or permission to republish listings? __________
- Which roles and markets are the priority for the first 30 days? __________
- Are the current 95 public roles real, illustrative, or a mix? __________

Rule: never invent pay, clients, benefits, licences or guarantees. If a role is illustrative,
it must be labelled as such and kept out of the public catalogue.

### D11. Tracking and consent

Recommended default: **server-side events in Postgres for the funnel + PostHog (EU or US cloud)
for product analytics, gated by consent in the UK/EU/Canada.** No advertising pixels on private
candidate pages.

- [ ] PostHog + server events (recommended)
- [ ] GA4 + server events
- [ ] Plausible + server events
- [ ] Owner dashboard only, no third-party analytics

### D12. Candidate accounts

Recommended default: **magic link first, optional password second.** No account wall before
applying. Portal access only after email verification. Keep the current security invariants.

- [ ] Magic link + optional password (recommended)
- [ ] Password-first
- [ ] Social login (Google/LinkedIn) at launch
- [ ] Other: __________

---

## B. Access and keys needed

Please provide these as **scoped, revocable credentials** — not your main passwords. Put them in
the repo's ignored `.secrets/` folder or a password manager share, and tell me the names only.

### Critical (needed in week 1)

| # | Access | Why | Scope |
|---|---|---|---|
| 1 | Cloudflare account / API token | DNS, Pages, Worker, R2, Email Routing, analytics | Zone: `swiftjob.online`; Pages/Workers read+deploy; DNS read (write only when we change records) |
| 2 | Resend dashboard + API key | Domain verification, delivery logs, webhooks, suppression | Full account or scoped sending key |
| 3 | Neon Postgres connection string | Schema/query audit, read-only checks | Read-only role preferred; no production writes without approval |
| 4 | GitHub repo access + Actions secrets view | CI/CD, deployment history | Repo admin or maintainer |
| 5 | `dmarc@swiftjob.online` mailbox access | Read DMARC aggregate reports | Read-only |
| 6 | Domain registrar access | Only if we change nameservers/records | Registrar login or transfer approval |

### Deliverability and search (week 1–2)

| # | Access | Why |
|---|---|---|
| 7 | Google Postmaster Tools | Gmail reputation, spam rate, authentication |
| 8 | Microsoft SNDS / JMRP | Outlook reputation and complaint feedback |
| 9 | Google Search Console | Indexing, queries, job-page coverage |
| 10 | Bing Webmaster Tools | Indexing and sitemap |
| 11 | Seed inboxes: Gmail, Outlook, Yahoo, Apple/iCloud, Proton | Inbox-placement test matrix |
| 12 | Blocklist monitoring (Spamhaus, Barracuda, etc.) | Reputation watch |

### Growth and payments (week 3–6)

| # | Access | Why |
|---|---|---|
| 13 | Google Ads / Meta Ads accounts (if running) | Conversion tracking, UTM conventions |
| 14 | Analytics account (PostHog/GA4) | Funnel and retention |
| 15 | Payment provider account (Paddle — recommended MoR — or Stripe/Stripe Managed Payments) | Billing, tax, payouts. Lemon Squeezy is excluded: no new sign-ups, shutdown 31 Mar 2027 |
| 16 | Business/tax details | Invoices, receipts, legal footers |
| 17 | Brand asset licences / photographer releases | Real photography without legal risk |

### Content and operations

| # | Access | Why |
|---|---|---|
| 18 | Real job data / employer contacts | Catalogue expansion |
| 19 | Company facts sheet (legal name, address, team, support hours) | Honest trust copy |
| 20 | Existing customer/candidate permissions | Testimonials and case studies, only with consent |

---

## C. What I will not do without explicit approval

- Deploy to production
- Apply a database migration
- Send real email to a real candidate or employer
- Change DNS records
- Charge a card or create a live payment
- Delete or rewrite existing candidate/application data
- Run or install the Windows checker

---

## D. Fastest way to unblock

Reply with a single message containing:

1. D1 choice + price
2. D2 country/entity/payout currency
3. D3 languages
4. D4 currency behaviour
5. D5 employer flow
6. D10 job supply answer
7. The access items you can provide now (numbers are enough)

Everything else can use the recommended default.
