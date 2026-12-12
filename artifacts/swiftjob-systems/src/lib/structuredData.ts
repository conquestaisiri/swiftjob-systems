import type { Job } from "@/data/jobs";

/**
 * schema.org JobPosting JSON-LD builder (PLAN sections 6-7).
 *
 * Pure and null-safe: it reads only fields already present on the job
 * object and never invents an employer, address, salary, benefit, or
 * expiry date. Unknown or missing values are omitted, and a missing
 * title (or a nullish job) yields null.
 *
 * Notes on fields with no source data:
 * - hiringOrganization is always SwiftJob - the companyId/employerId UUID
 *   fields exist on Job (migration 020) but carry no employer name to emit,
 *   so none is claimed.
 * - jobLocation is never emitted: every published role is remote and
 *   there is no address field to copy. Remote/global roles get
 *   jobLocationType TELECOMMUTING instead.
 * - validThrough is emitted only when the object carries an expiresAt
 *   value (runtime-checked; the field is optional on the job object).
 * - baseSalary prefers structured salary fields (salaryMinCents /
 *   salaryMaxCents / salaryCurrency / salaryPeriod) when present and
 *   valid on the object. Any present cents bound (including a negative,
 *   float, or loose-string value, a half-pair, or a pair with a
 *   blank/invalid currency, zero, or inverted bounds) omits baseSalary
 *   entirely - no fallback and no invented currency. The free-text
 *   fallback (parsing compensation as a numeric dollar range with both
 *   bounds, in USD) is used only when both cents fields are absent,
 *   null, or blank. Free text such as "Competitive" and single amounts
 *   produce no baseSalary.
 */

export interface JobPostingJsonLd {
  "@context": string;
  "@type": string;
  title: string;
  description?: string;
  employmentType?: string;
  jobLocationType?: string;
  hiringOrganization: {
    "@type": string;
    name: string;
  };
  datePosted?: string;
  validThrough?: string;
  baseSalary?: {
    "@type": string;
    currency: string;
    value: {
      "@type": string;
      minValue: number;
      maxValue: number;
      unitText?: string;
    };
  };
}

type JobPostingSource = Pick<
  Job,
  | "title"
  | "summary"
  | "overview"
  | "employmentType"
  | "workArrangement"
  | "compensation"
  | "postedDate"
> & {
  // Optional structured fields (migration 020). Typed as unknown and
  // runtime-checked so this builder works whether or not the caller's
  // Job type (or a static fallback row) carries them yet.
  expiresAt?: unknown;
  salaryMinCents?: unknown;
  salaryMaxCents?: unknown;
  salaryCurrency?: unknown;
  salaryPeriod?: unknown;
};

const EMPLOYMENT_TYPE_MAP: Record<string, string> = {
  "full-time": "FULL_TIME",
  fulltime: "FULL_TIME",
  "part-time": "PART_TIME",
  parttime: "PART_TIME",
  contract: "CONTRACT",
  temporary: "TEMPORARY",
  internship: "INTERN",
  intern: "INTERN",
  volunteer: "VOLUNTEER",
};

const COMPENSATION_RANGE_RE =
  /\$\s*([\d][\d,]*(?:\.\d+)?)\s*(?:\u2013|\u2014|-|\bto\b)\s*\$?\s*([\d][\d,]*(?:\.\d+)?)/i;
const MONTHLY_RE = /\/\s*month\b/i;
const DATE_VALUE_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:[Zz]|[+-](\d{2}):?(\d{2}))?)?$/;

function stripHtml(value: unknown): string {
  if (typeof value !== "string") return "";
  const withoutTags = value.replace(/<[^>]*>/g, " ");
  const decoded = withoutTags
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_match, code: string) => {
      const point = Number(code);
      return Number.isInteger(point) && point >= 0 && point <= 0x10ffff
        ? String.fromCodePoint(point)
        : _match;
    })
    .replace(/&amp;/gi, "&");
  return decoded.replace(/\s+/g, " ").trim();
}

function normalizeEmploymentType(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const key = value.trim().toLowerCase().replace(/[\s_]+/g, "-");
  return EMPLOYMENT_TYPE_MAP[key];
}

function isRemoteOrGlobal(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const lower = value.trim().toLowerCase();
  return /\bremote\b/.test(lower) || /\bglobal\b/.test(lower);
}

function normalizeDateValue(value: unknown): string | undefined {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value.toISOString();
  }
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  const match = DATE_VALUE_RE.exec(trimmed);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const asUtc = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(asUtc.getTime()) ||
    asUtc.getUTCFullYear() !== year ||
    asUtc.getUTCMonth() !== month - 1 ||
    asUtc.getUTCDate() !== day
  ) {
    return undefined;
  }
  // Validate time components (mirrors parseStrictDate in the worker):
  // impossible times such as 99:99 omit the value entirely.
  if (match[4] !== undefined) {
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = match[6] === undefined ? 0 : Number(match[6]);
    if (hour > 23 || minute > 59 || second > 59) {
      return undefined;
    }
  }
  // Validate the UTC offset components too: hours 0-14, minutes 0-59,
  // and 14 requires :00 (the maximum RFC 3339 offset). Absurd offsets
  // such as +99:99 omit the value entirely.
  if (match[7] !== undefined) {
    const offsetHour = Number(match[7]);
    const offsetMinute = Number(match[8]);
    if (
      offsetHour > 14 ||
      offsetMinute > 59 ||
      (offsetHour === 14 && offsetMinute !== 0)
    ) {
      return undefined;
    }
  }
  return trimmed.replace(" ", "T");
}

const SALARY_PERIOD_UNIT_TEXT: Record<string, string> = {
  hour: "HOUR",
  day: "DAY",
  week: "WEEK",
  month: "MONTH",
  year: "YEAR",
};

function toCents(value: unknown): number | undefined {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 ? value : undefined;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    // Mirror the worker's strict cents token: digits only (leading zeros
    // allowed). Loose forms such as "3e5", "0x10", "+300000", and "300.0"
    // are not valid structured cents here either.
    if (!/^\d+$/.test(trimmed)) return undefined;
    const amount = Number(trimmed);
    return Number.isSafeInteger(amount) && amount >= 0 ? amount : undefined;
  }
  return undefined;
}

function normalizeSalaryCurrency(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const upper = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(upper) ? upper : undefined;
}

/**
 * Raw presence of a structured cents bound, regardless of validity.
 * undefined, null, and empty/blank strings count as absent (the server's
 * explicit-clear tokens); every other runtime value - 0, a negative or
 * float number, a loose string such as "3e5", NaN, a boolean, an array -
 * counts as present. The caller suppresses the free-text fallback
 * whenever either bound is present, so present-but-invalid structured
 * salary never falls back to an invented USD range.
 */
function hasStructuredCentsValue(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim() !== "";
  return true;
}

function hasAnyStructuredCents(job: JobPostingSource): boolean {
  return (
    hasStructuredCentsValue(job.salaryMinCents) ||
    hasStructuredCentsValue(job.salaryMaxCents)
  );
}

function structuredBaseSalary(
  job: JobPostingSource,
): JobPostingJsonLd["baseSalary"] {
  const minCents = toCents(job.salaryMinCents);
  const maxCents = toCents(job.salaryMaxCents);
  if (minCents === undefined || maxCents === undefined) return undefined;
  if (minCents <= 0 || maxCents <= 0 || minCents > maxCents) return undefined;
  // No invented currency: a structured pair with a blank/invalid currency
  // emits no baseSalary (and the caller must not fall back to free text).
  const currency = normalizeSalaryCurrency(job.salaryCurrency);
  if (!currency) return undefined;
  const value: NonNullable<JobPostingJsonLd["baseSalary"]>["value"] = {
    "@type": "QuantitativeValue",
    minValue: minCents / 100,
    maxValue: maxCents / 100,
  };
  if (typeof job.salaryPeriod === "string") {
    const unitText =
      SALARY_PERIOD_UNIT_TEXT[job.salaryPeriod.trim().toLowerCase()];
    if (unitText) value.unitText = unitText;
  }
  return {
    "@type": "MonetaryAmount",
    currency,
    value,
  };
}

function parseBaseSalary(compensation: unknown): JobPostingJsonLd["baseSalary"] {
  if (typeof compensation !== "string") return undefined;
  const match = COMPENSATION_RANGE_RE.exec(compensation);
  if (!match) return undefined;
  const minValue = Number(match[1].replace(/,/g, ""));
  const maxValue = Number(match[2].replace(/,/g, ""));
  if (
    !Number.isFinite(minValue) ||
    !Number.isFinite(maxValue) ||
    minValue <= 0 ||
    maxValue <= 0 ||
    minValue > maxValue
  ) {
    return undefined;
  }
  const value: NonNullable<JobPostingJsonLd["baseSalary"]>["value"] = {
    "@type": "QuantitativeValue",
    minValue,
    maxValue,
  };
  if (MONTHLY_RE.test(compensation)) {
    value.unitText = "MONTH";
  }
  return {
    "@type": "MonetaryAmount",
    currency: "USD",
    value,
  };
}

export function jobPostingJsonLd(
  job: JobPostingSource | null | undefined,
): JobPostingJsonLd | null {
  if (!job || typeof job !== "object") return null;

  const title =
    typeof job.title === "string"
      ? job.title.replace(/\s+/g, " ").trim()
      : "";
  if (!title) return null;

  const posting: JobPostingJsonLd = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title,
    hiringOrganization: {
      "@type": "Organization",
      name: "SwiftJob",
    },
  };

  const description =
    stripHtml(job.overview) || stripHtml(job.summary);
  if (description) posting.description = description;

  const employmentType = normalizeEmploymentType(job.employmentType);
  if (employmentType) posting.employmentType = employmentType;

  if (isRemoteOrGlobal(job.workArrangement)) {
    posting.jobLocationType = "TELECOMMUTING";
  }

  const datePosted = normalizeDateValue(job.postedDate);
  if (datePosted) posting.datePosted = datePosted;

  const validThrough = normalizeDateValue(job.expiresAt);
  if (validThrough) posting.validThrough = validThrough;

  // Free-text fallback only when both structured cents fields are
  // absent, null, or blank. If either bound is present but unusable
  // (invalid cents, half-pair, blank/invalid currency, zero, or
  // inverted), omit baseSalary entirely rather than inventing USD
  // from compensation.
  const baseSalary =
    structuredBaseSalary(job) ??
    (hasAnyStructuredCents(job) ? undefined : parseBaseSalary(job.compensation));
  if (baseSalary) posting.baseSalary = baseSalary;

  return posting;
}
