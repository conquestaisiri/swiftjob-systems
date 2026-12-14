# C9.03 — Apply form: visual + functional audit (JobPage form, role questions, resume, success redirect)

**Verdict: PASS_WITH_ISSUES** — the form is clean, labelled, and responsive in layout, and several
C8.03 defects are fixed in the current tree (client now mirrors URL/phone/skills/date bounds,
submission-key reset/regen, server duplicate-race 409, success no-params guard). Three defects
confirmed live this cycle are worth fixing first: (1) LinkedIn/portfolio validation errors are
computed but **never rendered** — with one of those as the only error, submit silently does
nothing; (2) the "scroll to first error" runs synchronously after `setErrors`, before React
commits, so on a first failed submit nothing scrolls and focus never moves; (3) the resume
dropzone is **not keyboard-reachable** (plain `div`, `tabIndex=-1`, hidden file input) and its
new-file remove button is unlabelled at 24×24px. Server rejections still surface as a single
banner line with no field mapping.

**Method / constraints honored:** read-only audit + local preview only. Vite dev server on
`127.0.0.1:5187` (HEAD `e48aca5`); Playwright routes aborted `/api/jobs/**` (static fallback job
`back-end-developer` rendered) and **intercepted every `POST /api/applications` locally** —
no production submission, no real email, no API write occurred. Simulated server responses used
the exact shape the Worker returns (`{error}`, `{…, duplicate:true}`, 201 ids). Workers API was
not run (no local DB/R2), so server wording below is by code inspection, flagged where simulated.
Dev servers stopped after testing. Only this file + the C9.03 section of
`AUDIT/2026-12-14/FIXABLE_NOW.md` were written (browser screenshots live in git-ignored
`.playwright-mcp/`).

## 1. Field layout and order (measured)

Desktop 1440px: `.app-form-grid` = 2 × 529.7px columns, 18px gap; labels 11px/700 slate;
inputs 43px high, 13px text on white (later cascade overrides the beige base at
`index.css:5450-5457`). Form card 40px padding (24px ≤620px), sections in this order:

| Section | Fields in DOM/tab order |
|---|---|
| Personal information | Full name*, Email*, Phone*, Country* (select), City*, Time zone* (select), LinkedIn (optional), Portfolio (optional) |
| Position details | Position applying for (read-only, no `*`), Years of experience*, Education*, English proficiency*, Notice period*, Expected monthly salary (USD)*, Earliest start date*, Key skills* |
| Questions for this role | 3 full-width textareas (role prompt first, then 2 family follow-ups) |
| Resume / CV | Saved-CV checkbox (signed-in only) + dropzone |
| — | Server-error banner slot, Submit + privacy note (11px, right of button) |

Layout nits: the read-only "Position applying for" duplicates the page header/H2 and consumes
the first cell of Position details; the two *optional* fields sit inside Personal information
before seven later required fields, so required fields are interrupted by optional ones; there
is no required-count/progress cue despite 17 required inputs (13 fields + 3 role answers +
resume). Section titles (`.form-section-title`) are `<div>`s, not headings — the only form
heading is the H2 "Submit your application" (`JobPage.tsx:1023,1045,1196,1362,1402`;
`index.css:2586-2591`).

Mobile 390px (measured): grid collapses to one 295px column (`index.css:3325-3330`), form
width 345px, **no horizontal overflow** (scrollWidth 380 < 390), submit button 210px wide
(not full-width) with the privacy note wrapping under it. Clean single-column reading order;
the position read-only field taking a full row is the only wasted slot. Screenshot visually
confirms tidy spacing, dashed dropzone, and the sticky "Apply now" bar (see §7).

## 2. Labels, hints, and input semantics

Positives: every one of the 20 controls has a real `<label htmlFor>` (verified in DOM);
required `*` is explained in the intro ("All fields marked with * are required",
`JobPage.tsx:1026-1028`); optional fields say "(optional)"; placeholders give formats
(`+1 555 000 0000`, `https://…`, `e.g. $800–$1,000/month`); the signed-in email lock is honest
("Verified candidate account email" hint, `JobPage.tsx:1078-1080`).

Gaps (all measured in DOM): no control has `name`, `autocomplete`, `inputmode`, `required`, or
`aria-required` attributes — browser autofill gets only `type=email/tel/url` heuristics.
Required state is colour+asterisk only. No field has `aria-describedby`. There are no inline
hints for the tricky fields: date format is locale-native (`dd/mm/yyyy` placeholder at 390px),
salary expects free text with no range guidance, skills is a single-line input, and role
textareas have no character count despite the silent 5000-char truncation (§5). The date input
carries `min=today` (`JobPage.tsx:1334`) which is inert under `noValidate` (`:1034`) — the JS
check does the work instead (§4).

## 3. Error placement, announcement, and focus (measured live)

Placement is right: each `.field-error` renders directly under its field inside the same
`.app-field` flex column (red 11px with icon, `index.css:2647-2654`), errors clear per-field as
you type (`JobPage.tsx:524-529`, role answers `:1379-1384`), and fields get a red border via
`.has-error`. Empty-submit measured **17 errors**: 13× "This field is required.", 3× role
answers, 1× resume.

Three defects around that good placement:

1. **First-error scroll is a race (F1).** `validate()` calls `setErrors` (`JobPage.tsx:592-593`)
   and `handleSubmit` then synchronously queries `.field-error` (`:599-602`) in the same tick,
   before React commits the new error nodes. On a *first* failed submit there are no error
   nodes yet, so nothing scrolls. Measured: 600ms after empty submit, the first error sat at
   `rectTop = -1252px` (far above the viewport) with focus still on the Submit button. A second
   submit attempt (errors already in DOM) is the only case the scroll can work.
2. **Focus and announcements (F2).** Focus never moves to the first invalid field (measured
   `activeElement = BUTTON` after client-validation failure, `BODY` after a server 400).
   Error spans have no `id`, fields have no `aria-describedby`, and only the 3 role textareas
   get `aria-invalid` (`JobPage.tsx:1390`); the other 14 errored controls expose nothing
   programmatic. A screen-reader user hears only the submit click.
3. **Identical messages.** All 13 required fields say "This field is required." — fine under
   the field visually, but if read as a list by assistive tech they are indistinguishable.
   (Specific messages *are* good where they exist: email, phone length, skills length, past
   date, resume type/size — all measured in §4.)

The server-error banner itself is the one properly announced element (`role="alert"`,
`JobPage.tsx:1500`) — but it renders at the bottom of the form, and after a 400 nothing scrolls
to it or focuses it (the user is already at the bottom from clicking Submit, so this is mostly
benign for mouse users).

## 4. Client validation vs server schema

Client: `JobPage.tsx:532-595` on a `noValidate` form. Server: `applicationSchema`
(`workers-api/src/index.ts:704-735`), first Zod issue only → 400 (`:790-792`).

| Aspect | Client (measured) | Server (code) | Gap |
|---|---|---|---|
| Required 13 fields + role answers + resume | Enforced, messages under fields | Same `min(1)` fields; role answers server-bound (§5); resume presence (`index.ts:857-859`) | Aligned |
| Email | Regex `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` (`:553`) — looser than Zod `.email().max(320)` (`index.ts:709`) | Stricter | Some client-passing addresses 400 late as banner-only |
| LinkedIn / portfolio URL | Validity checked (`:566-571`) **but no error element or `.has-error` class is rendered for either field** (`:1169-1192`) | http(s) URL ≤2048 (`index.ts:704,714-721`) | **F3 (worst new bug):** invalid URL blocks submit with no visible feedback; measured — both fields invalid produced *zero* entries in the rendered error list while all other fields reported. Also no 2048 length check client-side |
| Phone | ≤40 checked (`:572-574`, measured "Phone number is too long.") | `.max(40)` (`:710`) | Aligned |
| Skills | ≤2000 checked (`:575-577`, measured) | `.max(2000)` (`:728`) | Aligned |
| Earliest start date | Past rejected (`:578-583`, measured "Start date cannot be in the past."), `min` attr inert | `z.string().date()` only (`:727`) — **past dates accepted** | Inverse mismatch: UI is stricter than API. Direct API callers can submit past dates server-side |
| Remaining text maxima | **Not mirrored**: fullName ≤160, email ≤320, city/country/timezone ≤100, years ≤100, education ≤200, english/notice ≤100, salary ≤160 (`index.ts:708-726`) — no `maxLength` on those inputs | Enforced server-side | Over-long values pass client, fail late as one banner line (Zod first-issue text, no field path returned) |
| Selects (country/tz/experience/education/english/notice) | Constrained to option lists | Free strings, length only (`:711-725`) | Off-list prefilled values (profile/latest-application defaults, `JobPage.tsx:345-363`) render as a blank-looking select while the legacy value still submits silently |
| Country / time zone lists | 99 countries, 24 time zones, **no "Other"/free-text escape** (executed count, `JobPage.tsx:31-158`) | Any ≤100-char string | A candidate whose country is unlisted (e.g. Iceland, Estonia, Latvia, Lithuania, Slovenia, Qatar, Bahrain…) or whose zone is unlisted (UTC−09:00, +04:30, +05:45 Kathmandu, +06:30, +09:30 Adelaide…) **cannot complete two required fields at all** |
| Role answers | Required non-empty; `maxLength=5000` truncates typing silently (`:1387`) | Trimmed ≤5000 each, ids must match current set (`shared/application-questions.ts:216-258`) | Client truncation hides overflow instead of erroring — benign; server total-JSON bound (40k, `index.ts:732`) unreachable at 3×5000 |
| Dead fields | `coverLetter` + `relevantExperience` in state, `relevantExperience` invisibly prefilled from profile, both submitted via `Object.entries(form)` (`JobPage.tsx:176-177,196-197,362,612-614`) — **no rendered input for either** (carried from C8.03 F3) | Optional ≤5000, stored `""` (`index.ts:729-730`) | Invisible data still flows to the record; role answers already replaced the cover letter per the form's own intro copy |
| Server-error surfacing | Whole `json.error` in bottom banner (`:656-659`); duplicate 409 adds "Open candidate portal" link (measured, `/login`) | First Zod issue only (`index.ts:792`); role mismatch text (`application-questions.ts:240`); 410 closed role (`index.ts:796`) | No field mapping, no scroll/focus (measured after simulated 400: banner `Invalid url`, 0 field errors, focus on BODY). The static-fallback path (`lib/jobsApi.ts:23-36`) can render a form whose questions no longer match DB overrides → late "do not match this position" after full completion (carried C8.03 F8) |

Progress since C8.03 in this table: URL validity, phone/skills lengths, and past-date checks now
exist client-side; the duplicate-race `23505` now falls back to a guarded 409
(`index.ts:1010-1027`, C8.03 F1 closed); submission key resets on slug change (`JobPage.tsx:257`)
and regenerates on key-in-use (`:651-655`, C8.03 F5 closed).

## 5. Role questions

Executed sync check (this cycle): prompt catalogue `shared/role-application-prompts.ts` =
**95 keys, 95 distinct prompts**; fallback jobs = **95 distinct slugs**; set difference empty in
both directions; `data/jobs.ts` has **zero** `applicationQuestions` overrides (only the type
field at `:4,30`). Rendering measured on `back-end-developer`: role-specific prompt first
("Describe a backend API or service you built…", id `role-back-end-developer`), then two
engineering follow-ups, all required with `*`, intro copy explains answers replace a cover
letter (`JobPage.tsx:1362-1365`). Structure comes from `shared/application-questions.ts:147-162`
(catalogue hit → role prompt + family[1..]; miss → generic family set) and the Worker derives
the identical set server-side, persisting the server's prompt text with each answer — that
binding remains the strongest part of this form.

Remaining issues: (a) the guard test still asserts only the hardcoded count `95`
(`shared/application-questions.test.ts:25-29`) — nothing compares catalogue keys to job slugs,
and nothing stops a DB-published role with no catalogue entry/override from silently getting
generic family prompts (carried C8.03 F7); (b) questions are unnumbered and the full prompt is
the `<label>` — long prompts are announced verbatim with no "Question 1 of 3" cue; (c) the
5000-char `maxLength` truncates silently with no counter; (d) during API outages the static
fallback can compute different questions than the DB copy (see §4 last row).

## 6. Resume upload UI (measured live)

Visual: dashed dropzone, upload icon, "Click to upload or drag and drop your file here",
"PDF, DOC, or DOCX · Max 10 MB" (`JobPage.tsx:1470-1478`; `index.css:2657-2692`, blue-tinted
override `:5458-5462`). Click opens the picker; drag-drop uses the same handler. File-type and
size errors are field-level and specific (measured: `.txt` → "Only PDF, DOC, and DOCX files are
accepted."; 11MB PDF → "File size must not exceed 10 MB."). Selected file shows name only —
no size, date, or type — plus an × remove button. Saved-CV mode (signed-in) shows a green
checkbox row and swaps the dropzone content to "Using saved CV: …" with its own ×; checking it
clears the file input and vice versa (`:1412-1425,1580-1586`) — mutually-exclusive behaviour
matches the server's both-present 400.

Defects:

1. **Keyboard unreachable (F3a).** The dropzone is a `<div onClick>` with `tabIndex=-1`, no
   role, no key handler (`:1427-1436`); the real input is `display:none` (`:1486`). Measured
   Tab order from the last role textarea with a file selected: `upload-remove` → Submit →
   footer… — with no file selected the upload step is skipped entirely. Keyboard-only users
   cannot attach a CV. (The `<label htmlFor>` is also not focusable.)
2. **Remove button (F3b).** New-file × has **no `aria-label`** (saved-CV × does, `:1444`) and
   measures 24×24px — below every touch-target guideline.
3. **No drag affordance.** `onDragOver` only `preventDefault`s (`:1430`) — no dragover
   highlight, so drag-over looks identical to idle. Only `files[0]` is taken.
4. **Reject-state leftovers (F11).** On type/size reject the handler returns without clearing
   the input value or any previously valid file (`:1566-1578`): the user can see an error
   *and* a previously selected valid file at once, and re-selecting the same rejected file
   won't re-fire `change`. In saved-CV mode, clicking the dropzone still opens the file
   picker even though the UI says "Using saved CV".

Server-side (§4 pipeline in C8.03 still accurate): MIME+extension+magic-prefix checks and a
10MB cap (`workers-api/src/services/storage.ts`), saved-CV bound to the verified session email
with copy-on-write storage. Client now also falls back to extension when `file.type` is empty
(`JobPage.tsx:1557-1566`, C8.03 F6 half-closed) — measured valid-fixture file accepted
client-side without any signature check, as expected for the browser layer.

## 7. Mobile experience (390×844 measured)

Single column, no horizontal overflow, 42–43px control heights, 46px submit. Issues:

- **13px input text everywhere** (all inputs/selects/textareas measured `13px`) → iOS Safari
  auto-zooms on focus for every field. Selects at 42px and the 24px remove button also sit
  under the 44px coarse-pointer floor.
- **Sticky CTA obscures the page tail.** `.sj-sticky-mobile-cta` is a fixed 71px bar ≤860px
  (`index.css:10391-10410`) rendered on JobPage (`JobPage.tsx:1538-1547`) with **no spacer**
  (CampaignLanding has `.campaign-sticky-spacer`; JobPage does not). Measured at max scroll:
  footer bottom = viewport bottom (844px) while the bar starts at 773px — the footer's last
  ~71px can never be scrolled clear of the bar. It does not cover the Submit button itself
  when scrolled into view (measured centre-point hit-test = the button), and
  `scroll-padding-bottom:88px` (`index.css:10442`) helps anchored scrolls.
- **No draft persistence.** Refresh/back loses all 17 fields + chosen file (only
  `candidate_token` touches storage, `JobPage.tsx:310,325,641`). On mobile this is the
  highest-abandonment-risk item on the form; signed-in users get profile prefill, anonymous
  users get nothing.
- The sticky bar's "Apply now" anchor still reads as an apply CTA while the user is already
  filling the form (it scrolls to `#apply`); harmless but redundant mid-form.

## 8. Success redirect (measured with intercepted 201)

On success the client redirects (wouter `setLocation`, `JobPage.tsx:663-674`) to
`/careers/apply/success?id=…&position=…&job=…&email=…&name=…&ref=…` (+`campaign` when present).
Measured URL confirms **email and full name travel in plaintext query params** (history,
screenshots, shared links, referrer leakage to any external link on the page).

`ApplicationSuccess.tsx` improved since C8.03: with *no* params it now shows "No application
referenced" (`:131-144`). But the guard is `!applicationId && !email` — any crafted URL with
either param renders the named hero ("Thank you, \<name\> — your application for \<position\>
has been securely received", `:147-161`) and a reference pill derived from params (`:112-115`).
Measured live: with the verification fetch (`GET /api/assessments/:id`, `:83-101`) aborted,
the page still displayed the full personalised receipt for the intercepted fixture. The
verified payload correctly gates only the tech-check/assessment CTAs (`:104-110,192-239`),
`apply_submit` is deduped per application id in sessionStorage (`:56-71`) and carries no
PII, and copy keeps technical check vs role-assessment stages distinct (AGENTS.md-compliant).
Browser Back from success remounts JobPage with empty state (new submission key, so a re-apply
correctly meets the duplicate-409 path with its portal link).

## 9. Findings summary

| # | Finding | Where | Severity |
|---|---|---|---|
| F1 | Scroll-to-first-error races React commit (`setErrors` then sync query) — first failed submit doesn't scroll; focus never moves to first invalid field | `JobPage.tsx:592-602` | Medium |
| F2 | Errors not programmatically associated: no ids/`aria-describedby`, `aria-invalid` only on role textareas, 13 identical messages | `JobPage.tsx:1059ff` (pattern), `:1390` | Medium |
| F3 | LinkedIn/portfolio errors computed but never rendered (no error span, no `.has-error`) — sole-error submit fails silently; dropzone keyboard-unreachable; new-file remove button unlabelled 24px | `JobPage.tsx:566-571,1169-1192,1427-1491,1457-1468` | Medium |
| F4 | Server rejections: first Zod issue only, banner-only, no field mapping/scroll/focus | `index.ts:792`; `JobPage.tsx:656-659` | Medium-Low |
| F5 | Unmirrored server maxima (fullName/email/city/salary/education… lengths) fail late banner-only; server accepts past start dates the UI rejects | `index.ts:705-735`; `JobPage.tsx:532-595` | Low |
| F6 | Finite country (99) / time-zone (24) required selects with no escape hatch — unlisted locales cannot complete the form; off-list prefilled values submit invisibly | `JobPage.tsx:31-158,345-363` | Medium-Low |
| F7 | Success hero trusts URL params (name/position/ref), guard only when both id+email absent; email+name in query string | `ApplicationSuccess.tsx:40-50,112-161`; `JobPage.tsx:663-674` | Medium-Low |
| F8 | `coverLetter`/`relevantExperience` submitted on every application, never rendered; latter invisibly prefilled | `JobPage.tsx:176-197,362,612-614` | Low |
| F9 | Mobile: 13px inputs (iOS zoom), 42px selects/24px remove targets, sticky 71px bar permanently covers footer tail (no spacer), no draft persistence | `index.css:2609-2621,10391-10410`; `JobPage.tsx:1538-1547` | Low |
| F10 | Prompt catalogue↔jobs sync exact today (95=95, executed) but guarded only by hardcoded count; static-fallback vs DB-override question mismatch → late 400 | `application-questions.test.ts:25-29`; `jobsApi.ts:23-36` | Low |
| F11 | Rejected resume leaves previous valid file + stale input value; no drag-over state; dropzone click opens picker in saved-CV mode | `JobPage.tsx:1427-1436,1551-1578` | Low |
| F12 | No `name`/`autocomplete`/`inputmode`/`aria-required` on any control; section titles are `<div>`s not headings; readonly Position field duplicates header | measured DOM; `JobPage.tsx:1198-1207` | Low |

**Positives worth keeping:** every control labelled; error placement under-field with per-field
clearing; specific messages for email/phone/skills/date/resume; role answers bound to
server-current prompts with prompt text persisted per answer; both-or-neither resume rule
enforced identically client- and server-side; signed-in email locked to the verified account
with an explanatory hint; duplicate-409 portal guidance; idempotent-submit handling with key
lifecycle fixes; success-page stage copy (tech check now, assessment only after advancement)
matches the portal model; no horizontal overflow at 390px.

## 10. FIXABLE_NOW

1. **F3a — render LinkedIn/portfolio errors.** Add the same `{errors.x && <span className="field-error">…}`
   block and `has-error` class used by sibling fields (`JobPage.tsx:1169-1192`), and add
   `maxLength={2048}`. Five lines; removes the silent-failure case.
2. **F1/F2 — scroll + focus + association.** In `handleSubmit`, after failed `validate()` use
   `requestAnimationFrame` (or an effect on `errors`) before querying `.field-error`; then
   `focus()` the first invalid control (not just scroll). Give each error span
   `id="{field}-error"`, add `aria-describedby` + `aria-invalid` to errored controls (mirror
   the role-textarea pattern at `:1390`), and add `aria-required` where `*` is shown.
3. **F3b — keyboard-operable upload.** Make the dropzone a real `<button type="button">` (or
   `tabIndex={0} role="button"` + Enter/Space handler) that triggers the hidden input; remove
   `display:none` in favour of a visually-hidden-but-focusable input
   (`.upload-drop-zone` focus ring from the existing `:focus-visible` rule). Add
   `aria-label="Remove {filename}"` to the new-file × and raise it to ≥40px with padding.
4. **F11 — dropzone states.** Clear `fileInputRef.current.value` and keep/replace state
   consistently on reject (clear the previous file too, so error + shown file never disagree);
   add `onDragEnter/Leave` (or counter) toggling a `.drag-over` class reusing `:hover` styles;
   in saved-CV mode make dropzone click a no-op (or label it "Replace saved CV").
5. **F4/F5 — mirror remaining bounds + map server errors.** Add `maxLength` + client checks for
   fullName 160, email 320, city/country/timezone 100, years/english/notice 100, education 200,
   salary 160 (all in `index.ts:708-726`); server-side optionally return
   `{error, field}` for the first Zod issue (`parsed.error.issues[0].path[0]`) and map it to
   the existing per-field error UI + scroll/focus. Add a past-date refine to
   `earliestStartDate` (`index.ts:727`) so API and UI agree.
6. **F6 — locale escape hatch.** Append "Other" to both selects and, when chosen, swap in a
   free-text input bound to the same field (server already accepts any ≤100-char string — no
   API change needed). Interim minimum: add the obviously missing zones (UTC−09:00, +04:30,
   +05:45, +06:30, +09:30) and missing countries.
7. **F2/F12 — semantics pass.** Add `name` + `autocomplete` (`name`, `email`, `tel`,
   `country-name`, `address-level2`) and `inputMode="tel|url|email"` where apt; change
   `.form-section-title` divs to `<h3>`; consider dropping the readonly Position field from
   the grid (title already in the H2/header) or rendering it as plain text.
8. **F8 — delete dead fields.** Remove `coverLetter`/`relevantExperience` from form state,
   prefill and payload (`JobPage.tsx:176-177,196-197,362,612-614`); server defaults keep API
   compatibility (`index.ts:729-730`).
9. **F7 — gate the success hero.** Render the named receipt only after the existing
   `GET /api/assessments/:id` check (`ApplicationSuccess.tsx:74-101`) succeeds, greeting from
   verified payload fields; show a neutral "check your email / sign in" state otherwise.
   (Moving identifiers out of the URL via sessionStorage is the larger follow-up.)
10. **F9 — mobile polish.** Inputs `font-size:16px` under coarse pointers (`@media
    (pointer:coarse)` precedent at `index.css:10449`); add a spacer after the form on JobPage
    (reuse `.campaign-sticky-spacer` pattern, 71px + safe-area) so the footer tail clears the
    sticky bar; full-width submit at ≤620px.
11. **F10 — catalogue guard.** Replace the hardcoded `95` (`application-questions.test.ts:25-29`)
    with a set-equality assertion between `ROLE_SPECIFIC_QUESTION_PROMPTS` keys and the
    `data/jobs.ts` slug set (test-only change; sets verified equal this cycle).

## 11. Not fixable now / decisions / unverified

- **Workers API not executed locally** (needs DB/R2 bindings): all server behaviour above is
  code-traced from `workers-api/src/index.ts:704-1034`; exact Zod message wording for the
  banner was simulated, not observed from a live 400. Production index existence, email
  delivery, and deployed-bundle parity remain operator-verifiable, as in C8.03.
- **Draft persistence** (F9): saving the anonymous form (text fields only; files cannot
  persist) to localStorage is frontend-only but stores applicant PII on a shared device —
  privacy/product decision, not an auditor's call.
- **Strict select enums server-side** (F6 inverse): rejecting off-list values would break
  legacy prefilled applications; needs a data decision before any `z.enum`.
- **Publish gate for role-specific prompts** (F10): requiring a catalogue entry or admin
  override before activation is an ops-policy change in the jobs service.
- **Turnstile on POST /api/applications**: still absent (limiter + body gates only,
  `index.ts:383-388,737-777`); provisioning is operator/product-owned. Carried from C8.03 F10.
- Local-preview caveat: with the API unreachable through the Vite proxy, `jobsApi` treats the
  proxy's 404 as a deliberate missing role ("Position not found") rather than falling back to
  static copy — observed once during this audit on a stale port. That is a dev-proxy artefact
  of the 404-means-gone rule (`jobsApi.ts:29`), not a production defect, but it makes plain
  `pnpm dev` without `wrangler dev` confusing for reviewers. No change recommended beyond
  documenting "run the API or intercept `/api/jobs`" for local previews.
