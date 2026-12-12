# Cycle3-C3-11 — Jobs system re-verification after G5 (2026-12-12)

**Mode:** READ-ONLY. No repo code/config/data edits (this report is the only file written in-tree).
No migrations applied, no DB contacted, no deploy, no real email sent.
**Scope:** the 8 FIXABLE items from `CYCLE2_11_JOBS.md` §5, plus the six G5 probe areas:
`parseStrictDate` rollovers, date-only expiry EOD storage, `update()` merge semantics
(absent vs explicit null/`""`, incl. `referralRewardCents`), `structuredData` pair/currency
permutations, JobsAdmin Expired badge/tab counts, editor salary-cents round-trip.
**Method:** full reads of `workers-api/src/services/jobs.ts`, `repositories.ts` (jobs +
publicStats), `JobsAdmin.tsx`, `structuredData.ts`; route/error tracing in `index.ts`;
021 CHECKs; temp probes only (nothing written into the repo):
- `parseStrictDate`/`toBoolean`/`optionalCents` are unexported, so the probe slices their
  verbatim source text out of `jobs.ts`, transpiles with the repo TypeScript, and executes it.
- `structuredData.ts` transpiled to temp JS with the repo `tsc` and imported for real.
- Merge/admin/editor simulations mirror the cited source lines (the probe also asserts each
  `body.<field> === undefined` guard exists in source).

**Typechecks (verified):** `pnpm --filter swiftjob-workers-api run typecheck` → **exit 0**;
`pnpm --filter @workspace/swiftjob-systems run typecheck` → **exit 0**.

---

## 1. Verdict vs the C2 FIXABLE list

| # | C2 item | G5 status | Evidence |
|---|---|---|---|
| 1 | Admin Expired badge/count/tab | **DONE** | `isExpiredJob` `JobsAdmin.tsx:42-46`; counts `:552-558`; tabs `:568-572,749-777`; badge `:862-873`. Partition probe-verified mutually exclusive + exhaustive (§2.5). |
| 2 | `publicStats` expiry parity | **DONE** | `repositories.ts:1747-1752` — identical predicate to `:277`. |
| 3 | Expiry-day semantics (EOD) | **DONE (storage); help text missing** | `jobs.ts:250-257` date-only → `23:59:59.999Z`. No editor help text at `:420-427` (salary fields have help spans; expiry does not). |
| 4 | No invented currency | **DONE in `structuredData`; server pairing NOT done** | Consumer: `:166-189,275-281` (pair suppresses fallback, no USD invention — probe §2.4). Server: `jobs.ts:213-245` still accepts cents without currency, single bounds, and `0`. |
| 5 | Strict structured parsing | **DONE for dates; NOT for cents/booleans** | `parseStrictDate` `jobs.ts:76-109` (probe §2.1). `optionalCents`/referral still bare `Number()`; `toBoolean` still fallback-`false` (§2.2). |
| 6 | `isFeatured` editor toggle | **NOT DONE** | Zero `isFeatured` matches in `JobsAdmin.tsx`; not in `EMPTY_FORM` (`:88-117`); no toggle. Preserved on edit only via `toForm` key enumeration. |
| 7 | Tests | **NOT DONE** | No frontend tests at all; worker tests are email/auth/assessments only (6 files, none jobs). `normalizeInput`/`parseStrictDate` still unexported. |
| 8 | Stale comment | **DONE** | `structuredData.ts:11-14` now accurately states UUIDs exist without employer names. |

Additionally G5 implemented merge semantics for partial updates (`jobs.ts:355-374`) — the
C2 §4 decision item — with two gaps (§3 C3-11-01).

**Overall:** the spine is fixed and probe-clean. Remaining defects are edges: a merged
salary inversion that surfaces as a DB-check 500, absent-`isActive` republication,
stor­able half-pairs whose GBP intent the JSON-LD fallback discards, and loose
`Number()`/boolean parsing for direct API callers. The editor's nominal path is unaffected
today because it always sends the full form.

## 2. Probe results

### 2.1 `parseStrictDate` (`jobs.ts:76-109`, used for `expiresAt` and `postedDate`)

Executed verbatim extracted source. All C2 rollovers are dead:

| Input | Result |
|---|---|
| `2027-02-29` (non-leap), `2027-02-29T12:00:00Z`, `2027-02-30`, `2027-04-31` | **REJECT** |
| `2024-02-29`, `2024-02-29T12:00:00Z` (leap) | OK (`2024-02-29T00:00:00.000Z` / `…T12:00:00.000Z`) |
| `2027-13-01`, `2027-00-01`, `2027-01-00`, `2027-01-32` | **REJECT** |
| `2027-01-15T10:30:00Z`, `…T10:30:00.999Z`, `…T10:30` | OK |
| `…T25:00:00Z`, `…T23:60:00Z`, `…T23:59:60Z`, `…T24:00:00Z` | **REJECT** (time components validated `:96-103`) |
| `2027-01-15 10:30:00Z`, `2027-01-15 10:30` (space sep.) | OK — regex allows `[Tt ]`; Node 24 `Date` parses both |
| `2027-01-15t10:30:00z` (lowercase) | OK |
| `+05:30`, `+0530` offsets | OK, correct instant; `+05` **REJECT** |
| `2027`, `2027-1-15`, `2027-01-15T10:00:00.`, `2027-01-15junk`, `""` | **REJECT** |
| `0027-01-15` | **REJECT** (quirk: `Date.UTC(27,…)` → 1927, year mismatch `:90`. Irrelevant in practice.) |

Caveats, both unreachable from the current editor (native date input; untouched saves resend
the stored ISO with `Z`): zone-less datetimes (`…T10:30`) parse in the *worker's local*
timezone (probe machine: `10:30` → `09:30Z`), so the stored instant depends on runtime TZ;
space-separated datetimes are accepted. Neither can be produced by `JobsAdmin`.

### 2.2 Cents/boolean strictness (C2 FIXABLE #5 remainder)

`optionalCents` (`jobs.ts:213-220`) and the referral parser (`:188-194`) still use bare
`Number()` — verbatim-probe results: `"300000"`→300000, `""`/`null`/`undefined`→null,
`"300,000"`/`"300.5"`/`"-5"`→reject, but **`"1e6"`→1000000, `"0x10"`→16, `"+300000"`→300000,
`"300.0"`→300, `"0"`→0** all pass; referral `"1e4"`→10000 passes the $40–$100 range check.
`toBoolean` (`:111-120`) unchanged: `"banana"`→`false`, `2`→`false`, `null`→`false` — so
garbage `isFeatured`/`isActive` silently becomes `false` (`:180,278-279`). Editor-reachable
for cents (`1e6`/`0x10` are typeable into the text inputs); booleans are editor-shielded
(toggle emits real booleans).

### 2.3 Date-only expiry EOD storage (`jobs.ts:247-262`)

- Date-only branch (`/^\d{4}-\d{2}-\d{2}$/`): `parseStrictDate` first (rollovers rejected),
  then `setUTCHours(23,59,59,999)`. Probe: `2027-01-15` → `2027-01-15T23:59:59.999Z`;
  `2024-02-29` → `2024-02-29T23:59:59.999Z`. **End of picked day, UTC. Inclusive as intended.**
- Datetime branch keeps the exact instant. Untouched editor re-save sends the stored full
  ISO (`…T23:59:59.999Z`, displayed via `slice(0,10)` `:424`) → preserved verbatim, no drift;
  re-picking the same date re-derives the same EOD. Idempotent.
- Consistency: repo predicate `expiresAt > now` (`repositories.ts:255,277,1750`), admin
  `time <= Date.now()` expired (`JobsAdmin.tsx:45`), and JSON-LD `validThrough` (emits the
  EOD ISO verbatim, probe §2.4) all agree, including the equality boundary.
- Residual: pre-G5 rows stored at `00:00:00Z` are **not** migrated; an untouched re-save keeps
  start-of-day — only re-picking the date applies EOD. Whether such rows exist is unverified
  (no DB contacted). The EOD rule is also UTC-only and unstated in the UI (no help text).

### 2.4 Merge semantics (`jobService.update`, `jobs.ts:350-383`)

`normalizeInput` runs first (whole-body: missing required fields → 400; both-bounds-present
inversion → 400), then for each optional field an absent key (`undefined`) restores the
existing DB value (`:360-374`, all ten guards source-asserted by the probe). Repository
`update` still replaces the whole row (`repositories.ts:283-294`) with the merged object.

| Field | Absent | Explicit `null` | Explicit `""` | Garbage |
|---|---|---|---|---|
| `region`, `salaryCurrency`, `salaryPeriod` | preserved | cleared (`null`) | cleared | 400 (allowlist/format) |
| `salaryMinCents`, `salaryMaxCents` | preserved | cleared | cleared | `"banana"` type → 400 via `Number` NaN; `"1e6"` accepted (§2.2) |
| `expiresAt` | preserved (exact `Date`) | cleared | cleared | 400 via `parseStrictDate` |
| `companyId`, `employerId` | preserved | cleared | cleared | non-UUID → 400; well-formed unknown UUID → FK 500 (unchanged) |
| `isFeatured` | preserved | `false` | `false` | `"banana"` → `false` **silently** |
| `referralRewardCents` | preserved | cleared (`null`) | cleared | out-of-range/non-integer → 400; `"1e4"` accepted |
| **`isActive` (NOT merged)** | **`true` (republishes a hidden job)** | `false` | `false` | `"banana"` → `false` silently |

Two gaps (finding C3-11-01):
1. `isActive` has no merge guard — omitted ⇒ `normalizeInput` default `true` (`:180`).
   Probe with `existing.isActive=false`, body `{}` → merged `isActive:true`.
2. Cross-field validation runs **before** the merge, on the payload's own bounds. A partial
   PUT sending only `salaryMinCents:"700000"` against existing max `650000` merges to
   min>max (probe-verified), bypassing the `:223-229` check and hitting the
   `jobs_salary_range_check` CHECK (`021:77-93`) at insert → Postgres error → PUT handler
   maps only `ValidationError`→400 (`index.ts:2971-2977`) → **500 "Failed to update job"**
   (assuming 021 is applied; unverified). Mirror case `salaryMaxCents:"200000"` vs existing
   min `300000` likewise.
   Note both-inverted in one payload is correctly 400, and the full-form editor always sends
   both bounds, so the UI cannot trigger either gap today.

### 2.5 `structuredData` pair/currency permutations (real module, 20 cases)

Fallback compensation `$3,000-$6,500/month` unless noted. Core 16 + 4 extras:

| # | Case | Emitted `baseSalary` |
|---|---|---|
| 01 | both + GBP + month | `GBP 3000-6500/MONTH` |
| 02 | both + USD + no period | `USD 3000-6500` |
| 03 | both + blank currency | **none** (no invented USD, no fallback) |
| 04 | both + invalid currency `US` | **none** |
| 05 | both + `gbp`/`Month` (case) | `GBP …/MONTH` |
| 06 | min-only + GBP + month | fallback `USD …/MONTH` (GBP intent discarded) |
| 07 | max-only + GBP + month | fallback `USD …/MONTH` |
| 08 | neither + GBP/year stored | fallback `USD …/MONTH` |
| 09 | both zero + EUR | **none** (pair suppresses fallback) |
| 10 | inverted + EUR | **none** |
| 11 | min 0, max valid + EUR | **none** |
| 12 | both + GBP + invalid period `monthly` | `GBP …` without `unitText` |
| 13 | negative min + GBP | fallback `USD …/MONTH` (asymmetry vs #09–11) |
| 14 | float cents + GBP | fallback `USD …/MONTH` (same asymmetry) |
| 15 | string cents `"300000"` + GBP + week | `GBP …/WEEK` |
| 16 | no pair, compensation "Competitive" | none |
| 17 | no pair, `£3,000-£6,500/month` | none |
| 18 | both + `XXX` | `XXX …/YEAR` (non-ISO passes `/^[A-Z]{3}$/` both sides) |
| 19 | both + numeric currency | **none** |
| 20 | both + GBP/hour, comp "Competitive" | `GBP …/HOUR` (structured wins) |

`validThrough`: EOD ISO verbatim; date-only verbatim (`2027-01-15` — non-API sources only);
`Date` object → ISO; `2027-02-30`/`2027-02-29` (non-leap) omitted; leap `2024-02-29` emitted;
**`2027-01-15 99:99` → emitted as `2027-01-15T99:99`** (`normalizeDateValue` `:90-144` still
does not validate time components; same for `datePosted`). Unreachable via the worker API
post-G5 (`parseStrictDate` validates), reachable only from static/other callers.

### 2.6 JobsAdmin Expired badge / tab counts — mutually exclusive?

Yes. Definitions (`:552-558,568-572,862-873`): live = active∧¬expired; expired =
active∧expired; hidden = total − live − expired ≡ ¬active; tab filters use the identical
predicates; the badge is a single mutually exclusive label (active∧expired → "Expired";
active∧¬expired → "Live"; ¬active → "Hidden" even when past `expiresAt`).
Brute-force probe over all 8 combinations (active × {null, past, future, invalid}): counts
sum to total, every tab set equals its header count, no overlap. Edges: an invalid
`expiresAt` string counts as Live (`Date.parse` NaN → not expired `:44-45`) — unreachable
from API rows; counts use `Date.now()` at render, so a job expiring while the page sits open
flips only on next render. One inconsistency: the *editor* Status toggle (`:428-442`) still
labels an expired-but-active job "Live" — list-only fix (finding C3-11-04).

### 2.7 Editor salary-cents round-trip

Nominal path exact, no cents/dollars conversion anywhere for salary:
API `300000` → `toForm` `String()` (`:82`) `"300000"` → text input (`:380-385`, no conversion)
→ payload `form[key].trim()` string (`:178`) → `optionalCents` `Number()` → stored `300000`;
`null` → `""` → `null`; `0` → `"0"` → `0` (stored; JSON-LD then refuses ≤0, §2.5 #09/#11).
Typed `"300,000"`/`"300.5"`/`"-5"` → 400 surfaced in the editor alert (`:184,224-229`).
Typed `"1e6"`/`"0x10"` silently stored as 1000000/16 (§2.2). `salaryCurrency` free text is
upper-cased server-side; `salaryPeriod`/region selects emit canonical tokens. Referral
dollars↔cents (`:348-349`) unchanged this cycle. List-row toggle re-sends structured fields
as strings from `toForm` (`:662-675`) → same `Number()` path; explicit `""` for a previously
set field clears it by design.

## 3. Findings (remaining)

### P2

**C3-11-01 — Partial-PUT merge gaps: inverted merged pair → 500; absent `isActive` republishes.**
Evidence §2.4. Editor unaffected (full form); any partial API client hits a DB CHECK 500
instead of a 400, or silently un-hides a job. Fix: FIXABLE_NOW #1. Effort S.

**C3-11-02 — Server still stores half-pairs/currency-less/zero structured salary; JSON-LD
fallback then discards admin-entered GBP intent.**
`jobs.ts:213-245` accepts min-only + GBP (probe §2.5 #06/#07 emit USD/month from free text)
and negative/float-shaped values reaching the builder via direct DB/API shapes fall back
(#13/#14), while zero/inverted/blank-currency pairs suppress (#03/#09–11) — an asymmetric
contract admins cannot predict from the editor, which happily saves min-only + GBP.
Fix: FIXABLE_NOW #2. Effort S.

### P3

**C3-11-03 — Strict parsing done for dates only.** Cents/referral accept `"1e6"`, `"0x10"`,
`"+300000"`, `"300.0"`; boolean garbage silently `false`s (§2.2). `XXX` non-ISO currency
passes server + builder (§2.5 #18). Fix: FIXABLE_NOW #3. Effort S.

**C3-11-04 — Editor leftovers.** No `isFeatured` control (C2 #6 — new jobs cannot be made
featured from the UI; existing value preserved but unchangeable); no expiry help text
(C2 #3 second half); editor Status toggle labels expired-active roles "Live" (§2.6);
pre-G5 `00:00Z` expiry rows keep start-of-day until the date is re-picked (§2.3).
Fix: FIXABLE_NOW #4–#5. Effort S.

**C3-11-05 — `structuredData.normalizeDateValue` still accepts impossible times**
(`2027-01-15 99:99` → `validThrough: "2027-01-15T99:99"`, §2.5). Unreachable via the API
after G5; defence-in-depth only. Fix: FIXABLE_NOW #6. Effort S.

**C3-11-06 — Still no tests pinning any of this** (C2 #7). The 20-case matrix and date/merge
probes above exist only as this cycle's temp scripts. Fix: FIXABLE_NOW #7. Effort S–M.

### Carried over, unchanged (not G5 scope; not re-probed beyond the reads noted)

- `region`/`companyId`/`employerId` remain stored-but-unconsumed (full read of
  `structuredData.ts` confirms no region use; hiringOrganization still hard-coded SwiftJob,
  comment now accurate). Well-formed-but-nonexistent company/employer UUIDs still 500 on FK.
- Toggle/save still freezes effective default application questions as `custom-N` overrides
  (C2-11-08; mechanism unchanged: toggle `:671-674`, `presentJob` defaults `jobs.ts:63-67`).
- Static-fallback resurrection on API failure (C2-11-09) untouched.

## 4. Decisions needed

1. Legacy expiry rows: leave pre-G5 `00:00Z` expiries as start-of-day, or one-off bump to
   EOD? (Needs a prod read first — out of scope here.)
2. Salary pairing strictness: both-or-neither bounds + currency-required (FIXABLE_NOW #2),
   or keep storage permissive and fix only the builder asymmetry (#13/#14)?

## 5. FIXABLE_NOW — exact edits (not applied; read-only cycle)

1. **Post-merge revalidation + `isActive` merge** (`jobs.ts:355-381`): add
   `if (body.isActive === undefined) normalized.isActive = existing.isActive;` alongside the
   ten guards, and after all guards re-check `salaryMinCents <= salaryMaxCents` on the
   merged pair, throwing `ValidationError`. Acceptance: min-only `700000` vs existing max
   `650000` → 400 (not 500); absent `isActive` preserves `false`; editor save unchanged.
2. **Server salary pairing** (`jobs.ts:213-245`): when either cents bound is present, require
   both bounds and a valid `salaryCurrency` (reject `0` bounds while at it, or document why
   `0` is storable). Acceptance: min-only or currency-less pair via API/editor → 400 with a
   specific message; complete GBP pair round-trips; §2.5 cases #06/#07 become unreachable.
3. **Strict cents/boolean tokens** (`jobs.ts:111-120,188-194,213-220,278-279`): accept
   strings only via `/^\d+$/` after trim (numeric types: integer ≥0 as today); replace
   `toBoolean` fallback for `isFeatured`/`isActive` with a throwing variant that accepts
   boolean, `1/0`, `true/false/1/0/yes/no` and rejects the rest; same `/^\d+$/` rule for
   referral strings. Acceptance: `"1e6"`, `"0x10"`, `"banana"`, `2` → 400; editor happy path
   unchanged.
4. **`isFeatured` editor toggle** (`JobsAdmin.tsx`): add `isFeatured: "false"` to
   `EMPTY_FORM` (`:88-117`), declare `isFeatured?: boolean` on `AdminJob` (`:21-34`), add a
   toggle beside Status (`:428-442` pattern) bound to the form string, and boolean-override
   on submit next to `payload.isActive` (`:181`). Acceptance: featured flag settable on new
   jobs and round-trips edit→reload.
5. **Editor expiry semantics + status label** (`JobsAdmin.tsx:420-442`): add help text under
   Expires at ("Live through the end of the picked day, UTC"); make the Status toggle show
   "Expired" when the form's job is active and `isExpiredJob` (adapt the helper to accept
   the form's `expiresAt` string). Acceptance: expired-active job opened in the editor does
   not claim "Live"; picked-date meaning is stated in the UI.
6. **`normalizeDateValue` time validation** (`structuredData.ts:90-144`): capture the time
   groups and reject hour>23 / minute>59 / second>59, mirroring `parseStrictDate`.
   Acceptance: `2027-01-15 99:99` yields no `validThrough`/`datePosted`; EOD ISO still emitted.
7. **Tests** (C2 #7, still outstanding): `structuredData.test.ts` encoding §2.5's 20 cases +
   `validThrough` cases; export `normalizeInput` (or test via `jobService` with a mocked
   repository) covering leap/non-leap dates, EOD storage, merge absent-vs-null per field,
   merged inversion, and cents/boolean strictness after #3. Acceptance: both suites green;
   typechecks stay 0.

## 6. Appendix — evidence log

- **Files read:** `workers-api/src/services/jobs.ts` (full), `repositories.ts:227-304,
  1737-1788`, `JobsAdmin.tsx` (full), `structuredData.ts` (full), `index.ts:2918-2992`
  (admin jobs routes + error mapping), `migrations/021_schema_hardening.sql`,
  `shared/application-questions.ts:164-214`, `data/jobs.ts:34-41`.
- **Probes (temp, `…/Temp/opencode/c3-11/`):** `probe1.mjs` — verbatim-extracted
  `parseStrictDate` (29 inputs), EOD, `optionalCents`/`toBoolean` (10+11 inputs), merge
  simulation over 9 bodies against a distinct-valued fixture, editor round-trip, admin
  partition brute force (8 combos); `probe2.mjs` — real transpiled `structuredData.js`,
  20 pair/currency cases + 9 `validThrough` cases. Environment: Node 24.
- **Typechecks:** workers `tsc --noEmit` exit 0; frontend `tsc -p tsconfig.json --noEmit` exit 0.
- **Unverified:** production DB state (whether 020/021 are applied, whether any job carries
  structured values or legacy `00:00Z` expiries) — no DB contacted by design; "no consumer"
  claims are code-verified for this tree only.
