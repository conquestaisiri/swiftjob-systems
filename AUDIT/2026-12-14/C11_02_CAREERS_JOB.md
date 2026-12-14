# C11.02 — CareersPage + JobPage: C10 regression verification

**Verdict: PARTIAL — 4 of the 8 named fixes PASS outright (search wrap, bar cap,
remote tag, Save pill), 4 are PARTIAL (RTL collage, card CTA, form-section
padding, footer spacer — each fixes its headline defect and leaves a measured
residual or side effect), and the 2 still-open items (≤900px sidebar duplicate,
related-roles pop-in) are untouched.** The C10 fixes are in commit `6386f4a`
(`index.css:10516,10524-10525,10542-10548` tail rules + `SavedJobsButton.tsx:103-106`);
no careers-surface file changed again in `9eb6a61`/`e418653`/`edc473d`
(verified: `git diff 9eb6a61..HEAD` empty for `index.css`, `CareersPage.tsx`,
`JobPage.tsx`, `SavedJobsButton.tsx`).

**Method:** read-only. Existing production build (`dist/public`, built 14/12 18:45,
CSS grep-confirmed to contain the C10 rules) served by `vite preview` on
`127.0.0.1:5217` (worker API refused, so the static 95-job fallback served, as
in C9/C10) driven by headless Chromium (Playwright): bounding boxes,
`getComputedStyle`, text-node range rects, contrast from measured colours.
Contexts: 1440×900, 768×1024, 861/900px boundaries, 390×844 and 320×700 touch
(`hover:none` + `pointer:coarse` confirmed), EN + AR (`sj-locale=ar`); JobPage
slug `captioner-subtitler`. Focus values read after the 0.2s transition settled.
Preview stopped afterwards; no source files written.

## Per-fix verdicts

| # | Fix under test (C10-02 id) | Verdict |
|---|---|---|
| 1 | Mobile search row wraps (C9-02-01) | **PASS** |
| 2 | Filters cap on `.careers-controls-bar` (C10-02-02) | **PASS** (binds now; still ~52vh by construction) |
| 3 | RTL hero collage mirrored + hidden ≤900 (C10-02-01) | **PARTIAL — mirror PASS, clip fixed by hiding, dead reserve remains** |
| 4 | Card CTA touch/focus visibility (C9-02-05) | **PARTIAL PASS — reveals work; AR pill collision + Save-focus gap unchanged** |
| 5 | Remote tag contrast (C9-02-07) | **PASS** |
| 6 | Form-section padding shorthand (C10-02-04) | **PARTIAL — inline fixed, top 60px not restored, no ≥900px step** |
| 7 | Save pill `min-h-[44px]` + slate-500 (C10-02-05) | **PASS** |
| 8 | Footer-margin sticky spacer (C9-03-10 spacer half) | **PARTIAL PASS — JobPage footer clears; rule is global + fixed 76px** |
| 9 | Sidebar ≤900px duplicate (C10-02-06) | **NOT FIXED** |
| 10 | Related-roles pop-in shift (C10-02-08) | **NOT FIXED** |

### 1. Mobile search row — PASS

`@media (max-width:560px){.careers-search-row{flex-wrap:wrap}…}`
(`index.css:10523`), unchanged since C10, re-measured: input **356px @390 /
286px @320** (C9: 116px/54px), computed `flex-wrap:wrap`, no overflow. The
known cost stands: closed sticky bar is **133px** tall (two rows + gap) at
≤560px — see #2 for what that does once filters open.

### 2. Filters cap on the sticky bar — PASS (it binds now)

The cap moved to the right element:
`@media (max-width:760px){.careers-controls-bar{max-height:52vh;overflow-y:auto}.careers-filters{max-height:none;overflow:visible}}`
(`index.css:10525`). Measured with filters open (natural content height
`scrollHeight` **457px** at both phones — matching C10's 458px estimate):

- **390×844:** bar **439px = 52.0% of viewport**, `clientHeight 438 < scrollHeight 457`
  — the cap binds (trims ~19px) and the bar scrolls internally.
- **320×700:** bar **364px = 52.0%**, `clientHeight 363 < scrollHeight 457`
  — binds by ~94px, internal scroll carries the rest.

This closes C10's FAIL (cap on the panel, never binding, bar at 54–65%). Two
residuals, both by construction rather than malfunction: (a) 52vh is still
half the screen pinned while filtering — the last filter group is partially
cut and reachable only by scrolling *inside the sticky bar*, with no fade/
shadow affordance signalling that; (b) the scroll region is the whole bar
(search row + toggles included), so at 390 after ~19px of inner scroll the
search input itself scrolls out of the pinned bar. `vh` (not `dvh`) — code-level.

### 3. RTL hero collage — PARTIAL: mirrored on desktop, hidden ≤900, but the reserve stays

Desktop mirror still PASS: `[dir="rtl"] .careers-hero-people{right:auto;left:max(5vw,40px)}`
(`index.css:10524`) — measured container x72–592 @1440, figures ending x604,
Arabic title glyphs starting x663: **zero overlap**, same as C10.

The C10 ≤900px regression (0-width box, figure 3 and note off-canvas) is fixed
by the new `@media (max-width:900px){[dir="rtl"] .careers-hero-people{display:none}}`
(`index.css:10548`) — measured `display:none` @768 and @390 AR, EN untouched.

New cost, introduced by hiding without unwinding the reserve: the ≤900px hero
still carries `padding-bottom:360px` (≤560px: 300px) (`index.css:7670-7684`),
which only existed to hold the collage. Measured AR hero
height **722px @768 / 706px @390** (EN: 748/731, collage inside the reserve) —
in RTL that 300–360px band is simply empty, pushing the controls bar a third
of a viewport further down. One-line fix in FIXABLE_NOW (C11-02-01). The EN
@320 collage clip (C9-02-13, `index.css:7685-7689` unchanged) was not
re-measured this cycle; code-unchanged carry-over.

### 4. Card CTA touch/focus — PARTIAL PASS (both residuals from C10 stand)

Reveal works where targeted, re-measured: `@media (hover:none)` (`index.css:10542`)
— CTA and arrow opacity **1** in touch contexts @390/@320; `:focus-within`
(`index.css:10543`) — opacity **1** with the card link focused on desktop.
But neither C10 residual was touched:

- **Arabic CTA still entirely under the Save pill.** Glyph range rect
  x1202–1275 vs pill x1174–1276 @1440 AR — **73px overlap, the whole label**.
  Root cause unchanged: physical `right:24` overlay (`CareersPage.tsx:116`);
  C10-02-03 (`insetInlineEnd`) was not applied. Touch devices now show the
  obscured CTA permanently (unsaved pill is transparent, so glyphs bleed
  through under its own label; saved/solid occludes fully).
- **Keyboard cue still dies on the Save button.** Save is a sibling outside
  the card `<Link>` (`CareersPage.tsx:68,113-123`), so focusing it settles
  CTA opacity back to **0** (measured) — the "View position" cue vanishes one
  Tab before activation would navigate.

### 5. Remote tag contrast — PASS

`.job-tag-remote{color:#0a6b57}` (`index.css:10544`) measured
`rgb(10,107,87)` on `rgb(233,232,225)` = **5.25:1** — identical to C10,
passes 4.5:1 for the 10px tag at all widths.

### 6. Form-section padding shorthand — PARTIAL (inline fixed; top sacrificed)

`.application-form-section{padding:16px 20px 24px}` (`index.css:10545`)
replaces the C9 wrong-axis `padding-top:16px`. Measured computed padding
**16/20/24/20** at both 390 and 1440 (shorthand wins over base
`padding-top:60px` at `:2469` by source order). The C9 flush-left defect is
gone: form header now sits **21px** from the section's left edge (20px padding
+ 1px border) at 390px.

What C10-02-04 actually specified was `padding-inline:24px` (40px ≥900px)
**with `padding-top:60px` restored**. Landed instead: flat 20px inline at every
width (no desktop step), and top padding stays at the C9-regressed 16px —
header sits **17px** from the top border (measured), i.e. the kicker is
44px closer to the top edge than the original design. Headline defect fixed;
spacing spec not met.

### 7. Save pill — PASS

`min-h-[44px]` + `border-slate-500` (`SavedJobsButton.tsx:103-106`) measured
at 390/320 touch: height **44px** (was 40px in C10, 33px originally), border
`oklch(0.554 0.046 257.417)` = slate-500 `#64748b` ≈ **4.76:1 vs white**
(C9 token calculation) — clears the 3:1 non-text guideline that slate-400
(2.56:1) missed. Residuals unchanged and minor: label-width jump on toggle
("Save job"→"Saved", `:94`), and the taller pill marginally enlarges the
Arabic CTA occlusion in #4.

### 8. Footer-margin sticky spacer — PARTIAL PASS (works on JobPage, scoped wrong)

`.site-footer{margin-bottom:76px}` ≤860px (`index.css:10516`, replacing the
`.job-body` padding-bottom of `6386f4a`'s predecessor). Measured on JobPage
@390: computed margin-bottom **76px**, gap below footer at max scroll **76px**,
sticky bar **71px** tall with top at 773 vs footer bottom at 768 — the footer
clears the bar by 5px; no footer pixel sits under the bar (this closes the
C9/C10 "last 71px permanently behind the bar" defect on JobPage).

Three qualifications:

- **The rule is global.** `.site-footer` is shared by every SiteLayout page;
  measured on CareersPage @390 the same 76px margin applies with no sticky bar
  present — at max scroll a **76px white strip** (body background `rgb(255,255,255)`)
  sits below the dark footer on Careers (and by the same rule Landing/category
  pages). The spacer should be scoped to JobPage.
- **Fixed 76px vs a safe-area-growing bar.** The bar's height is
  `71px + env(safe-area-inset-bottom)` by construction (padding
  `calc(12px + env(…))`, `index.css:10391-10405`); the 5px slack was measured
  with zero inset. On a notched phone (~34px inset) the bar is ~105px and the
  footer's last ~29px is covered again — code-derived estimate, inset not
  emulatable in this harness.
- It remains only the spacer half: the bar is still unconditionally mounted
  (`JobPage.tsx:1624-1633`) and offers "Apply now" while the submit button is
  on screen (C9-02-10 hide-when-form-in-view still not done).

### 9. Sidebar ≤900px duplicate — NOT FIXED (re-measured)

No hide/reorder added; only `position:static` remains (`index.css:3312-3314`),
sidebar still last in DOM (`JobPage.tsx:990-1037`, labels still hardcoded
English "Apply for this role"/"All open positions" at `:1031,1034`). Measured
buried duplicate card (368px, only unique payload = Posted date):
**y3272 @768, y3918 @390** (C10: y3268/y3914 — same defect, ±4px drift).
The 861–900px hole persists exactly as C10 found it: sidebar static/buried
(**y3275 @861, y3277 @900**) while `.sj-sticky-mobile-cta` is `display:none`
(measured at both) — that band still has no persistent Apply between the
header scrolling away and the card ~3.3k px down.

### 10. Related-roles pop-in — NOT FIXED (re-measured, identical numbers)

`JobPage.tsx` related block untouched by the C10 diff: fetch still starts only
when `job` resolves (`:284-309`, dep `[job]`), section still mounts
conditionally with no reserved space (`:955-971`), `fetchJobs()` still has no
session cache (`jobsApi.ts:10-21`). Measured @390: section height **168px**;
hiding it shifts the form section up **216px** (168 + 48px margin) — identical
to C10's measurement. Against the real API the sequential waterfall still
guarantees the late pop-in; locally the static fallback masks the timing.
Title-only 21px rows also unchanged.

## Fresh / still-open observations

- **RTL search icon is still physical.** The C10 tail fixed the *padding*
  (`[dir="rtl"] .careers-search{padding-left:13px;padding-right:40px}`,
  `:10546`, measured 13/40 @320 AR) and the *clear* button
  (`[dir="rtl"] .search-clear{right:auto;left:10px}`, `:10547`, measured
  x27–41 PASS) — but `.search-icon` keeps `left:13px` (measured iconX 30 @320
  AR): in RTL the icon sits at the inline-end while the text starts at the
  inline-end's opposite edge, floating over where typed Arabic ends. Half of
  C10-02-09 done.
- **Search input still 13px on touch** (measured @390/@320, coarse pointers) —
  iOS focus-zoom territory; C10-02-10 not applied (the ≤720px 16px rule at
  `:10515` covers `.app-field`, not `.careers-search`).
- **Filters toggle still lacks `aria-controls`** and the panel has no `id`
  (`CareersPage.tsx:359-381`; `aria-expanded` present) — carry-over.
- Collateral (code-verified, cascade cross-checked in C11_12): the
  `:focus-visible` restoration at `:10555` now includes `.careers-search`
  and `.filter-group select` — the search input regains a real focus ring.
- Residual risk (code-level): `@media (hover:none)` keys off the *primary*
  input, so hybrid touch+mouse devices reporting `hover:hover` keep the
  hover-only CTA until focus/pointer — the `:focus-within` half covers
  keyboard there. Unchanged from C10.

## FIXABLE_NOW (C11-02; frontend/CSS only, existing keys/tokens)

- [ ] **C11-02-01 RTL hero dead reserve (§3).**
      `@media (max-width:900px){[dir="rtl"] .careers-hero{padding-bottom:0}}`
      so hiding the collage also releases its 300–360px. Re-test AR @768/@390:
      hero height drops ~300–360px vs EN, controls reachable ~1/3 viewport sooner.
- [ ] **C11-02-02 Save pill logical side (carry C10-02-03, = §4a).**
      `CareersPage.tsx:116` `right:24` → `insetInlineEnd:24`. Re-test AR:
      CTA glyph rect vs pill rect = no intersection at 1440/390.
- [ ] **C11-02-03 CTA reveal on Save focus (§4b).** Give the card wrapper
      (`CareersPage.tsx:60-67`) a class (e.g. `job-card-shell`) and append
      `.job-card-shell:focus-within .job-card-cta,.job-card-shell:focus-within .job-card-arrow{opacity:1}`.
      Re-test desktop: focusing Save keeps CTA opacity 1.
- [ ] **C11-02-04 Form-section top + desktop step (§6).** Replace the
      shorthand at `:10545` with `padding:60px 24px 24px` plus
      `@media (min-width:900px){.application-form-section{padding-inline:40px}}`.
      Re-test: header gap-left 25px @390 / 41px @1440, gap-top back to ~61px.
- [ ] **C11-02-05 Scope the footer spacer to JobPage + safe-area (§8).**
      Delete the global `:10516` rule; add
      `@media (max-width:860px){body:has(.job-body) .site-footer{margin-bottom:calc(76px + env(safe-area-inset-bottom,0px))}}`
      (or a JobPage-only footer class). Re-test: Careers @390 max-scroll strip
      gone (gap 0); JobPage @390 footer still clears the 71px bar.
- [ ] **C11-02-06 Hide the ≤900px sidebar (carry C10-02-06, = §9).**
      `@media (max-width:900px){.job-sidebar{display:none}}` and extend the
      sticky bar's hide from `min-width:861px` to `min-width:901px`
      (`index.css:10406-10410`) so 861–900px gains a persistent Apply. Move
      Posted into header meta only if product wants it kept.
- [ ] **C11-02-07 Reserve related-roles space (carry C10-02-08, = §10).**
      Render a min-height/skeleton section (~216px incl. margin) while related
      jobs load; give rows the already-fetched comp/arrangement. Fetch
      parallelisation stays C9_14 P4a.
- [ ] **C11-02-08 Search icon logical side + panel wiring (§Fresh).**
      `[dir="rtl"] .search-icon{left:auto;right:13px}`; `id="careers-filters"`
      on the panel + `aria-controls="careers-filters"` on the toggle
      (`CareersPage.tsx:359-381`). Re-test AR @320 icon/clear positions.
- [ ] **C11-02-09 Search font on coarse pointers (carry C10-02-10).**
      `@media (pointer:coarse){.careers-search{font-size:16px}}` (mirror
      `.app-field` at `:10515`). Re-test computed size in touch emulation.

## Explicitly not fixable-now

- Translating the hardcoded strings (sidebar Apply/back-link copy beyond the
  existing keys, Save pill labels, filter labels, FAQ, form) and job-content
  localization — needs supplied/reviewed copy per language (unchanged from
  C9/C10 §8).
- Whether the buried mobile sidebar should be hidden vs restructured as a
  design, sticky-bar hide-when-form-in-view behaviour (§8 third bullet), and
  collage art direction at ≤560px — product calls; C11-02-06 is the CSS-only
  interim for the sidebar.
