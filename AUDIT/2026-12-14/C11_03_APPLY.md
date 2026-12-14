# C11.03 — Apply-fixes verification (C10-03 items)

**Verdict: PASS_WITH_ISSUES** — five of the seven claimed fixes pass clean as
executed (LinkedIn/portfolio error rendering with aria wiring; first-error
scroll **and** focus after commit; Other free-text values actually submitted;
dead fields excluded from the payload; dropzone keyboard path + labelled
36px remove buttons). Two are partial: the past-date refine landed in the
live Worker schema and the client mirror, but **not** in the mirrored
`workers-api/src/schema.ts` schema; and the footer margin clears the sticky
bar at 390×844 only because that emulator reports no safe-area inset — the
fixed 76px margin has no `env(safe-area-inset-bottom)` term while the bar
grows by exactly that inset, and the rule applies globally to every page
≤860px, not just job pages with the sticky bar. No completion blockers found.

**Method / constraints honored:** read-only verification, local preview only,
**no production submission**. Vite dev server on `127.0.0.1:5194` at HEAD
`edc473d` (stopped after testing), static-fallback job `back-end-developer`,
all `/api/**` aborted except a synthetic signed-in profile fulfilment, and
`POST /api/applications` intercepted in-page (fetch wrapper capturing the
`FormData` entries and returning a synthetic 201 — the network never carried
a submission). Server behaviour was executed through the existing local
harness (`AUDIT/runtime/harness.mjs`: PGlite + actual Worker bundle, synthetic
email sink, outbound fetch blocked) against an isolated `git archive HEAD`
copy in the temp directory (see environment note). Test scripts lived in the
temp directory outside the repo; the only repo files written are this report
and the C11.03 section appended to `AUDIT/2026-12-14/FIXABLE_NOW.md`.

**Environment note — moving tree:** parallel C11 sessions were editing this
working tree during the audit (Vite HMR updates to `JobPage.tsx`/`index.css`
at 23:22–23:28, including the dropzone keydown guard and saved-CV button size
verified in §6). Browser evidence below was re-checked against the
post-edit code where an edit touched the claim. Separately, the uncommitted
working-copy `workers-api/src/index.ts` currently does not bundle (duplicated
` } satisfies ExportedHandler<Env>;` closing lines at `:5130-5131`, in an
unrelated parallel hunk; HEAD has the single closing line and is what
C11-14-01 already tracks). The harness result in §5 is therefore from the
isolated HEAD archive, not the dirty working copy; the refine lines
themselves are untouched by the parallel diff (`git diff` shows no
`earliestStartDate` hunk).

## 1. Verdicts per claimed fix

| # | Claimed fix | Verdict | Executed evidence |
|---|---|---|---|
| 1 | LinkedIn/portfolio errors render with aria wiring | **PASS** (one carried residual) | Sole-error submit (`not-a-url` + `ftp://…`, all else valid): exactly 2 `.field-error` nodes, both "Please enter a valid URL starting with http:// or https://.", inputs have `.has-error`, `aria-invalid=true`, `aria-describedby` → `application-linkedin-error` / `application-portfolio-error`, both ids exist in the DOM, focus lands on `#application-linkedin`, **0 POSTs**. Code: validate `JobPage.tsx:568-573`, inputs `:1214-1267`. Residual (C10-03-08, still open): both inputs still measure `maxLength=-1` — a syntactically valid >2048-char URL passes the client and fails late at the server `.max(2048)` (`workers-api/src/index.ts:704`) as a generic error |
| 2 | First-error scroll + focus after commit | **PASS** | Empty submit from page bottom: 17 errors rendered, first error `rect.top=440px` in a 900px viewport after settle, `document.activeElement` = `INPUT#application-full-name.has-error` (previously stuck on Submit). Also executed for sole-URL (→ `#application-linkedin`), sole past-date (→ `#application-earliest-start-date`) and resume-only (→ `DIV.upload-drop-zone.has-error`, `role=button`) errors — focus target is correct in all four shapes, 0 POSTs each time. Code `JobPage.tsx:607-615`: on failed `validate()`, `requestAnimationFrame` → first `.field-error` `scrollIntoView({smooth, center})`, then first `.has-error` `.focus({preventScroll:true})`. Minor: when the first error is an empty "Other" free-text, focus goes to the country **select** (the `.has-error` control), not the free-text input below it (executed: `activeId=application-country`) |
| 3 | Other country/timezone free-text inputs submit typed values | **PASS** (core; residuals below) | Selecting Other/Other renders the free-text inputs (`aria-label` "Your country" / "Your time zone", `JobPage.tsx:1151-1160,1203-1212`). Empty/whitespace-only blocks with "Please enter your country." / "Please enter your time zone." (`:586-591`), 0 POSTs. Typing padded values (`"  Freedonia  "`, `"UTC+99 (Test Zone) "`) submitted **1 intercepted POST** carrying `country="Freedonia"`, `timezone="UTC+99 (Test Zone)"`. Trace: `Object.entries(form)` first appends the literal `Other` (`:626-631`), then `:632-637` `data.set("country", otherCountry.trim())` / `data.set("timezone", …)` **replaces** it (single-valued `FormData.set`). Harness (HEAD): stored `country=Freedonia`, `timezone=UTC+99 (Test Zone)` verbatim |
| 4 | Dead `coverLetter`/`relevantExperience` excluded from payload | **PASS** (payload; code cleanup residual) | Signed-out intercepted payload keys (19): `position, jobSlug, fullName, email, phone, country, city, timezone, linkedinUrl, portfolioUrl, yearsExperience, education, englishProficiency, noticePeriod, expectedSalary, earliestStartDate, skills, roleAnswers, resume` — **neither dead field present**. Signed-in, with the synthetic profile `experienceSummary="PROFILE_SUMMARY_SENTINEL_C11"` (still invisibly prefilled into state at `JobPage.tsx:364`): payload again has `relevantExperience`/`coverLetter` **absent** (`has…=false`), `savedResumeApplicationId` present. Exclusion is the explicit skip at `:626-631`. Harness omission → 201 storing `""`/`""` (server defaults `index.ts:734-735`), so exclusion remains safe. Residual (Low): the fields still exist in the form interface/initial state/prefill (`:176-177,196-197,364`) — dead code, only the wire behaviour is fixed |
| 5 | Server past-date refine `z.string().date().refine` + client mirror | **PARTIAL** | Live schema `workers-api/src/index.ts:727-732`: `z.string().date().refine(v => v >= new Date().toISOString().slice(0,10), "Start date cannot be in the past")`; POST route parses with it (`:795`). Executed (HEAD harness, valid PDF, distinct keys): `2020-01-01` → **400** `"Start date cannot be in the past"`, yesterday `2026-12-13` → **400** same, today `2026-12-14` → **201** stored, future → **201**; only the 2 valid rows stored. Client mirror `JobPage.tsx:580-585` (`< today` → "Start date cannot be in the past.") + `min` attr (`:1409`): executed sole past-date error, focus on the date input, 0 POSTs. **Missing half:** mirrored `insertApplicationSchema` at `workers-api/src/schema.ts:87` is still plain `z.string().date()` with **no refine** — currently only a type source (`CreateApplicationInput`, `:102`), so live behaviour is protected, but any future consumer of that schema silently reopens the hole (C10-03-06's "and mirror in schema.ts" not landed) |
| 6 | Upload dropzone keyboard (`tabIndex`/`role`/Enter–Space) + remove-file `aria-label`/36px | **PASS** | Dropzone measured `DIV role=button tabIndex=0 aria-label="Upload CV (PDF, DOC or DOCX, max 10 MB)"` (`JobPage.tsx:1502-1513`); Tab from the last role textarea lands on it (before Submit — previously skipped entirely); computed outline on focus `solid/3px`. Executed post-guard: **Enter** opens the file chooser and sets the file, **Space** likewise (full-run + diagnostic runs). New-file ×: `aria-label="Remove selected file"`, measured **36×36px**, click removes and restores the prompt. Saved-CV ×: `aria-label="Stop using saved CV"`, measured **36×36px** (inline `minWidth/minHeight:36` at `:1530`, new-file at `:1547`; the shared `.upload-remove` class is still 24px in CSS at `index.css:2702-2712` but the inline minimums win). The parallel guard `if (e.target !== e.currentTarget) return;` (`:1509`) was executed: Enter on the remove button removed the file with the chooser count unchanged (no dropzone re-trigger) |
| 7 | Footer margin spacer not covering footer at max scroll | **PASS at 390×844/inset 0; PARTIAL overall** | Rule now `@media (max-width:860px){.site-footer{margin-bottom:76px}}` (`index.css:10516`, replacing the misplaced `.job-body` padding). Executed 390×844 at max scroll (`scrollY=maxScroll=7374`): computed footer `margin-bottom=76px`, footer bottom edge at viewport **768px**, © bar (`.site-footer-bottom`) spans **692–746px**, sticky bar top **773px** (h=71) → `coveredByBar=false`, `elementFromPoint` at the ©-bar centre = `DIV.site-footer-bottom` (was the sticky CTA in C10). Residuals: (a) **no safe-area term** — bar height is `71px + env(safe-area-inset-bottom)` (`index.css:10400` padding `calc(12px + env(…))`) while the margin is fixed 76px, so clearance is `5px − inset`; on a 34px-inset iPhone the © bar is covered by ~29px again (Campaign/Landing spacers correctly use `calc(76px + env(…))`, `index.css:10447`); (b) **global scope** — measured `margin-bottom:76px` also on `/careers` at 390px (no sticky bar there → 76px blank strip under the footer at max scroll) and on `/` stacked on Landing's own 76px spacer (152px total below the footer) |

## 2. Residuals detail (not blockers)

- **Other free-text length mirror missing.** A 150-char "country" was posted
  by the client without any field error (intercepted `countryLen=150`).
  The inputs have no `maxLength` and `validate()` (`JobPage.tsx:586-591`)
  checks only non-empty, while the server caps country/timezone at 100
  (`index.ts:711,713`) — offending applicants get a late generic 400.
  Related small wiring gaps on the same inputs: no `id`/`<label>` association
  (aria-label only), no `aria-invalid`/`aria-describedby` tie to the country
  error, and typing in the free-text box does not clear the already-shown
  country/timezone error (clear-on-type lives in `set()` for the select;
  the free-text `onChange` only calls `setOtherCountry`).
- **URL length mirror still missing** (carried C10-03-08): both URL inputs
  measure `maxLength=-1`; no client >2048 error (see §1 row 1).
- **Dead-field state remains** (§1 row 4): interface/initial/prefill still
  carry `coverLetter`/`relevantExperience`; harmless now that the payload
  loop skips them, but the invisible profile prefill at `:364` is still
  wasted work waiting to regress if `Object.entries(form)` is ever
  refactored without the skip.
- **Dropzone/remove refinements:** remove labels are generic ("Remove
  selected file") rather than filename-specific as C10-03-05 suggested;
  36px passes WCAG 2.5.8 AA (24px) but is below the ≥40px suggested in
  C10-03-05 / AAA 44px. The dropzone's static `aria-label` also overrides
  the selected filename for assistive tech in the has-file state, and a
  real `<button>` still contains the nested remove `<button>` (keys are
  guarded, clicks stop-propagate — cosmetic nesting only).
- **Focus-order nuance (§1 row 2):** `.field-error` (scroll target) and
  `.has-error` (focus target) are independent `querySelector` first-hits.
  They agreed in all executed shapes, but role-answer errors (`:1464-1471`)
  have `has-error` without an error `id`/`aria-describedby`, and an
  empty-Other error focuses the select rather than the free-text input.

## 3. Findings summary

| # | Item | Where | Severity | Status vs C10-03 |
|---|---|---|---|---|
| 1 | LinkedIn/portfolio errors render + aria wiring | `JobPage.tsx:568-573,1214-1267` | — | **FIXED**; residual `maxLength`/2048 client check (Low, C10-03-08) |
| 2 | First-error scroll + focus after commit | `JobPage.tsx:605-617` | — | **FIXED** (focus half of C10-03-03) |
| 3 | Other free-text submits typed (trimmed) values | `JobPage.tsx:235-236,586-591,632-637,1151-1160,1203-1212` | — core | **FIXED**; residual ≤100 mirror + input wiring (Low) |
| 4 | Dead fields excluded from payload | `JobPage.tsx:626-631` | — | **FIXED** (payload); dead state/prefill cleanup remains (Low, C10-03-07 tail) |
| 5 | Server past-date refine + client mirror | `index.ts:727-732`; `JobPage.tsx:580-585`; **`schema.ts:87` missing** | Low | **PARTIAL** (C10-03-06 mirror half) |
| 6 | Dropzone keyboard + remove label/size | `JobPage.tsx:1502-1555`; `index.css:2702-2712` | — | **FIXED** (C10-03-04/05; <40px + generic label = Info) |
| 7 | Footer clearance after footer | `index.css:10516` (vs bar `:10400`) | Low | **PARTIAL**: works inset-0; safe-area term + scoping missing |

**Positives confirmed intact:** 17-error empty-submit set unchanged;
clear-on-type for select/input fields; both-or-neither resume rule;
signed-in email locked readonly with verified hint (observed live);
server defaults make dead-field omission a 201; UTC-date semantics agree
on client and server.

## 4. FIXABLE_NOW

See the appended C11.03 section in `AUDIT/2026-12-14/FIXABLE_NOW.md`
(items C11-03-01…05). In short: mirror the refine into `schema.ts:87`;
add the ≤100 mirror (+label/aria/clear-on-type/focus-target) to the Other
inputs; add `maxLength={2048}` + client length errors to the URL fields;
make the footer margin `calc(76px + env(safe-area-inset-bottom))` and
scope it to sticky-bar pages; delete the still-present dead form state.
The filename-specific remove label / ≥40px target is folded into the
already-queued C9-13-13/C10-12 items — not duplicated here.

## 5. Not fixable now / unverified

- **Working-copy Worker bundle** currently fails to build on the parallel
  duplicate closing line (`workers-api/src/index.ts:5130-5131`, uncommitted,
  unrelated hunk; HEAD clean). Server verdicts above are from the isolated
  HEAD archive; re-running the harness on the tree once that edit lands is
  C11-14-01's job. No claim is made about uncommitted C11 backend edits.
- **Production parity** (deployed bundle = HEAD `edc473d`) was not verified
  and no production call was made; all execution was local/intercepted.
- **Safe-area footer coverage** is derived from CSS arithmetic
  (bar `71+inset` vs margin `76`), not measured on a notched device/emulator
  inset — no inset-reporting viewport was available in this run.
- **Strict select enums / candidate-local "today"** remain product calls,
  unchanged from C10-03 §5; UTC comparison is consistent client↔server.
- The first browser run's Enter-on-dropzone result predates the parallel
  keydown guard (`:1509`); Enter/Space were re-executed post-guard
  (diagnostic + kbd2 runs) with identical outcomes, plus the guard's own
  remove-button behaviour — no verdict rests on pre-guard evidence.
