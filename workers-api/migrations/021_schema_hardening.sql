-- SwiftJob - schema hardening (Cycle1-V6 V6-07/V6-09)
-- Additive and idempotent: safe to re-run. Must run after 020 (it references
-- the jobs salary columns added there). Do not apply by hand out of order.
--
-- PREREQUISITE for a first ordered run on an existing database (V6-04):
-- 015 creates the unique index on applications (lower(email), job_slug)
-- WHERE job_slug IS NOT NULL with no dedupe step. If pre-existing duplicate
-- (lower(email), job_slug) rows exist, 015 fails, every later migration is
-- stranded behind it, and the fail-fast runner/deploy stops. Before the
-- first ordered 001-021 run anywhere 015 has not yet been applied, check
-- for duplicates and decide the dedupe explicitly:
--   SELECT lower(email) AS email_key, job_slug, count(*)
--     FROM applications
--    WHERE job_slug IS NOT NULL
--    GROUP BY lower(email), job_slug
--   HAVING count(*) > 1;
-- This file does not dedupe anything. If 015 is already applied, that
-- check is a no-op and this note is informational only.
--
-- PREREQUISITE for the salary CHECKs below (V6-09): ADD CONSTRAINT validates
-- existing rows and fails if any violate it. Before the first apply, check:
--   SELECT count(*) FROM jobs
--    WHERE salary_min_cents < 0 OR salary_max_cents < 0
--       OR (salary_min_cents IS NOT NULL AND salary_max_cents IS NOT NULL
--           AND salary_min_cents > salary_max_cents);
-- Fix or explicitly clear violating rows first; do not weaken the CHECKs.

-- Portal lookup by lower(email) (repositories findByEmail). The plain
-- idx_applications_email(email) and the partial email+job_slug index cannot
-- serve a lower(email) predicate with no job_slug condition.
CREATE INDEX IF NOT EXISTS idx_applications_lower_email
  ON applications (lower(email));

-- Public job catalogue: WHERE is_active ORDER BY posted_date DESC.
CREATE INDEX IF NOT EXISTS idx_jobs_active_posted_date
  ON jobs (is_active, posted_date DESC);

-- Admin activities filter by target_email.
CREATE INDEX IF NOT EXISTS idx_activities_target_email
  ON activities (target_email);

-- Admin analytics by-job aggregation (occurred_at window + job_slug group).
CREATE INDEX IF NOT EXISTS analytics_events_job_occurred_idx
  ON analytics_events (job_slug, occurred_at);

-- Salary hardening (V6-09): non-negative structured salary bounds, and
-- min <= max whenever both bounds are present. Each constraint is added
-- only when missing (Postgres has no ADD CONSTRAINT IF NOT EXISTS).
DO $do$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'jobs_salary_min_cents_nonneg_check'
      AND conrelid = 'jobs'::regclass
  ) THEN
    ALTER TABLE jobs
      ADD CONSTRAINT jobs_salary_min_cents_nonneg_check
      CHECK (salary_min_cents IS NULL OR salary_min_cents >= 0);
  END IF;
END
$do$;

DO $do$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'jobs_salary_max_cents_nonneg_check'
      AND conrelid = 'jobs'::regclass
  ) THEN
    ALTER TABLE jobs
      ADD CONSTRAINT jobs_salary_max_cents_nonneg_check
      CHECK (salary_max_cents IS NULL OR salary_max_cents >= 0);
  END IF;
END
$do$;

DO $do$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'jobs_salary_range_check'
      AND conrelid = 'jobs'::regclass
  ) THEN
    ALTER TABLE jobs
      ADD CONSTRAINT jobs_salary_range_check
      CHECK (
        salary_min_cents IS NULL
        OR salary_max_cents IS NULL
        OR salary_min_cents <= salary_max_cents
      );
  END IF;
END
$do$;
