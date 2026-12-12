# Cycle4-C4-11 — Jobs system re-verification after Cycle3 H5/H6 (2026-12-12)

**Mode:** READ-ONLY. No repo code/config/data edits (this report is the only file written
in-tree). No migrations applied, no DB contacted, no deploy, no real email sent.
**Scope:** the Cycle3 findings/fixes in `CYCLE3_11_JOBS.md` §5 (FIXABLE_NOW 1–7) as
implemented by H5/H6, plus the nine C4 probe duties: post-merge inverted pair 400
(no repo write), absent `isActive` preserves hidden, explicit-null clears, harmonizing
partial updates, strict cents/boolean tokens incl. referral, pairing rejects,
`structuredData` time validation + currency omission, JobsAdmin `isFeatured` trace
(form→payload→normalize), expired toggle label logic.
**Method:** full reads of `workers-api/src/services/jobs.ts`, `jobs.test.ts`,
`structuredData.ts`, `JobsAdmin.tsx`; route mapping in `workers-api/src/index.ts`;
CI definition in `.github/workflows/ci-cd.yml:34-82`. Temp probes only
(`%TEMP%/opencode/c4-11/`, nothing written into the repo):
- `probe.mts` — imports the **real** transpiled `jobs.ts`/`repositories.ts`/
  `structuredData.ts` via repo `tsx` (repo methods stubbed only around
  `jobService.update`, write-call counted). Source-text assertions pin the mirrored
  JobsAdmin logic. **136 assertions, 136 pass, 0 fail.**
- `probe2.mts` — adversarial legacy-row probe. **7 pass, 0 fail.**

**Suites (verified):** `jobs.test.ts` alone **27/27 pass**; full CI tsx suite
(8 files, `ci-cd.yml:56`) **71/71 pass**; `typecheck:libs` exit 0; worker
`tsc --noEmit` exit 0; schema-guard exit 0; frontend `tsc -p tsconfig.json --noEmit`
exit 0; runtime regressions `auth`/`application`/`techcheck`/`email-unsubscribe`
all PASS exit 0 (install step skipped — `AUDIT/runtime/node_modules` already present);
frontend `pnpm run build` exit 0. Node v24.14.1, pnpm 11.18.0.

---

## 1. Verdict vs the Cycle3 FIXABLE list

| # | C3 item | C4 status | Evidence |
|---|---|---|---|
| 1 | Post-merge revalidation + `isActive` merge | **DONE** | `jobs.ts:444` defers pairing, `:464` merges `isActive`, `:471-475` re-checks merged pair before `:484` repo write. Probe §2.1–2.3: inverted merges → `ValidationError`, **0 repo writes**; route maps it to 400 (`index.ts:3087-3088`). |
| 2 | Server salary pairing | **DONE** | `assertValidSalaryPairing` `jobs.ts:162-189` (both-or-neither, currency required, bounds >0, min≤max), applied on create `:322-324` and post-merge on update. Probe §2.5 all 14 cases. |
| 3 | Strict cents/boolean tokens | **DONE** | `parseCentsToken` `:137-157` (`/^\d+$/` strings, safe-int ≥0 numbers), `parseStrictBoolean` `:116-131`, referral via `parseCentsToken` `:269-276`. Probe §2.4: `"1e6"`, `"0x10"`, `"banana"`, `2` all → 400. |
| 4 | `isFeatured` editor toggle | **DONE** | `AdminJob.isFeatured` `JobsAdmin.tsx:34`; `EMPTY_FORM` `:127`; `toForm` normalization `:94`; `toggleFeatured` `:171-175`; button `:472-486`; payload override `:199`. Trace §2.7. |
| 5 | Expiry help text + editor status label | **DONE** | Help span `:451`; `formExpired` `:225-226`; Status label Expired/Hidden/Live `:457-470`. Truth table §2.8. |
| 6 | `normalizeDateValue` time validation | **DONE for HH:MM:SS; offset residual** | `:144-153` rejects hour>23/min>59/sec>59. Probe §2.6: `99:99` now omitted. Residual: offset components unvalidated (`+99:99` emitted) — C4-11-01. |
| 7 | Tests | **PARTIAL** | `jobs.test.ts` now exists (27 tests) and is wired into CI (`ci-cd.yml:56`), covering dates/EOD/pairing/strict tokens/merge/absent-vs-null/post-merge inversion. Still no `structuredData.test.ts` and no JobsAdmin test; harmonizing/legacy probe cases (§2.2, §3) are not encoded — C4-11-02. |

**Overall:** both Cycle3 P2s (C3-11-01, C3-11-02 server side) and the P3 parsing claim
are fixed and probe-clean. Remaining items are defence-in-depth in the JSON-LD builder
(unreachable via the API for stored data), a legacy-row consequence of the new pairing
rule, and the untested builder/editor halves.

## 2. Probe results

### 2.1 Post-merge inverted pair → 400, no repo write (S1)

Existing fixture: min 300000 / max 650000 / GBP (stubbed repo, write-counted).

| Payload (over full required core) | Result |
|---|---|
| `salaryMinCents:"700000"` only (existing max 650000) | **ValidationError** `salaryMinCents must be <= salaryMaxCents`, **0 repo writes** |
| `salaryMaxCents:"200000"` only (existing min 300000) | **ValidationError**, **0 repo writes** |
| Both inverted in one payload (700000/650000 + GBP) | **ValidationError**, 0 writes |

End-to-end: PUT handler maps `ValidationError` → 400 (`index.ts:3087-3088`); the
DB CHECK→500 path of C3 §2.4 is unreachable on this route because the throw precedes
`jobRepository.update` (`jobs.ts:484`).

### 2.2 Harmonizing partial updates (S2)

`update()` defers pairing (`:444`), merges absent keys from the existing row
(`:451-466`), then validates the merged triple. Core required fields are **not**
mergeable — a body missing `title` still 400s with no write (S2l); "partial" covers
the optional structured fields only.

| Partial payload | Merged result |
|---|---|
| min-only `400000` (harmonizing) | passes: 400000/650000 GBP |
| max-only `700000` | passes: 300000/700000 |
| both bounds `500000/600000`, currency absent | **passes** (preserved GBP completes the pair; same payload 400s on create) |
| currency-only `"eur"` | passes: pair preserved, currency `EUR` |
| period-only `"year"` | passes: pair preserved |
| harmonizing bounds + `salaryCurrency:""` | **400** (`salaryCurrency is required…`), 0 writes |
| min explicit `null`, max preserved | **400** (must be provided together), 0 writes |
| both bounds explicit `null`, currency absent | passes: both null, preserved GBP inert |
| min `"0"` | **400** (bounds >0), 0 writes |

### 2.3 Absent `isActive` + explicit-null clears (S3/S4)

- Absent `isActive` preserves the stored value: hidden `false` stays `false`, `true`
  stays `true` (1 write each). Contrast create path, where absent defaults `true`
  (`jobs.ts:252-255`) — the editor always sends explicit `isActive`, so only partial
  API clients see either default.
- Explicit `null`/`""` `isActive` → `false` (hide); `"banana"`/`2` → ValidationError,
  0 writes (§2.4 tokens).
- All-null and all-`""` payloads clear every nullable field (`region`, both cents,
  `salaryCurrency`, `salaryPeriod`, `expiresAt`, `companyId`, `employerId`,
  `referralRewardCents` → `null`); `isFeatured` null/`""` → `false`; absent keys
  preserve all of them (incl. exact `expiresAt` Date and featured `true`).

### 2.4 Strict cents / boolean / referral tokens (S5–S7)

Cents (salary, tested as min with a complete pair):
- **Accept:** `"300000"`, `300000`, `" 300000 "`, `"000300000"`→300000 (leading zeros
  are digit-valid; value-correct).
- **Reject (400-class):** `"1e6"`, `"0x10"`, `"+300000"`, `"300.0"`, `"300,000"`,
  `"300.5"`, `"-5"`, `"banana"`, `300.5`, `-5`, `true`, `[]`, `{}`, `NaN`, `Infinity`,
  `"9999999999999999999999"` (unsafe int), `9007199254740992` (unsafe). Loose max
  `"1e6"` likewise rejected. `""` min with a max present → pairing 400 (§2.5).

Booleans (`isFeatured` and `isActive`):
- **Accept:** `true/false`, `1/0`, `"1"/"0"`, `"true"/"false"`, `"yes"/"no"`,
  `" True "`, `"YES"`, `"No"` (trim + case-insensitive, `:124-128`).
- **Reject:** `"banana"`, `2`, `-1`, `"2"`, `"on"`, `"y"`, `[]`, `{}`, `NaN`.
- `null`/`""` → `false` for both (documented explicit-clear semantics, `:111-115`);
  absent → `isActive:true`, `isFeatured:false` on create.

Referral (`referralRewardCents`, $40–$100 = 4000–10000):
- **Accept:** `"8000"`, `8000`, `" 8000 "`, bounds `"4000"`/`"10000"`.
- **Reject:** `"1e4"` (was accepted pre-fix), `"0x1f40"`, `"+8000"`, `"80.0"`,
  `"3999"`, `"10001"`, `"0"`, `"banana"`, `8000.5`, `-8000`, `true`.
- Absent/`null`/`""` → `null`; in `update()` absent preserves, explicit clears (§2.3).

### 2.5 Pairing rejects on create (S8, `normalizeInput` non-deferred)

Reject: min-only+GBP, max-only+GBP, pair without currency, pair with `""` currency,
pair with `"US"` (format), zero min, zero both, inverted pair, currency-alone `"US"`,
min `"0"` alone. Accept: complete pair (`"gbp"`→`GBP`), fully unset, currency alone
(storable/inert by design, `:167`), period alone. All rejects are `ValidationError`
→ 400 via `index.ts:3066-3067`.

### 2.6 `structuredData`: time validation + currency omission (S9, real module)

Time (`validThrough`; `datePosted` shares `normalizeDateValue`):
- **Now omitted:** `2027-01-15 99:99`, `…T25:00:00Z`, `…T23:60:00Z`, `…T23:59:60Z`,
  `…T24:00:00Z`, non-leap `2027-02-29`, bare-hour offset `+05` (regex).
- **Emitted:** EOD ISO verbatim, date-only verbatim, leap `2024-02-29`,
  space-separator normalized to `T`, valid `Date`→ISO; invalid `Date` omitted.
- **Residual:** `2027-01-15T10:30:00+99:99` is **emitted verbatim** — the regex
  (`:90-91`) captures only HH:MM:SS for validation (`:144-153`); offset digits are
  shape-checked but not range-checked. The worker path is safe here:
  `parseStrictDate("+99:99")` rejects (probe2, `new Date` NaN), so only non-API
  callers can feed the builder such a value.

Currency omission (compensation fallback `$3,000-$6,500/month` present throughout):
- Pair+GBP/month → `GBP 3000-6500/MONTH` ✓; pair+blank currency → **no baseSalary,
  no fallback** ✓; pair+`"US"` → none ✓; pair+numeric currency → none ✓.
- Zero pair+EUR → none (suppressed) ✓; inverted+EUR → none ✓; no pair +
  `"Competitive"` → none ✓.
- Builder asymmetries remain (C4-11-01): min-only+GBP falls back to
  `USD …/MONTH` (GBP intent discarded); negative-min and float-cents shapes also
  fall back; loose string cents `"3e5"` are emitted via `Number()` (`:170`) where
  the server now rejects. All are unreachable for API-stored rows post-pairing;
  reachable only from synthetic/static shapes fed directly to the builder.
- `XXX` (non-ISO 3-letter) still passes both server and builder
  (`/^[A-Z]{3}$/`); cosmetic, see §3.

### 2.7 JobsAdmin `isFeatured` trace: form → payload → normalize (S10)

Source-asserted chain, then simulated end-to-end into the real `normalizeInput`:

1. `AdminJob.isFeatured?: boolean` (`:34`) — API field typed.
2. `EMPTY_FORM.isFeatured = "false"` (`:127`) — new jobs start unfeatured.
3. `toForm` (`:88-94`): `String(value ?? "")` over enumerated keys, then
   `form.isFeatured = form.isFeatured === "true" ? "true" : "false"` — boolean
   `true`→`"true"`, `false`/absent→`"false"` (probe-verified).
4. `toggleFeatured` (`:171-175`) flips the form string; Featured button
   (`:472-486`, `type="button"`, Eye/EyeOff + `is-off`) shows
   `Featured`/`Not featured`.
5. `handleSubmit` (`:182-199`): generic trim loop writes string values, then
   `payload.isFeatured = form.isFeatured === "true"` overrides with a real boolean
   (mirrors `payload.isActive` `:198`).
6. `normalizeInput` (`jobs.ts:365-368`): boolean → `parseStrictBoolean` → stored.

Simulated round-trips into the real normalizer: new+untouched → `false`; new+toggled
→ `true`; edit featured untouched → `true`; edit featured toggled off → `false`.
List-row hide/publish (`:719-720`) sends `payload.isFeatured = Boolean(job.isFeatured)`
alongside flipped `isActive` — probe-verified preserved through `normalizeInput`
(incl. legacy `undefined` → `false`). **No break in the chain.**

### 2.8 Expired toggle label logic (S11)

`isExpiredJob` (`:43-52`) now also maps date-only values to UTC EOD before parsing.
Editor state: `formExpired = form.isActive !== "false" && isExpiredJob({expiresAt: form.expiresAt})`
(`:225-226`); label precedence Hidden > Expired > Live (`:465-469`), `is-off` class
when hidden or expired (`:457`).

| Form state | Label | Probe |
|---|---|---|
| active, future expiry | Live | ✓ |
| active, past ISO expiry | **Expired**, off | ✓ |
| active, picked past date-only | Expired (EOD of that day passed) | ✓ |
| active, picked today (date-only) | Live until UTC EOD (`isExpiredJob` appends `T23:59:59.999Z`) | ✓ |
| `isActive:"false"`, past expiry | **Hidden** (precedence), `formExpired` false | ✓ |
| active, empty expiry | Live | ✓ |
| active, invalid expiry string | Live (`Date.parse` NaN → not expired; unreachable from the date input) | noted |

Click behaviour: toggling an expired-active job → Hidden; toggling a hidden-expired
job → **Expired** (not Live) — the C3-11-04 editor inconsistency is fixed.

### 2.9 Legacy rows meet the new pairing rule (probe2, L1–L7)

Pre-pairing DB rows (min-only, zero pair, currency-less pair, inverted pair) are
preserved verbatim by absent keys — and therefore **fail the post-merge check on any
update**, including editor-shaped full-form saves and list-row toggles, until the
same PUT harmonizes (supply the missing bound/currency) or clears both bounds.
Probe-verified: L1/L2/L3/L7 preserved-legacy → 400 with 0 writes; L4 editor-shaped
legacy min-only (`max:""`) → 400; L5 legacy + harmonizing max in the same PUT →
passes; L6 explicit both-clear → passes. Whether such rows exist in production is
unverified (no DB contacted) — see C4-11-03/decisions.

## 3. Findings (remaining)

### P3

**C4-11-01 — `structuredData` builder residuals (defence-in-depth).**
(a) Time validation covers HH:MM:SS but not offset components: `+99:99` is emitted
verbatim as `validThrough` (§2.6). (b) Pair-presence detection
(`hasStructuredSalaryPair`, `:182-187`) keys off `toCents` validity, so negative/
float/loose-string cents fall back to free-text `USD` instead of suppressing it —
the asymmetry already noted at C3 §2.5 #13/#14, now server-unreachable but still
inconsistent for direct builder callers. (c) `XXX`-style non-ISO 3-letter currencies
pass server + builder despite the server message saying "ISO code" (`jobs.ts:187`).
Fix: FIXABLE_NOW #1–#2. Effort S.

**C4-11-02 — Tests still missing for the builder and editor halves.**
`jobs.test.ts` (27 tests, in CI) pins the worker behaviour of §2.1–§2.5, but there is
still no `structuredData.test.ts` (C3 #7 second half) and no JobsAdmin test; the
§2.2 harmonizing/legacy cases and §2.6–§2.8 matrices exist only as this cycle's
temp probes. Fix: FIXABLE_NOW #3. Effort S.

**C4-11-03 — Legacy structured rows become uneditable until harmonized.**
Any pre-pairing row violating both-bounds+currency+`>0` now 400s on every save/toggle
until an admin completes or clears the pair in the editor (error surfaces in the
editor alert / toggle alert). This is the intended strictness of C3 FIXABLE #2, but
it is a behavioural cliff for existing rows; a prod census is needed before calling
it harmless. Decision §4.1. Effort: census S (read-only query), remediation data-only.

### Carried over, unchanged (not H5/H6 scope; not re-probed beyond the reads noted)

- Zone-less datetimes in `parseStrictDate` parse in the worker's local TZ (C3 §2.1
  caveat; tests pin validity only, `jobs.test.ts:173-176`).
- Pre-G5 `00:00Z` expiry rows keep start-of-day until the date is re-picked (C3 §2.3);
  no migration in tree.
- `region`/`companyId`/`employerId` still stored-but-unconsumed by `structuredData`
  (hiringOrganization hard-coded SwiftJob, comment accurate); well-formed unknown
  company/employer UUIDs still FK-500 (unchanged).
- Toggle/save still freezes effective default application questions as `custom-N`
  overrides (C2-11-08, mechanism unchanged).
- Explicit `null` on `isActive`/`isFeatured` means `false` (hide/unfeature), not
  "preserve" — documented clear semantics (`jobs.ts:111-115`), probe §2.3.
- `artifacts/api-server` carries a separate legacy `normalizeInput`
  (`jobService.ts:62`); not the deployed worker path probed here.

## 4. Decisions needed

1. **Legacy structured rows:** run a read-only prod census (count rows with exactly
   one bound, a zero bound, bounds without currency, or min>max) before/with deploy.
   If any exist, admins must harmonize-or-clear per row in the editor (§2.9) — or
   accept list-toggle 400s until remediated.
2. **Builder symmetry:** tighten `structuredData` (#1/#2 below) to suppress rather
   than fall back on present-but-invalid pairs, or leave it as documented
   defence-in-depth? Server pairing makes it unreachable for stored data either way.
3. **Currency validity:** enforce a real ISO list (reject `XXX`) or keep the
   3-letter shape check and soften the server message from "ISO code" to
   "3-letter currency code"?

## 5. FIXABLE_NOW — exact edits (not applied; read-only cycle)

1. **Offset validation in `normalizeDateValue`** (`structuredData.ts:90-91,124-155`):
   add capture groups for the offset hour/minute and reject hour>23 / minute>59,
   mirroring `:144-153`. Acceptance: `2027-01-15T10:30:00+99:99` yields no
   `validThrough`/`datePosted`; `+05:30`/`Z`/date-only/EOD cases unchanged.
2. **Builder pair-presence symmetry** (`structuredData.ts:165-187,288-290`): detect a
   structured pair by raw presence (both bounds non-null/non-empty) rather than
   `toCents` validity, so present-but-invalid pairs (negative, float, non-digit
   string) suppress the free-text fallback like zero/inverted pairs already do;
   make `toCents` string branch use the server's `/^\d+$/` token rule. Acceptance:
   §2.6 negative/float/min-only-builder cases emit no `baseSalary`; complete GBP
   pair and no-pair USD fallback unchanged.
3. **Tests** (C3 #7 remainder): add `structuredData.test.ts` encoding §2.6
   (pair/currency matrix + time cases incl. post-fix absurd offset) wired into the
   CI tsx line (`ci-cd.yml:56`); extend `jobs.test.ts` with the §2.2 harmonizing
   partials (bounds-without-currency completed by preserved currency; explicit
   `""` currency rejection) and §2.9 legacy-preserved rejections. Acceptance: both
   suites green (counts above baseline), typechecks stay 0.

## 6. Appendix — evidence log

- **Files read:** `workers-api/src/services/jobs.ts` (full, 491 lines),
  `jobs.test.ts` (full, 565 lines, 27 tests),
  `artifacts/swiftjob-systems/src/lib/structuredData.ts` (full, 294 lines),
  `JobsAdmin.tsx` (full, 975 lines), `workers-api/src/index.ts:3043-3107`
  (admin job routes + error mapping), `.github/workflows/ci-cd.yml:34-82,173-282`
  (CI suites), `workers-api/package.json`.
- **Probes (temp, `%TEMP%/opencode/c4-11/`):** `probe.mts` — real transpiled
  `jobs.ts`/`repositories.ts`/`structuredData.ts` via repo tsx; stubbed repo with
  write-count for `update()`; 136 assertions (S1 post-merge inversion ×3, S2
  harmonizing ×10, S3/S4 merge/clear ×13, S5 cents ×22, S6 boolean ×17, S7 referral
  ×15, S8 pairing ×14, S9 structuredData ×24, S10 isFeatured trace ×17 incl. 10
  source asserts + 7 simulated round-trips into real `normalizeInput`, S11 expired
  label ×11 incl. truth table + click behaviour) — **136 pass / 0 fail**.
  `probe2.mts` — legacy-row trap L1–L7 + worker `parseStrictDate("+99:99")`
  rejection — **7 pass / 0 fail**. Outputs saved as `probe-output.txt`,
  `probe2-output.txt` in the same temp dir.
- **Suites:** `jobs.test.ts` 27/27; full CI tsx suite 71/71 (8 files);
  `typecheck:libs`, worker `tsc`, frontend `tsc`, schema-guard all exit 0;
  runtime regressions (auth/application/techcheck/email-unsubscribe) all PASS;
  frontend build exit 0 (`dist/` gitignored). Install step of the runtime job
  skipped locally — `AUDIT/runtime/node_modules` already present.
- **Unverified:** production DB state (legacy pairing violations, pre-G5 `00:00Z`
  expiries, whether 020/021 are applied); live worker/frontend behaviour; real-browser
  JobsAdmin rendering (form→payload→normalize was simulated faithfully against
  source-asserted lines and executed against the real normalizer, not driven in a
  DOM); "no structured test" claims are for this tree only (`structuredData.test.*`
  glob: none).
