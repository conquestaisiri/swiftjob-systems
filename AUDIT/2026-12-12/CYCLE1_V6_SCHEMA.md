# Cycle1-V6 — DB schema consistency audit: migrations 001–020 vs Drizzle vs startup guard vs frontend `Job` (2026-12-12)

**Mode:** READ-ONLY. No edits to schema/code/migrations, no migrations applied, no DB connection.
**Corpus:** `workers-api/migrations/001_init.sql` … `020_companies_employers_billing.sql` (20 files),
`workers-api/src/schema.ts` (531 lines), `workers-api/src/services/schema.ts` (startup guard),
`artifacts/swiftjob-systems/src/data/jobs.ts:10-32` (frontend `Job`), plus consuming code:
`workers-api/src/services/jobs.ts`, `workers-api/src/repositories.ts`, `workers-api/src/index.ts`
(analytics queries), `artifacts/swiftjob-systems/src/pages/Admin/JobsAdmin.tsx`,
`artifacts/swiftjob-systems/src/lib/structuredData.ts`, `workers-api/migrate.mjs`,
`.github/workflows/ci-cd.yml`, legacy `lib/db/src/schema/*`.
**Method:** a Node script (session temp dir, not committed) built the cumulative SQL schema from all
20 migrations (CREATE TABLE + ALTER ADD COLUMN, balanced-paren parsing), parsed every `pgTable` in
both Drizzle schemas, parsed `REQUIRED_TABLES`/`REQUIRED_COLUMNS`, all SQL indexes and the frontend
`Job`/`AdminJob`/`NormalizedJob` interfaces, then diffed names/types/nullability/uniqueness/indexes.
Encoding was checked with strict (`fatal:true`) UTF-8 decoding of every migration + the three TS
files. Workers typecheck: `tsc --noEmit` in `workers-api/` → **exit 0, no output**.

---

## Executive verdict: CONDITIONAL PASS — core schema is exact, coverage and deployment path are not

- **The 23 Drizzle tables match the cumulative SQL exactly** — every column name, SQL type
  (`text`/`uuid`/`integer`/`boolean`/`timestamptz`/`jsonb`/`text[]`/`application_status`), and
  nullability agrees. The only representation difference is `applications.submission_key`
  (Drizzle `.unique()` vs SQL partial unique index — behaviourally equivalent, §2).
- **3 of 26 SQL tables have no Drizzle definition at all** (`assessments`, `tech_check_tokens`,
  `candidate_accounts`). They work today via raw SQL, verified column-compatible, but nothing
  type-checks them and a Drizzle-driven regeneration would not reproduce them (§2, V6-03).
- **The startup guard covers 26/26 tables but only 16/272 columns (5.9%)**, and the entire
  migration-020 jobs block is unchecked — a half-applied 020 passes the guard, then every job
  query fails at runtime (§4, V6-02).
- **The automated deploy path applies only migrations 017+018.** 001–016, 019 and 020 have no
  automated step and no in-repo runbook; `migrate.mjs` bare-run applies 001 only (§7, V6-01).
- **Frontend `Job` carries none of the nine 020 structured columns**; three of them
  (`companyId`, `employerId`, `isFeatured`) are write-dead end-to-end (§5, V6-05).
- Encoding is clean (all strict-UTF-8 valid, §8) and the Workers typecheck passes (§9).

---

## 1. Corpus inventory

| Layer | Tables | Columns |
|---|---|---|
| Cumulative SQL (001–020) | 26 | 272 |
| `workers-api/src/schema.ts` (Drizzle) | 23 | 250 |
| `lib/db/src/schema/*` (legacy, api-server) | 4 tables in 3 files (`applications`, `jobs`, `magic_tokens`, `candidate_sessions`) | — (stale, §2) |
| Startup guard `REQUIRED_TABLES` | 26 | — |
| Startup guard `REQUIRED_COLUMNS` | — | 16 |

SQL-only tables and their columns: `assessments` (009, 12 cols), `tech_check_tokens` (011, 6 cols),
`candidate_accounts` (012, 4 cols) = 22 columns; 250 + 22 = 272 ✓. Indexes in SQL: **36**
(4 unique, 2 of them partial-expression); Drizzle declares 6 of them (§6).

## 2. Table & column consistency (SQL cumulative vs `workers-api/src/schema.ts`)

**Every Drizzle table has a migration; the converse fails for 3 tables.**

| Table | SQL source | Drizzle | Guard | Columns |
|---|---|---|---|---|
| applications | 001 + 002,003,007,008,013,014,016 | ✓ | ✓ | 35 — match except `submission_key` uniqueness representation (below) |
| jobs | 001 + 014,016,020 | ✓ | ✓ | 34 — exact match incl. all 020 columns |
| magic_tokens, candidate_sessions | 001 | ✓ | ✓ | exact |
| referrals, referral_content, referral_settings | 004 (+005 drift cols) | ✓ | ✓ | exact (referrals 22 cols) |
| referral_clicks | 005 | ✓ | ✓ | exact |
| contacts | 006 | ✓ | ✓ | exact |
| campaigns, campaign_visits | 008 | ✓ | ✓ | exact |
| footprints, activities | 010 | ✓ | ✓ | exact |
| candidate_profiles, candidate_referral_links, candidate_referrals | 014 | ✓ | ✓ | exact |
| email_unsubscriptions | 017 | ✓ | ✓ | exact |
| email_delivery_events, email_provider_suppressions | 018 | ✓ | ✓ | exact |
| analytics_events | 019 | ✓ | ✓ | exact (18 cols, 4 indexes declared both sides) |
| companies, employers, billing_orders | 020 | ✓ | ✓ | exact |
| **assessments** | **009** | **✗ missing** | ✓ | **12 cols SQL-only** |
| **tech_check_tokens** | **011** | **✗ missing** | ✓ | **6 cols SQL-only** |
| **candidate_accounts** | **012** | **✗ missing** | ✓ | **4 cols SQL-only** |

- **Sole column-level mismatch in the 23 shared tables:** `applications.submission_key` —
  SQL: nullable column + partial `CREATE UNIQUE INDEX … WHERE submission_key IS NOT NULL` (013);
  Drizzle: `.unique()` (`schema.ts:58`). Postgres treats NULLs as distinct by default, so multiple
  NULLs are allowed either way — equivalent today, but a `drizzle-kit` regeneration from
  `schema.ts` would emit a plain UNIQUE constraint with a different name/shape (V6-08).
- **Enum:** `application_status` values `New/Reviewing/Shortlisted/Rejected/Hired` are identical
  in 001 and `schema.ts:16-22` ✓.
- **Foreign keys / ON DELETE** match on every shared table (set-null: `jobs.company_id/employer_id`,
  `employers.company_id`, `billing_orders.company_id/job_id`, `candidate_referrals.application_id`;
  cascade: `referral_clicks.referral_id`, `campaign_visits.campaign_id`; no-action:
  `billing_orders.employer_id` ✓ both sides).
- **Defaults** match where both sides declare them (arrays `[]`≡`'{}'`, `'[]'::jsonb`, `'New'`,
  `'Pending'`, `status='ok'`, `false` flags, `''` names). SQL-only defaults: `referral_settings.id
  DEFAULT 1` (Drizzle requires the caller to supply `id=1`; the repository always does).
- **SQL-only CHECKs (7), none representable in the Drizzle column defs** — an established pattern
  (documented at `schema.ts:469-472` for billing `provider`): `referral_settings.id=1` (004),
  `jobs.referral_reward_cents BETWEEN 4000 AND 10000` (014, app-validated at `services/jobs.ts:147`),
  `candidate_referrals.reward_cents` range (014, repo-clamped), `email_provider_suppressions.reason
  IN ('permanent_bounce','spam_complaint')` (018), `billing_orders.provider IN ('paddle','stripe')`,
  `amount_cents>=0`, `period_days>0` (020). Note `jobs.salary_min_cents/salary_max_cents` have **no
  CHECK anywhere** — non-negativity and min≤max exist only in `normalizeInput` (V6-09).
- **`updated_at` has no DB trigger in any migration**; both schemas rely on app code to set it
  (repositories do; raw-SQL assessments writes set it manually ✓). Consistent, but raw-SQL writers
  must remember (V6-12).

### The 3 SQL-only tables vs their raw-SQL consumers (verified compatible today)

| Table (migration) | Columns | Consumer(s) | Verdict |
|---|---|---|---|
| `assessments` (009) | id, application_id FK cascade, job_slug, track, status (`'in_progress'`), system_check jsonb, responses jsonb, score int, max_score int, completed_at, created_at, updated_at | `services/assessments.ts` raw SQL | All selected/inserted columns exist; `ON CONFLICT (application_id)` correctly relies on `idx_assessments_application` unique index ✓ |
| `tech_check_tokens` (011) | token_hash PK, application_id FK cascade, created_at, expires_at, used_at, report jsonb | `services/techcheck.ts` raw SQL (incl. `SELECT *`) | All referenced columns exist ✓ |
| `candidate_accounts` (012) | email PK, password_hash, created_at, updated_at | `services/auth.ts` raw SQL | All referenced columns exist ✓ |

Risk is not current breakage but drift: no compile-time check ties these services to 009/011/012.

### Legacy second schema (`lib/db/src/schema/*`, used by `artifacts/api-server` via `@workspace/db`)

Pre-002 snapshot: `applications` is missing 11 later columns (`meet_link`,
`interview_instructions`, `meeting_key`, `background_url`, `room_link`, `next_step_delay`,
`campaign_slug`, `submission_key`, `job_slug`, `referral_code`, `role_answers`); `jobs` is missing
12 (`referral_reward_cents`, `application_questions`, and all nine 020 columns). Benign against a
current DB — every missing column is nullable or defaulted, and api-server updates are partial
`.set({...input})` (`jobRepository.ts:35-42`), so it cannot null-out newer columns. It is still a
second, silently-stale source of truth (V6-06).

## 3. What matched exactly (positive checklist)

For the avoidance of doubt, these checks **passed** with zero exceptions across the 23 shared
tables: column name set per table; base type per column (incl. `text[]` arrays x7 on `jobs`,
`jsonb` defaults `'[]'`/`'{}'`, `timestamptz` vs plain `timestamp`); nullability per column;
primary-key columns; inline uniques (`slug`, `reference_code`, `token`, `token_hash`, referral
`code`s, `provider_order_id`, company/employer slugs+email); FK targets and ON DELETE actions;
enum values; declared defaults listed in §2. The mismatches in this report are about *coverage*
(3 unmodeled tables, 30 undeclared indexes, 256 unguarded columns, 3 write-dead columns) and
*deployment*, not about the modeled core disagreeing with the SQL.

## 4. Startup guard coverage (`workers-api/src/services/schema.ts`)

- `REQUIRED_TABLES`: **26/26 — complete.** Every SQL table, every Drizzle table, no extras.
- `REQUIRED_COLUMNS`: **16 of 272 (5.9%)** — `applications.{job_slug, submission_key,
  campaign_slug, referral_code, role_answers}`, `jobs.{referral_reward_cents,
  application_questions}`, `referrals.content_overrides`, `footprints.meta`,
  `email_delivery_events.{provider_event_id, email_id, event_type, occurred_at}`,
  `email_provider_suppressions.{email, reason, source_event_id}`.
- **Unchecked critical groups (256 columns), hottest first:**
  - `jobs` 020 block — all 9: `company_id, employer_id, region, salary_min_cents,
    salary_max_cents, salary_currency, salary_period, expires_at, is_featured`;
  - `applications` next-step/shortlist block: `meet_link, interview_instructions, meeting_key,
    background_url, room_link, next_step_delay` (+ all 001 core columns);
  - everything in `assessments`, `tech_check_tokens`, `candidate_accounts`, `analytics_events`,
    `companies/employers/billing_orders` beyond table existence.
- The inline SQL column list (`schema.ts:71-77`) duplicates `REQUIRED_COLUMNS` and is **in sync
  today (16=16)**, but the duplication is a drift hazard: editing only the const makes the guard
  report phantom-missing columns (V6-02).

## 5. Migration-020 structured jobs columns — end-to-end matrix

| Column (020) | SQL | Drizzle `schema.ts` | `NormalizedJob` write API | `AdminJob` (FE admin) | Base FE `Job` | Public query use |
|---|---|---|---|---|---|---|
| company_id | ✓ FK set-null | ✓ `:138` | ✗ dropped | ✗ | ✗ | none |
| employer_id | ✓ FK set-null | ✓ `:139` | ✗ dropped | ✗ | ✗ | none |
| region | ✓ | ✓ `:140` | ✓ validated US/GB/CA/IE/GLOBAL | ✓ | ✗ | none (filter/sort) |
| salary_min_cents | ✓ | ✓ `:141` | ✓ int ≥0 | ✓ | ✗ | none |
| salary_max_cents | ✓ | ✓ `:142` | ✓ int ≥0, min≤max | ✓ | ✗ | none |
| salary_currency | ✓ | ✓ `:143` | ✓ `/^[A-Z]{3}$/` | ✓ | ✗ | none |
| salary_period | ✓ | ✓ `:144` | ✓ hour/day/week/month/year | ✓ | ✗ | none |
| expires_at | ✓ timestamptz | ✓ `:145` | ✓ valid date | ✓ | ✗ (type); runtime JSON carries it via spread | **✗ not filtered** — `findAll` filters only `is_active` |
| is_featured | ✓ NOT NULL default false | ✓ `:146` | ✗ dropped | ✗ | ✗ | none (no ordering) |

Facts behind the matrix:

- **Read path works, type path doesn't.** `presentJob` spreads the full Drizzle row, so the API
  JSON includes all nine fields; the frontend base `Job` (`data/jobs.ts:10-32`) declares none of
  them, and `structuredData.ts` consumes only `expiresAt` (via an ad-hoc extra prop,
  `structuredData.ts:58-60,199`) while `baseSalary` still parses free-text `compensation` with
  hard-coded USD (`:134-162`). `validThrough` therefore emits at runtime when 020 is applied and
  an expiry is set — but nothing in the type system guarantees the field's presence.
- **6 of 9 are writable** through `services/jobs.ts:160-212` (region/salary×4/expiresAt, all
  fail-loud validation ✓). `companyId/employerId/isFeatured` are silently dropped by
  `normalizeInput` on both create and update — database-and-Drizzle-only (V6-05).
- **Expiry is not enforced anywhere:** `jobRepository.findAll` (`repositories.ts:259-269`) has no
  `expires_at>now` predicate, so setting `expiresAt` in the admin editor (which *is* wired,
  `JobsAdmin.tsx:416-417`) does not hide the role. Same for `isFeatured` ordering — absent.
- **Partial-update footgun (related):** `normalizeInput` maps omitted structured fields to `null`
  and `update` replaces the whole row, so any API client that omits region/salary/expiresAt on
  update clears them. The JobsAdmin form always sends its (string-ified) fields, so the UI path
  is safe; other clients are not.

## 6. Indexes vs actual queries

36 SQL indexes. Drizzle declares 6 (`email_delivery_events_occurred_at_idx`, the 4
`analytics_events_*`, `idx_billing_orders_status_employer`) — all 6 exist in SQL ✓; the other 30
exist only in migrations, so `schema.ts` alone cannot reproduce the index set (V6-08). Uniques
beyond PKs: `idx_assessments_application`, `idx_applications_submission_key` (partial),
`idx_candidate_referrals_dedupe` (partial), `idx_applications_email_job_slug` (partial).

### Analytics (`GET /api/admin/analytics/summary`, `index.ts:2104-2134`)

| Query | Predicate / grouping | Index support |
|---|---|---|
| by-event counts | `occurred_at>=since GROUP BY event_name` | ✓ `analytics_events_event_occurred_idx (event_name, occurred_at)` + `occurred_at_idx` |
| by-job counts | `occurred_at>=since AND job_slug IS NOT NULL GROUP BY job_slug,event_name` | ◐ `job_slug_idx (job_slug)` usable; no composite `(job_slug,event_name,occurred_at)` — planner picks one index and filters the rest. Fine at current scale |
| recent 10 | `WHERE occurred_at>=since ORDER BY occurred_at DESC LIMIT 10` | ✓ `occurred_at_idx` (backward scan) |
| (none) | `actor_key` is inserted but **never filtered by any query** | `actor_occurred_idx` is currently write-only overhead |

### Other hot paths

| Query | Support | Gap |
|---|---|---|
| Jobs public list `WHERE is_active ORDER BY posted_date DESC` (`repositories.ts:259-269`) | slug UNIQUE only | **No index on `jobs` at all** for the catalogue's main query. `posted_date` is `text` (ISO strings sort correctly, but no index). MEDIUM |
| `findByEmail`: `lower(email)=?` (`repositories.ts:118`) | `idx_applications_email(email)` does **not** match the `lower()` expression; partial `idx_applications_email_job_slug(lower(email),job_slug) WHERE job_slug IS NOT NULL` cannot be used when the query has no `job_slug` predicate | **Seq-scan risk on the candidate-portal login path** as applications grow. MEDIUM |
| `findByEmailAndJobSlug` | ✓ partial unique above | — |
| Applications list `ORDER BY created_at DESC`, status filter | ✓ `idx_applications_created_at`, `idx_applications_status` | — |
| Referrals/contacts admin list: `ILIKE '%term%'` + `ORDER BY created_at DESC` | status/email prefix indexes exist | Leading-% ILIKE needs pg_trgm (absent); no `created_at` index on either table. LOW–MEDIUM |
| `countSentToday`: `status='Sent' AND email_sent_at>=today` | ◐ status index only | No composite. LOW |
| Activities by-email filter `target_email=?` (`repositories.ts:1566`) | ✗ no index (only `action`, `created_at`) | Seq scan on that admin filter. LOW–MEDIUM |
| Footprints subject/event lookups | ✓ `footprints_subject_idx (subject_type,subject_id,created_at)` (event filtered in-row) | — |
| Campaign stats group-by | ✓ `idx_campaign_visits_campaign_id`, `idx_applications_campaign_slug` | — |
| Token/session expiry cleanup (`expires_at<now` deletes) | ✗ no `expires_at` index on `magic_tokens`/`candidate_sessions` | Small, short-TTL tables. LOW |
| `billing_orders` by employer (future) | ◐ `(status,employer_id)` — employer alone is not a prefix | No billing query code exists yet. LOW (forward note) |
| `email_delivery_events` aggregates (`occurred_at>=since GROUP BY event_type`, `services/emailDelivery.ts:244-246`) | ✓ PK + occurred_at idx | — |

## 7. Idempotency, ordering, deploy-sequence risks

**Per-file idempotency:** 19/20 files are fully re-runnable (every `CREATE TABLE/INDEX` and
`ADD COLUMN` carries `IF NOT EXISTS`; every seed `INSERT` has `ON CONFLICT … DO NOTHING`; 014 drops
its CHECK constraint `IF EXISTS` before re-adding; 014's backfill `UPDATE` is `WHERE … IS NULL`;
009's compensation repair is equality-guarded). Exceptions and hazards:

1. **001 `CREATE TYPE application_status` has no guard** (Postgres has no `IF NOT EXISTS` for types)
   — re-running 001 fails on statement 1. `migrate.mjs` continues past failures and exits 1 at the
   end, so a re-run looks broken even when everything else no-ops. Fresh-DB runs are unaffected.
2. **`migrate.mjs` bare run applies only 001** (`:14-19` default path) and **continues on error**
   per statement with no transaction — a file can half-apply (e.g. 020 creates `companies` but the
   `jobs` ALTER fails) with no record of what ran; there is no migration ledger table anywhere.
3. **CI applies only 017 + 018** (`.github/workflows/ci-cd.yml:170-180`) immediately before
   `wrangler deploy` (`:182-187`). Migrations 001–016, 019, 020 have **no automated step**, and
   `deployments/` contains no migration runbook (searched). So the production state of 019/020 —
   and thus whether `analytics_events` and the jobs structured columns exist at all — depends on
   manual steps outside the repo. The startup guard mitigates 019/020 *table* absence (fail-closed
   per isolate) but not the 020 *column* absence (§4). **This audit did not connect to any database
   and makes no claim about what is actually applied in production.**
4. **015 (unique `(lower(email), job_slug)` where not null) has no dedupe pre-step.** On a database
   with pre-existing duplicate applications for a role it fails; run in sequence it would strand
   016–020 unapplied behind it. 013's partial unique on `submission_key` has the same shape
   (client-generated keys — lower probability). 014's dedupe index is safe on first run (its table
   is created in the same file) but its `job_slug` component is nullable, so NULL-slug duplicates
   are never enforced (the sole writer always passes a slug, so practical risk is low).
5. **Within-file ordering is correct everywhere checked:** 020 creates `companies`/`employers`
   before the `jobs` FKs and `billing_orders` after both; 014 adds its CHECK (NULL-permitting)
   before the backfill whose values (4000–10000) satisfy it; 007/008 seed into `referral_content`
   (004) ✓; 010's redundant `ADD COLUMN meta` after the CREATE is harmless.
6. **`migrate.mjs` statement splitting is currently safe but fragile:** replicating its exact
   transform (strip full-line `--` comments, split on `;`) over all 20 files yields no broken
   statements (quote-parity verified per chunk; no `;` inside string literals; no inline
   trailing comments). A future seed string containing `;` would silently corrupt a statement.
7. **009 is the only file with a UTF-8 BOM** (§8) — `migrate.mjs`'s `trim()` neutralises it, a
   strict external runner might not.

## 8. Encoding check (strict UTF-8 decode, `fatal:true`)

All 20 migrations + `workers-api/src/schema.ts` + `workers-api/src/services/schema.ts` +
`artifacts/swiftjob-systems/src/data/jobs.ts`: **valid UTF-8, zero U+FFFD replacement characters
stored in any file.** (The `�` glyphs seen when these files are printed through a legacy Windows
console codepage are display artifacts, not file content.) Non-ASCII content is legitimate text:

| File | BOM | Non-ASCII |
|---|---|---|
| 004_referrals.sql | no | U+2014 em-dash ×3 (seed copy) |
| 007_next_step.sql | no | U+2026 ellipsis ×1 (seed copy) |
| 009_assessments.sql | **yes (EF BB BF)** | U+FEFF ×1 (the BOM), U+2026 ×1, U+2013 en-dash ×2 (comments) |
| all other migrations | no | none (pure ASCII) |
| `data/jobs.ts` | no | 217 chars, en-dashes in compensation strings (`$650–$950` etc.) ✓ |

Line endings are LF throughout (no CRLF) in all checked files. Only action item: strip the 009 BOM.

## 9. Verification performed

- Workers typecheck: `tsc --noEmit` in `workers-api/` → **exit 0, no diagnostics**.
- Encoding: strict decode of 23 files → all pass (table in §8).
- No frontend typecheck was in scope for this cycle (task specified workers only); frontend
  findings above are from source reading, not compiler output.
- No database was contacted; production applied-state, duplicate-row existence for 013/015, and
  live index usage are explicitly **unverified** here.

---

## Mismatch table (consolidated)

| # | Sev | Mismatch | Evidence |
|---|---|---|---|
| V6-01 | HIGH | Deploy path applies only 017+018; 001–016/019/020 manual-only, no runbook; `migrate.mjs` bare-run = 001 only, continue-on-error, no ledger | `ci-cd.yml:170-187`, `migrate.mjs:14-19,44-59`, no hits in `deployments/` |
| V6-02 | HIGH | Guard checks 16/272 columns; all nine 020 jobs columns unchecked → half-applied 020 passes guard, job queries then fail at runtime; const/SQL duplication drift hazard | `services/schema.ts:36-53,71-77` |
| V6-03 | MEDIUM | `assessments`, `tech_check_tokens`, `candidate_accounts` absent from Drizzle (raw SQL only, currently compatible) | 009/011/012 vs `schema.ts`; consumers `services/assessments.ts`, `techcheck.ts`, `auth.ts` |
| V6-04 | MEDIUM | 015 unique index without dedupe pre-step — fails on existing duplicates, strands 016–020 | `015_*.sql` (whole file) |
| V6-05 | MEDIUM | 020 columns: base FE `Job` has 0/9; `companyId/employerId/isFeatured` write-dead (absent from `NormalizedJob` + `AdminJob`); `expires_at` never enforced in public queries; omission-on-update nulls structured fields | `data/jobs.ts:10-32`, `services/jobs.ts:82-113,160-212`, `JobsAdmin.tsx:21-34`, `repositories.ts:259-269` |
| V6-06 | MEDIUM | Legacy `lib/db` schema stale by 11 (applications) / 12 (jobs) columns vs cumulative SQL; benign today via defaults+partial updates | `lib/db/src/schema/{applications,jobs}.ts` vs 001–020 |
| V6-07 | LOW–MED | Index gaps: `lower(email)` portal lookup uncoverable by existing indexes; no `jobs(is_active,posted_date)`; no `activities(target_email)`; analytics by-job composite absent; no `created_at` on referrals/contacts | §6 |
| V6-08 | LOW | 30/36 SQL indexes undeclared in Drizzle; `submission_key` unique-as-constraint vs partial-index representation drift | §2, §6 |
| V6-09 | LOW | 7 SQL-only CHECKs not in Drizzle (documented pattern for billing); `salary_min/max_cents` have no CHECK anywhere | 004/014/018/020 vs `schema.ts` |
| V6-10 | LOW | 001 `CREATE TYPE` not re-runnable; 009 BOM; `migrate.mjs` `split(";")` fragile (verified safe today) | 001:5, 009 (bytes), `migrate.mjs:28-38` |
| V6-11 | INFO | Encoding clean: 23/23 files strict-UTF-8 valid, 0 stored U+FFFD; non-ASCII is real punctuation | §8 |
| V6-12 | INFO | `updated_at` maintained by app code only (no triggers) — consistent across both schemas | all migrations (absence), `repositories.ts` |

## FIXABLE_NOW

**A. Code/docs only — no DDL, no production data change (safe to land in a follow-up edit session):**

1. Extend `REQUIRED_COLUMNS` **and** its inline SQL in `workers-api/src/services/schema.ts`:
   the nine `jobs` 020 columns + `applications.{meet_link,interview_instructions,meeting_key,
   background_url,room_link,next_step_delay}` + key columns of `analytics_events`
   (e.g. `event_name`) — closes V6-02's blind spot. Consider generating the inline list from the
   const to kill the duplication hazard.
2. Add `pgTable` definitions for `assessments`, `tech_check_tokens`, `candidate_accounts` to
   `workers-api/src/schema.ts` (columns/nullability/FKs per 009/011/012) so the raw-SQL services
   gain a typed reference — closes V6-03's drift risk without touching the services.
3. Decide the three dead-write columns: either wire `companyId/employerId/isFeatured` through
   `NormalizedJob`+`normalizeInput` (`workers-api/src/services/jobs.ts`) and `AdminJob`
   (`JobsAdmin.tsx`), or document them as intentionally DB-only. Independently, add the
   `expires_at` predicate to the public jobs query (`repositories.ts` `findAll(false)`) before
   anyone relies on admin-set expiries — closes V6-05.
4. Add the nine 020 fields as optional members of the frontend `Job` interface
   (`data/jobs.ts:10-32`) so API payloads are typed honestly; consume or explicitly ignore
   region/salary/company in `structuredData.ts` — closes the type half of V6-05.
5. Make the deploy path deterministic: apply 001–020 in order in CI (all files are idempotent
   except 001's CREATE TYPE — see B2) or check in a runbook; make `migrate.mjs` refuse a bare run
   or apply all files in order — closes V6-01.
6. Strip the BOM from `009_assessments.sql` (semantics-free) — closes part of V6-10.
7. Resolve `lib/db`: either sync it to cumulative SQL, re-export from `workers-api/src/schema.ts`,
   or delete it with `artifacts/api-server` if that server is dead — closes V6-06 (needs an
   ownership decision on api-server first).

**B. Needs a new migration + an authorised apply (do NOT fold into A; nothing here was applied):**

1. `021_*.sql`: expression index `applications(lower(email))` (portal login), index
   `jobs(is_active, posted_date DESC)`, index `activities(target_email)`, optionally composite
   `analytics_events(job_slug, event_name, occurred_at)` — closes V6-07.
2. Re-run-safety for 001 only if fresh-DB provisioning matters: wrap `CREATE TYPE` in a
   `DO $$ BEGIN … EXCEPTION WHEN duplicate_object` block (edit to an already-applied file is
   semantics-free for existing DBs, but confirm no checksum ledger is introduced first).
3. Before applying 015 anywhere it hasn't run: run a duplicate check
   (`lower(email), job_slug` groups) and dedupe/decide explicitly — closes V6-04.
4. Optional hardening: CHECKs for `jobs.salary_min_cents/salary_max_cents >= 0` and
   `salary_min<=salary_max` (validating existing rows first), and declaring the 30 undeclared
   indexes in `schema.ts` — closes V6-09/V6-08 representation drift.

*Explicitly not done in this cycle: no migration applied, no production data inspected or changed,
no schema/code edits, no Windows checker run.*
