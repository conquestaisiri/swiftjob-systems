import { neon } from "@neondatabase/serverless";
import { getEnv } from "../config";

// Schema evolution is owned by workers-api/migrations and is run before a
// deployment. This read-only check is a startup guard: it makes a missing or
// partially applied migration fail clearly without changing production data.
const REQUIRED_TABLES = [
  "applications",
  "jobs",
  "magic_tokens",
  "candidate_sessions",
  "candidate_accounts",
  "referrals",
  "referral_content",
  "referral_settings",
  "referral_clicks",
  "contacts",
  "campaigns",
  "campaign_visits",
  "assessments",
  "footprints",
  "activities",
  "tech_check_tokens",
  "candidate_profiles",
  "candidate_referral_links",
  "candidate_referrals",
  "email_unsubscriptions",
  "email_delivery_events",
  "email_provider_suppressions",
  "companies",
  "employers",
  "billing_orders",
  "analytics_events",
  "saved_jobs",
] as const;

const REQUIRED_COLUMNS = [
  ["applications", "job_slug"],
  ["applications", "submission_key"],
  ["applications", "campaign_slug"],
  ["applications", "referral_code"],
  ["applications", "role_answers"],
  ["applications", "meet_link"],
  ["applications", "interview_instructions"],
  ["applications", "meeting_key"],
  ["applications", "background_url"],
  ["applications", "room_link"],
  ["applications", "next_step_delay"],
  ["jobs", "referral_reward_cents"],
  ["jobs", "application_questions"],
  ["jobs", "company_id"],
  ["jobs", "employer_id"],
  ["jobs", "region"],
  ["jobs", "salary_min_cents"],
  ["jobs", "salary_max_cents"],
  ["jobs", "salary_currency"],
  ["jobs", "salary_period"],
  ["jobs", "expires_at"],
  ["jobs", "is_featured"],
  ["referrals", "content_overrides"],
  ["footprints", "meta"],
  ["email_delivery_events", "provider_event_id"],
  ["email_delivery_events", "email_id"],
  ["email_delivery_events", "event_type"],
  ["email_delivery_events", "occurred_at"],
  ["email_provider_suppressions", "email"],
  ["email_provider_suppressions", "reason"],
  ["email_provider_suppressions", "source_event_id"],
  ["analytics_events", "event_name"],
  ["analytics_events", "occurred_at"],
  ["analytics_events", "job_slug"],
  ["analytics_events", "actor_key"],
  ["saved_jobs", "candidate_email"],
  ["saved_jobs", "job_slug"],
  ["saved_jobs", "title"],
  ["saved_jobs", "created_at"],
  ["saved_jobs", "updated_at"],
  ["contacts", "city"],
  ["contacts", "country"],
  ["contacts", "source"],
  ["contacts", "notes"],
  ["contacts", "referred_by"],
  ["contacts", "job_title"],
  ["contacts", "meeting_url"],
] as const;

let schemaPromise: Promise<void> | null = null;

async function verifySchema(): Promise<void> {
  const { DATABASE_URL } = getEnv();
  const sql = neon(DATABASE_URL);
  // Keep this to one metadata round-trip on a cold isolate. The guard runs
  // before the first request each time an isolate starts, so two catalog
  // queries would add avoidable latency to every new edge isolate.
  const rows = await sql(
    `SELECT 'table' AS kind, table_name AS name
       FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ANY($1::text[])
     UNION ALL
     SELECT 'column' AS kind, table_name || '.' || column_name AS name
       FROM information_schema.columns
      WHERE table_schema = 'public'
        AND ((table_name = 'applications' AND column_name IN ('job_slug', 'submission_key', 'campaign_slug', 'referral_code', 'role_answers', 'meet_link', 'interview_instructions', 'meeting_key', 'background_url', 'room_link', 'next_step_delay'))
          OR (table_name = 'jobs' AND column_name IN ('referral_reward_cents', 'application_questions', 'company_id', 'employer_id', 'region', 'salary_min_cents', 'salary_max_cents', 'salary_currency', 'salary_period', 'expires_at', 'is_featured'))
          OR (table_name = 'referrals' AND column_name = 'content_overrides')
          OR (table_name = 'footprints' AND column_name = 'meta')
          OR (table_name = 'email_delivery_events' AND column_name IN ('provider_event_id', 'email_id', 'event_type', 'occurred_at'))
          OR (table_name = 'email_provider_suppressions' AND column_name IN ('email', 'reason', 'source_event_id'))
          OR (table_name = 'analytics_events' AND column_name IN ('event_name', 'occurred_at', 'job_slug', 'actor_key'))
          OR (table_name = 'saved_jobs' AND column_name IN ('candidate_email', 'job_slug', 'title', 'created_at', 'updated_at'))
          OR (table_name = 'contacts' AND column_name IN ('city', 'country', 'source', 'notes', 'referred_by', 'job_title', 'meeting_url')))`,
    [Array.from(REQUIRED_TABLES)],
  );
  const foundTables = new Set(
    rows.filter((row) => row.kind === "table").map((row) => String(row.name)),
  );
  const missingTables = REQUIRED_TABLES.filter((name) => !foundTables.has(name));
  const foundColumns = new Set(
    rows
      .filter((row) => row.kind === "column")
      .map((row) => String(row.name)),
  );
  const missingColumns = REQUIRED_COLUMNS.filter(
    ([table, column]) => !foundColumns.has(`${table}.${column}`),
  ).map(([table, column]) => `${table}.${column}`);

  if (missingTables.length || missingColumns.length) {
    const missing = [...missingTables, ...missingColumns].join(", ");
    throw new Error(
      `Required database schema is incomplete (${missing}). Run the ordered workers-api migrations before deploying.`,
    );
  }
}

/** Verify the schema once per Worker isolate without performing any DDL. */
export function verifySchemaOnce(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = verifySchema().catch((error) => {
      // Do not cache a transient connectivity failure forever; a later
      // request may succeed after the database becomes reachable.
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
}
