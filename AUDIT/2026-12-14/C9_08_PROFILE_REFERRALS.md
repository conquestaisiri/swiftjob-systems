# C9-08 — VISUAL audit: CandidateProfile + CandidateReferrals + ReferralPage

- **Date:** 2026-12-14 · **Mode:** read-only (no source edits; this report + the C9-08
  section appended to `FIXABLE_NOW.md` are the only files written)
- **Primary files:** `artifacts/swiftjob-systems/src/pages/CandidateProfile.tsx` (35 lines;
  `:35` is one mega-line), `…/CandidateReferrals.tsx` (96), `…/ReferralPage.tsx` (628),
  `…/components/CandidateLayout.tsx` (101, shared shell), `…/src/index.css` (all rules below)
- **Method:** DOM/class trace through the full CSS cascade in `index.css` (base rules,
  later overrides, `@media` blocks, specificity conflicts, undefined tokens/classes),
  plus WCAG contrast ratios computed locally for the exact hex pairs in use
  (formula: relative luminance, (L1+0.05)/(L2+0.05)). No browser screenshots were taken
  in this read-only pass; findings phrased as "renders as" are deterministic from the
  cascade (missing rule / losing specificity / undefined variable), and the two
  width-estimate items are marked *verify in browser*.
- **Prior cycle:** `C8_08_PROFILE_REFERRALS.md` was functional. Delta since C8:
  Profile load-failure now disables the form (`fieldset disabled={loadFailed}`) and shows
  a Retry (`CandidateProfile.tsx:26,35`), and Referrals now has a links-empty sentence
  (`CandidateReferrals.tsx:91`). Everything else below is still present. This cycle
  re-audits only what the user *sees*: layout, hierarchy, legibility, states, mobile.
- **Scope boundary:** account referral links (`/r/:code`) land on
  `CandidateReferralLanding.tsx`, and `ReferralPage`'s timed room reveal lives in
  `NextStepFlow.tsx` — both are audited elsewhere; they are noted here only where they
  change what these three pages look like. `CandidateLayout` is noted only as the frame.

## Verdict summary

| Area | Verdict |
|---|---|
| Shared candidate frame (header bar, buttons, tokens) | **Broken in cascade:** the "Applications" back-button never sits right (no flex rule); `button-outline`/`button-sm`/`button-ghost` are styled only inside `.site-shell`, so on both candidate pages they render borderless/unstyled; `--forest` (reward colour) is undefined. |
| Profile form layout | Sound 2-column grid, but 12px inherited input text (iOS zoom, hard to read), select/input height mismatch, Save feedback renders off-screen at the top of a long form. |
| Completeness display | A single muted sentence — no bar, no missing-field list, excludes the CV, fails contrast (3.66:1). The Overview page already has the better component; Profile doesn't reuse it. |
| Saved CV block | One squeezed flex row with no icon, no truncation, no mobile stacking, and a vague text link for its only action. |
| Referral stats cards | Legible but undifferentiated: identical wallet icons for Pending vs Paid, all-zero state indistinguishable from "broken", flat cards next to shadowed panels. |
| Referral link rows / copy | **Actions stack vertically by specificity accident** (see V-03), the destructive Revoke button is visually stronger than Copy, the URL's identifying end is what gets ellipsised, and "Copied" changes text only. |
| Reward labels | Three different money meanings share the words "pending"/"Reward:" on one screen; the activity table shows raw slugs and always-green status pills. |
| Empty / error states | Profile: blank-but-visible disabled form + orphan Retry. Referrals: a failed load renders as a brand-new all-zero account. ReferralPage: sparse content = empty middle; no retry anywhere except Profile. |
| ReferralPage hero/body/sidebar | Hero is light-paper (later override beats `.section-dark`); the "Private briefing" badge and "Referred by" line have **no CSS at all** despite a suitable pill class existing unused; on mobile the only CTA sits below the entire briefing. |
| Mobile (≤760px) | Grids collapse correctly, but: shared header lockup likely overflows at 360px (*verify*), tap targets and 12px inputs are undersized, the referral activity table scrolls sideways with no hint, and no sticky CTA exists on either long page (the utility for one already exists and is used by JobPage). |

Severity key: **P1** = visibly broken/misleading now · **P2** = legibility/usability harm,
especially mobile · **P3** = polish/consistency.

---

## 0. Shared frame — three cascade bugs that shape both candidate pages

### V-01 (P1) The page header bar never lays out horizontally
`.candidate-header-bar` has exactly one base rule — `margin-bottom: 22px`
(`index.css:5951-5953`) — and a `@media (max-width:720px)` rule that sets
`flex-direction: column` (`:6295-6299`) on an element that is never `display:flex`
at any width. Result on Profile (`CandidateProfile.tsx:35`) and Referrals
(`CandidateReferrals.tsx:86`): the `Applications` outline button (`<Link class="button …
">` with ArrowLeft) drops onto its own line under the subtitle, left-aligned, instead of
sitting top-right opposite the title. The mobile media query is dead code for this class.

### V-02 (P1) Outline / small / ghost buttons are unstyled on candidate pages
The only definitions are scoped to the public shell:
`.site-shell .button.button-sm` (`index.css:7957`), `.site-shell .button.button-outline`
(`:7962`, sage-on-transparent), `.site-shell .button.button-ghost` (`:7970`).
Candidate pages render under `.cand-shell` (`CandidateLayout.tsx:49`), and `ReferralPage`
under `SiteLayout`'s `.site-shell` (`SiteLayout.tsx:174`) — so the variants work on
ReferralPage and silently don't on Profile/Referrals. What renders instead is the base
`.button` (`:701-719`: transparent background, `border: 1px solid transparent`,
`min-height: 49px`). Concretely:

- "Applications" back link and Profile's "Retry loading profile" button: borderless text
  with a 49px-tall hit area and a hover lift/shadow on an invisible box — reads as a
  stray text link, not a button.
- Copy link / Revoke (`button-sm`, `CandidateReferrals.tsx:91`): full-height 46–49px
  buttons, not small ones (see V-03 for the knock-on).
- "Sign out" in the shared header (`CandidateLayout.tsx:74-80`, `button-ghost`): fine as
  ghost by accident, but it inherits the 49px base height inside a 64px header row.

`.button-blue` is global (`:7740-7744`, ink `#10251d !important`) and renders correctly
everywhere — primary actions look right, secondary actions don't. That asymmetry is the
visual signature of both candidate pages.

### V-03 (P1) Reward colour token `--forest` does not exist
`.candidate-link-row span { color: var(--forest) }` (`index.css:5926`) and
`.referral-reward-callout strong` (`:5843`) reference `--forest`, which is defined
nowhere in the stylesheet (only `--blue: #087568`, `--mint`, `--navy`, `--line`,
`--slate-ink` at `:546-551`). The declaration is invalid at computed-value time, so the
reward line inherits `.cand-shell`'s `#10251d`. It still reads (bold 12px), but the
intended green emphasis on every money figure in the link list is absent.

### V-04 (P3) Two card systems share the portal, visibly
The Dec-2026 shell (`index.css:10454-10486`) introduced `.cand-panel-card` /
`.cand-stat-card` (white, green-tinted border, soft shadow, 30px stat numerals) used by
CandidateOverview. Profile and Referrals still use the older `.candidate-panel` /
`.candidate-stat-card` (`:5891-5915`: `--line` border, **no shadow**, 23px numerals).
A global override (`:10498`) adds shadow+green border to `.candidate-panel` but not to
`.candidate-stat-card`. So on Referrals, the four stat cards render flat while the two
panels below them float — and neither matches the Overview cards the user just came from.

---

## 1. CandidateProfile (`/candidate/profile`)

### 1.1 Form layout (12 fields, `CandidateProfile.tsx:35`, CSS `:5920,5933-5937`)

What works: 2-column grid (`repeat(2, minmax(0,1fr))`, gap 16px) collapsing to 1 column
at ≤760px (`:10067`); the four long-form fields (headline, skills, experience, education)
span full width; labels are 12px/700 navy with 6px gap — scannable.

- **V-05 (P2) Inputs inherit the 12px label size.** `.candidate-form-grid label` sets
  `font-size: 12px` (`:5935`) and `.candidate-profile-form input, textarea` sets
  `font: inherit` (`:5920`). Typed text, placeholders and textarea content all render at
  12px — smaller than every other form in the product (`.app-field` uses 13px,
  `:2617`; body text is 16px). Two harms: genuinely hard to read while editing a CV
  summary, and on iOS Safari any focused input under 16px triggers auto-zoom on focus,
  so the form jumps and must be pinched back — on the very page candidates edit on phones.
- **V-06 (P3) Selects don't match inputs.** Country/Timezone use `.filter-select`
  (13px text, 12px×14px padding, 10px radius, `:3858-3867`) while text inputs use the
  `:5920` rule (inherited 12px, 10px×11px, 8px radius). In each desktop row
  (Country|City, Timezone|Address) the two controls have different text sizes, weights
  and slightly different heights. Country is also the widest select in the product
  (46 hard-coded options, `:10`) with no truncation concern in the closed state, but its
  native dropdown on mobile is a long scroll — acceptable, noted only because the
  closed-state mismatch is visible first.
- **V-07 (P3) No filled-focus treatment.** There is no `:focus` border/ring rule for
  `.candidate-profile-form` controls (compare `.app-field …:focus` teal ring, `:2622-2628`).
  Keyboard focus is covered globally (`input:focus-visible`, `:10346-10351`), but a mouse
  or touch focus shows only the caret — the field you are typing in does not visibly
  change. Address (half-width single-line, `:35` order) also scrolls long addresses
  horizontally with no wrap, unlike the full-width textareas below it.
- **Save row (P3):** `.candidate-form-actions` is a hairline-topped flex row with the
  verified-email note left and Save right (`:5937`); at ≤760px it stacks left-aligned
  (`:10069`) with a natural-width button. No sticky save bar exists, so on mobile the
  only Save button is below 12 fields — a full scroll away (see V-12 for the existing
  sticky-CTA utility that could carry it).

### 1.2 Completeness display (`CandidateProfile.tsx:33-35`, CSS `:7346`)

The entire treatment is one sentence inside the summary panel:
*"N of 12 key details filled in — complete the missing details…"* rendered in
`.candidate-profile-muted` (`#7a8796`, **3.66:1 on white — fails WCAG AA for 13px text**,
computed). Visually, four things are wrong:

1. **No progress bar, no percentage** — although the Overview page already renders this
   exact metric with `.overview-progress-track/bar` (teal bar, `:8496-8507`,
   `CandidateOverview.tsx:255-262`). Profile, the page whose job is completing the
   profile, is the one without the bar.
2. **No missing-field names.** The user learns a count, never which fields; they must
   eyeball the whole form to find the gaps.
3. **It counts live typing, not saved values** (derived from `form` state, `:33`), so the
   sentence can announce "Profile complete" before Save is pressed — and revert silently
   after a reload if the save failed.
4. **The CV — the one attachment applying actually needs — is not in the 12**, so
   "Profile complete" routinely coexists with the "No saved CV…" sentence directly beneath
   it in the same panel (both in the identical muted style). Overview has the same gap
   (`CandidateOverview.tsx:126-136`) but at least shows a bar.

The summary panel itself (`Reusable candidate profile` + a paragraph restating the page
subtitle) duplicates the header copy and pushes the form below the fold on mobile —
vertical space spent saying the same thing twice, while the actionable completeness
information occupies one low-contrast line.

### 1.3 Saved CV block (`CandidateProfile.tsx:35`, CSS `:7333-7346`)

Present state: a pale blue-grey strip (`#f8fbff`, border `#d9e3ef`) with three inline
items — bold "Saved CV", the filename (`flex:1`, `#526174`, 6.09:1 ✓), and a blue text
link "Open application files".

- **V-08 (P2) No mobile stacking or filename containment.** `.candidate-profile-resume`
  is `display:flex` with no `flex-wrap` and no ≤760px override (absent from the
  `:10056-10070` block). On a 360px screen the row must fit the label, a possibly long
  filename (`span` has no `min-width:0`/`overflow-wrap`, so it cannot shrink below its
  longest word) and a two-word link — the filename overflows or crushes the link.
- **No affordance hierarchy:** no file icon, no download/view action on the file itself;
  the only action leaves the page for a generic applications list whose label ("Open
  application files") promises files, not a specific CV. The empty state is worse: when
  there is no CV, the strip collapses to the same muted sentence style as the
  completeness hint (both `.candidate-profile-muted`, adjacent paragraphs) — the most
  important missing item on the page is visually indistinguishable from a footnote, and
  offers no button-style next step.

### 1.4 Alert placement, loading and load-failure (P2)

- **Success/error alerts render at the top of the page** (`CandidateProfile.tsx:35`,
  above the summary panel), while Save sits at the bottom of a 12-field form. After
  clicking Save on mobile the user is at the bottom; "Profile saved." (or a server
  error) appears off-screen above. Nothing scrolls to or focuses the alert. A field-level
  server rejection (bad URL, over-length) therefore looks like *nothing happened*.
- Loading state is a proper `.candidate-loading` panel (spinner + "Loading your
  profile…", `:5977-5993`; `animate-spin` resolves via Tailwind v4's generated utilities,
  `@import "tailwindcss"` at `:1` — verified the import exists, so this one is *not* a
  missing-class bug like V-02).
- **Load failure (residual, visual):** the form is now correctly `disabled` via
  `fieldset` and a Retry button exists — but the summary panel and the full blank form
  still render beneath it, headed by "0 of 12 key details" and "No saved CV…". Disabled
  inputs keep white backgrounds (no dimming rule), so the failure state *looks like an
  empty new profile* with an alarming red banner above it. The Retry button itself is an
  orphan: borderless per V-02, sitting flush under the alert with no card around it,
  and it reloads the whole page (`window.location.reload()`) rather than refetching.

---

## 2. CandidateReferrals (`/candidate/referrals`)

Panels: stats grid → "Share a referral link" (create + list) → "Referral activity".
Desktop ok at a glance; the defects are in the rows, labels and states.

### 2.1 Stats cards (`CandidateReferrals.tsx:89`, CSS `:5891-5908`)

Four cards (Total referrals / Verified hires / Pending rewards / Paid rewards), 4-across
desktop, 2×2 at ≤760px (`:10060`) — the collapse itself is correct.

- **V-09 (P2) Pending and Paid are visually identical.** Both use the same `WalletCards`
  icon in the same teal (`:5906`), same numeral size, same label grey. The only
  differentiator is the word under the number. Two money states that must never be
  confused (money expected vs money received) get zero visual separation — no
  clock/check distinction, no colour difference.
- **All-zero new-account state reads as malfunction.** A user who has shared links but
  has no attributed applications yet sees 0 / 0 / $0 / $0 in 23px numerals — large,
  confident zeros with no caption explaining "counts people who applied through your
  links". There is no empty-state treatment for the stats row at all.
- Cards are flat while panels below them carry the `:10498` shadow (V-04) — the top of
  the page looks unstyled by comparison.

### 2.2 Create row (`CandidateReferrals.tsx:90`, CSS `:5919-5921`, mobile `:10061-10063`)

Heading left, controls right (role `<select>` min-width 220px + Create button) on
desktop; the heading block stacks at ≤760px and the controls go full-width — but select
and button stay on one row, so at 360px a long role title truncates inside a flex-1
select squeezed against a 46px "Create link" button. The select has no label beyond
`aria-label` (visually unlabeled — a first-time user sees a dropdown they must infer is
the role picker; the panel copy "Create a link for one role or for any open position"
carries the whole explanation). There is no visual confirmation affordance tied to
creation: the new row is prepended to the list (`:56`) with no highlight, and "Creating…"
is the only state change.

### 2.3 Link rows and copy actions (`CandidateReferrals.tsx:91`, CSS `:5922-5927,7324-7330`)

Each row: job title (13px bold navy) / reward line (12px bold, intended forest green —
V-03) / URL in 11px grey `<code>`, then Copy + Revoke buttons. Four visual defects:

- **V-10 (P1) The actions container is `display:grid`, not flex — by specificity.**
  `.candidate-link-row > div { display:grid; gap:3px }` (`:5924`, specificity 0-1-1)
  beats `.candidate-link-actions { display:flex; … }` (`:7324`, 0-1-0) regardless of
  source order. So Copy and Revoke render **stacked vertically, 3px apart, stretched to
  equal width** in the right-hand column — on desktop as well as mobile. With V-02
  removing the small-button sizing, each row's action block is two full-height
  (~46px) buttons ≈95px tall beside a three-line text block. The intended
  side-by-side `flex-wrap` pair never appears.
- **V-11 (P1) Destructive action outshines the primary one.** Because
  `.button-outline` is unstyled here (V-02) but `.candidate-link-revoke` *does* define
  `color:#a53d3d; border-color:#e4bcbc` (`:7330`), Revoke is the only bordered, coloured
  button in the row — while Copy link, the page's main action, is borderless plain text.
  The eye is drawn to deleting the link, not sharing it.
- **The URL truncates at exactly the wrong end.** `code` is 11px `#64748b` (4.48:1 on the
  row's `#f7f8fa` — just under AA for small text) with `overflow:hidden;
  text-overflow:ellipsis; white-space:nowrap` (`:5927`). URLs are
  `…/r/SJREF-XXXXXXXX` — the identifying code is the *last* segment, i.e. the part the
  ellipsis eats. It is also a plain `<code>`, not a selectable input, so the page's own
  copy-failure message ("Select the link and copy it manually", `:63`) instructs an
  action the visible truncated text makes unreliable, especially once V-10's stacked
  column narrows the text column on mobile (rows go `flex-direction:column` at ≤760px,
  `:10064`, which helps width but the nowrap+ellipsis remains).
- **"Copied" feedback is text-only and easy to miss.** The label swaps Copy→Copied for
  1.8s (`:61-63`) with the same icon, same (unstyled) button chrome — no check icon, no
  fill/colour change. In a stacked, borderless button pair (V-10/V-11) most users will
  not notice it happened. Rows also carry no per-link signals at all: no created date,
  no click/application count, and many duplicate-title rows (same role linked twice)
  are distinguishable only by the truncated code suffix they can't see.

### 2.4 Reward labels (`CandidateReferrals.tsx:12-18,86,89-93`; server `workers-api/src/index.ts:2708-2719`)

- Per-role rows show `Reward: $75`-style exact figures or, for any-position links,
  `Reward: $40–$100 depending on the role` (range is always sent by the server today,
  so the client's hard-coded 4000/10000 fallback at `:15-16` rarely fires — but the
  fallback, the subtitle at `:86` ("from $40 to $100"), and the server constants are
  three copies of the same numbers with nothing keeping them in sync).
- **The word "pending" means two different money states on one screen.** The stat card
  "Pending rewards" counts only *hired-but-unpaid* money (server
  `index.ts:3758-3759`), so a new referrer sees **$0**. Directly below, every activity
  row for a mere application reads `$40 · pending` (raw `payoutStatus`, `:93`). A
  $40 "pending" reward that contributes $0 to Pending rewards is the single most
  confusing figure on the page — and it implies money is owed for an application alone,
  when the panel's own subcopy says rewards stay pending "until SwiftJob verifies the
  hire".
- Activity rows render the role as the raw slug (`customer-support-specialist`, `:93`)
  instead of a title, the status as a raw lowercase string, and the date is never shown
  (`createdAt` is in the type at `:10` but unrendered) — the table reads as debug output
  next to the link list's polished titles. The server already enriches titles for links
  (`index.ts:3750`); referrals don't get the same treatment.

### 2.5 Activity table (`CandidateReferrals.tsx:93`, CSS `:5928-5931`, mobile `:10065-10066`)

A div-grid (not a `<table>`): Candidate / Role / Status / Reward.

- **Every status pill is green.** All rows use `status-badge status-live`
  (`#ecfdf5` bg / `#047857` text, `:4083-4086`) regardless of whether the referral is
  applied, hired or rejected. The colour carries no information and actively reassures
  about rejected referrals. (A `.status-pending` amber exists at `:4091-4094` but is
  unused here.)
- **Mobile = sideways scroll with no hint.** At ≤760px the wrapper gets
  `overflow-x:auto` and head/rows `min-width:620px` (`:10065-10066`): the table
  scrolls inside the panel with no fade, shadow or "swipe" cue, and long referred-email
  addresses (unwrapped grid cells, no truncation rule) can widen rows further. The
  Candidate column is the page's most sensitive data and its least responsive element.
- Reward+payout share one cell (`$40 · pending`) so money and fulfilment state compete
  in 12px text; there is no separate "Paid" visual state when payout completes.

### 2.6 Empty / error states (P1/P2)

- **Load failure renders a false empty account (P1).** The `catch` sets the top alert
  and `loading:false` (`:45-46`); the render then falls through to the full dashboard —
  all-zero stats (V-09), links-empty sentence, activity-empty sentence — beneath the
  error banner. Unlike Profile there is no `loadFailed` gate and **no Retry button**:
  the only recovery is a manual reload, and until then the page asserts, in large
  numerals, that nothing has happened.
- Links empty state now exists but is a single 13px muted sentence (`:5918` grey
  `#64748b`, 4.76:1 ✓) with no icon or dashed container — it reads as helper text under
  the create controls rather than a state, and appears in the same style as the activity
  empty state, so two empty panels stack into a page that looks unfinished.
- Copy/create/revoke failures reuse the one top-of-page alert; a failed copy's alert is
  never cleared by a later successful copy, and revoke success has no visual trace at
  all (row silently vanishes — with the server's default-link behaviour audited in C8,
  the vanished any-position row may also reappear next visit, compounding distrust).
- Loading panel itself is fine (`.candidate-loading`, Tailwind `animate-spin`).

### 2.7 Shared shell header on small screens (*verify in browser*)

`.cand-header-inner` is a fixed-height (64px) nowrap flex (`:10456`); at ≤760px only the
user *name* hides (`:10486`). Remaining at 360px: 32px square logo (384×384 asset,
`public/swiftjob-mark-light.png`, rendered height 32px) + "SwiftJob" + the uppercase
"Candidate Access" pill + avatar + Sign-out button (49px tall per V-02). Estimated
lockup width exceeds the `calc(100% - 48px)` container, so the pill or button likely
wraps/clips. The nav links below are ~37px tall (8px padding + 14px text, `:10466`) —
under the 44px touch-target guideline, on every candidate page.

---

## 3. ReferralPage (`/referral/:code`, admin-issued briefings)

This page uses the public `SiteLayout` (`.site-shell`), so V-02 does **not** apply —
its button variants work. Its problems are different: unstyled bespoke elements,
content-dependent emptiness, and CTA placement.

### 3.1 Hero (`ReferralPage.tsx:450-495`, CSS `:2189-2259,7643-7669`)

Despite the `section-dark` class, a later global override forces
`.job-header { background: var(--bp-ui-paper) !important }` (`:7643-7647`), so the hero
is actually light paper (`#f7f7f4`) with ink text — consistent with the current public
system, and the inline intro colour `var(--bp-ui-muted)` (`#5f6761`, 5.44:1 ✓) and sage
eyebrow (`#49634b`, 6.17:1 ✓) are legible on it. The breadcrumb ("SwiftJob › Private
briefing", 11px, `:2189-2209`) is quiet and fine.

- **V-12 (P1) The "Private briefing — CODE" badge has no styles.** `.referral-private-badge`
  (`ReferralPage.tsx:488-491`) appears in no stylesheet in the app. It renders as a plain
  block line: a 15px shield icon followed by text at body size, baseline-aligned by
  luck. The one element meant to signal *this page is private and personal* looks like a
  stray sentence fragment under the intro. (A styled pill for exactly this concept
  exists — `.referral-referred-by`, `:6309-6324` — but is used by a different component,
  see V-13.)
- **Uninterpolated placeholders in the chrome.** `heroTitle`/`heroSubtitle` render raw
  (`:465,468`) while the intro interpolates `{name}/{position}/…` (`:479-486`); an admin
  title containing `{name}` shows literal braces in the H1. The CTA label has the same
  gap (`content.ctaLabel`, `:598`). And when `content.intro` is empty, the `<p>` still
  renders (`:470-487`) as an 18px-margin empty gap under the title.

### 3.2 Body sections (`ReferralPage.tsx:411-443,497-551`, CSS `:2261-2401`)

Up to seven admin sections render as `h2` (20px) + pre-wrap paragraph (13px/1.75,
`#3a4356` on `#f7f5f0`, 9.10:1 ✓), each separated by 48px of padding and a hairline
(`.job-section`, `:2274-2278`) over a beige body (`:2261-2264`).

- **Wall-of-text rhythm:** body copy is a single `<p>` with `white-space:pre-wrap`
  (`:430`) — admin-authored lists/bullets render as run-on lines at 13px, with no list
  styling possible. Seven near-identical divider-separated blocks make a long,
  monotonous scroll whose only variation is heading text. Sparse content is the inverse
  failure: sections with empty title+body vanish entirely (`:414`), so a thin briefing
  collapses to hero → support box → sidebar with a visibly empty middle (compounded by
  the empty intro `<p>` above).
- **Hierarchy inversion at the foot:** "Need help?" reuses `.job-section-eoe`
  (beige-on-beige panel, mint left border, **14px** heading, 12px body — `:2388-2401`),
  so the support contact block is styled as legal fine print while role sections get
  20px headings. The support email link inside (bold, `:527-529`) is the most important
  text in that block and sits in the least prominent container on the page. The
  security note below it is further demoted by inline `opacity:0.75` (`:538-540`).
- **Sidebar facts are boilerplate, not the role's facts** (`:564-582`): "100% remote",
  "Fully remote · clear weekly hours" (both fallbacks that say the same thing twice if
  admin doesn't override), and a hard-coded "Clear pay & onboarding" with a dollar icon
  that promises pay clarity the page may never deliver (the pay section is optional
  content). At 13px icons/text this reads as trust wallpaper rather than information.

### 3.3 Sidebar card and the referred-by line (`ReferralPage.tsx:554-603`, CSS `:2404-2462`)

Desktop: sticky card (`top:100px`, `:2404-2407`) with dept eyebrow, role title, meta
list, full-width CTA, "SwiftJob" back link — a solid pattern, and the CTA
(`.button-blue` → ink, `.sidebar-apply-btn` 100% width) is the strongest element on the
page.

- **V-13 (P1) "Referred by X" renders unstyled inline.** The JSX emits a bare fragment —
  `<ShieldCheck size={13}/><span>Referred by …</span>` (`:558-563`) — directly inside the
  card, whose children are otherwise block-level. The 13px icon and text sit inline with
  no pill background, gap control or alignment (the stylesheet *has*
  `.referral-referred-by`: flex, teal-tinted pill, `:6309-6324` — defined for this
  purpose and not used here). It also lacks the `margin-bottom` spacing the meta list
  below relies on, so it crowds the title above and the meta rule below
  (`.sidebar-meta` top spacing comes from its own layout, not this line).

### 3.4 The CTA on mobile is at the bottom of the page (P1)

At ≤900px `.job-layout` becomes one column (`:3308-3314`) and the sidebar — DOM order
last, after all seven sections plus support and security note — becomes `position:static`
at the foot of the scroll. There is no hero CTA and no sticky mobile bar. A recipient
opening this link on a phone must read (or scroll past) the entire briefing to reach
"Continue to your next step" / "Apply for this role". The codebase already solved this
exact problem elsewhere: `.sj-sticky-mobile-cta` (`:10391-10410`, fixed bottom bar,
hidden ≥861px, safe-area padding) is used by JobPage (`JobPage.tsx:1538-1547`) — its own
CSS comment (`:10341-10343`) warns consumers must leave bottom clearance, which JobPage
handles and a ReferralPage adoption must too. ReferralPage simply doesn't use it.

### 3.5 Loading / error shells (`ReferralPage.tsx:320-366`)

Both states centre content in `.not-found-shell` with inline `padding:140px 0` —
`.not-found-shell` itself has no CSS definition (the layout is carried entirely by the
inline styles), which is why mobile gets 140px of dead space top and bottom. The
spinner correctly uses `.spin` (`:2758-2760`, defined). The error state (red
`AlertCircle` hard-coded `#c43b3b`, 2.4rem inline H1, message, one mailto button) is
clear but terminal: **no retry, no home/careers exit** — a transient fetch failure can
only be resolved by re-opening the link or emailing support, despite the page having a
perfectly good refetch path. On a 360px-wide phone the inline 2.4rem heading fits, but
the 140px paddings make the error feel like an empty page rather than a message. Neither
shell announces itself to assistive tech beyond the heading (`role="alert"`/status
absent — noted here only as state visibility; full a11y audit is separate).

### 3.6 Motion (P3, shared)

Infinite spinners (`.spin`, Tailwind `animate-spin`) are not stilled by the
`prefers-reduced-motion` block (`:3380-3394` covers `.reveal`/`.button` transitions
only). On these pages loads are unbounded (no fetch timeout), so a reduced-motion user
can watch a rotating icon indefinitely. One-line CSS addition fixes all three pages.

---

## 4. Cross-page mobile summary

| Breakpoint behaviour | Profile | Referrals | ReferralPage |
|---|---|---|---|
| Grids | 2→1 col ≤760 ✓ | stats 4→2 ✓; create stacks ✓ | layout 2→1 col ≤900 ✓ |
| Primary action reachability | Save at form end, natural width ✗ | Create visible ✓; Copy stacked tall (V-10) ✗ | CTA below entire briefing ✗ (V-12 §3.4) |
| Input/text size | 12px inputs → iOS zoom ✗ (V-05) | select 16px ✓ | body 13px small but legible |
| Horizontal scroll | none ✓ | activity table 620px scroll, no hint ✗ | none ✓ |
| Header lockup | shared-shell overflow risk, *verify* §2.7 | same | n/a (SiteLayout) |
| Tap targets | Save 46px ✓ | nav ~37px ✗; copy/revoke 46px (accidentally, V-10) | CTA 46px ✓ |

## FIXABLE_NOW (visual, frontend/CSS-only — no backend or copy decisions)

Each item is scoped to existing classes/files and can ship without API changes.
Priority order; IDs cross-reference findings above.

1. **[P1 · S] Give candidate pages their button variants.** `index.css` (≈7957 block):
   extend the three selectors to `.cand-shell` — e.g.
   `.cand-shell .button.button-outline { background:transparent; color:#14532d;
   border-color:rgba(20,83,45,.35); }`, `.cand-shell .button.button-sm { min-height:38px;
   padding:0 14px; font-size:12px; }`, `.cand-shell .button.button-ghost { … }`.
   Fixes Applications/Retry/Copy/Revoke/Sign-out chrome on both pages (V-02, V-11).
2. **[P1 · S] Make `.candidate-header-bar` a flex row.**
   `index.css:5951`: add `display:flex; align-items:flex-start;
   justify-content:space-between; gap:16px;` — the existing ≤720px column rule then
   works as written. (V-01)
3. **[P1 · S] Fix link-row actions display.** `index.css:5924`: scope the grid rule to
   `.candidate-link-row > div:first-child` (or add the higher-specificity
   `.candidate-link-row .candidate-link-actions{display:flex}` after `:7324`). Copy and
   Revoke return to a side-by-side pair with the intended 8px gap. (V-10)
4. **[P1 · S] Define the two missing bespoke styles.**
   (a) Add `.referral-private-badge` pill (mirror `.referral-referred-by` at `:6309`:
   inline-flex, gap, tinted bg, 13px) — `ReferralPage.tsx:488`.
   (b) Wrap the referred-by fragment in `className="referral-referred-by"` —
   `ReferralPage.tsx:558-563` — the class already exists and is unused here. (V-12, V-13)
5. **[P1 · S] Stop Referrals rendering a false empty dashboard on load failure.**
   Mirror Profile: add `loadFailed` state; on catch render alert + Retry button
   (re-run `load(token)`) and suppress stats/panels until a load succeeds.
   `CandidateReferrals.tsx:40-47,88-94`. (V-09/§2.6)
6. **[P1 · S] Mobile sticky CTA for ReferralPage.** Add `.sj-sticky-mobile-cta` bar
   mirroring `JobPage.tsx:1538-1547`, its button wired to the existing `handleContinue`
   (same label logic `:594-598`), plus bottom clearance on `.job-body` ≤900px per the
   utility's own contract comment (`index.css:10341-10343`). (V-12/§3.4)
7. **[P2 · S] Profile inputs to readable size + unified controls.**
   `.candidate-profile-form input/textarea/select`: `font-size:16px` (kills iOS zoom;
   or 16px under ≤760px and 14px above), include `select` in the `:5920` rule so
   Country/Timezone match text inputs (same padding/radius), and add the
   `.app-field:focus` teal border+ring treatment. (V-05, V-06, V-07)
8. **[P2 · S] Completeness bar reuse + contrast.** In the summary panel render the
   existing `.overview-progress-track`/`.overview-progress-bar` (width from the same
   count) and list missing field labels under the sentence; darken
   `.candidate-profile-muted` from `#7a8796` (3.66:1) to `#5f6e82` (5.20:1).
   Counting saved-vs-typed values is a logic change — visual half ships alone. (§1.2)
9. **[P2 · S] Saved-CV block containment.** `index.css:7333`: add `min-width:0` +
   ellipsis to the filename span, `flex-wrap:wrap`, and a ≤760px column layout; add a
   `FileText` icon before "Saved CV" in `CandidateProfile.tsx:35`. (V-08)
10. **[P2 · S] Move save feedback to the button.** Render the success/error alerts
    inside/above `.candidate-form-actions` (or scroll the existing alert into view on
    save completion) so "Profile saved." is visible where the user is looking.
    `CandidateProfile.tsx:29,35`. (§1.4)
11. **[P2 · S] Referral money/state legibility.**
    (a) Distinct stat icons: `Clock`/`Hourglass` for Pending, `CircleCheck`/`Banknote`
    for Paid (`CandidateReferrals.tsx:89`).
    (b) Status pill map in the activity table: applied→`.status-pending` (amber,
    `:4091`), hired→`.status-live`, rejected→`.status-hidden`/red tint — replacing the
    always-green `status-live` (`:93`).
    (c) Prettify slug→title client-side (`replace(/-/g,' ')` + capitalise) until/unless
    the server enriches referrals like it does links; relabel the row cell to
    `Reward if hired: $40` and map `payoutStatus` pending→"awaiting hire".
    (d) Render the already-fetched `createdAt` as a muted date under the email. (§2.1, §2.4, §2.5)
12. **[P2 · S] URL presentation.** Replace the truncating `<code>` with a read-only
    mono `<input>` (selectable, full value) or, minimally, `word-break:break-all`
    instead of `nowrap`/ellipsis on ≤760px so the `SJREF-` code is never hidden;
    swap Copy/Copied icon to `Copy`→`Check` and give the Copied state a tinted
    background so the change is visible without reading the label. `CandidateReferrals.tsx:91`. (§2.3)
13. **[P3 · S] Token + header polish.** Define `--forest:#14532d` in `:root`
    (`index.css:546` area) so reward lines get their intended colour (V-03); hide
    `.cand-brand-label` ≤520px and give `.cand-nav-link` `min-height:44px` with inline-flex
    centring (§2.7); add `.candidate-stat-card` shadow to match `.candidate-panel`
    (V-04); still the spinners under `prefers-reduced-motion` (§3.6).
14. **[P3 · S] ReferralPage chrome.** Interpolate `heroTitle`/`heroSubtitle`/`ctaLabel`
    through the existing `interpolate()` (`ReferralPage.tsx:55-69,465,468,598`); render
    the intro `<p>` only when the interpolated string is non-empty; add Retry + Browse
    roles exits to the error shell (`:340-366`) and reduce its inline padding on mobile.

*End of C9-08. No source files were modified in this cycle.*
