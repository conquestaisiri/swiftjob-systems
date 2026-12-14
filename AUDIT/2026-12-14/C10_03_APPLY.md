# C10.03 — Apply form regression check (C9-03 fixes) + fresh hunt

**Verdict: PASS_WITH_ISSUES** — of the five C9-03 fixes regression-checked, two pass clean
(LinkedIn/portfolio errors, mobile input font-size), two are partial (first-error scroll works
but focus still never moves; Country/Time zone "Other" submits but stores the literal word
"Other" with no free-text capture), and one is ineffective as placed (the ≤860px spacer pads
`.job-body` *before* the footer, so the footer's bottom bar is still covered at max scroll).
The fresh hunt confirms all four carried items still open: the resume dropzone remains
keyboard-unreachable, the new-file remove button remains unlabelled at 24×24px, the Worker
still accepts past start dates (executed: 201), and `coverLetter`/`relevantExperience` still
submit invisibly on every application — including a signed-in profile value the applicant
cannot review.

**Method / constraints honored:** read-only audit, local preview only. Vite dev server on
`127.0.0.1:5193` at HEAD `c58140f` (dev server stopped after testing). Playwright aborted
`/api/jobs/**` (static fallback job `back-end-developer` rendered), **intercepted every
`POST /api/applications`** and fulfilled it locally with a synthetic 201 (multipart payload
captured and parsed), aborted all other `/api/**`, and in the signed-in test fulfilled
`GET /api/candidate/profile` with a synthetic sentinel profile. No production submission, no
real email, no API write occurred. Server behaviour was additionally executed through the
existing local harness (`AUDIT/runtime/harness.mjs`: PGlite + the actual Worker bundle,
synthetic email sink, outbound fetch blocked). `JobPage.tsx` and `index.css` were verified
unmodified vs HEAD at the close of testing (`git diff` empty for both; unrelated parallel
worktree edits elsewhere do not touch the apply form). Test scripts lived in the temp
directory outside the repo; the only repo files written are this report and the C10.03
section appended to `AUDIT/2026-12-14/FIXABLE_NOW.md`.

## 1. Regression verdicts for the C9-03 fixes

| # | C9-03 fix | Verdict | Executed evidence |
|---|---|---|---|
| R1 | LinkedIn/portfolio errors render (`C9-03-01`) | **PASS** (one residual) | Sole-error submit (all else valid, `not-a-url` + `ftp://…`): exactly 2 `.field-error` nodes, both "Please enter a valid URL starting with http:// or https://.", `.has-error` on both inputs, `aria-invalid=true`, `aria-describedby` → `application-linkedin-error` / `application-portfolio-error`, 0 POSTs captured (client blocks, visibly). Residual: `maxLength` measures **-1** (unlimited) on both — a >2048-char valid URL still passes client-side and fails late server-side (server max 2048, `workers-api/src/index.ts:704`) |
| R2 | First-error scroll after commit (`C9-03-02`, scroll half) | **PASS for scroll; focus half still open** | Empty submit from the bottom of the page: 17 errors rendered, first error `rect.top = 439px` in a 900px viewport after 1.6s (C9 measured −1252px with focus stuck on Submit). Sole-LinkedIn-error submit likewise lands its error at 439px. But in both cases `document.activeElement` remained the Submit `BUTTON` — there is still no `focus()` call in the submit path (`JobPage.tsx:599-605` scrolls via `requestAnimationFrame`; the only `scrollIntoView`/`focus` hits in the file are the three scroll calls at `:221,603,701`). Screen-reader/keyboard users get the scroll but not focus placement or announcement |
| R3 | Country / Time zone "Other" (`C9-03-06`) | **PARTIAL** | Both selects now carry `<option value="Other">Other</option>` (`JobPage.tsx:1124,1166`). Selecting Other/Other on a fully valid form submitted **1 intercepted POST**, payload `country="Other"`, `timezone="Other"`, redirected to the success URL; the local Worker stored literal `Other`/`Other` (201, harness). However, selecting "Other" renders **no free-text input** (0 inputs inside either `.app-field` after selection) — the candidate's actual country/zone is irretrievably lost and every such record is indistinguishable. The C9-03-06 spec ("Other option **+ free-text swap-in**") is half done; completion no longer requires the server change C9 feared (server accepts any ≤100-char string, `index.ts:711,713`) |
| R4 | Mobile input font-size (`C9-03-10`, font half) | **PASS** | `index.css:10515` `@media (max-width:720px){… .app-field input, .app-field select, .app-field textarea{font-size:16px}}`. Measured computed size at 390×844: full-name, email, country select and role textarea all **16px** (no iOS focus zoom at phone widths). Residual nit: the rule is width-gated, not `pointer:coarse`, so a ≥721px tablet/coarse viewport still gets the 13px base (`index.css:2617`) — iOS zoom applies there too. Phone target fully met |
| R5 | Sticky-bar footer spacer (`C9-03-10`, spacer half) | **FAIL — misplaced** | The landed rule is `@media (max-width:860px){.job-body{padding-bottom:76px}}` (`index.css:10516`, measured 76px). But `.job-body` sits inside `<main>{children}</main>` and `SiteLayout` renders `<SiteFooter/>` **after** main (`SiteLayout.tsx:269-271`), so the padding lands between the form and the footer — it buys no clearance after the footer. There is no spacer element on JobPage (measured `.campaign-sticky-spacer` count = 0; CampaignLanding's correct after-footer placement is at `CampaignLanding.tsx:267-268`). Measured at 390×844, max scroll (`scrollY` = maxScroll 7305): bar top 773px / height 71px, footer bottom 844px = viewport bottom, and the `.site-footer-bottom` bar (© line) spans 768–822px → `coveredByBar=true`; `elementFromPoint` at its centre returns the sticky CTA anchor (`A.button.button-mint`), and at viewport-bottom centre returns `DIV.sj-sticky-mobile-cta`. The footer nav links themselves end at 729px (above the bar), so the permanently unreachable content is specifically the © bottom bar + footer padding — exactly C9's symptom, unchanged |

## 2. Fresh hunt

### H1 — File-upload keyboard path: still unreachable (C9-03-03 not landed)

The dropzone is still a plain `<div onClick>` with no `tabIndex`, no `role`, no key handler
(`JobPage.tsx:1462-1471`; measured `tabIndex=-1`, `role=null`), the real input is
`display:none` (`:1521`), and its `<label htmlFor>` measures `tabIndex=-1`. Measured Tab
sequence from the last role textarea (no file selected): Submit button → footer wordmark →
footer email → footer phone → footer links… — the upload step is skipped entirely.
Keyboard-only users still cannot attach a CV, and the CV is a required field, so this is a
completion blocker for that cohort, not a cosmetic gap. Mouse click and drag-drop paths are
unaffected (the intercepted submissions in §1 used the file input programmatically and the
handler accepted the synthetic PDF).

### H2 — Remove-file button label: still unnamed, still 24×24px

The new-file × (`JobPage.tsx:1492-1503`) has no `aria-label` and no `title`; measured
accessible text is empty and the box is **24×24px** (`.upload-remove`, `index.css:2702-2712`).
The saved-CV × directly above it *does* carry `aria-label="Stop using saved CV"` (`:1479`) —
the pattern exists in the same component but was not applied to the new-file button. When a
file is selected the button is at least Tab-reachable (it is a real `<button>`), so a keyboard
user can land on an unnamed "button". Already queued as C9-13-04/C9-13-13; not fixed in this
cycle's apply changes.

### H3 — Server still accepts past start dates (executed)

Client rejects past dates (`JobPage.tsx:578-583`, plus the inert `min` attribute at `:1369`
under `noValidate` :1037). Server: `earliestStartDate: z.string().date()` with no refine in
both the live schema (`workers-api/src/index.ts:727`) and the mirrored
`insertApplicationSchema` (`workers-api/src/schema.ts:87`, currently definition/type-only —
the POST route uses the `index.ts` schema at `:790`). Executed against the local Worker
harness with otherwise-valid synthetic applications including a magic-valid PDF:

| Submission | HTTP | Stored `earliest_start_date` |
|---|---|---|
| `2020-01-01` | **201** | `2020-01-01` |
| `2026-12-13` (yesterday vs 2026-12-14) | **201** | `2026-12-13` |
| `2027-01-15` (future control) | 201 | `2027-01-15` |

Direct API callers (and any future client regression) can create applications whose start
date is years in the past; the value flows into admin/candidate views and mail. UI/API
semantics should be made to agree with a server-side refine (see FIXABLE_NOW). Note for the
fix: several AUDIT runtime fixtures hardcode `2026-10-01` (`AUDIT/runtime/*-regression.mjs`)
and will need future-relative dates once the refine lands.

### H4 — Dead `coverLetter` / `relevantExperience` fields: still submitted invisibly (executed both paths)

Both fields remain in form state (`JobPage.tsx:176-177,196-197`), `relevantExperience` is
still invisibly prefilled from the signed-in profile's `experienceSummary` (`:362`), neither
has a rendered input anywhere in the file, and both are appended to **every** submission via
`Object.entries(form)` (`:615-617`). Executed proof:

- **Signed-out:** intercepted payload field list includes `relevantExperience=""` and
  `coverLetter=""` on a normal submission (21 fields total).
- **Signed-in:** with a synthetic profile whose `experienceSummary` was the sentinel
  `PROFILE_SUMMARY_SENTINEL`, the intercepted payload carried
  `relevantExperience="PROFILE_SUMMARY_SENTINEL"` — profile data copied into the application
  record with no visible field for the applicant to review or redact (the generic
  "details are filled from your candidate profile" notice at `:1040-1045` cannot cover a
  field that has no control). Stored non-empty values are later rendered to the candidate
  and admin (`CandidateApplications.tsx:1044-1053`, `Admin/Applications.tsx:1123-1133`).
- **Removal is now proven safe:** harness submission omitting both fields returned 201 and
  stored `""`/`""` (server defaults `index.ts:729-730`), so deleting them client-side —
  C9-03-08, still open — needs no server or migration change. Display components should keep
  rendering legacy stored values.

## 3. Findings summary

| # | Finding | Where | Severity | Status vs C9-03 |
|---|---|---|---|---|
| R1 | LinkedIn/portfolio errors render with `.has-error`, `aria-invalid`, described-by ids; block submit visibly | `JobPage.tsx:566-571,1178-1226` | — (was Medium) | **FIXED**; residual: no `maxLength`/client 2048 check (Low) |
| R2 | First-error scroll now runs after React commit (rAF); focus/announcement still absent | `JobPage.tsx:599-605` | Low (remainder of Medium) | **PARTIAL** |
| R3 | "Other" completes the form but submits/stores the literal `Other`; no free-text capture for country or time zone | `JobPage.tsx:1124,1166`; server `index.ts:711,713` | Low | **PARTIAL** |
| R4 | Apply inputs are 16px at ≤720px (no iOS zoom at phone widths) | `index.css:10515` | — | **FIXED** (width-gated; ≥721px coarse viewports still 13px, Info) |
| R5 | Spacer pads `.job-body` before the footer; © bottom bar remains under the 71px sticky bar at max scroll | `index.css:10516`; `SiteLayout.tsx:269-271` | Low | **FAIL (misplaced)** |
| H1 | Resume dropzone keyboard-unreachable (`div`, `tabIndex=-1`, `display:none` input); CV is required | `JobPage.tsx:1462-1526` | Medium | Still open (C9-03-03) |
| H2 | New-file remove button unnamed (no `aria-label`/`title`), 24×24px; saved-CV twin is labelled | `JobPage.tsx:1492-1503`; `index.css:2702-2712` | Low | Still open (C9-13-04/13) |
| H3 | Worker accepts past `earliestStartDate` (201 executed for 2020-01-01 and yesterday) while UI rejects it | `index.ts:727`; `schema.ts:87` | Low | Still open (C9-03-05 server half) |
| H4 | `coverLetter` (always `""`) and `relevantExperience` (invisibly prefilled from profile) submitted on every application, rendered nowhere in the form | `JobPage.tsx:176-197,362,615-617` | Low | Still open (C9-03-08); removal proven safe |

**Positives confirmed intact:** per-field error placement with clear-on-type behaviour;
role answers bound to server-current prompts; both-or-neither resume rule; signed-in email
locked readonly with the verified-email hint (observed live in the signed-in test); 17-error
empty-submit set unchanged. (390px horizontal overflow was not re-measured this cycle; the
mobile run showed no layout breakage beyond the R5 footer coverage.)

## 4. FIXABLE_NOW

See the appended C10.03 section in `AUDIT/2026-12-14/FIXABLE_NOW.md` (items C10-03-01…08).
In short: complete R3 with a free-text swap-in; add focus to the R2 rAF scroll; fix R5 by
moving clearance after the footer; land H1/H2 (keyboard upload + labelled ≥40px remove);
add the server past-date refine (H3) and mirror it in `schema.ts`; delete the dead fields
client-side (H4, removal executed-safe); add `maxLength={2048}` + client length errors to
the two URL fields (R1 residual). Association ids/`aria-describedby` for the remaining
fields stay with the already-queued C9-13-09 — not duplicated here. (Parallel C10.12 trace
items C10-12-02/C10-12-05 cover the same remove-button name and invalid-submit focus deltas;
the FIXABLE_NOW entries cross-reference them so each is implemented once.)

## 5. Not fixable now / decisions / unverified

- **Strict select enums server-side** for country/time zone (rejecting off-list values
  other than the new "Other" free text) would break legacy prefilled applications — data
  decision, unchanged from C9-03 §11.
- **Past-date timezone semantics:** a server refine must pick a clock. UTC-date comparison
  (`value >= today-UTC`) matches the client's current `toISOString()` behaviour; a
  candidate-local "today" would need the submitted time zone interpreted — product call,
  but either is strictly better than accepting 2020.
- **Production parity** (deployed bundle = HEAD `c58140f`, live Worker schema behaviour)
  was not verified against production and no production call was made; the past-date and
  Other-storage results are from the actual Worker code executed locally.
- The R4 width-vs-coarse nuance (13px on ≥721px coarse tablets) is recorded as Info; if the
  product wants the coarse-pointer rule instead, it is a one-line media-query change
  bundled with C9-13-13's target-size floor.
