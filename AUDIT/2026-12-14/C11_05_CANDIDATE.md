# C11.05 — Candidate fixes verification (header, identity, completeness, resume/link rows)

**Verdict: PASS_WITH_RESIDUALS** — every claimed behaviour verifies live in the loaded states
(header wrap, zero-apps copy, token-email chip + capitalisation, Overview displayName, profile
lockout, saved-snapshot completeness with CV as 13th item + progressbar aria + missing list,
resume wrap/stack, next-step stack, link-actions flex, Revoke red, ghost rule, `--forest`).
Residuals are carried visual seams, not failures of the claims: the load-failure summary still
asserts "0 of 13" (queued C11-08-01), zero-Overview still shows View-all + a duplicate Browse
CTA, and `.button-sm` padding/font parity was not part of the ghost fix.

**Method (live, read-only).** Local Vite (`artifacts/swiftjob-systems`, port 5219, HEAD
`edc473d`; candidate fixes landed in `6386f4a`, and `git diff 6386f4a..HEAD` confirms the
candidate `.tsx` files are unchanged since, with only landing CSS inserted after the candidate
block in `index.css`) driven by Playwright with `/api/**` route-intercepted — no repo code was
edited and no production calls were made. Synthetic JWT email claims select four modes:
populated `ada.lovelace@…` (3 applications — New / Shortlisted-unlocked / Rejected; profile
with 9 of 12 text fields filled + the same long CV filename used in C10),
zero `grace.hopper@…` (0 applications, blank profile), fail `fail.profile@…` (profile GET 500),
and mixed `token.user@…` (blank profile, `applications[0].email = ada.lovelace@…`) to prove
fallback precedence. Geometry/computed styles at **1440×900**, **800×900** (header >720px spot
check) and **390×844**. Frontend `tsc --noEmit` typecheck passes (no output). Parallel
unrelated edits landed during the run (JobPage/toast/focus CSS); the candidate rules'
lines and content were re-checked unchanged.

## 1. Claimed fixes — verification results

| # | Claim | Verdict | Measured evidence |
|---|---|---|---|
| 1 | Applications header wrap (subtitle under title >720px) | ✅ PASS | `<h1>`+`<p>` now wrapped in one `<div>` (`CandidateApplications.tsx:313-328`), so the global flex bar (`index.css:10508`) has a single child. 1440px: h1 `x140 y156 569×36`, subtitle `x140 y198` (same left edge, directly under title — C10 measured `x730` flush-right). 800px: h1 `x24 y156`, subtitle `x24 y198`. ≤720px column rule (`:6295-6299`) still applies at 390. |
| 2 | Zero-apps copy | ✅ PASS | Zero branch (`:321-325`): measured subtitle exactly **"Welcome. You have 0 applications. Browse open roles to get started."** — no "Tap an application…" at genuine zero. Populated keeps "Tap an application to see its full details…". Loading/error still render the bare "." form. |
| 3 | Token-email chip fallbacks + capitalised names | ✅ PASS | Fallbacks: Applications `applications[0]?.email ?? candidateEmailFromToken(token)` (`:309`), Overview same (`CandidateOverview.tsx:130-131`), Profile/Referrals pass the token email directly (`CandidateProfile.tsx:35`, `CandidateReferrals.tsx:85`). Capitalisation of the email-derived name in `CandidateLayout.tsx:43-51` (first letter upper-cased). Measured chip "Grace" (from lowercase `grace.hopper@…`) on Overview, Applications **and** Referrals at zero; "Ada" populated/mixed. Chip `title` carries the full email. |
| 4 | Overview displayName fallback | ✅ PASS | `CandidateOverview.tsx:116-129`: `profile.fullName` → `applications[0].email` (split on `@`, `[._-]`→space, first letter capitalised) → token email → `"there"`. Zero mode (token only): hero **"Welcome, Grace"** = chip "Grace" (C10 measured "Welcome, there" vs chip mismatch). Mixed mode (token `token.user@…`, blank profile, app email `ada.lovelace@…`): hero **"Welcome, Ada"**, chip "Ada" — proves app-email beats token. |
| 5 | Profile lockout intact | ✅ PASS (functional) | Load/save snapshot discipline unchanged: save guard `if (!token \|\| loadFailed) return` (`CandidateProfile.tsx:29`), `<fieldset disabled={loadFailed}>` (`:35`). Fail mode measured: fieldset has `disabled`, **13/13 controls match `:disabled`** (12 fields + Save), Playwright `fill()` blocked with value staying `""`, Retry button present outside the fieldset. Caveat carried from C10: the `.disabled` IDL property reads false under a disabled fieldset (measured 0/13) — verify via `:disabled`/interaction. Visual residual in §2 R1. |
| 6 | Completeness from saved snapshot incl. CV 13th item + progressbar aria + missing list | ✅ PASS (core) | `savedProfile` state set only on load success and save success (`:26-27,29`); derivation over the snapshot (`:33`): 12 labelled fields + `hasSavedCv` = `completenessTotal 13`, hint embeds the missing names. Populated profile has **9 text fields + CV present**, measured hint **"10 of 13 key details filled in - missing: Address, Portfolio URL, Experience summary."** — the 10th filled item is the CV, proving it counts. Typing into missing Address **and** clearing filled Phone left hint/bar unchanged (`now=10`); after a real save through the mock PATCH, hint became **"11 of 13 … missing: Portfolio URL, Experience summary."** Bar (`:35`): `role=progressbar`, `aria-valuemin=0`, `aria-valuemax=13`, `aria-valuenow=10→11`, `aria-label="Profile completeness"`, inner width 77% at 10/13. Missing-list order = field order with "saved CV" last when absent (fail-mode list ends "…, Education, saved CV."). Residuals: §2 R1/R4. |
| 7 | Resume rows wrap/stack mobile | ✅ PASS | Detail `.resume-info` (`index.css:10519-10520`: `flex-wrap`, `overflow-wrap:anywhere`, `>div{min-width:0}`): at 390 the h4 measures `276×42` (two lines), "Open Resume" wraps below at `x57` fully on-screen, `scrollWidth == clientWidth == 390`. Profile saved-CV (`:10517-10518` + stack `:10556` ≤720px `flex-direction:column;align-items:flex-start`): at 390 the container is `310×134.5`, filename span `280×39` (two lines — not the C10 44×215px per-character column), strong/span/link stacked at y574/610/661, no page overflow. Desktop both rows are horizontal (`row`, span 857px wide). Deviations from the C10-05-04 letter, both harmless at tested widths: breakpoint is 720px not 760px, and the suggested `span{width:100%}` was not added — for a long filename the capped, anywhere-wrapping span takes the full content width anyway. |
| 8 | Next-step stack | ✅ PASS | `@media(max-width:760px)` column (`:10522`), unchanged since C10. At 390: computed `flex-direction:column`, icon tile `44×44` on top (y612), body below it `272px` wide (y672), panel `318px` wide on-screen. Desktop remains `row`. |
| 9 | Link-actions flex | ✅ PASS | `.candidate-link-row .candidate-link-actions{display:flex}` (`:10512`, 0-2-0) beats the row's grid child rule (`:5924`, 0-1-1). Measured `display:flex; flex-wrap:wrap` at 1440 and 390; Copy and Revoke side-by-side at the same y (488 desktop, 892 mobile) at both widths. |
| 10 | Revoke red restored | ✅ PASS | `.cand-shell .candidate-link-revoke{border-color:#fecaca;color:#b91c1c}` (`:10549`) — same specificity as `.cand-shell .button-outline` (`:10509`) but later, so it wins. Measured Revoke `rgb(185,28,28)` text / `rgb(254,202,202)` border vs Copy `rgb(16,37,29)` / `rgb(195,210,199)` — clearly distinct again. (Palette differs from C10-05-02's suggested `#a53d3d/#e4bcbc` but matches the admin modal-delete scheme at `:10504`.) |
| 11 | Ghost button defined | ✅ PASS | `.cand-shell .button-ghost{border:1px solid transparent;color:#14532d}` + hover wash (`:10550-10551`). Sign out measures `rgb(20,83,45)` text, 1px transparent border, transparent bg, 40px min-height (via `.button-sm`, `:10510`), hover bg `rgb(238,244,239)`. Transparent by design (site-shell parity, `:7970-7978`). Remainder: `.button-sm` padding/font parity — §2 R3. |
| 12 | `--forest` token | ✅ PASS | `:root{--forest:#14532d}` (`:10511`). Computed token value `#14532d`; referral reward span (`:5926`) measures `rgb(20,83,45)` exactly at both widths. Second usage (reward callout, `:5843`) resolves from the same `:root` token. |

## 2. Residuals (none overturn the verdicts above)

- **R1 (P2, carried) Load-failure completeness/CV assertion.** On profile load failure there is
  no snapshot (`savedProfile ?? EMPTY`, `CandidateProfile.tsx:33`), yet the summary still
  renders under the alert: measured hint **"0 of 13 … missing: Full name, …, Education,
  saved CV."**, bar `now=0/max=13`, and the "No saved CV is attached…" text — presenting an
  *unknown* profile as a known-empty one. The lockout itself is functional (row 5); only the
  display asserts. Already queued as **C11-08-01** (wrap hint+bar in `{!loadFailed && …}`),
  which does not cover the CV strip text — delta queued as C11-05-04 below. Related and also
  already queued: the hint's `.candidate-profile-muted` is still `#7a8796` (C11-08-01), and
  the CV strip reads live `form.resumeFilename` rather than the snapshot (cosmetic today —
  no input on the page can change it; C11_08 §1.1 residual 3).
- **R2 (P3, carried half of C10-05-09) Zero-Overview trim.** Greeting and Applications
  subtitle are fixed, but at zero the Overview still renders "View all" into the empty list
  (`CandidateOverview.tsx:225-227`, unconditional) and the bottom "Browse open roles" CTA
  (`:278-283`) duplicates the empty-panel link — measured two `/careers` "Browse open roles"
  links at zero. Queued as C11-05-01 below.
- **R3 (P3, carried half of C10-05-03) `.button-sm` parity.** Ghost is defined (row 11), but
  `.cand-shell .button-sm` is still min-height only (`:10510`); Copy/Revoke/Sign-out keep the
  base `.button` padding/font instead of the site-shell `0 14px`/11px recipe (`:7957-7961`).
  Queued as C11-05-02 below.
- **R4 (P3, already queued C11-08-02) Overview completeness twin.** The Overview panel still
  counts 12 text fields (no CV; `OverviewProfile` has no `resumeFilename`,
  `CandidateOverview.tsx:27-40,138-148`) behind an `aria-hidden` track (`:267`), so the same
  person reads "n of 13" on Profile and "n of 12" on Overview. Code-inspected here; queued
  with exact edits in C11-08-02 — not repeated below.
- **R5 (Info) Fallback edge semantics.** Capitalisation is first-letter-only and applies to
  the email-derived branches (`CandidateLayout.tsx:49`, `CandidateOverview.tsx:127`);
  server-stored `fullName` is preserved as-is in both chip and greeting, so the two surfaces
  still agree with each other. The `??` fallbacks (`CandidateOverview.tsx:116-131`,
  `CandidateApplications.tsx:309`) treat an empty-string app email as present and would not
  fall through to the token — latent only (the API's email field is required); hardening
  queued as C11-05-03.
- **Out of claimed scope, unchanged:** `CandidatePasswordForm` and the list subtitle still
  render above the detail view (`CandidateApplications.tsx:330`, outside the list/detail
  branch) — carried as C10-05-10, not re-measured in this pass.

## 3. FIXABLE_NOW

Residuals with exact edits are appended to `FIXABLE_NOW.md` under **C11.05**
(items C11-05-01…04). Items already queued elsewhere are cross-referenced, not duplicated:
C11-08-01 (load-failed hint/bar guard + muted contrast), C11-08-02 (Overview 13-item sync),
C10-05-10 (detail chrome).

## 4. Not fixable now / decision-owned

- Capitalising/normalising stored `fullName` values for display (e.g. lowercase or
  `mcdonald`-style names) — data/presentation policy; the email-derived path is already
  first-letter capitalised consistently on chip and hero.
- Whether the CV should count as a completeness item at all, and equal weighting of the 13
  items — product definition (already noted in C11_08); the count mechanics verify either way.
- Merging the `.cand-*` / `.candidate-*` shell generations — carried design-system decision
  (C10_05 §4); these fixes narrow seams without restructuring.
- Unverified: dark mode (portal is light-only), reduced-motion, and the ≤720–760px band for
  the profile resume row (row layout there has ~full width; only 390/1440/800 were measured).
