import assert from "node:assert/strict";
import { test } from "node:test";
import { jobPostingJsonLd } from "./structuredData";

// Encodes the C2/C3/C4 structuredData probe matrices
// (AUDIT/2026-12-12/CYCLE4_11_JOBS.md section 2.6 and section 5):
// structured-vs-fallback precedence, currency omission, suppression of
// the free-text fallback when either cents bound is present but invalid
// (zero, inverted, negative, float, loose-string, half-pair), fallback
// only when both cents fields are absent/null/blank, and strict
// date/time/UTC-offset validation with validThrough end-of-day
// passthrough. The builder is pure; no DB or network is involved.

interface BuilderJob {
  title: string;
  summary: string;
  overview: string;
  employmentType: "Full-time" | "Part-time" | "Contract";
  workArrangement: "Remote" | "Hybrid" | "On-site";
  compensation: string;
  postedDate: string;
  expiresAt?: unknown;
  salaryMinCents?: unknown;
  salaryMaxCents?: unknown;
  salaryCurrency?: unknown;
  salaryPeriod?: unknown;
}

function build(overrides: Partial<BuilderJob> = {}) {
  const job: BuilderJob = {
    title: "Test Role",
    summary: "Summary text",
    overview: "Overview text",
    employmentType: "Full-time",
    workArrangement: "Remote",
    compensation: "$3,000-$6,500/month",
    postedDate: "2026-01-15",
    ...overrides,
  };
  return jobPostingJsonLd(job);
}

function expectedBaseSalary(
  currency: string,
  minValue: number,
  maxValue: number,
  unitText?: string,
) {
  const value: Record<string, unknown> = {
    "@type": "QuantitativeValue",
    minValue,
    maxValue,
  };
  if (unitText !== undefined) value.unitText = unitText;
  return { "@type": "MonetaryAmount", currency, value };
}

// --- Structured salary emitted -------------------------------------------------

test("complete numeric pair + GBP/month emits structured GBP range", () => {
  const posting = build({
    salaryMinCents: 300000,
    salaryMaxCents: 650000,
    salaryCurrency: "GBP",
    salaryPeriod: "month",
  });
  assert.deepEqual(
    posting?.baseSalary,
    expectedBaseSalary("GBP", 3000, 6500, "MONTH"),
  );
});

test("complete pair + USD + no period emits without unitText", () => {
  const posting = build({
    salaryMinCents: 300000,
    salaryMaxCents: 650000,
    salaryCurrency: "USD",
  });
  assert.deepEqual(
    posting?.baseSalary,
    expectedBaseSalary("USD", 3000, 6500),
  );
});

test("lowercase currency and period are normalized (gbp/Month)", () => {
  const posting = build({
    salaryMinCents: 300000,
    salaryMaxCents: 650000,
    salaryCurrency: "gbp",
    salaryPeriod: "Month",
  });
  assert.deepEqual(
    posting?.baseSalary,
    expectedBaseSalary("GBP", 3000, 6500, "MONTH"),
  );
});

test("digit-string cents + GBP/week emits structured range", () => {
  const posting = build({
    salaryMinCents: "300000",
    salaryMaxCents: "650000",
    salaryCurrency: "GBP",
    salaryPeriod: "week",
  });
  assert.deepEqual(
    posting?.baseSalary,
    expectedBaseSalary("GBP", 3000, 6500, "WEEK"),
  );
});

test("whitespace-padded digit-string cents are accepted", () => {
  const posting = build({
    salaryMinCents: " 300000 ",
    salaryMaxCents: " 650000 ",
    salaryCurrency: "GBP",
    salaryPeriod: "month",
  });
  assert.deepEqual(
    posting?.baseSalary,
    expectedBaseSalary("GBP", 3000, 6500, "MONTH"),
  );
});

test("leading-zero digit-string cents are accepted", () => {
  const posting = build({
    salaryMinCents: "000300000",
    salaryMaxCents: "650000",
    salaryCurrency: "GBP",
  });
  assert.deepEqual(
    posting?.baseSalary,
    expectedBaseSalary("GBP", 3000, 6500),
  );
});

test("invalid period (monthly) emits structured range without unitText", () => {
  const posting = build({
    salaryMinCents: 300000,
    salaryMaxCents: 650000,
    salaryCurrency: "GBP",
    salaryPeriod: "monthly",
  });
  assert.deepEqual(
    posting?.baseSalary,
    expectedBaseSalary("GBP", 3000, 6500),
  );
});

test("structured pair wins over Competitive free text (GBP/hour)", () => {
  const posting = build({
    compensation: "Competitive",
    salaryMinCents: 300000,
    salaryMaxCents: 650000,
    salaryCurrency: "GBP",
    salaryPeriod: "hour",
  });
  assert.deepEqual(
    posting?.baseSalary,
    expectedBaseSalary("GBP", 3000, 6500, "HOUR"),
  );
});

test("non-ISO 3-letter currency (XXX) still passes the shape check", () => {
  const posting = build({
    salaryMinCents: 300000,
    salaryMaxCents: 650000,
    salaryCurrency: "XXX",
    salaryPeriod: "year",
  });
  assert.deepEqual(
    posting?.baseSalary,
    expectedBaseSalary("XXX", 3000, 6500, "YEAR"),
  );
});

// --- Currency omission: valid pair, unusable currency, no fallback -----------

test("pair + blank currency emits no baseSalary and no fallback", () => {
  const posting = build({
    salaryMinCents: 300000,
    salaryMaxCents: 650000,
    salaryCurrency: "",
    salaryPeriod: "month",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("pair + whitespace currency emits no baseSalary", () => {
  const posting = build({
    salaryMinCents: 300000,
    salaryMaxCents: 650000,
    salaryCurrency: "  ",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("pair + invalid currency US emits no baseSalary", () => {
  const posting = build({
    salaryMinCents: 300000,
    salaryMaxCents: 650000,
    salaryCurrency: "US",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("pair + numeric currency emits no baseSalary", () => {
  const posting = build({
    salaryMinCents: 300000,
    salaryMaxCents: 650000,
    salaryCurrency: 123,
  });
  assert.equal(posting?.baseSalary, undefined);
});

// --- Present-but-invalid cents suppress the fallback ---------------------------

test("zero pair + EUR suppresses fallback", () => {
  const posting = build({
    salaryMinCents: 0,
    salaryMaxCents: 0,
    salaryCurrency: "EUR",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("inverted pair + EUR suppresses fallback", () => {
  const posting = build({
    salaryMinCents: 650000,
    salaryMaxCents: 300000,
    salaryCurrency: "EUR",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("min zero + valid max + EUR suppresses fallback", () => {
  const posting = build({
    salaryMinCents: 0,
    salaryMaxCents: 650000,
    salaryCurrency: "EUR",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("negative min cents suppresses fallback (no USD range)", () => {
  const posting = build({
    salaryMinCents: -500,
    salaryMaxCents: 650000,
    salaryCurrency: "GBP",
    salaryPeriod: "month",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("float min cents suppresses fallback", () => {
  const posting = build({
    salaryMinCents: 300000.5,
    salaryMaxCents: 650000,
    salaryCurrency: "GBP",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("float max cents suppresses fallback", () => {
  const posting = build({
    salaryMinCents: 300000,
    salaryMaxCents: 650000.5,
    salaryCurrency: "GBP",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("loose-string min cents 3e5 suppresses fallback (not emitted)", () => {
  const posting = build({
    salaryMinCents: "3e5",
    salaryMaxCents: 650000,
    salaryCurrency: "GBP",
    salaryPeriod: "month",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("loose-string max cents suppresses fallback", () => {
  const posting = build({
    salaryMinCents: 300000,
    salaryMaxCents: "6.5e5",
    salaryCurrency: "GBP",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("other loose-string cents forms suppress fallback", () => {
  for (const loose of ["0x10", "+300000", "300.0", "300,000", "-5"]) {
    const posting = build({
      salaryMinCents: loose,
      salaryMaxCents: 650000,
      salaryCurrency: "GBP",
    });
    assert.equal(posting?.baseSalary, undefined, `loose min: ${loose}`);
  }
});

test("boolean cents runtime value suppresses fallback", () => {
  const posting = build({
    salaryMinCents: true,
    salaryMaxCents: 650000,
    salaryCurrency: "GBP",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("NaN cents runtime value suppresses fallback", () => {
  const posting = build({
    salaryMinCents: Number.NaN,
    salaryMaxCents: 650000,
    salaryCurrency: "GBP",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("array cents runtime value suppresses fallback", () => {
  const posting = build({
    salaryMinCents: [],
    salaryMaxCents: 650000,
    salaryCurrency: "GBP",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("unsafe-integer string cents suppress fallback", () => {
  const posting = build({
    salaryMinCents: "9999999999999999999999",
    salaryMaxCents: 650000,
    salaryCurrency: "GBP",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("unsafe-integer numeric cents suppress fallback", () => {
  const posting = build({
    salaryMinCents: 9007199254740992,
    salaryMaxCents: 650000,
    salaryCurrency: "GBP",
  });
  assert.equal(posting?.baseSalary, undefined);
});

// --- Half-pairs suppress the fallback ------------------------------------------

test("min-only + GBP/month suppresses fallback (no USD range)", () => {
  const posting = build({
    salaryMinCents: 300000,
    salaryCurrency: "GBP",
    salaryPeriod: "month",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("max-only + GBP/month suppresses fallback", () => {
  const posting = build({
    salaryMaxCents: 650000,
    salaryCurrency: "GBP",
    salaryPeriod: "month",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("min-only loose-string cents suppress fallback", () => {
  const posting = build({
    salaryMinCents: "3e5",
    salaryCurrency: "GBP",
  });
  assert.equal(posting?.baseSalary, undefined);
});

test("one valid bound + blank other bound suppresses fallback", () => {
  const posting = build({
    salaryMinCents: 300000,
    salaryMaxCents: "",
    salaryCurrency: "GBP",
  });
  assert.equal(posting?.baseSalary, undefined);
});

// --- Free-text fallback only when both cents fields are absent/null/blank ------

test("no cents fields falls back to free-text USD/month range", () => {
  const posting = build({});
  assert.deepEqual(
    posting?.baseSalary,
    expectedBaseSalary("USD", 3000, 6500, "MONTH"),
  );
});

test("both cents null falls back to free-text USD range", () => {
  const posting = build({ salaryMinCents: null, salaryMaxCents: null });
  assert.deepEqual(
    posting?.baseSalary,
    expectedBaseSalary("USD", 3000, 6500, "MONTH"),
  );
});

test("both cents undefined falls back to free-text USD range", () => {
  const posting = build({
    salaryMinCents: undefined,
    salaryMaxCents: undefined,
  });
  assert.deepEqual(
    posting?.baseSalary,
    expectedBaseSalary("USD", 3000, 6500, "MONTH"),
  );
});

test("neither cents + GBP/year stored falls back to USD/month free text", () => {
  const posting = build({ salaryCurrency: "GBP", salaryPeriod: "year" });
  assert.deepEqual(
    posting?.baseSalary,
    expectedBaseSalary("USD", 3000, 6500, "MONTH"),
  );
});

test("both cents blank strings count as absent and fall back", () => {
  const posting = build({ salaryMinCents: "", salaryMaxCents: "  " });
  assert.deepEqual(
    posting?.baseSalary,
    expectedBaseSalary("USD", 3000, 6500, "MONTH"),
  );
});

test("no pair + Competitive compensation emits no baseSalary", () => {
  const posting = build({ compensation: "Competitive" });
  assert.equal(posting?.baseSalary, undefined);
});

test("no pair + pound range emits no baseSalary", () => {
  const posting = build({ compensation: "\u00A33,000-\u00A36,500/month" });
  assert.equal(posting?.baseSalary, undefined);
});

test("no pair + single amount emits no baseSalary", () => {
  const posting = build({ compensation: "$3,000/month" });
  assert.equal(posting?.baseSalary, undefined);
});

test("no pair + inverted free-text range emits no baseSalary", () => {
  const posting = build({ compensation: "$6,500-$3,000/month" });
  assert.equal(posting?.baseSalary, undefined);
});

test("no pair + range without /month falls back without unitText", () => {
  const posting = build({ compensation: "$3,000-$6,500" });
  assert.deepEqual(
    posting?.baseSalary,
    expectedBaseSalary("USD", 3000, 6500),
  );
});

test("no pair + en-dash range falls back to USD/month", () => {
  const posting = build({ compensation: "$3,000\u2013$6,500/month" });
  assert.deepEqual(
    posting?.baseSalary,
    expectedBaseSalary("USD", 3000, 6500, "MONTH"),
  );
});

// --- Dates: valid values emitted (validThrough passthrough) --------------------

test("validThrough EOD ISO passes through verbatim", () => {
  const posting = build({ expiresAt: "2027-01-15T23:59:59.999Z" });
  assert.equal(posting?.validThrough, "2027-01-15T23:59:59.999Z");
});

test("validThrough date-only passes through verbatim", () => {
  const posting = build({ expiresAt: "2027-01-15" });
  assert.equal(posting?.validThrough, "2027-01-15");
});

test("leap day 2024-02-29 is emitted", () => {
  const posting = build({ expiresAt: "2024-02-29" });
  assert.equal(posting?.validThrough, "2024-02-29");
});

test("space separator is normalized to T", () => {
  const posting = build({ expiresAt: "2027-01-15 10:30:00Z" });
  assert.equal(posting?.validThrough, "2027-01-15T10:30:00Z");
});

test("valid offset +05:30 is emitted verbatim", () => {
  const posting = build({ expiresAt: "2027-01-15T10:30:00+05:30" });
  assert.equal(posting?.validThrough, "2027-01-15T10:30:00+05:30");
});

test("maximum offsets +14:00 and -14:00 are emitted", () => {
  assert.equal(
    build({ expiresAt: "2027-01-15T10:30:00+14:00" })?.validThrough,
    "2027-01-15T10:30:00+14:00",
  );
  assert.equal(
    build({ expiresAt: "2027-01-15T10:30:00-14:00" })?.validThrough,
    "2027-01-15T10:30:00-14:00",
  );
});

test("colonless offset +1400 is emitted verbatim", () => {
  const posting = build({ expiresAt: "2027-01-15T10:30:00+1400" });
  assert.equal(posting?.validThrough, "2027-01-15T10:30:00+1400");
});

test("negative offset -05:00 is emitted verbatim", () => {
  const posting = build({ expiresAt: "2027-01-15T10:30:00-05:00" });
  assert.equal(posting?.validThrough, "2027-01-15T10:30:00-05:00");
});

test("HH:MM without seconds is emitted verbatim", () => {
  const posting = build({ expiresAt: "2027-01-15T10:30Z" });
  assert.equal(posting?.validThrough, "2027-01-15T10:30Z");
});

test("Date object expiresAt is emitted as ISO", () => {
  const posting = build({
    expiresAt: new Date("2027-01-15T10:30:00.000Z"),
  });
  assert.equal(posting?.validThrough, "2027-01-15T10:30:00.000Z");
});

// --- Dates: invalid values omitted ---------------------------------------------

test("99:99 time is omitted from validThrough", () => {
  const posting = build({ expiresAt: "2027-01-15 99:99" });
  assert.equal(posting?.validThrough, undefined);
});

test("hour 25 is omitted", () => {
  const posting = build({ expiresAt: "2027-01-15T25:00:00Z" });
  assert.equal(posting?.validThrough, undefined);
});

test("minute 60 is omitted", () => {
  const posting = build({ expiresAt: "2027-01-15T23:60:00Z" });
  assert.equal(posting?.validThrough, undefined);
});

test("second 60 (leap second shape) is omitted", () => {
  const posting = build({ expiresAt: "2027-01-15T23:59:60Z" });
  assert.equal(posting?.validThrough, undefined);
});

test("hour 24 is omitted", () => {
  const posting = build({ expiresAt: "2027-01-15T24:00:00Z" });
  assert.equal(posting?.validThrough, undefined);
});

test("non-leap 2027-02-29 is omitted", () => {
  const posting = build({ expiresAt: "2027-02-29" });
  assert.equal(posting?.validThrough, undefined);
});

test("impossible 2027-02-30 is omitted", () => {
  const posting = build({ expiresAt: "2027-02-30" });
  assert.equal(posting?.validThrough, undefined);
});

test("bare-hour offset +05 is omitted", () => {
  const posting = build({ expiresAt: "2027-01-15T10:30:00+05" });
  assert.equal(posting?.validThrough, undefined);
});

test("absurd offset +99:99 is omitted", () => {
  const posting = build({ expiresAt: "2027-01-15T10:30:00+99:99" });
  assert.equal(posting?.validThrough, undefined);
});

test("offset hour 15 is omitted (over the 14:00 maximum)", () => {
  const posting = build({ expiresAt: "2027-01-15T10:30:00+15:00" });
  assert.equal(posting?.validThrough, undefined);
});

test("offset +14:01 is omitted (14 requires :00)", () => {
  const posting = build({ expiresAt: "2027-01-15T10:30:00+14:01" });
  assert.equal(posting?.validThrough, undefined);
});

test("offset minute 60 is omitted", () => {
  const posting = build({ expiresAt: "2027-01-15T10:30:00+05:60" });
  assert.equal(posting?.validThrough, undefined);
});

test("negative offset beyond maximum -14:30 is omitted", () => {
  const posting = build({ expiresAt: "2027-01-15T10:30:00-14:30" });
  assert.equal(posting?.validThrough, undefined);
});

test("invalid Date object is omitted", () => {
  const posting = build({ expiresAt: new Date("not a date") });
  assert.equal(posting?.validThrough, undefined);
});

test("garbage date string is omitted", () => {
  const posting = build({ expiresAt: "not-a-date" });
  assert.equal(posting?.validThrough, undefined);
});

test("datePosted shares the normalizer: invalid time omitted", () => {
  const posting = build({ postedDate: "2027-01-15T99:99:00Z" });
  assert.equal(posting?.datePosted, undefined);
});

test("datePosted shares the normalizer: absurd offset omitted", () => {
  const posting = build({ postedDate: "2027-01-15T10:30:00+99:99" });
  assert.equal(posting?.datePosted, undefined);
});

// --- Builder basics --------------------------------------------------------------

test("nullish job yields null", () => {
  assert.equal(jobPostingJsonLd(null), null);
  assert.equal(jobPostingJsonLd(undefined), null);
});

test("blank title yields null", () => {
  assert.equal(build({ title: "  " }), null);
});

test("absent or null expiresAt yields no validThrough", () => {
  assert.equal(build({}).validThrough, undefined);
  assert.equal(build({ expiresAt: null }).validThrough, undefined);
});

test("core fields are plumbed through (type, remote, datePosted)", () => {
  const posting = build({});
  assert.ok(posting);
  assert.equal(posting.title, "Test Role");
  assert.equal(posting.employmentType, "FULL_TIME");
  assert.equal(posting.jobLocationType, "TELECOMMUTING");
  assert.equal(posting.datePosted, "2026-01-15");
  assert.deepEqual(posting.hiringOrganization, {
    "@type": "Organization",
    name: "SwiftJob",
  });
});
