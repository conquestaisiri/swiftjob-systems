# C9.02 — CareersPage + JobPage: visual audit (desktop / tablet / mobile, EN + AR)

**Verdict: PASS_WITH_ISSUES.** The desktop layout is clean and genuinely responsive in
structure (3→2→1 column cards, 2-column detail+sidebar → stacked, 2→1 column form fields,
no page-level horizontal overflow at 1440/768/390/320 on either page). The defects are at
the edges the structure doesn't cover: (1) the mobile search row is crushed to 116px at
390px and 54px at 320px by the two toggle pills — the placeholder is invisible at 320px;
(2) in RTL the careers hero photo collage (physically anchored right) renders **on top of
the hero title and intro copy**, making the Arabic hero illegible; (3) the ≤900px sidebar
is buried after ~2,900px of sections as a full duplicate summary card; (4) job cards hide
their only "this is clickable" cues (arrow + "View position") until hover, so on touch
they read as static panels with a lone Save pill. Everything below is measured (bounding
boxes / computed styles) unless marked *(code)*.

**Method / constraints honored:** read-only audit. Local Vite previews of the current tree
only — `127.0.0.1:5199` for CareersPage (worker API at :8787 refused connections, so
`jobsApi.ts:16-20` static fallback served the 95-job catalogue) and `127.0.0.1:5201`
(`VITE_API_URL=https://swiftjob.online`, CORS-blocked from localhost, same static fallback)
for JobPage (`captioner-subtitler`, plus `ceo-fractional` for the long-title breadcrumb).
Screenshots + geometry captured in an isolated Chrome DevTools context at 1440×900,
768×1024, 390×844, 320×700, EN and AR (`sj-locale=ar`). No production submissions, emails,
or writes; the only dev-server processes started were stopped afterwards. September
`AUDIT/screenshots/baseline-*.png` were **not** used as evidence — they predate the Saved
buttons and show a different JobPage. Production was spot-checked and **lags this tree**:
`swiftjob.online/careers` currently serves no Saved buttons and one toggle ("Filters"
only, search 1,051px wide) — findings about the saved UI are therefore pre-deployment.

Already queued elsewhere and cross-referenced, not re-litigated here: C9_13 (logical-
property RTL sweep, target-size floor, date locales), C9_03 (form semantics/errors, sticky
bar spacer), C9_14 P5b (JobPage error-vs-dead-slug split + Retry), C9_14 P4a (parallelise
the related-jobs fetch).

## 1. CareersPage

### 1.1 Hero (desktop good, mobile tall, RTL broken)

- Desktop 1440: hero 546px tall, title block left, collage right (520×310 container,
  figures x828–1370) — no overlap with the short English title lines. Looks intentional.
- Mobile: the hero is **731px at 390×844 (87% of viewport height) and 757px at 320×700**
  before the controls bar or any job is reachable (padding-bottom 300–360px reserves room
  for the collage, `index.css:7669-7690`). The stats row wraps unevenly — "95 open /
  positions", "100% / remote", "Remote across time / zones" with the `·` separators
  floating mid-line (`CareersPage.tsx:289-301`, flex without wrap/baseline alignment).
- At 320px the collage is a fixed 460px-wide composition scaled 0.75 → 345px in a 286px
  container; measured figure right edges reach x378 > 320 viewport. The hero's
  `overflow:hidden` clips the third photo's right edge — no page scroll, but the photo is
  visibly cut.
- **RTL (P1).** With `dir=rtl` (Arabic), the title right-aligns to the same physical side
  the collage is anchored to (`right:max(5vw,40px)`, `index.css:7588`). Screenshot: the
  Arabic title "تصفّح / وظائفنا عن بُعد." renders underneath the three photos, the intro
  paragraph runs under the "One standard of care." note card, and the English eyebrow sits
  on top of a photo. The collage has z-index 1, text z-index 2 (`index.css:7580-7583`) —
  z-order is fine; the problem is purely that both claim the right-hand space. This hits
  Arabic (the only translated RTL language) and, with English fallback copy, he/fa/ur/ps/
  sd/ku/dv/yi as well. C9-13-02 covers logical properties for icons/clear/chevrons; the
  collage placement is not in that item.

### 1.2 Controls / filters bar (sticky works; mobile search is crushed)

- Sticky behaviour is correct: fixed nav 64px (z20), bar `position:sticky; top:64px`
  (z10, `index.css:1829-1831`, measured top 64px), translucent + blur. It stays pinned
  while the grid scrolls (screenshot at scroll depth confirms).
- **Mobile search crush (P1, measured).** `.careers-search-row` is a non-wrapping flex
  (`index.css:1833-1841`): search (flex:1) + Filters pill (95px) + Saved-only pill (122px)
  + 24px gaps = search gets **116px at 390px and 54px at 320px**. At 390 the placeholder
  truncates to "Search pos"; at 320 the input shows only the magnifier — no placeholder,
  ~3 usable characters. This is new since the Saved-only toggle was added (prod, without
  it, measures 1,051px). Longer translations worsen it ("Solo guardados", "المحفوظة فقط").
  No ≤620px rule touches the search row (only `.careers-filters` stacks).
- **Open-filters sticky height (P2, measured).** With filters open at 390px the sticky bar
  is **399px tall (47% of the 844px viewport)** and stays that tall while scrolling —
  results are pushed below a half-screen filter panel with no max-height/scroll or
  auto-collapse. Each filter group is 64px; selects themselves are full-width (good).
- The active-filter dot is a bare 7px mint dot on the Filters pill (`index.css:1904-1912`)
  — visible in screenshots, fine. "Clear filters" duplicates: inline in the results
  header and as a button in the filter row (both shown when filters are open).
- Toggles measure 39px tall; the search-clear × is a ~14px icon button with no padding
  (`index.css:1867-1878`). See §4.

### 1.3 Job cards, grid, saved buttons

- Grid: 3×377px @1440, 2×348px @768, 1×286px @320; row heights equalise (295/303px
  desktop). Summary `flex:1` keeps footers aligned. No overflow at any width measured.
- **Hover-only affordances (P2).** `.job-card-cta` and `.job-card-arrow` are
  `opacity:0` until `.job-card:hover` (`index.css:2057-2125`); there is no
  `:focus-visible`/`:focus-within` reveal anywhere (grep: only `:hover` rules). On touch
  and for keyboard users the whole card (it *is* one big link) shows no "View position"
  cue at all — measured CTA opacity 0 at every viewport. Cards read as static text blocks
  whose only interactive-looking element is Save.
- **Save pill placement (mostly OK, two nits).** The pill is absolutely positioned
  `right:24; bottom:15` (`CareersPage.tsx:113-123`) in the same row as the invisible CTA.
  Measured geometry (all widths): no overlap with the compensation/date footer (7px clear
  below the footer line), and in LTR the CTA text sits at the left so no text collision.
  Nits: (a) it leaves the left two-thirds of the card's bottom row visibly empty — dead
  space created by the invisible CTA; (b) **RTL collision**: the CTA text starts at the
  right in RTL, exactly under the physically-right pill (measured overlap box 100×17px
  against the CTA element; the Arabic "عرض الوظيفة" would sit beneath the pill on hover).
  Use `inset-inline-end` or move the pill into the footer row in flow.
- **Save pill styling/discoverability (P2).** Unsaved state: transparent background,
  `border-slate-300` (#cbd5e1 ≈ **1.48:1** against the glass card — far under the 3:1
  non-text guideline), 33px tall. In screenshots it reads as loose text with a bookmark,
  not a button — especially odd next to the solid pills elsewhere. Saved state flips to a
  solid slate-900 pill with a shorter label ("Saved"), so the pill changes width on toggle.
  Labels/aria are hardcoded English ("Save job"/"Saved", `SavedJobsButton.tsx:94-97`) —
  an Arabic card shows an English pill (see §6).
- Structure note (positive): the button is a sibling overlay of the card `<Link>`, not
  nested inside it (`CareersPage.tsx:68,113`) — valid HTML, whatever the older comment in
  `SavedJobsButton.tsx:46-50` says.
- "Sorted by most recent" (`CareersPage.tsx:507`) is not true of the static fallback
  order (alphabetical: Actuary, AI Data Annotator, Back-End Developer… measured at
  1440px) and remains displayed at 0 results. It also stays in the empty state.

### 1.4 Results header, empty / loading / error states

- Empty-search state (triggered live with a nonsense query) is clean: faint search icon,
  heading, help line, solid "Clear filters" button; plus the duplicate inline
  "0 positions found · Clear filters" in the sticky-adjacent header. The three variants
  (no jobs at all / none saved / no match) are properly distinguished in code
  (`CareersPage.tsx:510-557`) — good. But only the headings are translated; the
  explanatory paragraphs and the "Show all positions" button are hardcoded English
  (`:516-519,525-535,546-549`), and the block has ~160px of empty paper around it
  (`.no-results{padding:80px 20px}` inside an 80px-bottom section).
- Loading: spinner + translated "Loading positions." + English sub-line "Fetching the
  latest openings." (`:476-480`) — no skeleton, so the grid pops in and pushes the FAQ
  down. Acceptable, but the height jump is large (2,500px+ of grid at 390px).
- Error state (`:481-493`, icon + heading + message + **full-page reload** "Try again")
  is well-formed but effectively unreachable: `fetchJobs` catches every failure and
  returns the static catalogue (`jobsApi.ts:16-20`), so `loadError` is only set if the
  fallback itself throws. When the API is down users silently see fallback data — fine
  UX, but the error UI is dead code as written. (The Retry-button quality point is
  already C9_14 P5a/P5b territory for other pages; here the button reloads the document
  instead of re-running the fetch.)
- FAQ + CTA band render as intended at all widths except §1.5. FAQ copy is entirely
  hardcoded English (`CareersPage.tsx:577-613`).

### 1.5 FAQ grid at 320px

`.careers-faq-grid{grid-template-columns:repeat(auto-fit,minmax(300px,1fr))}`
(`index.css:9630`) — at 320px the container is 286px but the track is a fixed **300px**
(measured: grid 286px, items 300px wide ending 3px from the viewport edge, vs 17px left
margin). No page overflow (scrollWidth stays 320) but the cards are asymmetric and nearly
touch the right edge. `minmax(min(300px,100%),1fr)` fixes it in one token.

## 2. JobPage

### 2.1 Header, breadcrumb, header actions

- Desktop: breadcrumb bar (43px), then header 234px — dept eyebrow, 60px-clamp title,
  5-item meta row. Actions column right: Save pill (101×33) above mint "Apply now"
  (125×46) above a 12px "All positions" link. Screenshot confirms the Save pill is the
  faintest element in the row (1.48:1 border) despite being listed first.
- Mobile ≤900 the actions column flips left and stacks Save → Apply → All positions
  (125px tall block, measured). Meta wraps compensation to a second line at 390px —
  tidy. Long titles wrap cleanly in the H1 at 320–390px (screenshot, `ceo-fractional`).
- Breadcrumb at 320px with a long title: the current-page item wraps to two lines
  (33px vs 17px siblings, bar 60px vs 43px, measured) — no overflow, slightly ragged
  against the single-line siblings. Acceptable; truncating the crumb is the cheap polish.
- The meta row in the header, the sidebar meta list, and the "Employment details" grid
  repeat the same four facts (arrangement/type/experience/compensation) **three times**
  on desktop — the sidebar card's only unique payload is the absolute Posted date.

### 2.2 Sections, sidebar, sticky elements

- 12 sections (11–12 measured): About … Hiring process, Related roles, Equal opportunity.
  Section rhythm is generous to a fault — `margin-bottom:48px + padding-bottom:48px`
  (`index.css:2274-2278`) puts ~96px between sections; the full desktop page is 5,519px
  tall before the form card ends at ~5,065px. Body text is 13px/1.75 — readable but small
  for the page's primary content.
- Desktop sidebar: sticky at top:100px, 320px column (layout 784+320, gap 56) — works;
  screenshot mid-scroll shows it pinned correctly under the fixed nav.
- **≤900px sidebar burial (P2, measured).** The layout collapses to one column but the
  sidebar keeps its DOM position *after* the detail column: at 768px it sits at y≈3,252
  (after ~2,850px of sections), at 390px y≈3,680 — a full 367px duplicate summary card
  (dept, title, meta, Apply, back-link; all duplicated in the header) appearing just
  before the form. The fixed bottom Apply bar (below) is what actually serves mobile
  users; the buried card only confuses the reading order. Hiding it ≤900px (header +
  sticky bar already carry Apply) or moving it first as a compact strip are both CSS-only.
- **Duplicate, inconsistently-labelled Apply CTAs (P2).** On a desktop viewport the user
  simultaneously sees header "Apply now" (mint, translated) and sidebar "Apply for this
  role" (ink, **hardcoded English**, `JobPage.tsx:1008`), plus "All positions" (header)
  vs "All open positions" (sidebar, `:1010-1012`, also hardcoded). At ≤860px a third
  identical "Apply now" is fixed to the bottom. Same action, three labels, two colour
  treatments in one screenful.
- **Fixed mobile CTA bar (measured).** `.sj-sticky-mobile-cta` (≤860px, z30, 71px tall
  incl. safe-area padding) is always mounted on JobPage. At max scroll the submit button
  and privacy note clear it (submit bottom 593px, privacy 685px vs bar top 773px at
  390×844) — but the page's last 71px (footer copyright row) is **permanently behind the
  bar** (elementsFromPoint at bottom-centre returns the bar's button), and while filling
  the form the bar overlays whatever field is at the bottom edge, including offering
  "Apply now" (scroll-to-form-top) when the user is already at the submit button. The
  utility's own contract says the consuming page must leave bottom padding
  (`index.css:10341-10343`); JobPage adds none. (Spacer half of this is C9-03-10; the
  hide-when-form-in-view behaviour is the part worth adding here.)

### 2.3 Related roles

- Renders as a plain bullet list of title-only links (`JobPage.tsx:938-946`): each link
  21px tall, no department/compensation/date, no card treatment — visually weaker than the
  CareersPage cards it should mirror, and the items sit flush-left while every other
  `.job-list` item is icon-indented (`index.css:2307-2319` assumes an svg+span pair).
- **Async pop-in.** Related jobs arrive from a second `fetchJobs()` started only after
  the job resolves (`JobPage.tsx:282-307`): in the 390px measurement the section was
  absent (11 sections), present later (12, +168px) — everything below (EOE, form, footer)
  shifts down when it lands. C9_14 P4a already queues parallelising the fetch; reserving
  the section's space (or a skeleton row) is the visual half.
- When the department has no other roles the section (and its heading) silently vanishes
  — acceptable, but there is no "browse all roles" fallback row in its place.

### 2.4 Apply form layout (visual only; semantics/errors are C9_03)

- Desktop: outer `.application-form-section` (glass card, radius 18) wrapping a header
  and the white `.application-form` card (40px padding). 2×530px grid, 20 fields + 3 role
  textareas + dropzone; card 1,718px tall. Mobile: one column (305px fields @390, 235px
  @320), 24px card padding — clean, no overflow (measured, screenshots).
- **Flush-left header (P2, screenshots @1440 and @390).** `.application-form-section`
  has `padding-top:60px` but **no inline padding** (`index.css:2467-2471`; the later
  glass override at `:7415-7420` adds bg/border/radius/shadow only). The kicker, H2 and
  intro paragraph therefore sit flush against — visibly crossing — the section's left
  border, and the inner card's left edge coincides with the outer border (card-in-card
  with shared edges). One `padding-inline` on the section fixes the whole defect.
- The read-only "Position applying for" field duplicates the H2/header and wastes the
  first cell of the "Position details" row (also noted in C9_03 §1 — not re-queued).
- Submit row: 210px button + privacy note beside it on desktop (77px row), stacking to
  163px at 390px — the button is not full-width on mobile (210px in a 305px column),
  slightly lost against the full-width sticky Apply bar directly beneath it (§2.2).
- Anchor behaviour is fine: `html{scroll-padding-top:84px}` (`index.css:392`) keeps
  `#apply` clear of the 64px fixed nav; the mobile screenshot shows the form header
  landing below the nav.

### 2.5 JobPage loading / not-found states

- Loading (`JobPage.tsx:467-485`): centred spinner + "Loading position…" in a
  120px-padding shell with **no min-height** — screenshots repeatedly caught the state
  with the footer directly beneath ~380px of empty paper, reading as a broken/ended page
  on slow connections. A skeleton (title/meta rows) or `min-height` would fix the read.
- Not-found (`:487-509`): same bare shell, 3rem heading, one line, one button — fine for
  a genuinely dead slug. But `loadError` shares this branch and `fetchJobBySlug` never
  rejects (internal catch → fallback/static/null, `jobsApi.ts:23-37`), so infrastructure
  failures are presented as "Position not found / may have been filled". (Splitting these
  is C9_14 P5b; noted here because the *visual* result is a misleading dead-end page.)

## 3. Saved-jobs buttons (both pages)

Placement summary: Careers card — absolute bottom-right in the CTA row (§1.3); JobPage
header — first item in the actions column, above the primary Apply (§2.1); JobPage
sidebar — **absent** (the sticky card has Apply + back-link only, so the save state users
see while reading the sticky sidebar is the header pill they scrolled past). Consistent
33px height and `aria-pressed` everywhere; state syncs across instances via
`subscribeSavedJobs`. Visual issues are the shared ones: 1.48:1 unsaved border, <44px
touch height (§4), English-only labels (§6), and width jump on toggle. The saved (solid
slate-900) state reads well on both pages.

## 4. Spacing, touch targets, overflow

Touch/target sizes measured (height): filters/saved-only toggles **39px**, Save pill
**33px**, search-clear × **~14px** hit box, "All positions"/sidebar-back text links
**~18px**, results "Clear filters" inline link **~15px**, related-role links **21px** row
height, breadcrumb links 17px line-height inside a 43px bar (tap area is the text, not
the bar). App-form inputs are 43px desktop / ~48px rendered mobile — fine. The repo
already has a `@media (pointer:coarse)` floor precedent (`index.css:10449`); these
controls are the un-covered remainder (C9-13-13 covers upload-remove/admin buttons, not
these pills).
Overflow: **no element crosses the viewport horizontally** at 1440/768/390/320 on either
page (measured `scrollWidth ≤ vw` throughout), except the clipped hero collage and the
300px FAQ tracks at 320px (§1.1/§1.5) — both contained by `overflow:hidden`/grid sizing,
both still visibly wrong.

## 5. Contrast (computed, sRGB ratios)

Passing (≥4.5:1 for their small text): body slate-ink on paper 9.24, filter labels 7.25,
tags 6.19, results count 5.61, dates 4.99, errors #c43b3b 5.20, hints 5.04–5.88, muted
hero sub 5.44, sage eyebrows 6.17, FAQ body 7.57, department blue 5.59.
Failing / marginal:

| Pair | Ratio | Use |
|---|---|---|
| `.job-tag-remote` #0c8771 on its mint tint (≈#eef7f4) | **4.08** | 10px semibold "Remote" tag on every card |
| Search placeholder (UA grey ≈#757575 on #f7f5f0) | ~4.23 | 13px placeholder — browser-dependent, and truncated on mobile anyway |
| Saved pill unsaved border #cbd5e1 on card/paper | 1.48 | Component boundary (non-text) |
| Breadcrumb chevrons #adbbc4 on #efede6 | 1.68 | Decorative + `aria-hidden` — noted, low priority |

Darkening the remote tag to #0a6e5c yields 5.66:1 on the same tint; `border-slate-500`
(#64748b) yields 4.76:1. Both are one-token changes.

## 6. Untranslated strings (visual consequence: patchwork pages)

Translations exist for 12 of the **165 selectable language codes** (`locale.ts:313-342`,
`i18n.ts:347-682` — es/fr/de/pt/it/nl/sv/pl/ar/hi/zh + en); all other codes fall back to
English for every key (`i18n.ts:684-697`). On these two pages the translated set is only
headings/toggles (keys listed `i18n.ts:25-50`), and the following visible strings are
hardcoded English in the JSX — so even a fully-translated language (see Arabic screenshot)
shows a mixed-language page:

- **CareersPage:** hero eyebrow + stats ("OPEN POSITIONS", "95 open positions · 100%
  remote…", `:281,289-301`), photo note/alt (`:305,325-329`), clear-search aria-label
  (`:353`), all four filter labels + "All …" options (`:383-460`), results sentence +
  "Sorted by most recent" (`:497-507`), the entire error state (`:484-491`), every
  empty-state paragraph/button except headings (`:516-555`), the FAQ section wholesale
  (`:577-613`), CTA paragraph/button (`:635-646`), `formatDate` strings ("Today",
  "x days ago", "Date unavailable", `:37-54`) and the hardcoded "Posted" prefix (`:105`).
- **JobPage:** breadcrumb "Home/Careers" (`:726,732`), referral callout (`:801-806`),
  "Employment/Work arrangement/Experience required/Compensation/Referral reward" detail
  labels (`:895-914`), Equal-opportunity body (`:953-962`), sidebar "Posted", "Apply for
  this role", "All open positions" (`:990-1012`), the **entire apply form** — header,
  prefill notice, section titles, all 20 labels/options/placeholders, role-question
  intro, upload prompt, saved-CV line, privacy note, submit states (`:1019-1533`) — and
  all client validation messages (`:551-590`). Job *content* (overview, lists, skills,
  process) is likewise English data, a separate content-i18n decision.
- **SavedJobsButton:** "Save job"/"Saved" + aria-labels (`SavedJobsButton.tsx:94-97`).

Providing/reviewing translations is not a fixable-now item (see FIXABLE_NOW); the cheap
interim already queued is C9-13-10 (trim/suffix the switcher using the unused
`TRANSLATED_LANGUAGES`). Two zero-copy fixes do belong here: sidebar Apply/back labels
have existing keys (`job.applyNow`, `job.allPositions`) — using them removes the
label inconsistency in §2.2 for free.

## 7. Positives worth keeping

Sticky bars stack correctly (nav 64 fixed / careers bar top:64 / sidebar top:100 /
form anchor under scroll-padding-top); the grid, form grid, details grid and breadcrumb
all degrade without horizontal overflow; empty states are correctly distinguished;
sidebar stickiness works mid-scroll; `#apply` deep-linking works with the nav offset;
the mobile form is a tidy single column with adequately-sized inputs.

## 8. Explicitly not fixable-now (from this audit)

- Translating the §6 strings and job content — needs supplied/reviewed copy per language.
- Whether the buried mobile sidebar should be hidden vs restructured (product call; the
  CSS-only hide in FIXABLE_NOW is the interim).
- Photo-collage art direction (face covered by the third photo at desktop) — decorative.
