# C8.03 — Application flow (JobPage validation, role prompts, resume, POST /api/applications, confirmation, email)

**Verdict: PASS_WITH_ISSUES** — the server path is largely sound (authoritative title/job lookup,
server-bound role answers persisted with their prompts, MIME+extension+signature resume checks,
copy-on-write saved CV, duplicate + idempotency pre-checks backed by unique indexes), but four
defects are worth fixing now: (1) a duplicate-race `23505` without a matching submission key falls
through to **500 instead of 409**; (2) client validation is much thinner than the server schema, so
most field errors surface late as one generic banner message; (3) `coverLetter`/`relevantExperience`
are always submitted but never rendered (dead/invisible fields); (4) the named confirmation hero is
asserted from URL query params with no server verification, so a crafted link displays a fake
"application received" greeting. Prompt catalogue ↔ fallback jobs sync is **currently exact**
(95 = 95, verified below) but guarded only by a hardcoded count, not a cross-check.

**Method / constraints honored:** read-only code inspection of the working tree (HEAD `d359750`;
`JobPage.tsx` already carried uncommitted modifications before this audit — audited as-is). No
production submissions, no API calls, no build. The local runtime harness
(`AUDIT/runtime/application-regression.mjs`) was **not re-run** because it rewrites
`AUDIT/evidence/application-regression.json` and a generated bundle, outside the permitted write
set; its pre-existing evidence file reports 7/7 PASS (unknown/closed job 410 before write, missing
resume 400, extension/content mismatch 400, valid PDF → 201 + 2 emails + 1 object, idempotent
replay → 200 with no duplicate writes/email). Slug/prompt counts below were executed read-only.

## 1. JobPage form validation (client)

`artifacts/swiftjob-systems/src/pages/JobPage.tsx`. The form is `noValidate` (`:989`), so native
`type=url/email/date` checks and the `min` attribute on the date input (`:1289`) do not run; all
checking is the hand-written `validate()` (`:520-555`).

| Aspect | Client behavior | Server expectation (§4) | Gap |
|---|---|---|---|
| Required fields | 13 fields non-empty after trim (`:523-540`): fullName, email, phone, country, city, timezone, yearsExperience, education, englishProficiency, noticePeriod, expectedSalary, earliestStartDate, skills | Same fields `min(1)` in Zod | Aligned |
| Email format | Regex `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` (`:541-543`) — looser than Zod `.email()` | Zod email, max 320 | Invalid-but-regex-passing emails fail late with the server's *first* error only (§4) |
| Phone | Non-empty only; `type=tel`, no pattern/length | `min(1).max(40)`, any chars | >40 chars or garbage passes client, 400s server-side |
| LinkedIn / portfolio URLs | Optional, `type=url`, **no format check, no error UI** (`:1124-1147`) | `httpUrl`: valid URL, http(s) only, max 2048 (`index.ts:704`) | Bad URLs (e.g. `javascript:…`, bare text) submit and fail server-side with no field-level feedback |
| Select enums (country, timezone, yearsExperience, education, english, notice) |_constrained by `<select>` options, but **profile/latest-application prefill** (`:333-351`) can inject values not in the option lists; the select then shows blank while state submits the legacy value | Free strings with length bounds only (§4) | Silent submission of off-list values; also see F9 (§8) |
| `earliestStartDate` | `min={today}` attribute only (inert under `noValidate` path — JS `validate()` never compares dates) | `z.string().date()` — **past dates accepted** | A past date (incl. prefilled from a previous application) submits successfully |
| `expectedSalary` | Free text, non-empty only | `min(1).max(160)` free text | Consistent (both free text), but nothing prevents non-salary junk; accepted design |
| `skills` | Non-empty only, no `maxLength` | max 2000 | >2000 chars fails late, generic banner |
| Role answers | Required answers non-empty (`:547-551`); textarea `maxLength=5000` truncates typing (`:1342`) | Trimmed, ≤5000 each, required enforced, prompt bound server-side (§4) | Client `maxLength` hides overflow instead of erroring — benign |
| Dead fields | `coverLetter` + `relevantExperience` exist in state (`:176-177,196-197`), are submitted via `Object.entries(form)` (`:572-574`), and `relevantExperience` can be invisibly prefilled from the profile (`:350`) — **neither has any rendered input** | Both optional, default `""`, stored `NOT NULL` | F3: always-`""` (or invisibly prefilled) data reaches the admin/candidate record |
| Resume presence | Errors only if no file **and** saved-CV not selected (`:544-546`) | Same rule server-side (§3) | Aligned |

On validation failure the page scrolls to the first `.field-error` (`:559-563`) — good — but
server rejections only set a banner (`:610-616`) with no field mapping, so late failures strand the
user hunting through a 17-field form.

**Prefill note:** when a candidate token exists, JobPage fetches `/api/candidate/profile`
(`:297-361`), locks the email to the verified account email (`readOnly`, `:1029`), and seeds other
fields from profile/latest-application defaults. On 401 it clears the token and dispatches
`candidate-session-change`. Prefill is display-honest ("Review them before submitting", `:992-998`).

## 2. Role prompts: `shared/role-application-prompts.ts` vs `data/jobs.ts`

- **Sync (executed check):** `data/jobs.ts` contains **95 distinct slugs**; the prompt catalogue
  contains **95 keys with 95 distinct values**; the two slug sets are **exactly equal** (both
  directions of the set difference empty). `jobs.ts` carries **zero** `applicationQuestions`
  overrides, so every fallback role renders defaults computed from the catalogue.
- **Rendering:** `JobPage` calls `applicationQuestionsForJob(slug, title, job.applicationQuestions)`
  (`:239-241`) via the thin re-export in `lib/applicationQuestions.ts`. In
  `shared/application-questions.ts:147-162`, a catalogue hit makes the role-specific prompt the
  first question (id `role-<slug>`, required) followed by family follow-ups 2–3
  (`QUESTION_SETS[track].slice(1)`); a miss falls back to the family set verbatim — i.e. a published
  role with no catalogue entry and no admin override silently gets a **generic family first prompt**,
  contrary to the AGENTS.md rule ("add a role-specific prompt when it is published or an explicit
  admin override").
- **Server parity:** the Worker computes the same defaults in `presentJob`
  (`workers-api/src/services/jobs.ts:57-69`), so API-served and fallback-served jobs use identical
  prompt derivation. Admin overrides **replace the whole set** when non-empty
  (`application-questions.ts:207-214`); the Jobs editor only ever writes required questions
  (`JobsAdmin.tsx:184-188,715-718`), regenerates ids as `custom-1…n` on each save, and has no
  length UI guard (server bounds: ≤6, 8–240 chars, unique prompt + id — `:164-205`).
- **Guard weakness (F7):** `shared/application-questions.test.ts:24-35` asserts only
  `Object.keys(ROLE_SPECIFIC_QUESTION_PROMPTS).length === 95` and value distinctness. Nothing
  compares catalogue keys against `data/jobs.ts` slugs, and nothing stops a DB-published role
  (`services/jobs.ts` `create`/`update`, `:426-497`; `normalizeInput` accepts empty
  `applicationQuestions`, `:256-261`) from going live with family-generic questions.
- **Static fallback divergence (F8):** `jobsApi.ts:23-37` deliberately falls back to static `JOBS`
  on network/5xx (never on a clean 404). During an API outage a since-deactivated role can still
  render a full form; submit then 410s server-side (§4), and if the DB copy has admin question
  overrides, fallback-computed answers will mismatch the server's current set → 400 "do not match
  this position" after the applicant completed everything.
- Track inference (`application-questions.ts:115-145`) is order-sensitive by design (e.g.
  `operations-analyst` resolves to `data` via the explicit rule at `:128` before `operations` at
  `:131`); no defect found.

## 3. Resume rules

| Rule | Client (`JobPage.tsx`) | Server (`workers-api`) |
|---|---|---|
| Required | File or saved-CV checkbox required (`:544-546`) | Missing/empty file **and** no saved id → 400 (`index.ts:855-857`) |
| Types | `file.type` allowlist PDF/DOC/DOCX only (`:1496-1508`); `accept` attr on input (`:1440`, bypassed by drag-drop, same handler) | MIME allowlist **and** extension-must-match-MIME **and** magic signature (`services/storage.ts:45-57`): PDF `%PDF-` (5 bytes), DOCX `PK` (2 bytes), DOC OLE header (4 bytes) |
| Size | >10 MB rejected (`:1509-1515`) | >10 MB → 400 (`index.ts:858`); whole body >12 MB by declared `Content-Length` → 413 (`:774-776`) |
| Both file + saved | Selecting saved clears the file input (`:1367-1374`); selecting a file clears saved (`:1516-1517`) | File(size>0) + saved id → 400 (`:852-854`) |
| String resume field | n/a | `typeof resumeField === "string"` → 400 (`:848-850`) |

Findings:
- **Signature depth (F6):** the checks are prefix-only. Any ZIP renamed `.docx` with a DOCX MIME
  type passes (`PK` is the entire DOCX test), and any file starting `%PDF-` passes as PDF. Such
  files are stored and later served to admins as broken documents. No malware/content scan is
  evidenced anywhere in the storage path. The client additionally trusts `file.type` alone, which
  some OS/browser combinations report as `""`/`application/octet-stream` for `.doc`/`.docx` —
  a false-reject UX risk with no extension fallback client-side.
- The extension↔MIME↔signature triple check server-side is exactly what the pre-existing harness
  case "Mismatched extension and content rejected" pins.

## 4. POST /api/applications — validation pipeline (`workers-api/src/index.ts:383-388,444,704-1012`)

Order of operations, each step before any write:

1. **Rate limit:** 10 applications/hour/IP (`applicationLimiter`, `:383-388`, mounted `:444`).
2. **Idempotency-Key format** (`:743-746`): optional header; if present must match
   `^[A-Za-z0-9:_-]{16,128}$`, else 400. Absence is allowed (key stored as `null`).
3. **Content-Type** must be multipart or urlencoded, else 400 (`:747-753`).
4. **Content-Length gate** (`:765-776`): header must be all digits, finite, ≥1 (absent/invalid →
   400, closing the old "missing = 0" bypass); >12 MB → 413. The code honestly comments the
   residual (`:759-764`): a client lying about a small length while streaming chunked is only
   stopped by platform limits + the rate limiter, because `c.req.formData()` buffers first (**F10**).
5. **Field copy** (`:779-787`): non-`resume` entries must be strings; a file under any other key →
   400. Duplicate keys are last-wins; unknown keys are later stripped by Zod. Only the first
   `resume` file is ever read (`formData.get`, `:847`).
6. **Zod schema** (`:705-735`), first error message only → 400 (`:789-792`): `jobSlug` slug regex
   ≤120; `position` ≤160 (later **discarded** in favor of the DB job title); `fullName` ≤160;
   `email` ≤320; `phone` ≤40; `country`/`city`/`timezone` ≤100 free strings; optional
   `linkedinUrl`/`portfolioUrl` http(s) URLs ≤2048; `yearsExperience` ≤100; `education` ≤200;
   `englishProficiency`/`noticePeriod` ≤100; `expectedSalary` ≤160; `earliestStartDate` must be a
   valid date string (**past allowed**); `skills` ≤2000; `relevantExperience`/`coverLetter` ≤5000
   optional; `savedResumeApplicationId` UUID optional; `roleAnswers` ≤40,000 chars optional;
   `campaignSlug` slug regex ≤80; `referralCode` `SJREF-XXXXXXXX` uppercased.
   No enum enforcement on the select-backed fields (**F9**, §8).
7. **Job must be public-live:** `jobService.getBySlug` → repository `findBySlug(slug, false)`
   requires `isActive = true` and unexpired (`repositories.ts:245-265`; service wrapper
   `services/jobs.ts:412-415`); unknown/inactive/expired → **410** before writes (`:794-795`).
8. **Idempotency pre-check** (§5) → 200 replay or 409 key-in-use (`:799-816`).
9. **Duplicate pre-check** (§5) → 409 `{duplicate:true}` (`:818-831`).
10. **Dynamic answers:** `normalizeApplicationAnswers(job.applicationQuestions ?? [], …)`
    (`:833-844`) — ids must match the server's *current* question set exactly (unknown/duplicate →
    400), answers trimmed ≤5000, required enforced, and the **server's prompt text** is what gets
    persisted with each answer (`application-questions.ts:216-258`; stored as `role_answers` jsonb,
    `schema.ts:64`). Client-supplied prompt labels are ignored (pinned by
    `application-questions.test.ts:59-74`).
11. **Resume presence / saved-CV authorization** (§3, §6) — 400/401/403/404 as applicable
    (`:846-933`).
12. **Create:** `applicationService.create` uploads/copies the resume, inserts the row, records the
    `applicationSubmitted` footprint, and deletes the just-written object if the insert fails
    (`services/applications.ts:24-66`). Referral attribution is best-effort after create
    (`index.ts:953-965`). Emails are fired via `waitUntil` (`:969`, §7). Returns **201** with
    `applicationId` + `referenceCode` (`:976-985`). **No candidate profile is created or updated
    from the unverified email** (`:947-952`) — compliant with AGENTS.md.

There is **no Turnstile verification on this route** (`verifyTurnstile` is used by contact/auth
routes at `index.ts:306-347,1972,2152`, never in `:737-1012`); abuse resistance is the per-IP
limiter plus the body gates above. See F10.

## 5. Duplicate 409 + idempotency

- **Pre-checks:** idempotency replay by `submission_key` (`repositories.ts:141-149`) requires the
  stored row's email (case-insensitive) **and** position title to match the retry before returning
  the original `applicationId`/`referenceCode` with 200 (`index.ts:799-816`) — one caller's key
  cannot be used to harvest another's identifiers. Duplicate-per-role pre-check is case-insensitive
  `lower(email)` + `jobSlug` (`repositories.ts:123-139`) → 409 `duplicate:true`, which JobPage
  renders with an "Open candidate portal" link (`JobPage.tsx:610-616,1458-1462`).
- **DB backstop:** partial unique index on `(lower(email), job_slug) WHERE job_slug IS NOT NULL`
  (`migrations/015…sql:2-4`) and unique partial index on `submission_key`
  (`migrations/013…sql:4-6`; column also `.unique()` in `schema.ts:61`). The startup schema guard
  verifies the *columns* exist (`services/schema.ts:38-42,91`) but **not the indexes** — whether
  these indexes exist in production cannot be verified from code (§9).
- **F1 — race fall-through to 500:** the `23505` catch (`index.ts:986-1011`) only recovers when an
  `Idempotency-Key` header is present **and** a row with that key is found matching email+position.
  A concurrent duplicate that loses on the email/job index — with no key (header is optional), or
  with a key whose row was never written because the *other* index fired — falls through to a
  generic **500**. The user loses the `duplicate:true` portal guidance precisely in the
  double-submit race the 409 exists for. (JobPage always sends a key, so the pure no-key case is
  API-only; the mismatched-index case is reachable from the real UI under concurrency/retry.)
- **Key lifecycle (F5):** JobPage mints one `crypto.randomUUID()` into `submissionKeyRef`
  (`:236,595-596`) and **never clears it** — not on slug change (`:243-266` resets answers/errors
  only) and not after a key-in-use 409. Applying to a second role via SPA navigation reuses the key;
  the server then correctly answers 409 "key already in use" (position mismatch) and the UI dead-ends
  until a full reload. Retries after a lost response correctly replay (200) — that part works.
- **Enumeration note:** steps 8–9 run before resume/answer validation and before any auth, so an
  unauthenticated caller who knows an email + slug can distinguish "already applied" (409) from
  "proceeds" — inherent to the apply-before-account model; the proceeding branch also creates a real
  application and confirmation email to that address (rate-limited only). Recorded as accepted
  residual risk, not a code defect.

## 6. Saved-CV reuse (`index.ts:846-933`; profile endpoint `:3362-3511`)

- Requires a valid candidate session (401 otherwise, `:862-866`) whose email equals the application
  email (403 otherwise, `:867-869`) — the unverified form email alone never unlocks another
  account's CV. JobPage only sends `Authorization` when saved-CV is selected (`:600-603`) and only
  offers the checkbox when the profile endpoint returned a `savedResume` (`:1362-1381`).
- **Profile-first resolution:** if the candidate profile owns a `resumes/profile-…` copy, it is used
  **only after verifying the object still exists in R2** (`:874-888`); the carrier
  `savedResumeApplicationId` is then not consulted (which is why the profile endpoint may return a
  nil-UUID placeholder carrier, `:3502` — `findById`'s version-digit regex rejects it cleanly if
  ever reached, `:163-166` in `repositories.ts`). Fallback is the carrier application, accepted only
  if its email matches the session and its object exists (`:890-912`); failures map to 404 with
  "upload it again" copy, never a 500.
- **Self-contained copy:** `applicationService.create` duplicates the source object to a fresh key
  for the new application (`services/applications.ts:24-31`, re-validated inside `duplicate()`,
  `storage.ts:87-118`), so each application owns its resume and deleting the source cannot break
  later applications. Insert failure deletes the new copy (`:59-65`). Latent only: if both
  `savedResume` and `resumeFile` were ever passed to the service directly, the upload would orphan
  the duplicate — unreachable via HTTP because of the both-present 400 (`index.ts:852-854`).

## 7. Named confirmation page + emails

**Confirmation page** (`ApplicationSuccess.tsx`, route `/careers/apply/success`):
- JobPage redirects with `id`, `position`, `job`, `email`, `name`, `ref`, `campaign` in the query
  string (`JobPage.tsx:618-629`). The hero greets the applicant **by the client-supplied `name`
  param** and asserts receipt for the client-supplied `position` (`ApplicationSuccess.tsx:41-46,131-139`)
  **without verifying anything server-side**. The server-verified fetch that exists
  (`GET /api/assessments/:applicationId` requires matching email + reference code, `index.ts:1097-1112`)
  silently fails closed in the UI — on any mismatch, missing param, or entirely fabricated URL
  (no `id` at all), the page still renders "Application received / Thank you, \<name\>" with a
  reference pill (falling back to the first UUID segment, `:112-115`). **F4.**
- Positives: `apply_submit` tracking fires once per `applicationId` (sessionStorage-deduped,
  `:52-72`) and its properties carry only slug/position/campaign — no email/name. The assessment /
  tech-check CTAs are unlocked only from the verified payload (`:74-110`), and the copy correctly
  distinguishes technical check (available now) from role assessment (only after the team advances
  the application, `:209-221,239-242`). The page is `noindex` via the `careers/apply` private-route
  pattern (prior cycles). Residual: email + application id + reference code live in the URL
  (history, screenshots, shoulder-surfing) — a sessionStorage handoff would avoid that but is a
  larger change (**F4** partial).

**Emails** (`workers-api/src/services/applications.ts:68-98` → `services/email.ts`):
- **Applicant confirmation** (`email.ts:1144-1158`, body `:820-844`): to the application's own email;
  subject `Application Received: <position> at SwiftJob`; body greets `fullName` (HTML-escaped via
  `esc()`, `:831`), names the position, aims at a 2–3 business-day review ("aims to review" — softened,
  but still an ops claim repeated on the success page `:231`), directs to the candidate portal for the
  technical check with assessment unlock explained, generic `/login` button, and the `referenceCode`
  block when present. **No hardware/device specs, no resume content, no other candidate data** —
  compliant. Transactional stream/tag `application_confirmation`.
- **HR notification** (`email.ts:1119-1127`, body `:797-815`): to `HR_EMAIL` only; subject and body
  carry candidate name, role, and application UUID, with an admin deep link searching by that id.
  No email/phone/resume attachment — deliberately minimal. Transactional, tag `application_notification`.
- **Delivery (#F11):** both sends are independent best-effort (`trySend` logs and continues); the
  applicant still receives 201 + "Check your email for confirmation" (`index.ts:981-983`) even if
  both sends fail. There is no outbox/retry evidenced in this path — a lost confirmation email is
  recoverable only via the portal magic-link flow, which the success page does offer.

## 8. Findings summary

| # | Finding | Where | Severity |
|---|---|---|---|
| F1 | Duplicate-race `23505` without a matching submission-key row → 500 instead of 409 `duplicate:true` | `index.ts:986-1011` vs migration 015 index | Medium |
| F2 | Client validation thinner than server schema (URLs, phone length, date sanity, skills length); server returns first-error-only banner, no field mapping | `JobPage.tsx:520-555,610-616`; `index.ts:790-792` | Medium |
| F3 | `coverLetter`/`relevantExperience` submitted on every application but rendered nowhere; `relevantExperience` can be invisibly prefilled and submitted | `JobPage.tsx:176-197,350,572-574` | Medium-Low |
| F4 | Named confirmation hero trusts URL params (name/position/ref) with no server verification; crafted URLs show a fake receipt; identifiers travel in the query string | `ApplicationSuccess.tsx:40-55,112-143` | Medium-Low |
| F5 | `submissionKeyRef` never cleared on slug change or key-in-use 409 → second-role apply dead-ends until reload | `JobPage.tsx:236,243-266,595-596` | Low |
| F6 | Resume signature checks are prefix-only (DOCX = `PK`); client trusts `file.type` alone (false-reject risk); no content/malware scan evidenced | `storage.ts:30-57`; `JobPage.tsx:1496-1515` | Low |
| F7 | Catalogue↔jobs sync currently exact (95=95) but guarded only by a hardcoded count test; no publish gate requires a role-specific prompt or override for new DB roles | `application-questions.test.ts:24-35`; `services/jobs.ts:256-261,426-497` | Low |
| F8 | Static fallback renders forms for DB-deactivated roles during API outages; fallback answers can mismatch DB question overrides → late 400/410 | `jobsApi.ts:23-37` | Low |
| F9 | Server accepts out-of-enum select values and past `earliestStartDate` (length/date-shape checks only); legacy prefill values submit silently | `index.ts:722-728` | Low |
| F10 | No Turnstile on POST /api/applications (limiter + body gates only); declared-length gate still buffers the body before any cap (honestly commented residual) | `index.ts:383-388,754-776` | Low (accepted-model residual) |
| F11 | Confirmation/HR emails are best-effort `waitUntil` sends; 201 promises "check your email" even when both fail; no retry/outbox in this path | `services/applications.ts:68-98`; `index.ts:969,981-983` | Low |

**Positives worth noting:** server-authoritative job title and public-live lookup before any write;
answers bound to current server prompts with the prompt persisted per answer; both-or-neither resume
rules enforced identically on client and server; saved-CV bound to verified session email with
existence-checked, copy-on-write storage; duplicate/idempotency pre-checks that never leak another
submission's identifiers; escaped, minimal, hardware-free emails; no candidate profile ever created
from an unverified application email.

## 9. FIXABLE_NOW

1. **F1 — duplicate-race 409:** capture `submittedJobSlug` alongside `submittedEmail`/
   `submittedPosition` (`index.ts:740-741,796-797`); in the `23505` catch, after the submission-key
   attempt, fall back to `findByEmailAndJobSlug(submittedEmail, submittedJobSlug)` and return the
   same 409 `{duplicate:true}` body as `:823-831` when a row matches. Code-only; no schema change.
2. **F2 — mirror server bounds client-side:** in `JobPage.tsx` `validate()` add URL validity
   (http/https, ≤2048) for LinkedIn/portfolio with field errors, phone ≤40, `skills` ≤2000,
   and a future-date check for `earliestStartDate`; add matching `maxLength` attributes. (Server
   side, optionally return the full Zod issue list instead of `errors[0]` at `index.ts:791` —
   larger; the client mirror alone removes most late failures.)
3. **F2/F9 — reject past start dates server-side:** add a refine to `earliestStartDate`
   (`index.ts:727`, e.g. lexicographic `>=` today's UTC `YYYY-MM-DD`) and the same check in
   `validate()`. Note prefilled legacy values may then error visibly — desired.
4. **F3 — remove dead fields from the client payload:** drop `coverLetter`/`relevantExperience`
   from `FormData`/prefill/submit (`JobPage.tsx:176-177,196-197,350,572-574`). Server schema
   defaults (`index.ts:729-730`) keep API compatibility; role answers already replace the cover
   letter per the form's own intro copy (`:1318-1320`). Alternative (product call): render the
   fields — do one or the other, not both half-states.
5. **F4 — gate the named hero on verification:** render the "Thank you, \<name\>" receipt hero only
   once the `GET /api/assessments/:id` fetch (`ApplicationSuccess.tsx:74-101`) returns `ok`; extend
   that payload with the stored `fullName`/`jobTitle` (already identity-checked server-side,
   `index.ts:1098-1103`) and greet from the verified values; show a neutral "check your email /
   sign in" state otherwise. Moving identifiers out of the URL (sessionStorage handoff) is the
   larger follow-up — not required for this fix.
6. **F5 — clear the submission key on navigation/terminal states:** reset `submissionKeyRef.current
   = null` in the slug-change effect (`JobPage.tsx:243-266`) and regenerate it when a 409
   "submission key is already in use" response is received (`:610-616`).
7. **F7 — cross-check catalogue vs fallback jobs:** add a test/script asserting
   `ROLE_SPECIFIC_QUESTION_PROMPTS` keys exactly equal the `data/jobs.ts` slug set (replacing the
   hardcoded `95` at `application-questions.test.ts:25-29` with the set comparison; keep the
   distinct-values assertion). Publish-gate enforcement in the admin jobs API is a policy decision —
   see §10.
8. **F6 (partial) — client extension check + DOCX spot-check:** in `handleFileSelect`
   (`JobPage.tsx:1496-1508`) also require the filename extension to match the selected type
   (tolerating empty `file.type` when the extension is authoritative); optionally strengthen the
   server DOCX test in `storage.ts:33` to require the `[Content_Types].xml` entry name in the
   buffer. Deep validation/malware scanning is §10.

## 10. Not fixable now / operator-owned / unverified

- **Production DB state unverified:** whether migrations 013/015's unique indexes (and columns,
  which the startup guard *does* check) exist on the live database cannot be determined from code.
  Missing indexes silently demote duplicate/idempotency protection to the racy pre-checks (and make
  F1's catch unreachable). Needs an operator `pg_indexes` check; adding index existence to the
  startup guard is a larger change.
- **Turnstile / anti-spoofing (F10):** adding Turnstile to the apply route follows the existing
  contact/auth pattern (`index.ts:306-347`) but needs widget/secret provisioning and a decision on
  the apply-before-account model — operator/product-owned. The unbounded-buffering residual needs a
  bounded-reader rewrite of the multipart parse, not a now-fix.
- **Email durability (F11):** an outbox/retry queue for confirmation mail is a schema + worker
  design decision; current log-only failure surfacing (HR) is the interim state.
- **Enum enforcement (F9) beyond the date fix:** strict `z.enum` mirroring of the UI option lists
  risks rejecting legacy prefilled values (`applicationDefaults` from historical applications);
  decide with a data migration/backfill plan first.
- **Publish gate for role-specific prompts (F7):** requiring a catalogue entry or non-empty admin
  override before `isActive` can be set is an ops-policy change in `services/jobs.ts`
  create/update — needs an explicit decision, not an auditor's assumption.
- **Legacy second implementation:** `artifacts/api-server/src/routes/applications.ts` is a parallel
  Express implementation of the same route; it was out of scope for this trace (the audited path is
  the Worker serving the frontend's same-origin `/api/applications`). If both are deployed anywhere,
  their validation rules can drift — deployment topology unverified from code.
- No build, typecheck, or live submission was run (per task constraints). All findings are by code
  inspection plus the executed read-only slug/prompt count checks (§2); the runtime harness evidence
  cited in the header is pre-existing and was not re-generated.
