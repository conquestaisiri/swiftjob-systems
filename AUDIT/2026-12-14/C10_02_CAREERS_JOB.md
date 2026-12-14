# C10.02 — CareersPage + JobPage: C9-2 regression check + fresh hunt

**Verdict: PARTIAL — 2 of the 7 named C9-2 fixes PASS, 2 are PARTIAL, 3 FAIL; the 3
carry-over items (≤900px sidebar, 3 Apply CTAs, related pop-in) are untouched; and two
fixes introduced/exposed regressions (RTL collage at ≤900px, always-visible Arabic CTA
under the Save pill).** The C9 fixes live almost entirely in the append-only tail
(`index.css:10523-10531`, commit `c58140f`) plus two class swaps in
`SavedJobsButton.tsx:103-106`; `JobPage.tsx`, `CareersPage.tsx` and `jobsApi.ts` are
unchanged from C9, which is why items 8–10 below could not have moved.

**Method:** read-only. Local Vite preview of HEAD `c58140f` on `127.0.0.1:5211`
(worker API refused, so the static 95-job fallback served, as in C9) driven by headless
Chromium (Playwright): bounding boxes, `getComputedStyle`, text-node range rects and
contrast computed from measured colours. Viewports/contexts: 1440×900 desktop,
1024×768, 768×1024, 390×844 and 320×700 touch (`hover:none` + `pointer:coarse`
confirmed true), EN + AR (`sj-locale=ar`); JobPage slug `captioner-subtitler`.
Focus-reveal values were read after the 0.2s opacity transition settled (450ms).
Dev server stopped afterwards; no other files written.

## Per-fix verdicts

| # | C9-2 fix (C9_02 / FIXABLE_NOW id) | Verdict |
|---|---|---|
| 1 | Mobile search row wraps (C9-02-01) | **PASS** (with a sticky-height cost, see #3) |
| 2 | Arabic RTL hero collage mirrored left (C9-02-03) | **PARTIAL — desktop PASS, ≤900px REGRESSION** |
| 3 | Filters max-height cap when open (C9-02-02) | **FAIL — cap never binds; open bar is taller than C9** |
| 4 | Job-card CTA visible on touch/keyboard (C9-02-05) | **PARTIAL PASS — reveals work; exposes Arabic pill collision** |
| 5 | Remote tag contrast (C9-02-07) | **PASS** |
| 6 | Apply-form section padding (C9-02-11) | **FAIL — wrong property changed** |
| 7 | Save pill border/height (C9-02-06) | **PARTIAL — 40px + slate-400; both still under target** |
| 8 | Sidebar ≤900px duplicate (C9-02-08) | **NOT FIXED** |
| 9 | 3 Apply CTAs / label inconsistency (C9-02-09) | **NOT FIXED** |
| 10 | Related-roles pop-in shift (C9-02-12 + C9_14 P4a) | **NOT FIXED** |

### 1. Mobile search row — PASS

`@media (max-width:560px){.careers-search-row{flex-wrap:wrap}…}` (`index.css:10523`)
works as intended, measured: input **356px @390** and **286px @320** (C9: 116px/54px),
full "Search positions" placeholder visible, pills on row 2 (EN 95+122px; AR @320
134+135px in a 286px row — 5px slack, `scrollWidth == innerWidth`, no overflow).
Cost: the closed sticky bar grew from ~81px to **133px** (two rows + gap) at every
≤560px viewport — that height is paid before filters even open (see #3).

### 2. Arabic RTL hero collage — PARTIAL, with a ≤900px regression

Desktop (>900px): PASS. `[dir="rtl"] .careers-hero-people{right:auto;left:max(5vw,40px)}`
(`index.css:10524`) mirrors the collage left (x72–592 @1440) and text-range rects show
**zero glyph overlap** at 1440 (title glyphs x663–1300, sub x814–1300 vs figures ending
x604) and at 1024 (sub glyphs start x514 vs third figure ending x504 — 10px clear).
The original "Arabic title under the photos" defect is gone on desktop.

≤900px: REGRESSION. The ≤900px base rule sets `left:24px;right:24px;width:auto`
(`index.css:7673-7679`); the RTL rule overrides `left`/`right` but not `width`, so the
absolutely-positioned container (all children absolute) shrink-to-fits to **width 0 @768
AR** (container x40, w0). Consequences measured @768 AR: figure 1 x30–240 and figure 2
x189–391 render as a left cluster, figure 3 (`right:0` of a 0-width box) sits at
**x−162…52 — mostly clipped off the left edge** by the hero's `overflow:hidden`, and the
note card is at **x−120…−30, fully off-canvas**. No text overlap (stacked layout), but
the composition is broken for every RTL language at 561–900px. At ≤560px the explicit
`width:460px; scale(0.75); transform-origin:left bottom` (`index.css:7685-7689`) revives
the box but anchored at `left:max(5vw,40px)`: third figure ends x394 @390 AR (4px
clipped) and x394 @320 AR (**~74px of the third photo clipped**, EN @320 likewise x378).
This clip is the still-open C9-02-13 half.

### 3. Filters max-height cap — FAIL (ineffective, net worse)

The cap was applied to the inner panel, not the sticky bar:
`@media (max-width:760px){.careers-filters{max-height:46vh;overflow-y:auto}}`
(`index.css:10525`); `.careers-controls-bar` still has `max-height:none` (measured).
At both test phones the panel's natural height (**310px**) is *below* the cap
(388px @390×844, 322px @320×700), so `scrollHeight == clientHeight` — **the cap never
binds** — and the sticky bar measures **458px = 54.2% of the 390×844 viewport and
65.4% of 320×700**, i.e. *taller* than C9's 399px/47% before the fix, because the
search wrap (#1) added ~52px above the panel. Results are pushed below a half-to-two-
thirds-screen pinned panel with no scroll/auto-collapse benefit realised. (At 768px,
above the ≤760px media, the open bar is a fine 252px.)

### 4. Job-card CTA on touch/keyboard — PARTIAL PASS, exposes the pill collision

Both reveal rules work where targeted: `@media (hover:none)` (`index.css:10528`) —
CTA/arrow opacity **1** in touch contexts EN+AR; `:focus-within` (`index.css:10529`) —
opacity **1** after settling with the card link focused on desktop.
Two residual defects, one of them amplified by this fix:

- **Arabic glyphs sit entirely under the Save pill.** The CTA text range rect vs the
  pill rect overlap **72.7×15.3px at every width/lang-RTL tested** (e.g. @1440 AR text
  x1202–1275 under pill x1174–1276; @390 touch identical proportions). Root cause is the
  still-physical `right:24` overlay (`CareersPage.tsx:113-123`) — C9-02-04
  (`inset-inline-end`) was not applied. In C9 this only showed on hover; touch devices
  (no hover) now get the obscured CTA permanently — unsaved pill is transparent so the
  glyphs bleed through under the pill's own "Save job" label, and saved (solid
  slate-900) occludes them completely. EN glyphs do not collide (text x165–265 vs pill
  x392+ @1440); the element *boxes* overlap everywhere, glyphs only in RTL.
- **Keyboard cue dies when Tab reaches Save.** The Save button is a sibling *outside*
  the card `<Link>` (`CareersPage.tsx:68,113-123`), so focusing it settles CTA opacity
  back to **0** on desktop (measured). Minor: Save itself is visible/focusable, but the
  "View position" cue disappears one Tab before activation would navigate.

### 5. Remote tag contrast — PASS

Appended `.job-tag-remote{color:#0a6b57}` (`index.css:10530`) wins over `#0c8771`.
Measured computed colour `rgb(10,107,87)` on measured background `rgb(233,232,225)`
(on `.job-card` glass) = **5.25:1** (old token: 3.62:1 on the same background) — passes
4.5:1 for the 10px tag at all widths.

### 6. Apply-form section padding — FAIL (wrong property)

The fix appended `.application-form-section{padding-top:16px}` (`index.css:10531`).
The C9 defect was **missing inline padding** (`index.css:2467-2471` has only
`padding-top:60px`; glass override `:7415-7420` adds no padding). Measured computed
padding is now **`16px / 0 / 0 / 0`** (top/right/bottom/left) at 320/860/861/900px, and
the form header and inner card sit **1px (one border) from the section's left edge** —
exactly the flush-left defect, unchanged. Worse, the top gap shrank 60px→16px, pulling
the kicker closer to the top border. This token changes the axis that was already fine
and leaves the broken axis untouched.

### 7. Save pill border/height — PARTIAL

`min-h-[40px]` + `border-slate-400` (`SavedJobsButton.tsx:103-106`) measured on cards
and the JobPage header at all widths: height **40px** (up from 33px, still <44px under
`pointer:coarse` — touch contexts measure 40px), border computed `oklch(0.704 …)` =
slate-400 `#94a3b8` = **2.56:1 vs white / ~2.52:1 on the glass card — still under the
3:1 non-text guideline** (suggested slate-500 = 4.76:1 not used). The 40px height also
enlarges the Arabic CTA occlusion in #4 (pill now fully covers the 15px CTA line), and
the width jump on toggle is unchanged (102px "Save job" → 86px "Saved", measured).

### 8. Sidebar ≤900px duplicate — NOT FIXED

No `display:none`/reorder was added; only `position:static` remains
(`index.css:3312-3314`), sidebar still last in DOM (`JobPage.tsx:970-1017`).
Measured buried duplicate card (368px, only unique payload = Posted date):
**y3268 @768, y3914 @390, y4320 @320**. Boundary gap: at **861–900px** the sidebar is
static/buried *and* `.sj-sticky-mobile-cta` is `display:none` (`index.css:10406-10410`,
measured at 861 and 900), so that band has no persistent Apply at all between the
header scrolling away and the card at y≈3.3k.

### 9. Three Apply CTAs, inconsistent labels — NOT FIXED

Three Apply surfaces still coexist: header mint `tx("job.applyNow")`
(`JobPage.tsx:779-781`), sidebar ink **hardcoded "Apply for this role"** (`:1006-1012`,
back-link likewise hardcoded "All open positions" `:1014` — C9-02-09's existing keys
`job.applyNow`/`job.allPositions` still unused there), and ≤860px sticky
`tx("job.applyNow")` (`:1573-1582`). Simultaneity measured (not just DOM count):
@1440×900 on load both header Apply (y218) and sidebar Apply (y677) are in the first
viewport; @768 and @390, scrolled to the sidebar, its Apply and the sticky bar's Apply
are **both visible at once**. In AR the sidebar pair remains English while the other
two translate.

### 10. Related-roles pop-in shift — NOT FIXED

`JobPage.tsx` untouched: related fetch still starts only when `job` resolves
(`:282-307`, effect dep `[job]`), the section still mounts conditionally with no
reserved space/skeleton (`:934-951`), and `fetchJobs()` still has no session cache
(`jobsApi.ts:10-21`, C9_14 P4a also not in). Measured section height **168px**; hiding
it shifts the form section up **216px** (168 + 48px section margin) at 320/860/861/900px.
Locally the static fallback masks the timing (title→related ≈38–45ms), but against the
real API the sequential waterfall guarantees the section paints after the job — the
shift window is the second fetch's latency. The 21px title-only link rows are also
unchanged.

## Fresh / still-open observations (beyond the C9 list)

- **RTL search icon/clear are physical, not logical** (measured @320 AR): icon at
  x30 (physical left) while Arabic text starts at the right edge; the clear × sits at
  physical `right:12px` (x277–291) which in RTL is the inline-start — i.e. on top of
  where typed Arabic text begins. `.careers-search` keeps `padding-left:40px`
  (`index.css:1846`). C9-13-02 territory; the tail did not touch it.
- **Search input is 13px on touch** (measured 390/320, coarse pointers) — iOS focus
  zoom territory. The ≤720px 16px rule added for `.app-field` (`index.css:10515`)
  does not include `.careers-search`.
- **Still-open C9-02-13/14 tokens** (code unchanged, spot-measured): FAQ grid still
  `minmax(300px,1fr)` (`index.css:9630`) — @320 items end x317 vs container right x303
  (3px from viewport edge); hero stats still non-wrapping flex (`index.css:1809-1816`);
  collage clip @320 covered in #2.
- **Filters toggle lacks `aria-controls`** and the panel has no `id`
  (`CareersPage.tsx:359-381`, `aria-expanded` is present) — CJ-07b carry-over.
- Residual risk (code-level, not device-measured): `@media (hover:none)` keys off the
  *primary* input, so hybrid touch+mouse devices reporting `hover:hover` keep the
  hover-only CTA until focus/pointer — the `:focus-within` half covers keyboard there.

## FIXABLE_NOW (C10-02; frontend/CSS only, existing keys/tokens)

- [ ] **C10-02-01 RTL collage ≤900px width.** In the `[dir="rtl"]` collage rule add the
      ≤900px width back (e.g. `@media (max-width:900px){[dir="rtl"] .careers-hero-people{width:min(460px,calc(100vw - 48px))}}`)
      or re-anchor the base collage with `inset-inline-end`. Re-test AR @768 (fig3 +
      note inside viewport) and @320 (no clip beyond the known C9-02-13 item).
- [ ] **C10-02-02 Cap the sticky bar, not just the panel.** ≤760px:
      `.careers-controls-bar{max-height:calc(100dvh - 64px);overflow-y:auto}` (keep the
      panel rule as the inner scroller). Re-test open @390×844/@320×700: bar ≤ ~60vh
      and panel `scrollHeight > clientHeight` when capped.
- [ ] **C10-02-03 Save pill logical side.** `CareersPage.tsx:116` `right:24` →
      `insetInlineEnd:24`. Re-test AR: CTA glyph rect vs pill rect = no intersection.
- [ ] **C10-02-04 Form-section inline padding.** Replace the `padding-top:16px` appendage:
      `.application-form-section{padding-inline:24px}` (40px ≥900px), restore
      `padding-top:60px`. Re-test: header/card flush-left = 24px+ at 390/1440.
- [ ] **C10-02-05 Save pill to target.** `border-slate-500` (#64748b, 4.76:1) and
      `@media (pointer:coarse)` 44px floor (or `min-h-[44px]`). Re-test computed border
      + height 44 in touch emulation.
- [ ] **C10-02-06 Hide the ≤900px sidebar (interim, = C9-02-08).**
      `@media (max-width:900px){.job-sidebar{display:none}}` — header + sticky bar
      carry Apply; move Posted into the header meta only if product wants it kept.
      (Also closes the 861–900px no-persistent-Apply gap in #8 — or extend the sticky
      bar's `min-width:861px` hide to 901px.)
- [ ] **C10-02-07 Unify sidebar CTA labels (= C9-02-09).** Sidebar Apply/back-link reuse
      `tx("job.applyNow")` / `tx("job.allPositions")` (`JobPage.tsx:1011,1014`
      currently hardcoded).
- [ ] **C10-02-08 Reserve related-roles space (= C9-02-12 visual half).** Render a
      min-height/skeleton section (~216px incl. margin) while related jobs load, and
      give rows the already-fetched comp/arrangement. Fetch parallelisation stays
      C9_14 P4a.
- [ ] **C10-02-09 Logical search chrome + panel wiring.** `inset-inline-start/end` for
      `.search-icon`/`.search-clear`, `padding-inline-start` on `.careers-search`
      (C9-13-02 sweep); `id="careers-filters"` on the panel + `aria-controls` on the
      toggle. Re-test AR @320 icon/clear positions.
- [ ] **C10-02-10 Search font on coarse pointers.** `@media (pointer:coarse){.careers-search{font-size:16px}}`
      (mirror the `.app-field` rule at `index.css:10515`).
- [ ] **C10-02-11 Carry-over tokens (= C9-02-13/14).** FAQ
      `minmax(min(300px,100%),1fr)`; `.careers-hero-stats{flex-wrap:wrap;align-items:baseline}`;
      collage `width:min(460px,100%)` ≤560px.

## Explicitly not fixable-now

- Translating the hardcoded strings (sidebar Apply/back-link *copy* beyond the existing
  keys, Save pill labels, filter labels, FAQ, form) and job-content localization —
  needs supplied/reviewed copy per language (unchanged from C9 §8).
- Whether the buried mobile sidebar should be hidden vs restructured as a design, and
  collage art direction — product calls; C10-02-06 is the CSS-only interim.
