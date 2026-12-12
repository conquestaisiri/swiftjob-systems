# Cycle2-C2-11 — Jobs system end-to-end verification after F3/F8/F9 (2026-12-12)

**Mode:** READ-ONLY. No code/config/data edits. No migrations applied, no DB contacted, no deploy.
**Scope:** `workers-api/src/services/jobs.ts` (`normalizeInput`), `workers-api/src/repositories.ts`
(job expiry), `artifacts/swiftjob-systems/src/pages/Admin/JobsAdmin.tsx` (editor + toggles),
`artifacts/swiftjob-systems/src/lib/structuredData.ts`, frontend `Job` interface, worker `Job` schema.
**Method:** full reads of the five named surfaces + schema/migration/guard, route tracing in
`workers-api/src/index.ts`, repo-wide greps for every structured field, a small Node probe of the
date/number semantics the code relies on, and both typechecks.

**Typechecks (verified):** `pnpm --filter swiftjob-workers-api run typecheck` → **exit 0**;
`pnpm --filter @workspace/swiftjob-systems run typecheck` → **exit 0**.

---

## 1. Executive verdict

- **The nominal path now works end-to-end (verified in code):** editor structured fields →
  string payload → `normalizeInput` validation → DB columns (020 + 021 CHECKs) → public expiry
  predicate → JSON-LD `baseSalary`/`validThrough`. The Cycle1 blockers in this chain (toggle
  always-400, write-API silently dropping structured fields, expiry never enforced, frontend `Job`
  carrying none of the fields) are **fixed**.
- **No cents/dollars, date-type, or UK/GB mismatch on the nominal UI path.** Salary cents stay
  cents from editor label to `/100` in JSON-LD; referral reward is the one deliberate
  dollars↔cents conversion and it is correct both ways; `GB` is canonical everywhere the editor,
  server, and locale agree (server also maps legacy `UK` → `GB`).
- **Remaining defects are edges, not the spine:** expired-but-active jobs look "Live" in admin;
  `/api/public-stats` counts expired jobs as open; a date-only `expiresAt` means *start* of that
  UTC day (not end); `structuredData.ts` invents `USD` when structured currency is blank/invalid;
  `companyId`/`employerId`/`isFeatured` are writable via API but have no editor control and no
  consumer; `region` is stored but read by nothing.
- **No tests exist** for `structuredData.ts` or the jobs service — the F-fix behaviour is
  typecheck-clean but unpinned.

## 2. What exists today (trace)

### 2.1 `normalizeInput` structured validation (`workers-api/src/services/jobs.ts:118-267`)

All structured fields are optional; invalid values throw `ValidationError` (→400 at
`index.ts:2832-2834,2853-2855`, displayed in the editor alert) except where noted in §3.

| Field | Rule (lines) | Notes |
|---|---|---|
| `region` | `optionalText` → uppercase; `UK`→`GB`; allowlist `US,GB,CA,IE,GLOBAL` (`:163-171`) | Lowercase/`" uk "` accepted, stored canonical `GB`. `"United Kingdom"` rejected. |
| `salaryMinCents`/`salaryMaxCents` | `Number(v)` integer ≥0; min≤max if both (`:173-189`) | Strings from editor accepted. `0` accepted (see §3 C2-11-05). No both-or-neither, no currency/period pairing. |
| `salaryCurrency` | uppercase, `/^[A-Z]{3}$/` (`:191-197`) | Any 3 letters pass (incl. non-ISO `XXX`); no ISO registry check. |
| `salaryPeriod` | lowercase, allowlist `hour,day,week,month,year` singular (`:199-205`) | `"monthly"`/`"per month"` rejected; editor emits singular tokens. |
| `expiresAt` | `new Date(raw)`, NaN rejected → stored `Date` (`:207-215`) | Any parseable string accepted — see C2-11-06 (rollover dates). Past dates allowed. |
| `companyId`/`employerId` | UUID *format* regex only (`:217-230`) | No existence pre-check; a well-formed but nonexistent UUID hits the FK as a 500 (routes only map `ValidationError`→400). Looser than the strict version/variant regex used for application ids (`repositories.ts:163`). |
| `isFeatured` | `undefined`→`false`, else `toBoolean` (`:231-232`, `:71-80`) | Garbage silently becomes `false` (C2-11-06). |

`NormalizedJob` (`:82-116`) mirrors the Drizzle insert shape; `create`/`update` dup-slug checks use
`findBySlug(..., true)` (include-inactive) so expired/hidden slugs cannot be resurrected by
collision (`:292,309`). `presentJob` (`:57-69`) only overrides overview/responsibilities/
qualifications (via `shared/role-content.ts:311-322`), `hiringProcess`, and
`applicationQuestions` — it never touches structured fields.

### 2.2 Expiry predicate (`repositories.ts:227-304`) — public vs admin

| Path | `isActive` | Expiry | Callers |
|---|---|---|---|
| `findAll(false)` (`:271-280`) | `=true` | `expiresAt IS NULL OR expiresAt > now` (`:277`) | `GET /api/jobs`, `GET /api/sitemap.xml` (`index.ts:502,540`) |
| `findBySlug(slug,false)` (`:244-264`) | `=true` | same (`:254-256`) | `GET /api/jobs/:slug`, application submit → expired yields 410 (`index.ts:637-638`) |
| `findAll(true)` (`:268-269`) | none | none | `GET /api/admin/jobs` behind `adminAuth` (`index.ts:2799`) |
| `findBySlug(...,true)` | none | none | slug-duplicate checks only |
| `findById` (`:234-242`) | none | none | `GET /api/admin/jobs/:id` behind `adminAuth` (`index.ts:2809`), update/delete existence — **not publicly reachable** (verified) |
| `campaignRepository.publicStats` (`:1743-1746`) | `=true` | **none — bypass** | `GET /api/public-stats` (`index.ts:880-891`) — see C2-11-02 |

Ordering is `postedDate DESC` (text column) on both list paths; no featured-first ordering.

### 2.3 JobsAdmin editor + toggle conversion + payload round-trip

Enabled structured controls (no `disabled` anywhere): Region select `""|US|GB|CA|IE|GLOBAL`
(`JobsAdmin.tsx:359-369`); Salary min/max cents as text inputs (`inputMode=numeric`, labelled
"(cents)" with correct placeholders "300000 = $3,000.00", `:370-389`); Salary currency free text
(`:390-397`); Salary period select `hour|day|week|month|year` (`:398-411`); Expires-at date input
displaying `slice(0,10)` (`:412-419`). `EMPTY_FORM` seeds all six as `""` (`:89-94`).

**Editor submit** (`:152-179`): every form key is trimmed-string payload, except list fields →
`string[]`, `applicationQuestions` → `{id:"custom-N",prompt,required:true}[]`, and
`payload.isActive` overridden to a real boolean (`:173`). **List-row toggle** (`:641-676`):
`toForm(job)` stringifies scalars / joins arrays (`:65-78`), then re-splits `LIST_FIELDS`
(`:646-652`), re-objectifies questions (`:653-656` — this is the Cycle1-V4 always-400 fix,
verified present), and sets `payload.isActive = !job.isActive` boolean (`:657`). Both paths are
full-object PUTs; the server ignores surplus keys (`id`, `createdAt`, `updatedAt` ride along).

Round-trip per structured field (form → payload → `normalizeInput` → DB → API → types):

| Field | Editor form | Payload JSON | Server | DB (`schema.ts:139-147`, 020:26-35) | API return | Frontend type | Consumer |
|---|---|---|---|---|---|---|---|
| `region` | select string | string | upper, `UK`→`GB`, allowlist | `text` null | `string\|null` | `string\|null` (`data/jobs.ts:33`) | **none** (no filter/display/JSON-LD) |
| `salaryMin/MaxCents` | text string `"300000"` | trimmed string | `Number()` int ≥0, min≤max | `integer` null (+021 CHECKs `021:46-93`) | `number\|null` | `number\|null` | `structuredData` `/100` (both bounds only) |
| `salaryCurrency` | free text | string | upper `^[A-Z]{3}$` | `text` null | `string\|null` | `string\|null` | JSON-LD currency (else USD default) |
| `salaryPeriod` | select singular | string | lower allowlist | `text` null | `string\|null` | `string\|null` | JSON-LD `unitText` map |
| `expiresAt` | date `YYYY-MM-DD`; untouched edit keeps full ISO in form state | string | `new Date(...)` | `timestamptz` null | ISO **string** (JSON) | `string\|null` | repo predicate; JSON-LD `validThrough` |
| `companyId`/`employerId` | **no input**; edit form carries key via `toForm` enumeration | string/`""` | UUID-format → `null` if blank | `uuid` FK `set null` | `string\|null` | inherited (`AdminJob extends Job`, `JobsAdmin.tsx:21`) | **none**; `hiringOrganization` hard-coded |
| `isFeatured` | **no input**; edit form `"true"/"false"` via `String(bool)` | string | `toBoolean` | `boolean NN default false` | `boolean` | `boolean?` | **none** (no ordering/badge) |
| `referralRewardCents` (control) | number input in **dollars**: display `/100` (`:340`), change `*100` (`:341`) | string cents | int 4000–10000 (`jobs.ts:148-154`) | `integer` null | `number\|null` | `number\|null` | admin table `$round(/100)` (`:821`) |
| `isActive` (control) | toggle string `"true"/"false"` (`:146-150`, `:420-434`) | **boolean** override | `toBoolean` | `boolean` | `boolean` | `boolean` | public predicate |

New-job submits omit `companyId`/`employerId`/`isFeatured` entirely (not in `EMPTY_FORM`,
`:80-109`) → server defaults `null/null/false`. Edit/toggle submits *preserve* existing values
because `toForm` enumerates the API object's runtime keys — preserved but unchangeable in the UI.

### 2.4 `structuredData.ts` precedence (`artifacts/.../lib/structuredData.ts`)

- `validThrough = normalizeDateValue(job.expiresAt)` only (`:258-259`); no fallback invention. ✅
  Accepts `Date` (→ISO) and strict `YYYY-MM-DD[THH:mm…]` strings with a real calendar-date check
  on the date part (`:121-142`). API ISO strings (`…T00:00:00.000Z`) match (probe-verified).
- `baseSalary = structuredBaseSalary(job) ?? parseBaseSalary(job.compensation)` (`:261-262`):
  1. **Structured wins only as a complete pair** — both cents present, integers, `>0`, min≤max
     (`:169-176`); converts `/100` (`:178-179`); currency upper/3-letter else **`USD` default**
     (`:163-167,188`); period lowercased → `HOUR|DAY|WEEK|MONTH|YEAR`, invalid period omits
     `unitText` but still emits the salary (`:181-185`).
  2. **Fallback** parses a `$num–$num` range from free-text `compensation` in **dollars directly**
     (no `/100` — correct), hard-coded `USD`, `unitText:"MONTH"` only if `/month` present
     (`:193-221`). `£/€` ranges produce nothing (safe).
- `JobPostingSource` types the structured fields as `unknown` and runtime-checks them (`:52-70`)
  — works for API rows (numbers/ISO strings), static fallback rows (absent), and any future
  `Date`-carrying caller. `hiringOrganization` is always SwiftJob (`:238-241`); `region` is never
  read (no `applicantLocationRequirements`/`jobLocation`); location type comes from
  `workArrangement` only (`:251-253`). Injection is client-side in `JobPage.tsx:360-377`.
- Public display never renders structured salary/region: `JobPage` shows the free-text
  `job.compensation` string (`JobPage.tsx:643,786,863`).

### 2.5 Job interface fields (three definitions)

- **Worker** `Job = $inferSelect` (`workers-api/src/schema.ts:103-151`): `expiresAt: Date|null`,
  `isFeatured: boolean` (non-null), salary `number|null`, `region/company/employer string|null`.
  Matches 020 SQL + 021 CHECKs; guard lists all nine jobs columns (`services/schema.ts:50-58,91`).
- **Frontend** `Job` (`data/jobs.ts:10-42`): all nine as optional members (`:32-41`) with
  `expiresAt?: string|null` — correct at the JSON boundary (Cycle2-C2-06 row 7 concurs).
  `AdminJob extends Job` (`JobsAdmin.tsx:21-34`) inherits `companyId/employerId/isFeatured` and
  redundantly re-declares the other six identically. Types are loose: `region`/`salaryPeriod`/
  `salaryCurrency` are plain `string`, so `"UK"`/`"monthly"` typecheck on the frontend.
- **Legacy** `lib/db/src/schema/jobs.ts:3-30` is a third, stale `Job` missing 12 columns
  (referral, `applicationQuestions`, all nine structured). Verified **unused**: no `lib/db` /
  `@workspace/db` imports in frontend or worker `src`. Benign dead definition (C2-11-09).

**Mismatch checks requested:** cents-vs-dollars — ✅ no mismatch on any path (salary never
converted in the editor, converted once `/100` in JSON-LD; referral converted exactly once each
way). Date string-vs-`Date` — ✅ consistent at every boundary (worker `Date` → JSON ISO string →
frontend `string`; editor `slice(0,10)` round-trips stably; builder accepts both). UK-vs-GB —
✅ canonical `GB` from editor select, server `UK`→`GB` mapping, and `lib/locale.ts:52` country
`GB`; nothing emits `UK` as a region code.

## 3. Findings (remaining)

### P1

**C2-11-01 — Expired-but-active jobs are indistinguishable from "Live" in admin.**
Evidence: counts/tabs/badge keyed only on `isActive` (`JobsAdmin.tsx:542-543,552-554,687,831-837`);
no `expiresAt` rendering in the table (grep: only the form input). An expired active job shows
"Live", counts as live, and the row toggle can "publish" it — while public list/detail/apply all
hide it (`repositories.ts:277`, `index.ts:550,637-638`). Why it matters: now that `expiresAt` is
writable, ops can silently unpublish a role and believe it live. Fix in FIXABLE_NOW #1. Effort S.

### P2

**C2-11-02 — `/api/public-stats` counts expired roles as open.** `publicStats` filters only
`isActive` (`repositories.ts:1743-1746`), unlike every other public read. Mitigation (verified):
the only frontend reference is the unused `fetchPublicStats` definition (`campaignApi.ts:82-90`,
no callers found by grep) — so impact today is a wrong-but-unconsumed endpoint. Fix: FIXABLE_NOW #2. Effort S.

**C2-11-03 — Date-only `expiresAt` expires at 00:00 UTC at the *start* of the picked day.**
Editor date input yields `YYYY-MM-DD`; `new Date("2027-01-15")` = `2027-01-15T00:00:00.000Z`
(probe-verified), so the predicate (`> now`) and `validThrough` (same instant — mutually
consistent) close the role at the start of the chosen day, i.e. the previous evening in the
Americas. The field label gives no semantics (`JobsAdmin.tsx:412-419`). Needs an owner decision
(inclusive end-of-day vs documented start-of-day) — FIXABLE_NOW #3. Effort S once decided.

**C2-11-04 — `companyId`/`employerId`/`isFeatured`/`region` are stored but dead.**
No editor controls for the first three (§2.3); no companies/employers list endpoints exist
(grep of `index.ts` for `/api/(admin/)?(companies|employers)`: no matches) and no ADMIN picker UI;
no featured ordering/badge anywhere (worker grep: schema + `jobs.ts` only); `structuredData.ts`
still hard-codes SwiftJob and its header comment (`:11-13`, "no client/employer field exists on
Job") is now stale — UUIDs exist but carry no name to emit. `region` likewise has zero consumers
(no filter/display/JSON-LD). Fixable slice: `isFeatured` editor toggle (FIXABLE_NOW #6) + comment
correction; the rest needs product decisions (§4). Effort S–L by slice.

**C2-11-05 — Structured-salary gaps: USD invention + silent all-or-nothing fallback.**
Server permits cents without currency/period and `0` bounds (`jobs.ts:173-205`); the builder then
(a) defaults missing/invalid currency to `USD` (`structuredData.ts:163-167,188`) — inventing a
currency the file's own contract forbids (`:7-8`), wrong for a GB/GBP-intended role; (b) if the
structured pair is incomplete/zero/inverted, silently falls back to parsing free-text
`compensation` as USD/month (`:169-175,261-262`), discarding admin-entered currency/period
intent; (c) an invalid structured period suppresses the fallback yet emits no `unitText`.
Fix: FIXABLE_NOW #4. Effort S.

**C2-11-06 — `normalizeInput` "fail loudly" has holes (API-direct; editor shields most).**
Comment claims invalid structured values fail loudly (`jobs.ts:156-157`), but: `expiresAt`
accepts any `Date`-parseable string — probe-verified `new Date("2027-02-30")` → **2027-03-02**
(rollover, not 400) and `"2027"` → Jan 1; `structuredData.ts` calendar-strictness is not reused.
`isFeatured`/`isActive` garbage → `toBoolean` fallback `false` (`:71-80,231-232`).
`Number()` cents accept scientific notation (probe: `"1e6"` → 1000000). The native date picker and
selects make these unreachable from the current UI; direct API callers hit them. Fix: FIXABLE_NOW #5. Effort S.

**C2-11-07 — Full-replace PUT semantics: omitting structured fields nulls them.**
`normalizeInput` maps omitted → `null`/`false` (`:163-232`) and `update` replaces the whole row
(`repositories.ts:288-293`). Editor and list-toggle always send the full form (safe today,
§2.3), but any partial PUT client silently clears region/salary/expiry/company/featured.
Contract should be documented or made merge-based — decision item (§4), carried from V6-05. Effort M.

**C2-11-08 — Toggle/save freezes default application questions as custom overrides (residual).**
The 400 is fixed, but toggle conversion (`JobsAdmin.tsx:653-656`) + `presentJob` defaults
(`jobs.ts:63-67`; `shared/application-questions.ts:207-214`) mean any toggle or untouched save
persists the *effective* defaults as stored overrides with regenerated `custom-N` ids; later
catalogue changes then never reach that role. Proper fix needs the API to expose raw overrides
separately (V4 §2.1 already noted this). Not a structured-fields defect; listed because the toggle
conversion was in scope. Effort M.

### P3

**C2-11-09 — Dead/stale surfaces:** legacy `lib/db` Job (§2.5); static fallback `JOBS` rows carry
no structured values (interface-only), so outage rendering uses compensation-parse USD/month and
`fetchJobs`/`fetchJobBySlug` resurrect static copies on network/5xx failure — including roles the
DB has hidden/expired (`jobsApi.ts:16-20,33-35`); the deliberate-404 path correctly does not
resurrect (`:29`). This is a documented resilience tradeoff in code, recorded here for the owner.

**C2-11-10 — No tests pin any of this behaviour.** No `structuredData` test (frontend `src` has no
`*.test.*`), no jobs-service test (worker tests cover email/auth/assessments only), and
`normalizeInput` is unexported (`jobs.ts:118`). Fix: FIXABLE_NOW #7. Effort S.

## 4. Decisions needed (not fixable blind)

1. `expiresAt` day semantics (C2-11-03): inclusive through the picked date, or start-of-day UTC?
2. Dead structured fields (C2-11-04): wire `isFeatured` ordering + region display/filter +
   company/employer hiring-organization (needs company data/endpoints), or explicitly park them
   as storage-only until employers launch?
3. Update contract (C2-11-07): document full-replace PUT, or accept partial updates?
4. Raw vs effective `applicationQuestions` in admin responses (C2-11-08).
5. Static-fallback resurrection on API failure (C2-11-09): keep, or hide fallback roles whose DB
   state is unknown?

## 5. FIXABLE_NOW — exact edits (not applied; read-only cycle)

1. **Admin expired visibility** (`JobsAdmin.tsx`): derive
   `const isExpired = (job) => !!job.expiresAt && Date.parse(job.expiresAt) <= Date.now()`;
   render an "Expired" badge overriding "Live" when `job.isActive && isExpired` (status cell
   `:831-837`), add expired count to the header line (`:687`), and include expired-active jobs in
   neither Live count semantics nor the Live tab without the badge. Acceptance: set `expiresAt`
   yesterday → badge shows Expired, counts reconcile with `/api/jobs`.
2. **Expiry predicate parity** (`repositories.ts:1743-1746`): add
   `sql\`${jobs.expiresAt} IS NULL OR ${jobs.expiresAt} > ${new Date()}\`` to the `publicStats`
   `openJobs` count, identical to `:277`. Acceptance: expired-active job excluded from
   `/api/public-stats` and `/api/jobs` counts alike.
3. **Expiry-day semantics** (decision first, C2-11-03): if inclusive-day is intended, in
   `jobs.ts:207-215` detect `/^\d{4}-\d{2}-\d{2}$/` and store end-of-day (next UTC midnight);
   either way add editor help text stating the semantics at `JobsAdmin.tsx:412-419`.
   Acceptance: picked date D → public visibility/`validThrough` match the stated rule in a unit test.
4. **No invented currency** (`structuredData.ts:163-167,169-191` + `jobs.ts:181-197`): make
   `normalizeSalaryCurrency` return `undefined` for missing/invalid and have
   `structuredBaseSalary` return `undefined` then (fallback may still parse compensation);
   server-side, require `salaryCurrency` when either cents bound is present. Acceptance:
   structured GBP pair emits GBP; pair-without-currency emits no invented USD; tests in #7.
5. **Strict structured parsing** (`jobs.ts:71-80,173-180,207-215,231-232`): validate `expiresAt`
   as calendar-real `YYYY-MM-DD` or full ISO datetime (reject rollovers like `2027-02-30`);
   restrict cents strings to `/^\d+$/` after trim; reject unrecognised boolean tokens for
   `isFeatured` instead of fallback-`false` (keep editor's `true/false/1/0/yes/no` tokens).
   Acceptance: `2027-02-30`, `"2027"`, `"1e6"`, `"banana"` → 400; editor happy path unchanged.
6. **`isFeatured` editor toggle** (`JobsAdmin.tsx`): add `isFeatured:"false"` to `EMPTY_FORM`
   (`:80-109`), a toggle beside Status (`:420-434` pattern), and ensure submit sends it (the
   `isActive`-style boolean override at `:173` pattern). API/DB already support it. Acceptance:
   featured flag round-trips edit→reload; no ordering change implied.
7. **Tests**: add `structuredData.test.ts` (structured-beats-fallback incl. GBP, single-bound
   fallback, zero-bound rejection, `validThrough` for `Date`/ISO/date-only/invalid `2027-02-30`
   string, invalid-currency behaviour after #4) and export `normalizeInput` (or test via
   `jobService` with a mocked repository) covering region `UK`→`GB`, cents bounds, currency/
   period allowlists, expiry clearing with `""`. Acceptance: both suites green; typechecks stay 0.
8. **Stale comment** (`structuredData.ts:11-13`): replace "no client/employer field exists on Job"
   with the accurate statement (UUID fields exist; no employer *name* is available to emit).
   Acceptance: comment matches `data/jobs.ts:39-40`.

*Explicitly not done in this cycle: no code/schema/data edits (this report only), no migrations
applied, no DB contacted, no production state inspected, no deploy. Typechecks run and passing.*

## 6. Appendix — evidence log

- **Files read in full:** `workers-api/src/services/jobs.ts`, `workers-api/src/repositories.ts`
  (jobs + publicStats sections; file is 1,755+ lines, other repositories skimmed by grep),
  `JobsAdmin.tsx`, `structuredData.ts`, `data/jobs.ts` (interface + spot rows),
  `workers-api/src/schema.ts:100-179`, `workers-api/migrations/020_*.sql`, `021_*.sql`,
  `workers-api/src/services/schema.ts`, `shared/application-questions.ts`,
  `shared/role-content.ts`, `lib/jobsApi.ts`, `lib/db/src/schema/jobs.ts`, `lib/utils.ts`.
- **Route tracing:** `index.ts` sitemap `:500-533`, public jobs `:538-559`, apply 410 `:637-638`,
  public-stats `:880-891`, admin jobs `:2799-2873` (all `adminAuth`-gated; `ValidationError`→400).
- **Greps (repo-wide, frontend+worker):** every structured field name (producers/consumers —
  salary/region/expiry/`isFeatured`/`companyId`/`employerId` appear only in the surfaces named in
  §2); `UK/GB/GLOBAL` region usage; `fetchPublicStats` (definition only, no callers);
  `/api/(admin/)?(companies|employers)` in `index.ts` (no matches); test-file globs (none for
  jobs/structuredData); cross-checks against `CYCLE1_V4_ADMIN.md` §2.1, `CYCLE1_V6_SCHEMA.md` V6-05,
  `CYCLE2_06_SCHEMA.md` rows 1/2/7 and `AUDIT/2026-12-12/JOBS_ADMIN_OPS.md` (prior "disabled
  fields / dropped writes" state — now superseded by the current tree).
- **Node probe** (semantics the code relies on, run read-only): `new Date("2027-01-15")` →
  `2027-01-15T00:00:00.000Z`; `new Date("2027-02-30")` → `2027-03-02T00:00:00.000Z` (rollover);
  `new Date("2027")` valid; `Number("1e6")=1000000`, `Number("3,000")=NaN`; structuredData date
  regex accepts `2027-01-15T00:00:00.000Z` and (string-only edge) `2027-01-15 99:99`.
- **Typechecks:** workers `tsc --noEmit` exit 0; frontend `tsc -p tsconfig.json --noEmit` exit 0.
- **Unverified:** live production DB values (whether 020/021 are applied, whether any job carries
  structured values) — no DB contacted by design; "no consumer" claims are code-verified for this
  tree only.
