# Cycle2-C2-06 — Schema-hardening verification vs Cycle1-V6 (2026-12-12)

**Mode:** READ-ONLY. No schema/code edits, **no migrations applied, no DB connection**.
**Corpus:** `AUDIT/2026-12-12/CYCLE1_V6_SCHEMA.md`, `workers-api/src/services/schema.ts` (guard),
`workers-api/migrations/021_schema_hardening.sql`, `workers-api/migrate.mjs` (splitter + runner),
`.github/workflows/ci-cd.yml`, `workers-api/src/schema.ts` (new `assessments`/`techCheckTokens`/
`candidateAccounts`), migrations `009`/`011`/`012`/`020`, `artifacts/swiftjob-systems/src/data/jobs.ts` (`Job`).
**Method:** source reading + extracted-logic execution (no DB): the `splitStatements`/
`isEffectivelyEmpty` functions were copied verbatim from `migrate.mjs` and run over all 21 migration
files; a script parsed `REQUIRED_COLUMNS` vs the inline SQL column list and vs the 001–020 SQL text,
and the 009/011/012 column lists vs the new Drizzle blocks. Workers typecheck:
`pnpm exec tsc --noEmit` in `workers-api/` → **exit 0, no diagnostics**.

---

## Verdict table

| # | Cycle1 ref | Item | Verdict | Evidence |
|---|---|---|---|---|
| 1 | V6-02 | Startup-guard column coverage | ✅ **FIXED** (hand-duplicated) | `REQUIRED_COLUMNS` now **35** (was 16): +6 `applications.{meet_link,interview_instructions,meeting_key,background_url,room_link,next_step_delay}`, +9 `jobs` 020 columns, +4 `analytics_events.{event_name,occurred_at,job_slug,actor_key}` (`services/schema.ts:36-72`). Script-verified: const = inline SQL list **35 = 35**, no dupes, no phantom entries; all 35 column names exist in 001–020 SQL. Table guard still 26/26. Residual: still two hand-kept lists (`:36-72` vs `:90-96`) — in sync today, drift hazard unchanged (see FIXABLE_NOW). |
| 2 | V6-07/V6-09 | Migration 021 indexes + salary CHECKs | ✅ **PRESENT & idempotent by construction** | 4× `CREATE INDEX IF NOT EXISTS` (`idx_applications_lower_email` on `lower(email)` — serves `repositories.ts:118 findByEmail`; `idx_jobs_active_posted_date (is_active, posted_date DESC)`; `idx_activities_target_email`; `analytics_events_job_occurred_idx (job_slug, occurred_at)`) + 3× `DO $do$` blocks adding `jobs_salary_min_cents_nonneg_check`, `jobs_salary_max_cents_nonneg_check`, `jobs_salary_range_check` guarded by `pg_constraint (conname, conrelid='jobs'::regclass)` (`021:31-93`). Prerequisite data checks for 015-dedupe and violating salary rows are documented in the file header (`021:5-26`). Caveats: `IF NOT EXISTS` is name-only (a same-named index/constraint with a different definition is silently kept); `ADD CONSTRAINT` validates existing rows, so bad salary data fails that statement fail-fast (earlier indexes in the file stay applied; re-run after fixing data). |
| 3 | V6-10 (splitter) | `migrate.mjs` handles DO blocks | ✅ **FIXED** | New `splitStatements` (`migrate.mjs:36-126`) is a state machine honouring single-quotes (`''` escape), `--` line comments, `/* */` block comments and dollar-quoting (`$$`, `$do$`, `$tag$`). Extracted-logic run over all 21 files: **021 → 7 statements** (16 naive `;`s; the 3 DO blocks each survive as one statement with 3 internal `;`, ending `$do$;`; header-comment `;`s correctly stay in statement 0). Other files where naive `;`-split would break on strings/comments (007, 009, 010, 013, 019, 020) also split cleanly. No unbalanced quote/dollar state in the current corpus. Known limits (none triggered today): double-quoted identifiers and `E'…'` backslash escapes are not tracked. |
| 4 | V6-10 (001/BOM) | 001 `CREATE TYPE` re-run; 009 BOM | ✅ **MITIGATED** | Runner tolerates *only* a "already exists"/42P06 error on a `CREATE TYPE` statement and continues (`migrate.mjs:137-147,162-166`); every other error exits 1 at the first failing statement (`:167-171`). `009_assessments.sql` no longer starts with a BOM (first bytes `2D 2D` = `--`), and the runner strips a leading BOM anyway (`:149`). |
| 5 | V6-01 | CI migration ordering / fail-fast | ✅ **FIXED in CI** | `.github/workflows/ci-cd.yml:175-184`: step *"Apply ordered database migrations (001-021)"* runs **before** `wrangler deploy` (`:186-191`), under `set -euo pipefail`, looping `migrations/*.sql` and invoking `node migrate.mjs "$migration"` per file. Glob is lexical = numeric order for zero-padded 001–021; first failing file stops the step and the deploy. Residuals: bare `node migrate.mjs` still defaults to 001 only (`migrate.mjs:24-29`) — CI is unaffected (explicit arg), manual runs can still mislead; no applied-migrations ledger (by design, relies on idempotency). |
| 6 | V6-03 | `assessments` / `tech_check_tokens` / `candidate_accounts` in Drizzle | ✅ **FIXED, column-for-column exact** | `schema.ts:537-606` adds all three `pgTable`s. vs SQL: **assessments (009, 12 cols)** — `id` uuid PK defaultRandom, `application_id` uuid NN FK→applications cascade, `job_slug`/`track` text NN, `status` text NN default `'in_progress'`, `system_check`/`responses` jsonb NN default `'{}'`, `score`/`max_score` integer nullable, `completed_at` timestamptz nullable, `created_at`/`updated_at` timestamptz NN defaultNow; indexes `idx_assessments_application` (unique) + `idx_assessments_job_slug` match SQL names/semantics. **tech_check_tokens (011, 6 cols)** — `token_hash` text PK, `application_id` uuid NN FK cascade, `created_at` NN defaultNow, `expires_at` timestamptz NN (no default, as SQL), `used_at` nullable, `report` jsonb nullable; index `idx_tech_check_app` matches. **candidate_accounts (012, 4 cols)** — `email` text PK, `password_hash` text NN, `created_at`/`updated_at` NN defaultNow. Script-verified: every SQL column name present in the Drizzle block, types/nullability/defaults match on reading. Services still use raw SQL (comment `schema.ts:534-536`) — drift risk closed, behaviour unchanged. |
| 7 | V6-05 (type half) | Frontend `Job` 020 fields | ✅ **FIXED** | `data/jobs.ts:33-41`: all nine as optional members — `region`, `salaryMinCents`, `salaryMaxCents`, `salaryCurrency`, `salaryPeriod`, `expiresAt` (string; API serialises Date → JSON string ✓), `companyId`, `employerId`, `isFeatured` (boolean, correctly non-nullable vs `NOT NULL DEFAULT false`). `AdminJob extends Job` (`JobsAdmin.tsx:21`) inherits the last three; it re-declares region/salary/expiresAt identically (`:28-33`). Backend write side also wired (`services/jobs.ts:113-115,229-232` company/employer/isFeatured validated, no longer dropped). Frontend typecheck was out of scope (Workers only, per task). |
| 8 | V6-04/V6-09 | Prerequisites before first ordered apply | ⚠ **DOCUMENTED, still operator-owned** | 021's header (`021:5-26`) spells out (a) the duplicate-`(lower(email), job_slug)` check before 015 ever runs where it hasn't, and (b) the violating-salary-rows check before the CHECKs. Nothing in-repo performs either check; with CI fail-fast they now *block the deploy* instead of stranding later migrations silently. Whether 015/021 already ran in production is **unverified** (no DB contacted). |
| 9 | V6-08 (residual) | Representation drift | ℹ️ **UNCHANGED pattern** | Migration-owned indexes (incl. all four new 021 indexes, e.g. `analytics_events_job_occurred_idx`) are still undeclared in `schema.ts`; a Drizzle regeneration would not reproduce them. Harmless under the migrations-own-schema convention; noted for completeness. |
| 10 | — | Workers typecheck | ✅ **PASS** | `pnpm exec tsc --noEmit` in `workers-api/` → exit 0, no diagnostics. |

### Notes on 021 idempotency (detail)

- Re-running 021 is a no-op in steady state: indexes skip by name, each DO block skips when its
  constraint already exists on `jobs`.
- The `pg_constraint` guard is scoped by both `conname` and `conrelid`, so a same-named constraint
  on another table would not suppress the `jobs` one.
- Two *concurrent* runs could race past `NOT EXISTS` and collide on `ADD CONSTRAINT`; CI runs
  serially, so this is not reachable from the deploy path.
- Ordering dependency is real: 021 needs `applications` (001), `activities.target_email` (010),
  `analytics_events` (019) and the `jobs` salary columns (020) to exist. CI glob order guarantees
  this; a standalone out-of-order run of 021 fails (the file header says so, `021:2-3`).
- The CHECK expressions are NULL-tolerant (`salary_min_cents IS NULL OR … >= 0`; range check passes
  when either bound is NULL), matching `normalizeInput`'s optional semantics.

### Notes on the guard (detail)

35/272 columns is still selective coverage, but it now spans every group Cycle1 flagged as hottest:
the full 020 jobs block (a half-applied 020 now fails the guard instead of failing at query time),
the applications next-step/shortlist block, and analytics key columns. The remaining unguarded
columns are the stable core covered by table existence + typecheck.

---

## FIXABLE_NOW

Safe code/CI-only follow-ups (no DDL applied by this cycle; each needs its own edit/test pass):

1. **Kill the guard duplication hazard** (`workers-api/src/services/schema.ts`): generate the inline
   SQL column list from `REQUIRED_COLUMNS`, or add a unit test asserting const ≡ inline list.
   Today they are verified equal (35 = 35); the hazard is only that a future edit to one side
   silently desyncs (phantom-missing or phantom-present columns).
2. **Bare-run footgun** (`workers-api/migrate.mjs:24-29`): make a no-arg run refuse (print usage,
   exit 1) or apply all files in order. CI already passes explicit paths, so this only affects
   manual runs — but those are exactly the runs that misled in V6-01.
3. **Declare the 021 indexes in `schema.ts`** (optional, cosmetic): `idx_applications_lower_email`,
   `idx_jobs_active_posted_date`, `idx_activities_target_email`, `analytics_events_job_occurred_idx`
   — keeps `schema.ts` able to reproduce the full index set (closes the last of V6-08's drift).
4. **Pre-flight checks before the first ordered 001–021 apply** (operator step, queries already in
   `021_schema_hardening.sql:12-16,22-25`): duplicate-`(lower(email), job_slug)` check (V6-04) and
   violating-salary-rows check (V6-09). Do not weaken 021's CHECKs to make them pass.

*Explicitly not done in this cycle: no migration applied, no database contacted, no production
state inspected, no code/schema edits (this report and a temp-dir check script only), Workers
typecheck run and passing.*
