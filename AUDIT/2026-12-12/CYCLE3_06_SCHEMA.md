# Cycle3-C3-06 — Schema re-verification after G6 vs Cycle2-C2-06 (2026-12-12)

**Mode:** READ-ONLY. **No DB contact, no migrations applied, no code/schema edits.**
Only this report was written in-repo; scratch scripts/copies lived under
`%TEMP%/opencode/cycle3-06-*` (outside the repo).
**Corpus:** `AUDIT/2026-12-12/CYCLE2_06_SCHEMA.md`, `scripts/check-schema-guard.mjs`,
`workers-api/src/services/schema.ts` (startup guard), `workers-api/src/schema.ts` (Drizzle),
`workers-api/migrations/021_schema_hardening.sql` (+ all 21 migration files for the splitter),
`workers-api/migrate.mjs`, `.github/workflows/ci-cd.yml`.
**Method:** `node scripts/check-schema-guard.mjs` on the real tree; negative drift tests in a
temp copy (2 mutations + restore); extracted-logic execution of `splitStatements`/
`isEffectivelyEmpty` and of the bare-run file-listing loop over all 21 files (no DB — the
runner's `neon()` call was never reached); source inspection of index expressions and CI step.

---

## Verdict table

| # | Cycle2 ref | Item | Verdict | Evidence (Cycle3) |
|---|---|---|---|---|
| 1 | C2-01 / FIXABLE_NOW-1 | Guard `REQUIRED_COLUMNS` 35 parity | ✅ **FIXED (parity), ⚠ script unwired** | Real tree: `Schema-guard check passed: REQUIRED_COLUMNS (35) matches inline SQL list (35); all 26 required tables have a CREATE TABLE across 21 migration file(s).` exit 0. Count by hand from `services/schema.ts:36-72`: applications 11 + jobs 11 + referrals 1 + footprints 1 + email_delivery_events 4 + email_provider_suppressions 3 + analytics_events 4 = 35; inline SQL `:90-96` enumerates the same 35 per-table. Negative drift (temp copy): baseline exit 0 → Drift-A (drop `'is_featured'` from inline SQL only) exit 1 `columns in REQUIRED_COLUMNS but missing from inline SQL list: jobs.is_featured` → Drift-B (rename const `jobs.region`→`jobs.region_X`) exit 1 `… jobs.region_X` → restored exit 0. Script also fails closed on unparseable/empty lists and dupes (`check-schema-guard.mjs:33-41,61-82`) and checks every `REQUIRED_TABLES` entry has a `CREATE TABLE` in some migration (`:127-139`). Residual: the two hand-kept lists still exist in source, and the script is **not wired into CI or package.json** (repo-wide grep for `check-schema-guard` hits only the script's own header comment) — drift is now *detectable on a manual run*, not *prevented on merge*. |
| 2 | C2-02 / C2-09 / FIXABLE_NOW-3 | Migration 021 indexes vs `schema.ts` declarations | ✅ **FIXED** (all 4 now declared, exact) | See index table below. C2's residual "021 indexes undeclared in `schema.ts`" is closed. Name-only `IF NOT EXISTS` caveat from C2 unchanged (`021:31-44`). |
| 3 | C2-02 | 021 salary CHECKs | ✅ **PRESENT, unchanged** | 3× `DO $do$` blocks guarded by `pg_constraint (conname, conrelid='jobs'::regclass)` adding `jobs_salary_min_cents_nonneg_check`, `jobs_salary_max_cents_nonneg_check`, `jobs_salary_range_check` (`021:49-93`); NULL-tolerant expressions as in C2. |
| 4 | C2-03 | `migrate.mjs` splitter (`DO` blocks) | ✅ **FIXED, re-verified on all 21** | Extracted-logic run: every file parses with no unbalanced state; 021 → **7 smart statements vs 17 naive `;`** — 4 indexes + 3 DO blocks, each DO block intact and ending `$do$;`. Files where naive split breaks also clean: 007 smart 4/naive 6, 009 4/6, 010 6/8, 013 4/6, 019 5/7, 020 5/7. Full per-file counts below. Known limits unchanged (double-quoted identifiers, `E'…'` escapes untracked; none triggered in corpus). |
| 5 | C2-04 | 001 `CREATE TYPE` re-run; 009 BOM | ✅ **MITIGATED, unchanged** | Source re-inspected: duplicate-type tolerance only for `CREATE TYPE` + 42P06/"already exists" (`migrate.mjs:150-160,180-184`); leading BOM stripped (`:168`); all other errors exit 1 at first failing statement (`:185-190`). |
| 6 | C2-05 | CI migration ordering / fail-fast / secrets | ✅ **FIXED in CI; failure blocks deploy** | `ci-cd.yml:175-184`: step *"Apply ordered database migrations (001-021)"* runs **before** *"Publish Worker with wrangler"* (`:186-191`, `pnpm exec wrangler deploy`). Secrets env **present**: `DATABASE_URL: ${{ secrets.DATABASE_URL }}` (`:178`). `set -euo pipefail` (`:180`) + per-file `node migrate.mjs "$migration"` loop (`:181-184`); no `continue-on-error` on the step/job (full-file read). Because steps run sequentially in one job, a nonzero migration step fails the job and the deploy step never runs; `migrate.mjs` itself exits 1 on first bad statement (`:189`), and a missing/empty `DATABASE_URL` secret fails closed at `migrate.mjs:22-27` before any deploy. Glob lexical = numeric for zero-padded 001–021. |
| 7 | C2-05 residual / FIXABLE_NOW-2 | `migrate.mjs` bare-run footgun (was: no-arg = 001 only) | ✅ **FIXED** | No-arg now lists **all** `migrations/*.sql` sorted and applies each in order, exiting 1 if none found (`migrate.mjs:34-43`; header `:4-6` documents it). Extracted-logic replication (DB untouched): `files=21`, `001_init.sql … 021_schema_hardening.sql`, lexical==numeric `001-021: true`. CI unaffected either way (explicit per-file arg). |
| 8 | C2-06 | `assessments`/`tech_check_tokens`/`candidate_accounts` in Drizzle | ✅ **FIXED, unchanged** | Blocks still present at `schema.ts:556-618`; C2's column-for-column check stands (not re-litigated — out of Cycle3-06 scope items). |
| 9 | C2-08 | Prerequisites before first ordered apply (015 dedupe, violating salary rows) | ❌ **STILL-BROKEN / operator-owned** | `021:5-26` still documents both pre-flight queries; nothing in-repo runs them; production DB state **unverified** (no DB contacted this cycle). With CI fail-fast they now block the deploy rather than stranding later migrations silently — but they remain a manual gate before the first ordered 001–021 apply on any DB where 015/021 have not run. |
| 10 | C2-09 | Representation drift beyond 021 | ℹ️ **PARTIALLY FIXED** | The four 021 indexes are now declared (row 2). Other migration-only index declarations remain whatever they were in C2; declarations are type-level only (migrations still own the applied schema — declaring an index in `schema.ts` does not create it at runtime). |

### 021 index declarations: `schema.ts` vs migration SQL (names / order / expressions)

| Index | Migration 021 SQL | `workers-api/src/schema.ts` | Match? |
|---|---|---|---|
| `idx_applications_lower_email` | `ON applications (lower(email))` (`021:31-32`) | `index("idx_applications_lower_email").on(sql\`lower(${table.email})\`)` (`:67`) | ✅ same name; single expression `lower(email)` |
| `idx_jobs_active_posted_date` | `ON jobs (is_active, posted_date DESC)` (`021:35-36`) | `index("idx_jobs_active_posted_date").on(table.isActive, table.postedDate.desc())` (`:158`) | ✅ same name; order `is_active` ASC then `posted_date DESC` |
| `idx_activities_target_email` | `ON activities (target_email)` (`021:39-40`) | `index("idx_activities_target_email").on(table.targetEmail)` (`:397`) | ✅ same name; single column |
| `analytics_events_job_occurred_idx` | `ON analytics_events (job_slug, occurred_at)` (`021:43-44`) | `index("analytics_events_job_occurred_idx").on(table.jobSlug, table.occurredAt)` (`:482`) | ✅ same name; order `job_slug`, `occurred_at` |

Note: `posted_date` is a `text` column (`schema.ts:121`), so `DESC` is lexicographic in both
SQL and declaration — identical semantics, no new mismatch introduced by the declaration.
C2 caveats stand: `CREATE INDEX IF NOT EXISTS` is name-only (a same-named index with a
different definition is silently kept), and the salary `ADD CONSTRAINT` validates existing
rows fail-fast.

### Splitter extracted-logic results (all 21 files)

`smart` = statements after `splitStatements` + `isEffectivelyEmpty` filter; `naive` = raw `;` count.

| File | smart | naive `;` | | File | smart | naive `;` |
|---|---|---|---|---|---|---|
| 001_init | 10 | 11 | | 012_candidate_accounts | 1 | 2 |
| 002_shortlist_meet | 2 | 3 | | 013_application_idempotency | 4 | 6 |
| 003_shortlist_key | 1 | 2 | | 014_candidate_referrals_and_rewards | 13 | 14 |
| 004_referrals | 5 | 6 | | 015_prevent_duplicate_application | 1 | 2 |
| 005_referrals_drift | 17 | 18 | | 016_role_application_questions | 2 | 3 |
| 006_contacts | 4 | 5 | | 017_email_unsubscriptions | 1 | 2 |
| 007_next_step | 4 | 6 | | 018_email_delivery_events | 3 | 4 |
| 008_campaigns | 7 | 8 | | 019_analytics_events | 5 | 7 |
| 009_assessments | 4 | 6 | | 020_companies_employers_billing | 5 | 7 |
| 010_footprints_activities | 6 | 8 | | **021_schema_hardening** | **7** | **17** |
| 011_tech_checks | 2 | 3 | | | | |

021 statements in order: 4× `CREATE INDEX` (above), then 3× `DO $do$ … $do$;` salary CHECKs.
Every statement in every file ends with `;`; no file left the splitter in an unbalanced
quote/comment/dollar state.

---

## FIXED

- Guard parity 35 = 35 verified by script (exit 0) and by negative drift tests in a temp copy (both directions exit 1; restore exit 0).
- All four 021 indexes declared in `schema.ts` with matching names, column order, and expressions — `lower(email)` and `postedDate.desc()` included.
- `migrate.mjs` splitter re-verified over all 21 files (021: 7 statements, DO blocks intact).
- Bare-run footgun fixed: no-arg `node migrate.mjs` now applies all 21 files in lexical=numeric order (`migrate.mjs:34-43`), replicated without DB contact.
- CI migration step: ordered before `wrangler deploy`, `DATABASE_URL` secret env present (`ci-cd.yml:178`), `set -euo pipefail`, no `continue-on-error` — a migration failure blocks the deploy.

## STILL-BROKEN

- **Pre-flight gates before first ordered apply are still operator-owned and unverified** (C2 row 8): duplicate-`(lower(email), job_slug)` check before 015 and violating-salary-rows check before 021's CHECKs are documented in `021:5-26` but run by nothing in-repo; whether 015/021 already ran in production is unknown without DB contact.
- **Guard script exists but is not enforced**: `scripts/check-schema-guard.mjs` is referenced nowhere in CI (`ci-cd.yml`) or `package.json`, so the hand-duplicated const/inline lists in `services/schema.ts` can still drift on a normal merge — the check only fires when someone runs it manually.
- Residual by-design caveats (unchanged, low risk): `IF NOT EXISTS` index checks are name-only; splitter does not track double-quoted identifiers or `E'…'` escapes (none triggered in the current 21 files); no applied-migrations ledger (relies on idempotency).

## FIXABLE_NOW

Safe code/CI-only follow-ups (no DDL applied by this cycle; each needs its own edit/test pass):

1. **Wire the guard check into CI** (`.github/workflows/ci-cd.yml` typecheck job, or a `package.json` script invoked there): `node scripts/check-schema-guard.mjs`. Today it passes and its negative tests pass, but nothing runs it automatically (C2 FIXABLE_NOW-1, partially done). Alternatively generate the inline SQL list from `REQUIRED_COLUMNS` to kill the duplication outright — the script then becomes a belt-and-braces assertion.
2. **Pre-flight checks before the first ordered 001–021 apply** (operator step; queries already in `021_schema_hardening.sql:12-16,22-25`): duplicate-`(lower(email), job_slug)` and violating-salary-rows. Do not weaken 021's CHECKs to make them pass. (Not code — listed here because C2 carried it as FIXABLE_NOW-4 and it remains open.)

*Explicitly not done in this cycle: no migration applied, no database contacted, no production state inspected, no code/schema edits (this report, %TEMP% scratch scripts, and a temp-dir copy for drift tests only). The working tree was already dirty from prior cycles/G6 before this verification; this cycle added no in-repo changes besides this file.*
