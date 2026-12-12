# SwiftJob

Job board + referral recruiting platform: public careers site, candidate
portal, private referral briefings, and a full admin panel.

Live architecture, run/deploy and migration instructions live in `README.md`
(read it first), with repo rules in `AGENTS.md`. The legacy Express backend
(`artifacts/api-server`) is retired and is not deployed. Do not run the
`@workspace/api-server` commands from older revisions of this file.

## Architecture (live)

```
Browser SPA (React/Vite)  artifacts/swiftjob-systems
        │  same-origin /api/* (VITE_API_URL empty by default)
        ▼
Cloudflare Pages proxy     artifacts/swiftjob-systems/functions/api/[[path]].js
        ▼
Hono Worker (API)          workers-api                 → deploy: wrangler
        ├─ Neon Postgres   drizzle-orm (+ migrations/)
        ├─ Cloudflare R2   resume storage
        └─ Resend          transactional email
```

- Frontend: React/Vite SPA in `artifacts/swiftjob-systems` (`src/pages`,
  `src/data/jobs.ts` static fallback + `Job` type, `scripts/` build helpers).
  The frontend `build` runs a `prebuild` step
  (`scripts/generate-sitemap.mjs`) that regenerates `public/sitemap.xml`.
- API: Hono Worker in `workers-api` (`src/index.ts`, `src/schema.ts` Drizzle,
  `src/services/`, `migrations/`). Shared role prompts/content live in `shared/`.
- Data/email: Neon Postgres via Drizzle, resumes in Cloudflare R2,
  transactional email via Resend (`workers-api/src/services/email.ts`).

## Run & Operate

```bash
pnpm install

# API on :8787 (wrangler dev; needs workers-api/.dev.vars: DATABASE_URL, etc.)
pnpm dev:api        # = pnpm --filter swiftjob-workers-api run dev

# SPA on :5173 (separate shell; vite proxies /api → :8787)
pnpm dev            # = pnpm --filter @workspace/swiftjob-systems run dev

# Typechecks
pnpm --filter @workspace/swiftjob-systems run typecheck
pnpm --filter swiftjob-workers-api run typecheck

# Build / deploy
pnpm build          # root: typecheck + build all packages
pnpm deploy:api     # = wrangler deploy in workers-api

# Encoding check (no mojibake) + jobs fallback neutralizer (dry-run first)
node scripts/check-encoding.mjs
node artifacts/swiftjob-systems/scripts/neutralize-templated-jobs.mjs --dry-run
```

Worker secrets (see `README.md` Deploy): `DATABASE_URL`, `RESEND_API_KEY`,
`EMAIL_FROM`, `HR_EMAIL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
Optional: `SUPPORT_EMAIL`, `TURNSTILE_SECRET_KEY` (production fails closed
when unset; local dev needs `NODE_ENV=development` in `.dev.vars`).

## Database

Migrations are ordered, additive SQL in `workers-api/migrations/`, applied
manually with `node workers-api/migrate.mjs <file>` (each file idempotent
except `001`, whose `CREATE TYPE` assumes a fresh DB). Update the Drizzle
schema and the startup schema guard together with any schema change. The
Worker's schema guard is read-only and never writes schema during a request.
Do not apply migrations to production while developing or typechecking.

## Candidate-first identity (see `AGENTS.md`)

- An application may be submitted before account creation. Never create or
  update a candidate profile from an unverified application email; bind
  portal access only after the candidate verifies that address.
- Keep each application self-contained (its own answers and resume copy);
  never expose another candidate's data via profile reuse, portal, or email.
- The technical check is separate from a role assessment. A role assessment
  is available only after an authorized admin advances the application to
  `Shortlisted` — enforced in the UI and every read/write API.
- Application status, technical-check completion, assessment progress, and
  next-step instructions stay distinct in the portal and admin timeline.
- A technical-check report is accepted only through its short-lived, one-use
  token bound to that application. Keep device/system specs out of email.

## Gotchas

- Job content honesty (`AGENTS.md`): never invent compensation, client names,
  licences, benefits, or guarantees. The static fallback in
  `src/data/jobs.ts` carries templated pay bands (owner-verify; the jobs API
  is the source of truth); the neutralizer script above only de-hypes exact
  audit-flagged benefit strings and removes explicitly mismatched tools.
- The frontend `Job` type includes the optional migration-020 structured
  fields (`region`, `salaryMinCents`, `salaryMaxCents`, `salaryCurrency`,
  `salaryPeriod`, `expiresAt`, `companyId`, `employerId`, `isFeatured`) as
  types only; fallback rows do not populate them.
- A successful local build does not mean database migration, email delivery,
  or deployment succeeded. Do not deploy, migrate production, send real test
  email, or change production data unless explicitly asked.
