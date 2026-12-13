-- SwiftJob - account-backed saved jobs for signed-in candidates.
-- One row per (candidate, job). Anonymous visitors keep using the
-- browser-local saved list; signed-in candidates sync to these rows so
-- saves follow the account across devices.

CREATE TABLE IF NOT EXISTS saved_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_email text NOT NULL,
  job_slug text NOT NULL,
  title text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_saved_jobs_candidate_slug
  ON saved_jobs (candidate_email, job_slug);
CREATE INDEX IF NOT EXISTS idx_saved_jobs_candidate_created
  ON saved_jobs (candidate_email, created_at DESC);
