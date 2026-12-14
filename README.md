<p align="center"><a href="https://github.com/conquestaisiri1"><img src="https://raw.githubusercontent.com/conquestaisiri1/.github/main/assets/voed-mark.webp" alt="VOED geometric mark" width="72"></a></p>
<p align="center"><a href="https://github.com/conquestaisiri1">A project by VOED — Virtual Operating Ecosystem &amp; Distribution</a></p>

# SwiftJob

Candidate-first remote hiring platform. Candidates browse roles, apply, verify
their email, complete a required technical check (plus a separate role
assessment once shortlisted), and track everything in their portal. Employers
post roles via `/for-employers`; referrals are a secondary, account-owned
channel. A full admin panel operates applications, jobs, mail, campaigns and
referrals.

## Architecture (live)

```
Browser SPA (React/Vite)   artifacts/swiftjob-systems
        │  same-origin /api/* (VITE_API_URL empty by default)
        ▼
Cloudflare Pages worker     public/_worker.js (shipped in dist/public)
        │  serves the SPA, reverse-proxies /api/* to the Worker
        ▼
Hono Worker (API)           workers-api                 → deploy: wrangler
        ├─ Neon Postgres   drizzle-orm (+ migrations/)
        ├─ Cloudflare R2   resume storage
        └─ Resend          transactional + outreach email
```

The legacy Express backend in `artifacts/api-server` is **retired** — it is not
deployed, not proxied, and only kept for reference. Do not run its dev server
for live work.

## Development

```bash
pnpm install

# 1) API on :8787 (workers-api package.json: `dev` → wrangler dev; needs .dev.vars)
pnpm dev:api                              # or: cd workers-api && pnpm dev

# 2) SPA (separate shell; root `dev` → dev:web → vite, PORT env, default :5173,
#    /api proxied to http://localhost:8787, override VITE_API_PROXY_TARGET)
pnpm dev
```

Notes: `workers-api/.dev.vars` is local-only (see `.dev.vars.example` for the
full variable list); never commit it. The frontend `dev` script is
`vite --config vite.config.ts --host 0.0.0.0`; `build` runs
`scripts/generate-sitemap.mjs` first (`prebuild`), then `vite build` into
`dist/public`.

Useful checks:

```bash
pnpm typecheck                                    # libs + artifacts + scripts
pnpm --filter swiftjob-workers-api run typecheck  # Worker (tsc --noEmit)
pnpm --filter @workspace/swiftjob-systems run typecheck
node scripts/check-encoding.mjs                   # mojibake + UTF-8 BOM guard
```

## Database

Migrations live in `workers-api/migrations/` and are applied manually, in
order, with `node workers-api/migrate.mjs <file>` from `workers-api/` (needs
`DATABASE_URL`). There is no applied-version tracking yet: each file is
idempotent except `001`, whose `CREATE TYPE` assumes a fresh database. A bare
`node migrate.mjs` run applies `001` only — always pass each file explicitly,
e.g.:

```bash
cd workers-api
for f in migrations/0*.sql; do node migrate.mjs "$f"; done   # 001 → 021, in order
```

Apply order (001–021):

```
001_init.sql                          012_candidate_accounts.sql
002_shortlist_meet.sql                013_application_idempotency.sql
003_shortlist_key.sql                 014_candidate_referrals_and_rewards.sql
004_referrals.sql                     015_prevent_duplicate_application_per_role.sql
005_referrals_drift.sql               016_role_application_questions.sql
006_contacts.sql                      017_email_unsubscriptions.sql
007_next_step.sql                     018_email_delivery_events.sql
008_campaigns.sql                     019_analytics_events.sql
009_assessments.sql                   020_companies_employers_billing.sql
010_footprints_activities.sql         021_schema_hardening.sql
011_tech_checks.sql
```

Before the first ordered run on an existing database, check the two
prerequisites documented at the top of `021_schema_hardening.sql`: duplicate
`(lower(email), job_slug)` applications would fail `015`, and violating salary
rows would fail `021`'s CHECK constraints. Resolve those explicitly first;
do not weaken the migrations.

The Worker performs a read-only schema guard once per isolate
(`workers-api/src/services/schema.ts`) and fails clearly when required tables
or columns are missing; it never changes schema during a request. Migrations
are the only schema-write contract and must be applied **before** routing
traffic to a new deployment. CI auto-applies `001`–`021` in order
(fail-fast) before deploying the Worker; on an existing database, run the
015-duplicate and salary-violation pre-flight queries first (see the
comments above the CI migration step and in migration `021`).

## Environment variables

Required Worker secrets: `DATABASE_URL`, `RESEND_API_KEY`, `EMAIL_FROM`,
`HR_EMAIL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
Optional: `SUPPORT_EMAIL` (defaults to `HR_EMAIL`), `ADMIN_USERNAME`,
`RESEND_WEBHOOK_SECRET`, `TURNSTILE_SECRET_KEY` (in production the API
fails closed when it is unset; set `NODE_ENV=development` only for local dev).

Email sender streams (both optional; when blank/unset they fall back to
`EMAIL_FROM`, and the address must be on a verified `swiftjob.online` domain):

- `EMAIL_FROM_TRANSACTIONAL` — magic links, application confirmations/status,
  technical-check mail.
- `EMAIL_FROM_OUTREACH` — referral invitations and admin custom mail.
- `EMAIL_POSTAL_ADDRESS` — real postal address rendered in the shared email
  footer only when set; leave blank to omit it entirely (never invent one).

`FRONTEND_URL` and the `R2_BUCKET` binding come from `workers-api/wrangler.toml`,
not secrets. See `workers-api/.dev.vars.example` for local development values.

## Analytics

First-party, server-side events (no third-party pixels for candidates):

- `POST /api/analytics/events` — public ingestion into `analytics_events`
  (migration `019`). `actor_key` stores a SHA-256 hash only; raw email
  addresses are never stored.
- `GET /api/admin/analytics/summary` — admin-only aggregate summary feeding
  the Overview insights panel.

## Deploy (CI)

`.github/workflows/ci-cd.yml` (on push to `main`/`develop`):

- TypeCheck: libs (`pnpm run typecheck:libs`), Worker
  (`pnpm exec tsc --noEmit` in `workers-api/`), frontend
  (`pnpm exec tsc -p tsconfig.json --noEmit` in `artifacts/swiftjob-systems/`).
- Pages build: `artifacts/swiftjob-systems` (`pnpm run build`).
- Worker deploy (main only): applies migrations `001`-`021` in order
  (fail-fast), then `pnpm exec wrangler deploy` in `workers-api/` and sets
  the required secrets listed above (plus `ADMIN_USERNAME` /
  `RESEND_WEBHOOK_SECRET` when present, and — only when the matching GitHub
  secrets are set — `EMAIL_FROM_TRANSACTIONAL`, `EMAIL_FROM_OUTREACH`,
  `EMAIL_POSTAL_ADDRESS`, `SUPPORT_EMAIL`).
- Pages deploy (main only):
  `pnpm --dir workers-api exec wrangler pages deploy ../artifacts/swiftjob-systems/dist/public --project-name=swiftjob-systems`.

A successful build does not mean migrations were applied — apply the ordered
set above before deploying.

## Public & candidate surfaces

- Public: `/` landing · `/careers` · `/careers/category/:department`
  (programmatic category landing) · `/careers/:slug` apply ·
  `/careers/apply/success` · `/for-employers` (employer pricing/posting) ·
  `/assessment` · `/campaign/:slug` · `/privacy` · `/terms` · `/login`
  candidate magic-link sign-in (+ `/login/confirm`)
- Candidate portal: `/candidate/applications` (status, technical check, role
  assessment once shortlisted, resume, private room), `/candidate/profile`
  (editable candidate profile), and `/candidate/referrals` (account-owned
  links with role-based $40–$100 rewards and pending/paid tracking, shared
  publicly at `/r/:code`)
- Referral briefings (secondary): `/referral/:code` private briefing
- Admin: `/admin` — Overview (incl. analytics insights), Applications
  (+ Skills Check tab), Jobs, Referrals (send/content editor), Referral
  rewards (verify hires and approve payouts), Mail, Contacts, Campaigns,
  Activity, Settings
