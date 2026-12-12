import assert from "node:assert/strict";
import { test } from "node:test";
import { jobRepository } from "../repositories";
import type { Job } from "../schema";
import {
  jobService,
  normalizeInput,
  parseStrictDate,
  ValidationError,
} from "./jobs";

// Encodes the CYCLE3_11_JOBS probe matrix (AUDIT/2026-12-12/CYCLE3_11_JOBS.md
// sections 2.1-2.3) against the exported normalizeInput/parseStrictDate:
// strict calendar dates, date-only expiry stored at end-of-day UTC, salary
// pairing, strict cents/boolean tokens, and update() merge semantics
// (absent preserves / explicit null-or-"" clears / post-merge inversion is
// a ValidationError, never a repository write). Merge tests stub
// jobRepository.findById/findBySlug/update; no DB is contacted.

function baseBody(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    slug: "test-role",
    title: "Test Role",
    department: "Engineering",
    employmentType: "Full-time",
    workArrangement: "Remote",
    experienceLevel: "Entry-Level",
    experience: "1-2 years",
    compensation: "$3,000-$6,500/month",
    postedDate: "2026-01-15",
    summary: "Summary text",
    overview: "Overview text",
    workingHours: "40 hours per week",
    ...overrides,
  };
}

function existingJob(overrides: Partial<Job> = {}): Job {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    slug: "test-role",
    title: "Test Role",
    department: "Engineering",
    employmentType: "Full-time",
    workArrangement: "Remote",
    experienceLevel: "Entry-Level",
    experience: "1-2 years",
    compensation: "$3,000-$6,500/month",
    postedDate: "2026-01-15",
    summary: "Summary text",
    overview: "Overview text",
    responsibilities: ["Responsibility one"],
    requiredQualifications: ["Qualification one"],
    preferredQualifications: [],
    skills: ["Skill one"],
    softwareTools: [],
    benefits: [],
    workingHours: "40 hours per week",
    hiringProcess: ["Apply", "Interview"],
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-02T00:00:00.000Z"),
    referralRewardCents: 8000,
    applicationQuestions: [],
    companyId: "22222222-2222-4222-8222-222222222222",
    employerId: "33333333-3333-4333-8333-333333333333",
    region: "GB",
    salaryMinCents: 300000,
    salaryMaxCents: 650000,
    salaryCurrency: "GBP",
    salaryPeriod: "month",
    expiresAt: new Date("2027-01-15T23:59:59.999Z"),
    isFeatured: true,
    ...overrides,
  };
}

type RepoUpdateInput = Parameters<(typeof jobRepository)["update"]>[1];

interface UpdateBox {
  calls: number;
  input: RepoUpdateInput | undefined;
}

// Runs jobService.update with a stubbed repository (restored afterwards).
// The box records whether/how the repository update was invoked, which is
// what distinguishes a post-merge 400 from a merged DB-write (500) path.
async function runUpdate(
  existing: Job,
  body: Record<string, unknown>,
  box: UpdateBox,
): Promise<Job | undefined> {
  const repo = jobRepository as unknown as {
    findById: typeof jobRepository.findById;
    findBySlug: typeof jobRepository.findBySlug;
    update: typeof jobRepository.update;
  };
  const originalFindById = repo.findById;
  const originalFindBySlug = repo.findBySlug;
  const originalUpdate = repo.update;
  repo.findById = async () => existing;
  repo.findBySlug = async () => undefined;
  repo.update = async (_id, input) => {
    box.calls += 1;
    box.input = input;
    return { ...existing, ...input } as unknown as Job;
  };
  try {
    return await jobService.update(existing.id, body);
  } finally {
    repo.findById = originalFindById;
    repo.findBySlug = originalFindBySlug;
    repo.update = originalUpdate;
  }
}

function newBox(): UpdateBox {
  return { calls: 0, input: undefined };
}

// --- parseStrictDate: strict calendar dates (probe section 2.1) ---

test("parseStrictDate rejects impossible calendar dates (rollovers)", () => {
  const invalid = [
    "2027-02-29", // 2027 is not a leap year
    "2027-02-29T12:00:00Z",
    "2027-02-30",
    "2027-04-31",
    "2027-13-01",
    "2027-00-01",
    "2027-01-00",
    "2027-01-32",
  ];
  for (const value of invalid) {
    assert.throws(() => parseStrictDate(value, "expiresAt"), ValidationError, value);
  }
});

test("parseStrictDate rejects impossible times and malformed shapes", () => {
  const invalid = [
    "2027-01-15T25:00:00Z",
    "2027-01-15T23:60:00Z",
    "2027-01-15T23:59:60Z",
    "2027-01-15T24:00:00Z",
    "2027",
    "2027-1-15",
    "2027-01-15T10:00:00.",
    "2027-01-15junk",
    "",
    "2027-01-15T10:30:00+05", // bare-hour offset is not accepted
  ];
  for (const value of invalid) {
    assert.throws(() => parseStrictDate(value, "expiresAt"), ValidationError, value);
  }
});

test("parseStrictDate accepts leap dates and well-formed datetimes", () => {
  const cases: Array<[string, string]> = [
    ["2024-02-29", "2024-02-29T00:00:00.000Z"],
    ["2024-02-29T12:00:00Z", "2024-02-29T12:00:00.000Z"],
    ["2027-01-15T10:30:00Z", "2027-01-15T10:30:00.000Z"],
    ["2027-01-15T10:30:00.999Z", "2027-01-15T10:30:00.999Z"],
    ["2027-01-15t10:30:00z", "2027-01-15T10:30:00.000Z"],
    ["2027-01-15 10:30:00Z", "2027-01-15T10:30:00.000Z"],
    ["2027-01-15T10:30:00+05:30", "2027-01-15T05:00:00.000Z"],
    ["2027-01-15T10:30:00+0530", "2027-01-15T05:00:00.000Z"],
  ];
  for (const [value, expected] of cases) {
    assert.equal(parseStrictDate(value, "expiresAt").toISOString(), expected, value);
  }
  // Zone-less datetimes are accepted (the stored instant then depends on
  // the runtime timezone, so only validity is pinned here).
  const zoneless = parseStrictDate("2027-01-15T10:30", "expiresAt");
  assert.equal(Number.isNaN(zoneless.getTime()), false);
});

// --- normalizeInput: expiry EOD storage (probe section 2.3) ---

test("normalizeInput stores date-only expiresAt at end of that UTC day", () => {
  assert.equal(
    normalizeInput(baseBody({ expiresAt: "2027-01-15" })).expiresAt?.toISOString(),
    "2027-01-15T23:59:59.999Z",
  );
  assert.equal(
    normalizeInput(baseBody({ expiresAt: "2024-02-29" })).expiresAt?.toISOString(),
    "2024-02-29T23:59:59.999Z",
  );
});

test("normalizeInput preserves the exact instant of datetime expiresAt", () => {
  assert.equal(
    normalizeInput(baseBody({ expiresAt: "2027-01-15T10:30:00.000Z" })).expiresAt?.toISOString(),
    "2027-01-15T10:30:00.000Z",
  );
  // Restoring the stored EOD ISO verbatim on an untouched re-save is a no-op.
  assert.equal(
    normalizeInput(baseBody({ expiresAt: "2027-01-15T23:59:59.999Z" })).expiresAt?.toISOString(),
    "2027-01-15T23:59:59.999Z",
  );
  assert.equal(
    normalizeInput(baseBody({ expiresAt: "2027-01-15T10:30:00+05:30" })).expiresAt?.toISOString(),
    "2027-01-15T05:00:00.000Z",
  );
});

test("normalizeInput rejects rollover postedDate/expiresAt and accepts leap postedDate", () => {
  assert.throws(
    () => normalizeInput(baseBody({ postedDate: "2027-02-30" })),
    ValidationError,
  );
  assert.throws(
    () => normalizeInput(baseBody({ expiresAt: "2027-02-29" })),
    ValidationError,
  );
  assert.equal(
    normalizeInput(baseBody({ postedDate: "2024-02-29" })).postedDate,
    "2024-02-29",
  );
});

test("normalizeInput maps absent/null/empty expiresAt to null", () => {
  assert.equal(normalizeInput(baseBody()).expiresAt, null);
  assert.equal(normalizeInput(baseBody({ expiresAt: null })).expiresAt, null);
  assert.equal(normalizeInput(baseBody({ expiresAt: "" })).expiresAt, null);
});

// --- normalizeInput: salary pairing (FIXABLE #2) ---

test("normalizeInput accepts a complete salary pair with currency", () => {
  const normalized = normalizeInput(
    baseBody({
      salaryMinCents: "300000",
      salaryMaxCents: "650000",
      salaryCurrency: "gbp",
      salaryPeriod: "month",
    }),
  );
  assert.equal(normalized.salaryMinCents, 300000);
  assert.equal(normalized.salaryMaxCents, 650000);
  assert.equal(normalized.salaryCurrency, "GBP");
  assert.equal(normalized.salaryPeriod, "month");
});

test("normalizeInput accepts fully-unset structured salary", () => {
  const normalized = normalizeInput(baseBody());
  assert.equal(normalized.salaryMinCents, null);
  assert.equal(normalized.salaryMaxCents, null);
  assert.equal(normalized.salaryCurrency, null);
});

test("normalizeInput rejects a min-only salary pair", () => {
  assert.throws(
    () =>
      normalizeInput(
        baseBody({ salaryMinCents: "300000", salaryCurrency: "GBP" }),
      ),
    ValidationError,
  );
});

test("normalizeInput rejects a max-only salary pair", () => {
  assert.throws(
    () =>
      normalizeInput(
        baseBody({ salaryMaxCents: "650000", salaryCurrency: "GBP" }),
      ),
    ValidationError,
  );
});

test("normalizeInput rejects a salary pair without a currency", () => {
  assert.throws(
    () =>
      normalizeInput(
        baseBody({ salaryMinCents: "300000", salaryMaxCents: "650000" }),
      ),
    ValidationError,
  );
  assert.throws(
    () =>
      normalizeInput(
        baseBody({
          salaryMinCents: "300000",
          salaryMaxCents: "650000",
          salaryCurrency: "",
        }),
      ),
    ValidationError,
  );
});

test("normalizeInput rejects zero salary bounds", () => {
  assert.throws(
    () =>
      normalizeInput(
        baseBody({
          salaryMinCents: "0",
          salaryMaxCents: "650000",
          salaryCurrency: "GBP",
        }),
      ),
    ValidationError,
  );
  assert.throws(
    () =>
      normalizeInput(
        baseBody({
          salaryMinCents: "0",
          salaryMaxCents: "0",
          salaryCurrency: "EUR",
        }),
      ),
    ValidationError,
  );
});

test("normalizeInput rejects an inverted complete salary pair", () => {
  assert.throws(
    () =>
      normalizeInput(
        baseBody({
          salaryMinCents: "700000",
          salaryMaxCents: "650000",
          salaryCurrency: "GBP",
        }),
      ),
    ValidationError,
  );
});

// --- normalizeInput: strict cents tokens (FIXABLE #3, probe section 2.2) ---

test("normalizeInput accepts canonical salary cents tokens", () => {
  for (const value of ["300000", 300000, " 300000 "]) {
    const normalized = normalizeInput(
      baseBody({
        salaryMinCents: value,
        salaryMaxCents: "650000",
        salaryCurrency: "GBP",
      }),
    );
    assert.equal(normalized.salaryMinCents, 300000, String(value));
  }
});

test("normalizeInput rejects non-canonical salary cents tokens", () => {
  const invalid: Array<string | number> = [
    "1e6",
    "0x10",
    "+300000",
    "300.0",
    "300,000",
    "300.5",
    "-5",
    "banana",
    300.5,
    -5,
  ];
  for (const value of invalid) {
    assert.throws(
      () =>
        normalizeInput(
          baseBody({
            salaryMinCents: value,
            salaryMaxCents: "650000",
            salaryCurrency: "GBP",
          }),
        ),
      ValidationError,
      String(value),
    );
  }
});

test("normalizeInput accepts canonical referral cents and rejects loose tokens", () => {
  assert.equal(
    normalizeInput(baseBody({ referralRewardCents: "8000" })).referralRewardCents,
    8000,
  );
  assert.equal(
    normalizeInput(baseBody({ referralRewardCents: 8000 })).referralRewardCents,
    8000,
  );
  assert.equal(normalizeInput(baseBody()).referralRewardCents, null);
  // "1e4" coerces to 10000 via Number() and sits inside the $40-$100 range,
  // so only the strict digit-token rule rejects it (likewise hex/plus forms).
  for (const value of ["1e4", "0x1f40", "+8000", "80.0"]) {
    assert.throws(
      () => normalizeInput(baseBody({ referralRewardCents: value })),
      ValidationError,
      value,
    );
  }
});

// --- normalizeInput: strict boolean tokens (FIXABLE #3) ---

test("normalizeInput accepts recognized boolean tokens for isFeatured/isActive", () => {
  const cases: Array<[unknown, boolean]> = [
    [true, true],
    [false, false],
    ["true", true],
    ["false", false],
    [1, true],
    [0, false],
    ["1", true],
    ["0", false],
    ["yes", true],
    ["no", false],
  ];
  for (const [value, expected] of cases) {
    assert.equal(
      normalizeInput(baseBody({ isFeatured: value })).isFeatured,
      expected,
      String(value),
    );
    assert.equal(
      normalizeInput(baseBody({ isActive: value })).isActive,
      expected,
      String(value),
    );
  }
});

test("normalizeInput rejects garbage boolean tokens instead of silently falsing", () => {
  assert.throws(
    () => normalizeInput(baseBody({ isFeatured: "banana" })),
    ValidationError,
  );
  assert.throws(
    () => normalizeInput(baseBody({ isFeatured: 2 })),
    ValidationError,
  );
  assert.throws(
    () => normalizeInput(baseBody({ isActive: "banana" })),
    ValidationError,
  );
  assert.throws(
    () => normalizeInput(baseBody({ isActive: 2 })),
    ValidationError,
  );
});

// --- jobService.update: merge semantics (probe section 2.4) ---

test("update preserves existing structured fields when keys are absent", async () => {
  const existing = existingJob();
  const box = newBox();
  await runUpdate(existing, baseBody(), box);
  assert.equal(box.calls, 1);
  assert.equal(box.input?.region, "GB");
  assert.equal(box.input?.salaryMinCents, 300000);
  assert.equal(box.input?.salaryMaxCents, 650000);
  assert.equal(box.input?.salaryCurrency, "GBP");
  assert.equal(box.input?.salaryPeriod, "month");
  assert.equal(
    box.input?.expiresAt?.toISOString(),
    "2027-01-15T23:59:59.999Z",
  );
  assert.equal(box.input?.companyId, existing.companyId);
  assert.equal(box.input?.employerId, existing.employerId);
  assert.equal(box.input?.isFeatured, true);
  assert.equal(box.input?.referralRewardCents, 8000);
});

test("update clears nullable structured fields on explicit null", async () => {
  const box = newBox();
  await runUpdate(
    existingJob(),
    baseBody({
      region: null,
      salaryMinCents: null,
      salaryMaxCents: null,
      salaryCurrency: null,
      salaryPeriod: null,
      expiresAt: null,
      companyId: null,
      employerId: null,
      referralRewardCents: null,
    }),
    box,
  );
  assert.equal(box.calls, 1);
  assert.equal(box.input?.region, null);
  assert.equal(box.input?.salaryMinCents, null);
  assert.equal(box.input?.salaryMaxCents, null);
  assert.equal(box.input?.salaryCurrency, null);
  assert.equal(box.input?.salaryPeriod, null);
  assert.equal(box.input?.expiresAt, null);
  assert.equal(box.input?.companyId, null);
  assert.equal(box.input?.employerId, null);
  assert.equal(box.input?.referralRewardCents, null);
});

test("update clears nullable structured fields on explicit empty string", async () => {
  const box = newBox();
  await runUpdate(
    existingJob(),
    baseBody({
      region: "",
      salaryMinCents: "",
      salaryMaxCents: "",
      salaryCurrency: "",
      salaryPeriod: "",
      expiresAt: "",
      companyId: "",
      employerId: "",
      referralRewardCents: "",
    }),
    box,
  );
  assert.equal(box.calls, 1);
  assert.equal(box.input?.region, null);
  assert.equal(box.input?.salaryMinCents, null);
  assert.equal(box.input?.salaryMaxCents, null);
  assert.equal(box.input?.salaryCurrency, null);
  assert.equal(box.input?.salaryPeriod, null);
  assert.equal(box.input?.expiresAt, null);
  assert.equal(box.input?.companyId, null);
  assert.equal(box.input?.employerId, null);
  assert.equal(box.input?.referralRewardCents, null);
});

test("update clears isFeatured to false on explicit null", async () => {
  const box = newBox();
  await runUpdate(existingJob(), baseBody({ isFeatured: null }), box);
  assert.equal(box.calls, 1);
  assert.equal(box.input?.isFeatured, false);
});

test("update clears isFeatured to false on explicit empty string", async () => {
  const box = newBox();
  await runUpdate(existingJob(), baseBody({ isFeatured: "" }), box);
  assert.equal(box.calls, 1);
  assert.equal(box.input?.isFeatured, false);
});

test("update preserves a hidden job's isActive when the key is absent", async () => {
  const box = newBox();
  await runUpdate(existingJob({ isActive: false }), baseBody(), box);
  assert.equal(box.calls, 1);
  assert.equal(box.input?.isActive, false);
});

test("update rejects a post-merge inverted pair (new min above preserved max)", async () => {
  const box = newBox();
  await assert.rejects(
    () => runUpdate(existingJob(), baseBody({ salaryMinCents: "700000" }), box),
    ValidationError,
  );
  // The merged inversion must fail validation before any repository write,
  // not surface as a database CHECK error from update().
  assert.equal(box.calls, 0);
});

test("update rejects a post-merge inverted pair (new max below preserved min)", async () => {
  const box = newBox();
  await assert.rejects(
    () => runUpdate(existingJob(), baseBody({ salaryMaxCents: "200000" }), box),
    ValidationError,
  );
  assert.equal(box.calls, 0);
});

// --- jobService.update: legacy-row grandfathering (C4-11-03) ---
// Pre-pairing rows (half-pairs etc.) remain editable for unrelated fields
// when the merged salary tuple is identical to the stored tuple; any
// salary-field change re-enters strict post-merge pairing.

test("update grandfathering: legacy half-pair + unrelated field update passes with tuple preserved", async () => {
  const legacy = existingJob({
    salaryMinCents: 300000,
    salaryMaxCents: null,
    salaryCurrency: "GBP",
    salaryPeriod: "month",
  });
  const box = newBox();
  // Salary keys absent (preserved by the merge) + an unrelated change.
  await runUpdate(legacy, baseBody({ title: "Renamed Legacy Role" }), box);
  assert.equal(box.calls, 1);
  assert.equal(box.input?.title, "Renamed Legacy Role");
  assert.equal(box.input?.salaryMinCents, 300000);
  assert.equal(box.input?.salaryMaxCents, null);
  assert.equal(box.input?.salaryCurrency, "GBP");
  assert.equal(box.input?.salaryPeriod, "month");
});

test("update grandfathering: legacy half-pair + editor-shaped resend of same tuple passes", async () => {
  const legacy = existingJob({
    salaryMinCents: 300000,
    salaryMaxCents: null,
    salaryCurrency: "GBP",
    salaryPeriod: "month",
  });
  const box = newBox();
  // Full-form shape: explicit values identical to the stored tuple
  // (max sent as "" for the unset bound) must not trip pairing.
  await runUpdate(
    legacy,
    baseBody({
      summary: "Edited summary",
      salaryMinCents: "300000",
      salaryMaxCents: "",
      salaryCurrency: "GBP",
      salaryPeriod: "month",
    }),
    box,
  );
  assert.equal(box.calls, 1);
  assert.equal(box.input?.salaryMinCents, 300000);
  assert.equal(box.input?.salaryMaxCents, null);
  assert.equal(box.input?.salaryCurrency, "GBP");
  assert.equal(box.input?.salaryPeriod, "month");
});

test("update grandfathering: legacy row + salary touch violating pairing is rejected with no write", async () => {
  const legacy = existingJob({
    salaryMinCents: 300000,
    salaryMaxCents: null,
    salaryCurrency: "GBP",
    salaryPeriod: "month",
  });
  // Changing the min bound still leaves a half-pair -> strict pairing 400.
  const boxMin = newBox();
  await assert.rejects(
    () => runUpdate(legacy, baseBody({ salaryMinCents: "400000" }), boxMin),
    ValidationError,
  );
  assert.equal(boxMin.calls, 0);
  // Period is part of the salary tuple: touching it alone on a legacy
  // half-pair also re-enters strict pairing -> 400.
  const boxPeriod = newBox();
  await assert.rejects(
    () => runUpdate(legacy, baseBody({ salaryPeriod: "year" }), boxPeriod),
    ValidationError,
  );
  assert.equal(boxPeriod.calls, 0);
});

test("update grandfathering: harmonizing update passes", async () => {
  const legacy = existingJob({
    salaryMinCents: 300000,
    salaryMaxCents: null,
    salaryCurrency: "GBP",
    salaryPeriod: "month",
  });
  const box = newBox();
  // Supplying the missing max completes the pair under strict pairing.
  await runUpdate(legacy, baseBody({ salaryMaxCents: "650000" }), box);
  assert.equal(box.calls, 1);
  assert.equal(box.input?.salaryMinCents, 300000);
  assert.equal(box.input?.salaryMaxCents, 650000);
  assert.equal(box.input?.salaryCurrency, "GBP");
  assert.equal(box.input?.salaryPeriod, "month");
  // Clearing both bounds is also a valid harmonization.
  const boxClear = newBox();
  await runUpdate(
    legacy,
    baseBody({ salaryMinCents: null, salaryMaxCents: null }),
    boxClear,
  );
  assert.equal(boxClear.calls, 1);
  assert.equal(boxClear.input?.salaryMinCents, null);
  assert.equal(boxClear.input?.salaryMaxCents, null);
});

test("update preserves referralRewardCents when the key is absent", async () => {
  const box = newBox();
  await runUpdate(
    existingJob({ referralRewardCents: 6000 }),
    baseBody(),
    box,
  );
  assert.equal(box.calls, 1);
  assert.equal(box.input?.referralRewardCents, 6000);
});
