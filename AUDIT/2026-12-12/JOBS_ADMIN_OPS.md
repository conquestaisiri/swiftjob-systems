# Jobs Admin ops — filters, pending structured fields, publish checklist (2026-12-12)

**Scope:** `artifacts/swiftjob-systems/src/pages/Admin/JobsAdmin.tsx` (edited) and this report
(new). No edits to `workers-api/src/index.ts`, schema, `data/jobs.ts`, or `index.css`. No API
change, no deploy, no job data changed. Sources read: `AGENTS.md`, PLAN §7
(`PLAN/2026-12-12/00_MASTER_PLAN.md:256-265`), `AUDIT/2026-12-12/05_JOBS_CATALOGUE_AUDIT.md`
(52/95 templated; triage §8), JobsAdmin, and the jobs POST/PUT write path (read-only).

## 1. What changed in JobsAdmin (client-side only)

All on the existing `GET /api/admin/jobs` fetch — no API change, no new endpoint:

- **Live/hidden filter tabs** (`All (n)` / `Live (n)` / `Hidden (n)`, existing
  `.admin-tabs`/`.admin-tab` classes). Counts are computed from the already-loaded
  `jobs` array (`liveCount`/`hiddenCount`), so they stay correct after toggle/delete
  without a refetch.
- **Search by title or slug** (existing `.admin-filters`/`.search-wrapper`/`.filter-input`
  classes, `Search` icon). Case-insensitive substring on `title` and `slug`; combines
  with the active tab. Empty result shows a "No jobs match" empty state with a
  **Clear filter** button (resets search + tab to All).
- **Sort: `postedDate` descending** (default), title A–Z as tie-break. The repository
  already orders this way (`jobRepository.findAll` `orderBy(desc(postedDate))`,
  `workers-api/src/repositories.ts:259-269`), but the client re-sorts defensively so
  order is stable after local toggle/delete updates and if API order ever changes.
  Tie-break matters: audit §2 found 52 roles share `2026-08-06` and 29 share
  `2026-08-01`, so date alone does not order most of the catalogue.
- Editor: five **disabled** structured fields (Region, Salary minimum, Salary maximum,
  Salary currency, Expires at) — see §2. They render current DB values when present
  (e.g. cents shown as dollars) and are never submitted.

Hidden roles remain admin-only: this only filters the admin list; the public API
(`listPublic` → active-only) is unchanged.

## 2. API finding: structured fields exist in the DB but the write API strips them

Task premise said "check zod on POST/PUT". Verified finding: **there is no zod schema
on the jobs routes at all.** `POST /api/admin/jobs` and `PUT /api/admin/jobs/:id`
(`workers-api/src/index.ts:2612-2649`) pass the raw parsed body straight to
`jobService.create(body)` / `jobService.update(id, body)`. Validation lives in
`workers-api/src/services/jobs.ts`:

- `normalizeInput` (`services/jobs.ts:107-169`) builds a **fixed whitelist**
  (`NormalizedJob`, `:82-105`) and returns only those keys. Unknown fields are
  **silently stripped** — not rejected with a 400.
- The whitelist does **not** include `region`, `salaryMinCents`, `salaryMaxCents`,
  `salaryCurrency`, `salaryPeriod`, `expiresAt` (nor `companyId`/`employerId`/
  `isFeatured`). Anything sent for them is dropped before
  `jobRepository.create/update` (`repositories.ts:228-232,271-282` insert/set the
  normalized object only).
- The DB columns **do exist**: `workers-api/src/schema.ts:138-146`
  (`companyId`, `employerId`, `region`, `salaryMinCents`, `salaryMaxCents`,
  `salaryCurrency`, `salaryPeriod`, `expiresAt`, `isFeatured`, all nullable/defaulted)
  via `workers-api/migrations/020_companies_employers_billing.sql:26-35`. Because
  `listAdmin` does `select()` * and `presentJob` spreads the row (`services/jobs.ts:57-69`),
  these values **round-trip on read** — they are simply always `null`/default today
  unless set by SQL or another writer. The audit §5 statement ("no such field in the
  jobs table") predates migration 020 landing in the tree; columns now exist, the
  **write path** is the gap.
- Frontend `Job` (`artifacts/swiftjob-systems/src/data/jobs.ts:10-32`) has no
  structured fields either; `AdminJob` in JobsAdmin now declares the five optional
  read fields locally for display only.

### What the editor does about it (no silent loss)

- The five fields are rendered **disabled** with helper text
  "Backend field pending — not saved yet." They are read from the loaded job row,
  not bound to editable form state, and are absent from `EMPTY_FORM`.
- `handleSubmit` and the list-row live/hidden `toggleActive` both run the payload
  through `withoutPendingFields(...)`, which deletes the five keys before sending.
  (`toForm()` copies every key on the row, so without this an edit/toggle would
  otherwise send them to be silently stripped — the exact failure mode avoided.)
- Pre-existing behaviour unchanged: other row keys (`id`, timestamps, etc.) ride
  along in the payload and are stripped by the same whitelist; only the five named
  structured fields are newly guaranteed absent.

### Exact backend change needed (for the API owner — NOT made here)

1. **Extend the whitelist** in `workers-api/src/services/jobs.ts`: add the five fields
   (+ `salaryPeriod` if wanted) to `NormalizedJob` and parse them in `normalizeInput`,
   validating like the existing fields (throw `ValidationError` → 400):
   - `region`: optional; trim; if present require one of `US|UK|CA|IE|Global`
     (PLAN §7) — reject anything else.
   - `salaryMinCents`/`salaryMaxCents`: optional integers ≥ 0; if both present
     require min ≤ max; accept numeric strings (editor sends strings) or numbers.
   - `salaryCurrency`: optional; uppercase 3-letter code (`USD|GBP|CAD|EUR` at launch).
   - `expiresAt`: optional; must parse as a date; store as ISO timestamp or `null`
     when empty.
   Adding zod only in `index.ts` is **not** sufficient — `normalizeInput` would still
   drop the values. Either teach `normalizeInput` (matches the current service pattern)
   or replace it with a zod schema whose output is the insert object.
2. **Enforce expiry on read**: `jobRepository.findAll(false)` / `findBySlug` currently
   filter only `isActive`. Once `expiresAt` is writable, the public queries must also
   exclude `expiresAt <= now` (admin list keeps showing them, ideally badged expired).
   Until then, expiry is manual (§4).
3. **Frontend follow-up** (separate change): add the fields to the `Job` type, un-disable
   the editor inputs (bound to form state, cents↔dollars like the existing referral
   field), show region/salary/expiry in the admin table, and only then remove
   `withoutPendingFields`.

## 3. Publish checklist (implements audit §8 triage — default is retire)

A role may be set **Live** (`isActive=true`) in JobsAdmin only when **all** hold,
recorded by the person publishing (there is no verified-by field yet — use the ops
ticket/notes until §2.3 lands):

- [ ] **Real employer/hiring need verified for this exact role** — named employer or
      confirmed internal need on record; never "staffed for several companies" prose.
      (Until `companyId` is writable, record it outside the job row; never invent a
      client name on the page.)
- [ ] **Pay verified** — owner-confirmed band in terms that can be checked, or honest
      expectation-based wording. Remove unverified extras: the `appointment-setter`
      "+ performance bonus" wording and unverified benefits claims (incl. the Senior
      template's "equity-style growth paths" / learning-budget lines, audit §3) until
      confirmed. Never publish a cloned tier band (`$3,000–$6,500/month` ×18 etc.).
- [ ] **Role-specific copy** — responsibilities, must-have vs nice-to-have
      qualifications, skills, and tools written for *this* job; tools/schedule only
      where verified; no `(if applicable)` hedges left as filler. The 52 template
      roles (Entry n=19, Senior n=18, Mid n=15) fail this by default.
- [ ] **Canonical slug** — duplicate-intent pairs keep one slug (prefer bespoke):
      retire `back-end-developer` for `backend-developer`, `front-end-web-developer`
      for `frontend-developer` (audit §8).
- [ ] **Regulated roles** (`telehealth-physician`, `teleradiologist`,
      `clinical-research-associate`, `medical-coding-specialist`, `corporate-counsel`,
      `actuary`, …): verified licence/jurisdiction facts on the page, else retire.
      Never invent licences (AGENTS.md).
- [ ] **Application questions** — distinct role-specific first prompt present and in
      sync (`shared/role-application-prompts.ts` ↔ slug; audit §6 found 0 drift at
      95/95 — re-check after any slug change). Custom prompts saved in the editor
      persist with the job; verify the saved prompt is what applicants will see.
- [ ] **Dates honest** — `postedDate` is the real (re)publish date, not a bulk seed
      date left over from import; department bucket correct (audit §2 note).
- [ ] **Post-publish check** — open the public careers page for the slug, confirm it
      is listed (and hidden roles are not), confirm pay/region display, and confirm
      the sitemap picks it up (`/api/sitemap.xml` is authoritative; build-time
      fallback merges live slugs).

**Retire = set Hidden** in JobsAdmin (keep the row + history; public API and sitemap
exclude it automatically). Applied to today's catalogue per audit §8: the **52
templated roles default to retire pending (1)–(3) verification**; the **43 bespoke
roles default to verify-then-keep**. Do not bulk-publish to hit a number — PLAN §7's
honest target (~30 verified roles) beats 95 templates.

## 4. Expiry handling plan

**Today (no writable `expiresAt`):** expiry is manual, using the new Hidden tab +
date-desc sort, which puts the oldest live roles at the bottom of the Live list:

1. **Weekly:** open Jobs → Live tab; review the oldest `postedDate` roles first.
2. **Re-verify or hide:** keep a role live only if the §3 checklist still holds and
   there is a current hiring need; otherwise toggle it Hidden (row/history kept,
   reversible when a real need returns).
3. **45-day guide (PLAN §7):** a role goes stale 45 days after its *verified*
   (re)publish date — **not** after its seeded `postedDate`. Caution: 81/95 roles
   carry bulk seed dates (`2026-08-06`/`2026-08-01`), so age-from-`postedDate` alone
   would hide nearly everything at once. Do not auto-hide on the seed date; when a
   role is genuinely re-verified/re-posted, set `postedDate` to that real date in the
   editor (that is the manual "re-verify" stamp until `expiresAt` exists).
4. Record pass/fail per role in the ops notes (same record as §3) so "checked, kept"
   is distinguishable from "never looked at".

**Target (once §2 lands):** set `expiresAt` = publish + 45 days in the editor; public
listings/sitemap exclude expired roles automatically (§2.2); admin list shows expired
roles in the Hidden view (badged "Expired" — a display label only, `isActive`
unchanged) so ops can renew (new `expiresAt` + fresh `postedDate` + §3 re-check) or
leave retired. No cron is required for correctness if read-filtering is in the public
queries; a scheduled sweep is unnecessary complexity.

## 5. Verification

- Frontend typecheck (`npm run typecheck` in `artifacts/swiftjob-systems`): **fails with
  one pre-existing error outside this change** —
  `src/pages/CandidateApplications.tsx(386,49): error TS2339: Property 'id' does not
  exist on type 'never'`. **No errors in `JobsAdmin.tsx`.** That file was not touched
  here (the working tree carries parallel uncommitted work; `git status` shows
  `CandidateApplications.tsx` modified by other sessions). Not fixed — out of scope
  (exclusive files) — but the owner of that change should clear it; this change adds
  zero new type errors.
- Behavioural checks by construction (no live API exercised, no deploy): tabs/search/
  sort run purely on the fetched `jobs` array (`useMemo`); counts derive from the same
  array; editor submit and row toggle strip the five pending keys
  (`withoutPendingFields`); disabled inputs carry no `onChange` and no form-state keys
  for new jobs.
- Encoding check (2026-12-12, Node `TextDecoder` with `fatal: true`) — **PASS, no BOM**:

  ```
  JobsAdmin.tsx: utf8=PASS bom=no bytes=30455
  JOBS_ADMIN_OPS.md: utf8=PASS bom=no bytes=12988
  ```

## 6. Residual risks / follow-ups (not changed here)

- Structured fields remain unwritable until §2 is implemented; pay stays free-text
  (`compensation`) and unverifiable bands remain publishable in the editor — the §3
  checklist is the interim gate, enforced by process, not code.
- `salaryPeriod`, `companyId`, `employerId`, `isFeatured` are in the same stripped
  set (DB columns exist); the editor does not display them. Include them in §2 if the
  employer model (PLAN §7/§9) is implemented together.
- 52 near-duplicate templated pages stay live until §3 triage is executed with
  `isActive` flips in JobsAdmin (the mechanism now makes that queue easy to work:
  Hidden/Live tabs + search).
- The seeded-date caveat (§4.3) also affects sitemap `<lastmod>`; treat it as a seed
  signal, not freshness proof, until real publish dates/`expiresAt` land.
