import {
  pgTable,
  text,
  timestamp,
  uuid,
  boolean,
  integer,
  jsonb,
  pgEnum,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { z } from "zod";
import type { ApplicationAnswer, ApplicationQuestion } from "../../shared/application-questions";

export const applicationStatusEnum = pgEnum("application_status", [
  "New",
  "Reviewing",
  "Shortlisted",
  "Rejected",
  "Hired",
]);

export const applications = pgTable(
  "applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    position: text("position").notNull(),
    fullName: text("full_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    country: text("country").notNull(),
    city: text("city").notNull(),
    timezone: text("timezone").notNull(),
    linkedinUrl: text("linkedin_url"),
    portfolioUrl: text("portfolio_url"),
    yearsExperience: text("years_experience").notNull(),
    education: text("education").notNull(),
    englishProficiency: text("english_proficiency").notNull(),
    noticePeriod: text("notice_period").notNull(),
    expectedSalary: text("expected_salary").notNull(),
    earliestStartDate: text("earliest_start_date").notNull(),
    skills: text("skills").notNull(),
    relevantExperience: text("relevant_experience").notNull(),
    coverLetter: text("cover_letter").notNull(),
    resumePath: text("resume_path"),
    resumeFilename: text("resume_filename"),
    status: applicationStatusEnum("status").default("New").notNull(),
    referenceCode: text("reference_code").notNull().unique(),
    meetLink: text("meet_link"),
    interviewInstructions: text("interview_instructions"),
    meetingKey: text("meeting_key"),
    backgroundUrl: text("background_url"),
    roomLink: text("room_link"),
    nextStepDelay: integer("next_step_delay"),
    campaignSlug: text("campaign_slug"),
    submissionKey: text("submission_key").unique(),
    jobSlug: text("job_slug"),
    referralCode: text("referral_code"),
    roleAnswers: jsonb("role_answers").$type<ApplicationAnswer[]>().notNull().default(sql`'[]'::jsonb`),
  },
  (table) => ({
    lowerEmailIdx: index("idx_applications_lower_email").on(sql`lower(${table.email})`),
  }),
);

export const insertApplicationSchema = z.object({
  jobSlug: z.string().trim().min(1).max(120),
  position: z.string().min(1),
  fullName: z.string().min(1),
  email: z.string().email(),
  phone: z.string().min(1),
  country: z.string().min(1),
  city: z.string().min(1),
  timezone: z.string().min(1),
  linkedinUrl: z.string().url().optional().nullable(),
  portfolioUrl: z.string().url().optional().nullable(),
  yearsExperience: z.string().min(1),
  education: z.string().min(1),
  englishProficiency: z.string().min(1),
  noticePeriod: z.string().min(1),
  expectedSalary: z.string().min(1),
  earliestStartDate: z
    .string()
    .date()
    .refine((v) => v >= new Date().toISOString().slice(0, 10), {
      message: "Start date cannot be in the past",
    }),
  skills: z.string().min(1),
  relevantExperience: z.string().max(5000).optional().default(""),
  coverLetter: z.string().max(5000).optional().default(""),
  campaignSlug: z.string().max(80).optional().nullable(),
  submissionKey: z.string().min(16).max(128).optional().nullable(),
  referralCode: z.string().trim().regex(/^SJREF-[A-Z0-9]{8}$/).optional().nullable(),
  roleAnswers: z.array(z.object({
    id: z.string().min(1).max(80),
    prompt: z.string().min(1).max(240),
    answer: z.string().max(5000),
  })).optional(),
});

export type Application = typeof applications.$inferSelect;
export type CreateApplicationInput = z.infer<typeof insertApplicationSchema> & {
  resumePath?: string | null;
  resumeFilename?: string | null;
};
export type ApplicationStatus =
  (typeof applicationStatusEnum.enumValues)[number];

export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    department: text("department").notNull(),
    employmentType: text("employment_type").notNull(),
    workArrangement: text("work_arrangement").notNull(),
    experienceLevel: text("experience_level").notNull(),
    experience: text("experience").notNull(),
    compensation: text("compensation").notNull(),
    postedDate: text("posted_date").notNull(),
    summary: text("summary").notNull(),
    overview: text("overview").notNull(),
    responsibilities: text("responsibilities").array().notNull().default([]),
    requiredQualifications: text("required_qualifications")
      .array()
      .notNull()
      .default([]),
    preferredQualifications: text("preferred_qualifications")
      .array()
      .notNull()
      .default([]),
    skills: text("skills").array().notNull().default([]),
    softwareTools: text("software_tools").array().notNull().default([]),
    benefits: text("benefits").array().notNull().default([]),
    workingHours: text("working_hours").notNull(),
    hiringProcess: text("hiring_process").array().notNull().default([]),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    referralRewardCents: integer("referral_reward_cents"),
    applicationQuestions: jsonb("application_questions").$type<ApplicationQuestion[]>().notNull().default(sql`'[]'::jsonb`),
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "set null" }),
    employerId: uuid("employer_id").references(() => employers.id, { onDelete: "set null" }),
    region: text("region"),
    salaryMinCents: integer("salary_min_cents"),
    salaryMaxCents: integer("salary_max_cents"),
    salaryCurrency: text("salary_currency"),
    salaryPeriod: text("salary_period"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    isFeatured: boolean("is_featured").notNull().default(false),
  },
  (table) => ({
    activePostedIdx: index("idx_jobs_active_posted_date").on(table.isActive, table.postedDate.desc()),
  }),
);

export type Job = typeof jobs.$inferSelect;
export type CreateJobInput = typeof jobs.$inferInsert;

export const magicTokens = pgTable("magic_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  token: text("token").notNull().unique(),
  email: text("email").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const candidateSessions = pgTable("candidate_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  revoked: boolean("revoked").default(false).notNull(),
});

export const candidateProfiles = pgTable("candidate_profiles", {
  email: text("email").primaryKey(),
  fullName: text("full_name").notNull().default(""),
  phone: text("phone"),
  country: text("country"),
  city: text("city"),
  timezone: text("timezone"),
  address: text("address"),
  linkedinUrl: text("linkedin_url"),
  portfolioUrl: text("portfolio_url"),
  headline: text("headline"),
  skills: text("skills"),
  experienceSummary: text("experience_summary"),
  education: text("education"),
  resumePath: text("resume_path"),
  resumeFilename: text("resume_filename"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const candidateReferralLinks = pgTable("candidate_referral_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerEmail: text("owner_email").notNull(),
  code: text("code").notNull().unique(),
  jobSlug: text("job_slug"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const candidateReferrals = pgTable("candidate_referrals", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerEmail: text("owner_email").notNull(),
  linkCode: text("link_code").notNull(),
  referredEmail: text("referred_email"),
  applicationId: uuid("application_id").references(() => applications.id, { onDelete: "set null" }),
  jobSlug: text("job_slug"),
  status: text("status").notNull().default("clicked"),
  rewardCents: integer("reward_cents").notNull(),
  payoutStatus: text("payout_status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type CandidateProfile = typeof candidateProfiles.$inferSelect;
export type CandidateReferralLink = typeof candidateReferralLinks.$inferSelect;
export type CandidateReferral = typeof candidateReferrals.$inferSelect;

export type MagicToken = typeof magicTokens.$inferSelect;
export type CreateMagicTokenInput = typeof magicTokens.$inferInsert;

export type CandidateSession = typeof candidateSessions.$inferSelect;
export type CreateCandidateSessionInput = typeof candidateSessions.$inferInsert;

export const referrals = pgTable("referrals", {
  id: uuid("id").primaryKey().defaultRandom(),
  referralCode: text("referral_code").notNull().unique(),
  fullName: text("full_name").notNull(),
  email: text("email"),
  referredBy: text("referred_by"),
  jobTitle: text("job_title"),
  meetingUrl: text("meeting_url"),
  phone: text("phone"),
  city: text("city"),
  country: text("country"),
  address: text("address"),
  zipCode: text("zip_code"),
  source: text("source"),
  notes: text("notes"),
  status: text("status").notNull().default("Pending"),
  emailSentAt: timestamp("email_sent_at", { withTimezone: true }),
  clickCount: integer("click_count").notNull().default(0),
  lastClickedAt: timestamp("last_clicked_at", { withTimezone: true }),
  lastDevice: text("last_device"),
  contentOverrides: jsonb("content_overrides")
    .$type<Record<string, string>>()
    .notNull()
    .default(sql`'{}'::jsonb`),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const referralClicks = pgTable("referral_clicks", {
  id: uuid("id").primaryKey().defaultRandom(),
  referralId: uuid("referral_id")
    .notNull()
    .references(() => referrals.id, { onDelete: "cascade" }),
  deviceType: text("device_type").notNull().default("unknown"),
  clickedAt: timestamp("clicked_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const referralContent = pgTable("referral_content", {
  key: text("key").primaryKey(),
  body: text("body").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const referralSettings = pgTable("referral_settings", {
  id: integer("id").primaryKey(),
  dailySendLimit: integer("daily_send_limit").notNull().default(100),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type Referral = typeof referrals.$inferSelect;
export type CreateReferralInput = Omit<
  typeof referrals.$inferInsert,
  "referralCode"
>;
export type ReferralClick = typeof referralClicks.$inferSelect;
export type ReferralContentRow = typeof referralContent.$inferSelect;
export type ReferralSettingsRow = typeof referralSettings.$inferSelect;

export const contacts = pgTable("contacts", {
  id: uuid("id").primaryKey().defaultRandom(),
  firstName: text("first_name"),
  lastName: text("last_name"),
  fullName: text("full_name"),
  email: text("email"),
  phone: text("phone"),
  address: text("address"),
  postalCode: text("postal_code"),
  city: text("city"),
  country: text("country"),
  source: text("source"),
  notes: text("notes"),
  referredBy: text("referred_by"),
  jobTitle: text("job_title"),
  meetingUrl: text("meeting_url"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type Contact = typeof contacts.$inferSelect;
export type CreateContactInput = typeof contacts.$inferInsert;

export const campaigns = pgTable("campaigns", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  channel: text("channel").notNull().default("organic"),
  utmSource: text("utm_source"),
  jobSlug: text("job_slug"),
  headline: text("headline").notNull(),
  subheadline: text("subheadline").notNull().default(""),
  ctaLabel: text("cta_label").notNull().default("Apply now"),
  isEnabled: boolean("is_enabled").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const campaignVisits = pgTable("campaign_visits", {
  id: uuid("id").primaryKey().defaultRandom(),
  campaignId: uuid("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  device: text("device").notNull().default("unknown"),
  clickedCta: boolean("clicked_cta").notNull().default(false),
  userAgent: text("user_agent"),
  visitedAt: timestamp("visited_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type Campaign = typeof campaigns.$inferSelect;
export type CreateCampaignInput = typeof campaigns.$inferInsert;
export type CampaignVisit = typeof campaignVisits.$inferSelect;

export const footprints = pgTable("footprints", {
  id: uuid("id").primaryKey().defaultRandom(),
  subjectType: text("subject_type").notNull(),
  subjectId: uuid("subject_id").notNull(),
  event: text("event").notNull(),
  device: text("device").notNull().default("unknown"),
  userAgent: text("user_agent"),
  meta: jsonb("meta"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type Footprint = typeof footprints.$inferSelect;

export const activities = pgTable(
  "activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    targetEmail: text("target_email"),
    detail: jsonb("detail"),
    status: text("status").notNull().default("ok"),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    targetEmailIdx: index("idx_activities_target_email").on(table.targetEmail),
  }),
);

export type Activity = typeof activities.$inferSelect;
export type CreateActivityInput = typeof activities.$inferInsert;

// Suppression is intentionally scoped to optional outreach mail. Transactional
// application and account messages do not consult this table.
export const emailUnsubscriptions = pgTable("email_unsubscriptions", {
  email: text("email").primaryKey(),
  source: text("source").notNull().default("outreach_link"),
  unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type EmailUnsubscription = typeof emailUnsubscriptions.$inferSelect;

// Keep provider delivery telemetry minimal: event identifiers and outcomes
// only. Recipient addresses are stored separately only when a permanent
// bounce or spam complaint requires a durable sending suppression.
export const emailDeliveryEvents = pgTable(
  "email_delivery_events",
  {
    providerEventId: text("provider_event_id").primaryKey(),
    emailId: text("email_id").notNull(),
    eventType: text("event_type").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    occurredAtIdx: index("email_delivery_events_occurred_at_idx").on(table.occurredAt),
  }),
);

export const emailProviderSuppressions = pgTable("email_provider_suppressions", {
  email: text("email").primaryKey(),
  reason: text("reason").notNull(),
  sourceEventId: text("source_event_id").notNull(),
  suppressedAt: timestamp("suppressed_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type EmailDeliveryEvent = typeof emailDeliveryEvents.$inferSelect;

// Server-side analytics events (migration 019). actor_key is a hashed
// candidate email or an admin id; raw candidate PII is never stored here.
export const analyticsEvents = pgTable(
  "analytics_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    actorType: text("actor_type").notNull().default("anonymous"),
    actorKey: text("actor_key"),
    sessionId: text("session_id"),
    eventName: text("event_name").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    jobSlug: text("job_slug"),
    source: text("source"),
    medium: text("medium"),
    campaign: text("campaign"),
    path: text("path"),
    locale: text("locale"),
    country: text("country"),
    device: text("device").notNull().default("unknown"),
    properties: jsonb("properties")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    occurredAtIdx: index("analytics_events_occurred_at_idx").on(table.occurredAt),
    eventOccurredIdx: index("analytics_events_event_occurred_idx").on(table.eventName, table.occurredAt),
    actorOccurredIdx: index("analytics_events_actor_occurred_idx").on(table.actorKey, table.occurredAt),
    jobSlugIdx: index("analytics_events_job_slug_idx").on(table.jobSlug),
    jobOccurredIdx: index("analytics_events_job_occurred_idx").on(table.jobSlug, table.occurredAt),
  }),
);

export type AnalyticsEvent = typeof analyticsEvents.$inferSelect;
export type CreateAnalyticsEventInput = typeof analyticsEvents.$inferInsert;

// Billing/employer foundation (migration 020). Schema only: no provider
// checkout or webhook code reads these tables yet. The provider CHECK
// ('paddle', 'stripe') is enforced by the migration, matching the existing
// email_provider_suppressions pattern of SQL-only checks.
export const companies = pgTable("companies", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  website: text("website"),
  logoPath: text("logo_path"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const employers = pgTable("employers", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  companyId: uuid("company_id").references(() => companies.id, { onDelete: "set null" }),
  fullName: text("full_name").notNull().default(""),
  role: text("role").notNull().default("owner"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const billingOrders = pgTable(
  "billing_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    employerId: uuid("employer_id")
      .notNull()
      .references(() => employers.id),
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "set null" }),
    provider: text("provider").notNull(),
    providerOrderId: text("provider_order_id").unique(),
    status: text("status").notNull().default("pending"),
    currency: text("currency").notNull(),
    amountCents: integer("amount_cents").notNull(),
    jobId: uuid("job_id").references(() => jobs.id, { onDelete: "set null" }),
    periodDays: integer("period_days").notNull().default(30),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    statusEmployerIdx: index("idx_billing_orders_status_employer").on(table.status, table.employerId),
  }),
);

export type Company = typeof companies.$inferSelect;
export type CreateCompanyInput = typeof companies.$inferInsert;
export type Employer = typeof employers.$inferSelect;
export type CreateEmployerInput = typeof employers.$inferInsert;
export type BillingOrder = typeof billingOrders.$inferSelect;
export type CreateBillingOrderInput = typeof billingOrders.$inferInsert;

// Raw-SQL tables (migrations 009/011/012) modeled in Drizzle for type safety.
// Application code still uses raw SQL for these today; these definitions keep
// schema.ts the single source of truth (V6-03).
export const assessments = pgTable(
  "assessments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    jobSlug: text("job_slug").notNull(),
    track: text("track").notNull(),
    status: text("status").notNull().default("in_progress"),
    systemCheck: jsonb("system_check")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    responses: jsonb("responses")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    score: integer("score"),
    maxScore: integer("max_score"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    applicationIdx: uniqueIndex("idx_assessments_application").on(table.applicationId),
    jobSlugIdx: index("idx_assessments_job_slug").on(table.jobSlug),
  }),
);

export const techCheckTokens = pgTable(
  "tech_check_tokens",
  {
    tokenHash: text("token_hash").primaryKey(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    report: jsonb("report").$type<Record<string, unknown>>(),
  },
  (table) => ({
    applicationIdx: index("idx_tech_check_app").on(table.applicationId),
  }),
);

export const candidateAccounts = pgTable("candidate_accounts", {
  email: text("email").primaryKey(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type Assessment = typeof assessments.$inferSelect;
export type CreateAssessmentInput = typeof assessments.$inferInsert;
export type TechCheckToken = typeof techCheckTokens.$inferSelect;
export type CreateTechCheckTokenInput = typeof techCheckTokens.$inferInsert;
export type CandidateAccount = typeof candidateAccounts.$inferSelect;
export type CreateCandidateAccountInput = typeof candidateAccounts.$inferInsert;

export const savedJobs = pgTable(
  "saved_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    candidateEmail: text("candidate_email").notNull(),
    jobSlug: text("job_slug").notNull(),
    title: text("title").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    candidateSlugIdx: uniqueIndex("idx_saved_jobs_candidate_slug").on(
      table.candidateEmail,
      table.jobSlug,
    ),
    candidateCreatedIdx: index("idx_saved_jobs_candidate_created").on(
      table.candidateEmail,
      table.createdAt.desc(),
    ),
  }),
);

export type SavedJob = typeof savedJobs.$inferSelect;
export type CreateSavedJobInput = typeof savedJobs.$inferInsert;
