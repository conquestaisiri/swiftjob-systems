-- SwiftJob - analytics events (PLAN section 6.2: server-side source of truth)
-- Additive and idempotent. actor_key holds a hashed candidate email or an
-- admin id only; raw candidate PII (email addresses) is never stored here.
CREATE TABLE IF NOT EXISTS analytics_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor_type text NOT NULL DEFAULT 'anonymous',
  actor_key text,
  session_id text,
  event_name text NOT NULL,
  entity_type text,
  entity_id text,
  job_slug text,
  source text,
  medium text,
  campaign text,
  path text,
  locale text,
  country text,
  device text NOT NULL DEFAULT 'unknown',
  properties jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS analytics_events_occurred_at_idx
  ON analytics_events (occurred_at);
CREATE INDEX IF NOT EXISTS analytics_events_event_occurred_idx
  ON analytics_events (event_name, occurred_at);
CREATE INDEX IF NOT EXISTS analytics_events_actor_occurred_idx
  ON analytics_events (actor_key, occurred_at);
CREATE INDEX IF NOT EXISTS analytics_events_job_slug_idx
  ON analytics_events (job_slug);
