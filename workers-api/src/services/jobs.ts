import { jobRepository } from "../repositories";
import type { CreateJobInput, Job } from "../schema";
import {
  applicationQuestionsForJob,
  normalizeApplicationQuestionOverrides,
} from "../../../shared/application-questions";
import { enrichBoilerplateRoleContent } from "../../../shared/role-content";

const REQUIRED_FIELDS = [
  "title",
  "department",
  "employmentType",
  "workArrangement",
  "experienceLevel",
  "experience",
  "compensation",
  "postedDate",
  "summary",
  "overview",
  "workingHours",
] as const;

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    // Split on newlines only — commas are legitimate inside list items
    // ("Health, dental & vision") and must not explode into fake bullets.
    return value
      .split(/\n/)
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
}

const CURRENT_TECH_CHECK_STEP =
  "Complete the technical check in your candidate portal. A role assessment, if required, is unlocked only after the recruitment team advances your application.";

function normalizeHiringProcess(steps: string[]): string[] {
  return steps.map((step) =>
    /^(?:short )?skills check in your browser\b/i.test(step.trim())
      ? CURRENT_TECH_CHECK_STEP
      : step,
  );
}

function presentJob(job: Job): Job {
  const roleContent = enrichBoilerplateRoleContent(job);
  return {
    ...job,
    ...roleContent,
    hiringProcess: normalizeHiringProcess(job.hiringProcess),
    applicationQuestions: applicationQuestionsForJob(
      job.slug,
      job.title,
      job.applicationQuestions,
    ),
  };
}

// Strict calendar date validation. `new Date("2027-02-30")` silently rolls
// over to Mar 2, so the YYYY-MM-DD components are round-tripped through
// Date.UTC and compared before the value is parsed. Only `YYYY-MM-DD` and
// ISO-like datetimes (`YYYY-MM-DDTHH:mm[:ss[.fff]][Z|±hh:mm]`, space
// separator tolerated) are accepted; anything else (e.g. "2027") throws.
export function parseStrictDate(value: string, fieldName: string): Date {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})(?:[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:[Zz]|[+-]\d{2}:?\d{2})?)?$/.exec(
      value,
    );
  if (!match) {
    throw new ValidationError(`${fieldName} must be a valid date`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const calendar = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(calendar.getTime()) ||
    calendar.getUTCFullYear() !== year ||
    calendar.getUTCMonth() !== month - 1 ||
    calendar.getUTCDate() !== day
  ) {
    throw new ValidationError(`${fieldName} must be a valid date`);
  }
  if (match[4] !== undefined) {
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = match[6] === undefined ? 0 : Number(match[6]);
    if (hour > 23 || minute > 59 || second > 59) {
      throw new ValidationError(`${fieldName} must be a valid date`);
    }
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError(`${fieldName} must be a valid date`);
  }
  return parsed;
}

// Strict boolean parsing for the job isActive/isFeatured fields: recognized
// tokens only (boolean, 1/0, true/false/1/0/yes/no). Unrecognized non-empty
// values throw instead of silently falling back to false. Explicit
// null/undefined/"" still map to false, preserving the existing
// explicit-clear merge semantics for these fields.
function parseStrictBoolean(value: unknown, fieldName: string): boolean {
  if (typeof value === "boolean") return value;
  if (value === null || value === undefined) return false;
  if (typeof value === "number") {
    if (value === 1) return true;
    if (value === 0) return false;
    throw new ValidationError(`${fieldName} must be a boolean`);
  }
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "") return false;
    if (normalized === "true" || normalized === "1" || normalized === "yes") return true;
    if (normalized === "false" || normalized === "0" || normalized === "no") return false;
  }
  throw new ValidationError(`${fieldName} must be a boolean`);
}

// Strict whole-cents token parsing: string inputs must be plain digit
// tokens (/^\d+$/ after trim) so "1e6", "0x10", "+300000", "300.0" and
// "1.5" are rejected rather than coerced by Number(). Numeric inputs must
// be safe integers >= 0. Any other type is rejected.
function parseCentsToken(value: unknown, message: string): number {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw new ValidationError(message);
    }
    const amount = Number(trimmed);
    if (!Number.isSafeInteger(amount)) {
      throw new ValidationError(message);
    }
    return amount;
  }
  if (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  ) {
    return value;
  }
  throw new ValidationError(message);
}

// Server-side salary pairing (CYCLE3_11 FIXABLE #2): when either bound is
// present, BOTH bounds and a valid currency are required, bounds must be
// > 0, and min <= max. Currency alone (no bounds) remains storable/inert.
function assertValidSalaryPairing(
  salaryMinCents: number | null,
  salaryMaxCents: number | null,
  salaryCurrency: string | null,
): void {
  if (salaryMinCents === null && salaryMaxCents === null) return;
  if (salaryMinCents === null || salaryMaxCents === null) {
    throw new ValidationError(
      "salaryMinCents and salaryMaxCents must be provided together",
    );
  }
  if (salaryMinCents > salaryMaxCents) {
    throw new ValidationError("salaryMinCents must be <= salaryMaxCents");
  }
  if (salaryMinCents <= 0 || salaryMaxCents <= 0) {
    throw new ValidationError(
      "salaryMinCents and salaryMaxCents must be greater than 0",
    );
  }
  if (salaryCurrency === null) {
    throw new ValidationError(
      "salaryCurrency is required when salary bounds are provided",
    );
  }
  if (!/^[A-Z]{3}$/.test(salaryCurrency)) {
    throw new ValidationError("salaryCurrency must be a 3-letter ISO code");
  }
}

export interface NormalizedJob {
  slug: string;
  title: string;
  department: string;
  employmentType: string;
  workArrangement: string;
  experienceLevel: string;
  experience: string;
  compensation: string;
  postedDate: string;
  summary: string;
  overview: string;
  responsibilities: string[];
  requiredQualifications: string[];
  preferredQualifications: string[];
  skills: string[];
  softwareTools: string[];
  benefits: string[];
  workingHours: string;
  hiringProcess: string[];
  applicationQuestions: ReturnType<typeof applicationQuestionsForJob>;
  isActive: boolean;
  referralRewardCents: number | null;
  // Structured fields (migration 020). Null when unset — legacy free-text
  // compensation remains the display fallback.
  region: string | null;
  salaryMinCents: number | null;
  salaryMaxCents: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
  expiresAt: Date | null;
  companyId: string | null;
  employerId: string | null;
  isFeatured: boolean;
}

export function normalizeInput(
  body: Record<string, unknown>,
  options?: { deferSalaryPairing?: boolean },
): NormalizedJob {
  for (const field of REQUIRED_FIELDS) {
    const value = typeof body[field] === "string" ? body[field].trim() : "";
    if (!value) {
      throw new ValidationError(`Missing required field: ${field}`);
    }
  }

  const title = String(body.title).trim();
  const slug =
    typeof body.slug === "string" && body.slug.trim()
      ? slugify(body.slug)
      : slugify(title);

  if (!slug) {
    throw new ValidationError("Unable to generate a slug from the title");
  }

  const postedDate = String(body.postedDate).trim();
  // Strict calendar check (rejects rollovers like 2027-02-30); the original
  // trimmed string is still stored as the postedDate text column.
  parseStrictDate(postedDate, "postedDate");
  const isActive =
    body.isActive === undefined
      ? true
      : parseStrictBoolean(body.isActive, "isActive");
  let applicationQuestions;
  try {
    applicationQuestions = normalizeApplicationQuestionOverrides(body.applicationQuestions);
  } catch (error) {
    throw new ValidationError(error instanceof Error ? error.message : "Role-specific questions are invalid.");
  }
  let referralRewardCents: number | null = null;
  const referralRaw = body.referralRewardCents;
  if (
    referralRaw !== undefined &&
    referralRaw !== null &&
    !(typeof referralRaw === "string" && referralRaw.trim() === "")
  ) {
    const amount = parseCentsToken(
      referralRaw,
      "Referral reward must be a whole-dollar amount from $40 to $100",
    );
    if (amount < 4000 || amount > 10000) {
      throw new ValidationError("Referral reward must be a whole-dollar amount from $40 to $100");
    }
    referralRewardCents = amount;
  }

  // Structured salary/region/expiry (migration 020). All optional; invalid
  // values fail loudly instead of being silently dropped.
  const optionalText = (v: unknown) =>
    v === undefined || v === null || String(v).trim() === ""
      ? null
      : String(v).trim();

  let region: string | null = optionalText(body.region);
  if (region !== null) {
    const upper = region.toUpperCase();
    const mapped = upper === "UK" ? "GB" : upper;
    if (!["US", "GB", "CA", "IE", "GLOBAL"].includes(mapped)) {
      throw new ValidationError("Region must be one of US, GB, CA, IE, GLOBAL");
    }
    region = mapped;
  }

  const optionalCents = (v: unknown, name: string): number | null => {
    if (
      v === undefined ||
      v === null ||
      (typeof v === "string" && v.trim() === "")
    )
      return null;
    return parseCentsToken(
      v,
      `${name} must be a whole number of cents >= 0`,
    );
  };
  const salaryMinCents = optionalCents(body.salaryMinCents, "salaryMinCents");
  const salaryMaxCents = optionalCents(body.salaryMaxCents, "salaryMaxCents");

  let salaryCurrency: string | null = optionalText(body.salaryCurrency);
  if (salaryCurrency !== null) {
    salaryCurrency = salaryCurrency.toUpperCase();
    if (!/^[A-Z]{3}$/.test(salaryCurrency)) {
      throw new ValidationError("salaryCurrency must be a 3-letter ISO code");
    }
  }

  // Pairing/range validation on the payload's own values. update() passes
  // deferSalaryPairing so a partial payload that is completed by preserved
  // existing values is validated post-merge instead of here.
  if (!options?.deferSalaryPairing) {
    assertValidSalaryPairing(salaryMinCents, salaryMaxCents, salaryCurrency);
  }

  let salaryPeriod: string | null = optionalText(body.salaryPeriod);
  if (salaryPeriod !== null) {
    salaryPeriod = salaryPeriod.toLowerCase();
    if (!["hour", "day", "week", "month", "year"].includes(salaryPeriod)) {
      throw new ValidationError("salaryPeriod must be hour, day, week, month, or year");
    }
  }

  let expiresAt: Date | null = null;
  const expiresRaw = optionalText(body.expiresAt);
  if (expiresRaw !== null) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(expiresRaw)) {
      // Date-only (editor date picker): expire at the END of that UTC day
      // (23:59:59.999Z) so the picked day remains live through that day,
      // instead of expiring at 00:00Z at its start. parseStrictDate first
      // rejects rollover dates such as 2027-02-30.
      const parsedDateOnly = parseStrictDate(expiresRaw, "expiresAt");
      expiresAt = new Date(parsedDateOnly.getTime());
      expiresAt.setUTCHours(23, 59, 59, 999);
    } else {
      // Full datetime strings keep their exact instant.
      expiresAt = parseStrictDate(expiresRaw, "expiresAt");
    }
  }

  const optionalUuid = (v: unknown, name: string): string | null => {
    const raw = optionalText(v);
    if (raw === null) return null;
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        raw,
      )
    ) {
      throw new ValidationError(`${name} must be a valid UUID`);
    }
    return raw;
  };
  const companyId = optionalUuid(body.companyId, "companyId");
  const employerId = optionalUuid(body.employerId, "employerId");
  const isFeatured =
    body.isFeatured === undefined
      ? false
      : parseStrictBoolean(body.isFeatured, "isFeatured");

  return {
    slug,
    title,
    department: String(body.department).trim(),
    employmentType: String(body.employmentType).trim(),
    workArrangement: String(body.workArrangement).trim(),
    experienceLevel: String(body.experienceLevel).trim(),
    experience: String(body.experience).trim(),
    compensation: String(body.compensation).trim(),
    postedDate,
    summary: String(body.summary).trim(),
    overview: String(body.overview).trim(),
    responsibilities: toList(body.responsibilities),
    requiredQualifications: toList(body.requiredQualifications),
    preferredQualifications: toList(body.preferredQualifications),
    skills: toList(body.skills),
    softwareTools: toList(body.softwareTools),
    benefits: toList(body.benefits),
    workingHours: String(body.workingHours).trim(),
    hiringProcess: normalizeHiringProcess(toList(body.hiringProcess)),
    applicationQuestions,
    isActive,
    referralRewardCents,
    region,
    salaryMinCents,
    salaryMaxCents,
    salaryCurrency,
    salaryPeriod,
    expiresAt,
    companyId,
    employerId,
    isFeatured,
  };
}

export class ValidationError extends Error {}

export const jobService = {
  async listPublic(): Promise<Job[]> {
    return (await jobRepository.findAll(false)).map(presentJob);
  },

  async getBySlug(slug: string): Promise<Job | undefined> {
    const job = await jobRepository.findBySlug(slug, false);
    return job ? presentJob(job) : undefined;
  },

  async listAdmin(): Promise<Job[]> {
    return (await jobRepository.findAll(true)).map(presentJob);
  },

  async getById(id: string): Promise<Job | undefined> {
    const job = await jobRepository.findById(id);
    return job ? presentJob(job) : undefined;
  },

  async create(body: Record<string, unknown>): Promise<Job> {
    const normalized = normalizeInput(body);
    const existing = await jobRepository.findBySlug(normalized.slug, true);
    if (existing) {
      throw new ValidationError("A job with this slug already exists");
    }
    return presentJob(await jobRepository.create(normalized as CreateJobInput));
  },

  async update(
    id: string,
    body: Record<string, unknown>,
  ): Promise<Job | undefined> {
    const existing = await jobRepository.findById(id);
    if (!existing) return undefined;

    // Salary pairing is deferred to the post-merge check below: a partial
    // payload may be completed by preserved existing values.
    const normalized = normalizeInput(body, { deferSalaryPairing: true });

    // Merge semantics for optional structured fields: a key ABSENT from the
    // payload (undefined) preserves the existing DB value, while an explicit
    // null/"" clears it (normalizeInput already mapped those to null/false
    // above). The editor always sends the full form, so this only affects
    // partial PUT clients, which previously silently nulled these fields.
    if (body.region === undefined) normalized.region = existing.region;
    if (body.salaryMinCents === undefined)
      normalized.salaryMinCents = existing.salaryMinCents;
    if (body.salaryMaxCents === undefined)
      normalized.salaryMaxCents = existing.salaryMaxCents;
    if (body.salaryCurrency === undefined)
      normalized.salaryCurrency = existing.salaryCurrency;
    if (body.salaryPeriod === undefined)
      normalized.salaryPeriod = existing.salaryPeriod;
    if (body.expiresAt === undefined) normalized.expiresAt = existing.expiresAt;
    if (body.companyId === undefined) normalized.companyId = existing.companyId;
    if (body.employerId === undefined) normalized.employerId = existing.employerId;
    if (body.isFeatured === undefined) normalized.isFeatured = existing.isFeatured;
    if (body.isActive === undefined) normalized.isActive = existing.isActive;
    if (body.referralRewardCents === undefined)
      normalized.referralRewardCents = existing.referralRewardCents;

    // Post-merge revalidation: pairing/range/currency checks run on the
    // MERGED salary values, so a partial update cannot merge into an
    // inverted or half pair that would surface as a DB CHECK 500.
    // Grandfathering (C4-11-03): if the merged salary tuple is IDENTICAL
    // to the existing row's tuple, skip the pairing check so a legacy
    // pre-pairing half-pair stays editable for unrelated fields. Any
    // salary-field change alters the tuple and re-enters strict pairing.
    const salaryTupleUnchanged =
      normalized.salaryMinCents === existing.salaryMinCents &&
      normalized.salaryMaxCents === existing.salaryMaxCents &&
      normalized.salaryCurrency === existing.salaryCurrency &&
      normalized.salaryPeriod === existing.salaryPeriod;
    if (!salaryTupleUnchanged) {
      assertValidSalaryPairing(
        normalized.salaryMinCents,
        normalized.salaryMaxCents,
        normalized.salaryCurrency,
      );
    }

    if (normalized.slug !== existing.slug) {
      const slugTaken = await jobRepository.findBySlug(normalized.slug, true);
      if (slugTaken) {
        throw new ValidationError("A job with this slug already exists");
      }
    }

    const updated = await jobRepository.update(id, normalized as CreateJobInput);
    return updated ? presentJob(updated) : undefined;
  },

  async delete(id: string): Promise<boolean> {
    return jobRepository.delete(id);
  },
};
