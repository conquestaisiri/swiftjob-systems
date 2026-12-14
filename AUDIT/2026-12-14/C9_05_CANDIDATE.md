# C9.05 — Candidate portal visual audit (CandidateLayout / Overview / Applications / Profile / Referrals)

**Verdict: PASS_WITH_ISSUES** — desktop renders coherently with no horizontal overflow on any page
and most text passing WCAG AA, but two mobile rows provably push content off-screen, the page-header
action button stacks under the subtitle instead of sitting top-right, the mobile status-badge hide
rule is dead (279px-tall cards), the "timeline" is a 2-column data grid, and contrast fails on the
detail field labels that carry the application data.

**Method (live visual run, not code-only).** Local Vite (`artifacts/swiftjob-systems`, ports
5173/5217 across restarts) against a throwaway mock candidate API on the Vite proxy port 8787
(3 applications: `New` tech-check-not-started, `Shortlisted` assessment-unlocked, `Rejected`;
complete profile; 2 referral links + 2 activity rows; synthetic JWT for
`ada.lovelace@example.com`), then re-run in zero-mode (0 applications, blank profile, 0 referrals).
Geometry from `getBoundingClientRect` + computed styles at **1440×900** and **390×844**; contrast
ratios computed from the measured/computed colour pairs (WCAG relative luminance). Companion logic
audit: `C8_05_CANDIDATE.md`; overlapping visual items already queued in `FIXABLE_NOW.md`
(C9_08 V1/V2/V8/V9/V11–V13, C9-10-07) are cross-referenced, not duplicated. Mock data below uses a
64-character resume filename (`Ada_Lovelace_CV_2026_Senior_Customer_Support_Specialist_Remote.pdf`)
deliberately, to exercise unbroken-token layout. `vw`/`sw` differences of 10px between pages at the
same viewport (1430 vs 1440 clientWidth) are classic-vs-overlay scrollbar variance in the test
browser and are not findings.

## 1. Shell consistency — two design generations in one portal

- **New shell (`.cand-*`, `index.css:10452-10486`) vs legacy (`.candidate-*`,
  `index.css:5819-8222`).** Header, Overview hero/stats/panels/next-step card use the Dec-2026
  green system (`#14532d` on `#f4faf3`, green-tint borders, soft shadows, 14–18px radii).
  Applications list/detail, Profile and Referrals still use the older navy/blue system
  (`--navy #0b1f33`, `--blue #087568`, `--line #e0e7ef`, paper tints `#f7f5f0/#f7f8fa`, mostly flat).
  Measured seams on one journey: Overview stat cards `280×106` shadowed green-border; Referrals
  stat cards `281×119` flat grey-border with icon on top (§3); detail text blocks are paper-filled
  (`#f7f5f0`) boxes on white; the resume row is paper-filled while the next-step panel above it is
  a teal gradient. Nothing clashes garishly, but a candidate moving Overview → Applications →
  Profile crosses three card recipes.
- **Title treatment exists only on Overview.** Overview opens with a dark-green gradient hero
  (title 38px desktop/26px mobile, sub 16px `#d9ecdd`, 18px radius, deep shadow). The other three
  pages open with a flat 24px navy `<h1>` + 13px `#5f6e82` subtitle directly on the tint
  (measured `y=155` after the header on all three). Overview is the only page whose first heading
  is not an `<h1>`-styled guard… fine semantically (`cand-welcome-title` is the h1), but visually
  the portal's home looks like a dashboard while every drill-down looks like a form page tree.
- **Sticky header is tall and grows on mobile.** Desktop header = **127px** (64px identity bar +
  62px pill nav) ≈ 14% of a 900px viewport, permanently. At 390px the nav wraps to two rows
  (Overview/Applications/Profile, then Referrals alone) → header **173px ≈ 21% of the 844px
  viewport**, before the 28px main top padding. Nav links measure **38px tall** at both widths —
  under the 44px touch-target guidance (queued as C9_08 V13).
- **Header/content gutter staggers ≤620px.** `.cand-header-inner` is always
  `calc(100% - 48px)` (left edge x=24 at 390), but `.container` switches to `calc(100% - 34px)`
  at ≤620px (`index.css:3478-3480`; left edge x=17). Measured: brand/nav at x=24, every content
  card at x=17 on all four pages at 390px — a visible 7px step between the sticky header column
  and the scrolling content column. Desktop is aligned (both x≈135–140 at 1440).
- **Page-header action button drops under the subtitle (all widths).** `.candidate-header-bar`
  has **no `display:flex`** in its base rule (`index.css:5951-5953`); the ≤720px
  `flex-direction:column` rule (`:6295-6299`) is therefore inert. Measured on Referrals/Profile:
  computed `display:block`, title block `y=155,h=62`, then the "Applications" outline button at
  **x=140, y=217, 132×46** — left-aligned under the subtitle — instead of top-right beside the
  title. Bar height inflates to 108px. (Queued as C9_08 V2; measured/confirmed here.)
- **Sign-out affordance is the weakest control in the header.** `button-ghost button-sm` styles are
  scoped to `.site-shell` (`index.css:7957-7978`; candidate pages render outside that scoping for
  the new shell — queued as C9_08 V1). Measured: transparent, borderless, text+icon only, 109×46
  desktop / 87×46 mobile, sitting beside solid pill nav links — it reads as plain text, not a
  button, and its colour (`#10251d` on white header) passes contrast (≈15:1) while failing
  affordance.
- ✅ Passes: content column consistent at desktop (x=140, w=1160 on every page); active nav pill
  (white on `#14532d` = 9.11:1) unambiguous; skip-link present; brand lockup does not wrap on
  desktop.

## 2. Identity chip — present, but name quality and zero-state regress

Measured chip (`.cand-user-chip`: 34px green avatar + first name, no background/border — it reads
as a loose avatar+word rather than a chip):

| Page | Desktop chip | Mobile ≤760px |
|---|---|---|
| Overview | `AL` + **Ada** | avatar only (name `display:none`, `index.css:10486`) |
| Applications | `AL` + **Ada** | avatar only |
| Profile | `AL` + **Ada** | avatar only |
| Referrals | `AL` + **ada** (lowercase email localpart) | avatar only |
| Zero-mode Overview / Applications | **chip absent entirely** | absent |

- **Referrals name is the raw email localpart** (`CandidateReferrals.tsx:85` passes only
  `email={candidateEmailFromToken(token)}`, no `candidateName`): layout sanitises separators but
  keeps case, so the chip on the same account reads "Ada" on three pages and "ada" on Referrals
  (avatar initials `AL` are derived from the email and coincidentally correct).
- **Zero-application accounts lose identity on 2 of 4 pages.** Overview derives chip name/email
  from `applications[0]` (`CandidateOverview.tsx:116-119`) and Applications from
  `applications[0].fullName/email` (`CandidateApplications.tsx:306-310`); with zero applications
  and a blank profile the layout renders no chip at all (measured) and Overview greets
  **"Welcome, there"** while Applications greets **"Welcome."** — the two pages disagree, and both
  contradict the layout's stated invariant ("recognized on every page",
  `CandidateLayout.tsx:24-28`). Profile/Referrals already pass the token email
  (`candidateEmailFromToken`) on every render; Overview/Applications do not use that helper.
- **Mobile trades the name for a wrapping brand pill.** At ≤760px the user name is hidden, but the
  "CANDIDATE ACCESS" pill is kept (`index.css:10486` hides only `.cand-user-name`): the pill wraps
  to two lines at 390px (measured `91×42` vs desktop `140×26`), so the header row is
  brand(187px) + avatar(34) + Sign out(87) with the pill consuming the width the name freed.
  Hiding `.cand-brand-label` ≤520–760px (C9_08 V13) is the fix the current breakpoint hints at.
- Avatar initials logic (`CandidateLayout.tsx:14-22`) handles `. _ -` separators; `title` carries
  the full email on desktop but is unreachable on touch.

## 3. Cards and stats — two stat systems, one duplicated concept

- **Overview stats (`.cand-stat-card`)**: no icon, 30px number, 13px label `#66706a` (5.13:1),
  green-tint border + shadow, `280×106` at 1440, 2×2 at 390 (`166×106`). **Referrals stats
  (`.candidate-stat-card`)**: 19px icon above a 23px navy number, 12px label `#64748b` (4.76:1),
  flat `--line` border, no shadow, `281×119` at 1440, `167×119` at 390. Same 4-up rhythm, different
  anatomy and height (106 vs 119px) — the screens alternate recipes. Pending and Paid cards both
  use `WalletCards` (`CandidateReferrals.tsx:89`; queued C9_08 V11).
- **"Your next step" is built twice.** Overview: `.cand-nextstep-card` — white card, 6px green left
  border, **bare unwrapped icon** (`ClipboardCheck` with no tile, `CandidateOverview.tsx:194`),
  button pushed right (`margin-left:auto`); measured `1160×87` desktop, wraps to `346×229` mobile
  with full-width button (correct behaviour). Detail: `.next-step-panel` — teal gradient, 44px
  filled icon tile, eyebrow label, CTA left-aligned in body. Same user concept ("what do I do
  next"), two visual languages, and the Overview version's naked icon looks unattached beside the
  detail panel's tiled one.
- **Application list cards (`.candidate-app-card`)**: desktop uniformly `1160×85` (position,
  meta line with dot separators, badge, chevron) — clean. **Mobile badges are not hidden** (the
  ≤760px rule targets `.status-badge`, `index.css:8211-8213`, but `StatusBadge` renders Tailwind
  classes only, `CandidateApplications.tsx:99-107`): measured at 390px the three cards are
  **155px / 279px / 131px tall** — the "Shortlisted - assessment unlocked" badge (205px wide) plus
  wrapping meta line more than doubles the second card. List rhythm breaks exactly on the card
  carrying the most important state.
- **Panels/radii mostly harmonise** (12–14px), but shadows don't: overview panels shadowed,
  applications list cards flat with hover-only shadow, detail card flat, profile/referrals panels
  flat (until the `10498` owner-polish shadow list). Hover `translateY(-1px)` on app cards vs
  `translateY(-2px)` on `.button:hover` — two lift distances in one portal.
- **Password card appears only on Applications** (`CandidatePasswordForm.tsx:40-58`, `.card-block`):
  collapsed full-width white card (measured `1160×69`, summary-only) wedged between the page
  subtitle and the application list/empty state, on the portal's busiest page. It is the only
  account-security surface and it lives on the one page that isn't about the account; its
  card-block recipe (paper border `#e0e5df`, 14px radius) matches neither stat/panel system, and
  expanded it inserts a paragraph + input row above the primary content (§6).

## 4. Timeline — a data grid wearing a timeline's labels

`ApplicationTimeline` (`CandidateApplications.tsx:867-905`) reuses `.info-grid`
(`grid-template-columns:repeat(2,1fr)`, `index.css:5029-5033`) — the same component as the
"Contact & background" field grid directly below it.

- **Desktop (1440): steps pair up row-wise** — Received|In review, Shortlisted|Next step,
  Decision alone in a half-width cell (measured cells `544px` wide at x=160/726, grid `1111×207`).
  There is **no rail, node, connector or arrow**; state is carried solely by the small pill
  (`Completed` green tint / `Current step` blue / `Upcoming` grey, 12px icon + 21px pill) sitting
  inline after the note. Reading order zig-zags (right → down-left → right → down-left), and the
  solitary Decision cell leaves a 544px void beside it. Visually it is indistinguishable from the
  10-field contact grid beneath except for the pills — a candidate scanning for "where am I" gets
  a spreadsheet.
- **Mobile (390): single column works better** — steps stack full-width (309px) in order,
  heights uneven (69/95/69px as notes wrap to two lines), pill on the note's second line. Still
  no rail/dots, but sequence is at least vertical.
- Labels inside cells are the `.info-item` 10px uppercase `#8f9eb3` = **2.72:1** (§7) — the step
  names ("Received", "In review"…) are the least legible text on the detail page, and they are
  the timeline's primary data.
- ✅ Passes: pill text+icon carry state without colour alone; `aria-current="step"` on the current
  item; notes are specific ("Applied Nov 18, 2026", "Waiting for the team to pick this up").

## 5. Next-step panel (application detail) — correct hierarchy, squeezed on mobile

- **Desktop**: panel `1111×187` inside the detail card (`1160×24`-padding card; the panel's own
  `margin:18px 26px 0` (`index.css:6113`) is overridden to `18px 0 0` by
  `.candidate-app-detail .next-step-panel` (`:8105-8107`)), icon tile `44×44` teal
  (`--blue #087568`, white glyph 5.59:1), eyebrow 10px `#5c6b80` (4.94:1), heading 15px navy,
  copy 13px `#425060` (≈7.7:1 on the tint), CTA `button-blue` 46px. Decision/complete variants
  (`--gray`/`--green`, `:8187-8204`) only retint border+icon — legible, subtle.
- **Mobile (390, measured)**: panel `309×335` at x=36 inside the detail card (x=17,w=346,
  padding 18). The row layout never stacks (no ≤760px rule for `.next-step-panel`; the
  `.candidate-checks-panel` sibling does stack, `:8220`), so icon(44)+gap(16)+panel padding(22×2)
  leave the body **203px wide** — 66% of the panel — and the CTA (203px, correctly full-body-width)
  sits beside a narrow text column 335px tall. Stacking icon-above-body ≤760px reclaims the full
  309px for copy+CTA.
- The "Also ready" meeting link is demoted into a bordered `<p class="next-step-instructions">`
  under a tech-check/assessment CTA (`CandidateApplications.tsx:531-536,602-607`) — visually a
  footnote link competing with the primary button; correct priority, weak affordance.

## 6. Empty, loading and zero states (zero-mode measured, desktop + mobile)

| Surface | Measured zero rendering | Visual problem |
|---|---|---|
| Overview | Dark hero "Welcome, there / You have 0 applications." + four full `280×106` zero stat cards + Recent panel (`1160×104`) with one 13px empty sentence + completeness panel "0 of 12" with empty 6px track + **second** "Browse open roles" CTA below | Hierarchy spent on zeros; two identical browse CTAs; identity chip absent (§2); "View all" link still offered into an empty list. Mobile: hero 26px title, stats 2×2 — same story compressed. |
| Applications | `.candidate-empty` `1160×368` (desktop) / `356×368` mobile: 48px icon `#c1cedc`, h3, line, button, inside 90px vertical padding. Password card (69px) sits **above** it | Best empty component in the portal, but the subtitle directly above still reads "Welcome. You have 0 applications. **Tap an application to see its full details…**" (measured) — instruction for objects that don't exist; empty box consumes 44% of mobile viewport height with ~60% blank padding. |
| Referrals | Zero stat cards (`$0` ×2) + panel-empty sentences for links ("No referral links yet…") and activity ("No one has applied…"), 13px `#64748b` on white | Adequate text states, no icon/illustration and no in-panel CTA for activity; the create-link form above the links empty state is the only action, visually detached from the sentence that references it ("above"). |
| Loading (all pages) | `.candidate-loading` shares `.candidate-empty`'s recipe: 90px padding, centred spinner+line in a full white box (≈368px tall) | Loading and empty are the same-sized box; returning users watch a giant blank card replace the list on every navigation. Overview/Referrals correctly hide stats behind it; Applications keeps the (wrong) subtitle visible during load. |

Recent-applications rows on Overview also render the **raw** status word ("SJ-2026-1042 · New",
measured) where Applications badges say "Received" — same state, two labels, no colour (C8 §2).

## 7. Overflow — two proven mobile failures, one intentional inner scroll

Desktop 1440×900: **no page has horizontal overflow** (scrollWidth == clientWidth on all four
pages + detail; long position titles, meta lines and the referral-code ellipsis all contain).

- ❌ **Profile "Saved CV" row breaks the page at 390px** (measured: scrollWidth **608** vs
  clientWidth 380; no overflow on Overview/Applications/Referrals). `.candidate-profile-resume`
  is a no-wrap flex row (`index.css:7333-7342`); the filename `<span>` is `flex:1` with **no
  `min-width:0`, ellipsis or wrap** (`:7344`), so a 64-char filename measures **417px wide**
  (x=111→528) and pushes the "Open application files" link to x=540→608 — entirely off-screen,
  reachable only by sideways page scroll. Any real-world CV filename with underscores (an
  unbroken token) triggers it. (Queued C9_08 V9; reproduced here with pixel evidence.)
- ❌ **Application detail resume row breaks the page at 390px** (measured: scrollWidth **677**).
  `.resume-info` is the same no-wrap flex (`index.css:5079-5087`); the text block has no
  `min-width:0` and the `<h4>` filename has no `overflow-wrap`, so the filename measures **449px**
  and the "Open Resume" button sits at **x=569→677, fully off-screen**. The download — the row's
  only action — is unreachable without horizontal scrolling. Same CSS rule serves the admin
  application modal (C9_10-07); one fix covers both.
- ⚠️ **Referral activity table scrolls inside its card, silently.** At 390px the table is
  `301px` wide with `overflow-x:auto` and head/rows pinned `min-width:620px` (measured rows
  620px, columns to x=660) (`index.css:10065-10066`). Page overflow: none — correct containment,
  but there is no scroll hint (shadow/fade/affordance), so "Reward" reads as cut off; the row's
  status pill (`.status-badge.status-live`, always green incl. `applied`) is half-visible at the
  card edge. Long referred-email localparts fit their 1.2fr cell at 620px (measured, no spill).
- ⚠️ **Referral link `<code>` truncates with ellipsis** (271px at 390, `:5927`): the
  `SJREF-`-style code sits at the URL's end, i.e. precisely the hidden part; the visible text is
  the truncated prefix. Desktop shows more, same behaviour.
- Detail contact grid at 390: single column 309px, long email fits (no overflow measured) —
  inline-flex `info-item` anchors would spill only with pathological unbroken values; the two
  resume rows above are the realistic triggers, and both are filename-shaped (unbroken by design).

## 8. Contrast (computed WCAG ratios from measured colours)

**Passes (≥4.5:1 for text):** welcome title white/`#14532d` 9.11:1 · welcome sub `#d9ecdd` on
gradient 7.37–10.21:1 · active nav 9.11:1 · inactive nav `#33513f`/white 8.79:1 · brand label
8.06:1 · avatar initials 9.11:1 · stat labels 5.13:1 (overview) / 4.76:1 (referrals) · page
subtitles `#5f6e82` 4.91–5.20:1 · panel-empty 4.76:1 · next-step eyebrow `#5c6b80` 4.94:1 (10px
bold — marginal but passing) · checks-progress `#16805f` 4.90:1 · primary buttons white/`#087568`
5.59:1 · status/timeline pills (Tailwind 800-on-100 tints) ≈7:1+ · detail body `#425060` ≈7.7:1.

**Fails:**

| Text | Colour / size | Ratio | Where |
|---|---|---|---|
| Field/step labels | `#8f9eb3`, 10px uppercase (`index.css:5038-5046`) | **2.72:1** | Every label in timeline + Contact & background — the detail page's primary data labels |
| Profile muted text | `#7a8796`, 13px (`:7346`) | **3.66:1** | Completeness hint + "No saved CV…" copy on Profile (queued C9_08 V8) |
| No-resume body | `#8f9eb3`, 13px (`:5100`) | **2.72:1** | Detail empty-resume paragraph (heading `#5f6e82` passes) |
| Referral URL code | `#64748b`, 11px on `#f7f8fa` (`:5927`) | **4.48:1** | Just under AA for normal text; the most-copied string on the page |
| Empty-state icon | `#c1cedc` (`:5994-5996`) | 1.60:1 | Decorative 48px glyph — acceptable only because the adjacent h3 carries the meaning; any meaning-bearing use would fail non-text 3:1 |

Fix colours are one-token edits already queued: labels → `#5f6e82` (5.20:1); profile-muted →
`#5f6e82`; link code → `#526174` or `#475569`.

## 9. FIXABLE_NOW (visual-only, frontend/CSS)

New items only; items already queued under C9_08/C9_10 are referenced, not repeated
(C9_08: V1 button variants, V2 header-bar flex, V8 profile progress+muted colour, V9 saved-CV
row, V11 referral icons/pills, V12 referral URL, V13 `--forest`/brand-label/nav-targets/stat
shadow; C9_10-07: `.resume-info` wrap — same rule).

1. **Resume rows must wrap/contain (detail page — new pixel evidence, §7).** `.resume-info`
   (`index.css:5079-5096`): add `flex-wrap:wrap`, `min-width:0` on the text block,
   `overflow-wrap:anywhere` on `.resume-info h4`; stack ≤560px. Covers candidate detail + admin
   modal (C9_10-07) in one rule. Re-test: 64-char filename at 390px — button on-screen, page
   scrollWidth == clientWidth. (Profile saved-CV row: C9_08 V9.)
2. **Fix the dead mobile badge-hide or shorten the label (§3).** Either add `status-badge` to
   `StatusBadge` (`CandidateApplications.tsx:99-107`) so the ≤760px hide
   (`index.css:8211-8213`) works as designed, or (preferred visually) render the short label
   "Shortlisted" on the list card and keep "…assessment unlocked" in detail. Re-test: card
   heights at 390px within ~20px of each other. (Selector bug noted C8 §8; pixel cost measured here.)
3. **Make the timeline a timeline (CSS-only, §4).** Scope a single-column treatment for the
   timeline `<ol>` (e.g. `.candidate-detail-section ol.info-grid{grid-template-columns:1fr}` —
   or a `cand-timeline` class) so it stops sharing the 2-col field grid; optional left rail via
   `border-left` on items. Pills/notes unchanged. Desktop specifically: no more 544px paired
   cells or orphan Decision cell.
4. **Stack the next-step panel on mobile (§5).** `@media (max-width:760px)`:
   `.next-step-panel{flex-direction:column}` (icon above body, body `width:100%`), mirroring
   `.candidate-checks-panel:8220`. Re-test: body ≥280px at 390px, panel height drops from 335px.
5. **Contrast tokens (§8).** `.info-item label` `#8f9eb3`→`#5f6e82`; `.no-resume` text
   `#8f9eb3`→`#5f6e82`; `.candidate-link-row code` `#64748b`→`#526174`. (Profile-muted already
   C9_08 V8.) All one-line colour swaps; labels gain 2.7→5.2:1.
6. **Identity parity without new data (§2).** Overview + Applications: pass
   `email={candidateEmailFromToken(token)}` exactly as Profile/Referrals already do
   (`CandidateProfile.tsx:35`, `CandidateReferrals.tsx:85`), so the chip renders (email-derived)
   at zero applications; optionally capitalise the email-derived first name in
   `CandidateLayout.tsx:43-46` so Referrals reads "Ada" not "ada". No API change.
7. **Zero-state trim (§6).** Applications: suppress the "Tap an application…" subtitle clause
   while `loading || error || applications.length===0` (subtitle at
   `CandidateApplications.tsx:315-323`, outside the loaded branch — C8 §6). Overview: hide the
   "View all" link and the bottom duplicate "Browse open roles" CTA when
   `applications.length===0` (`CandidateOverview.tsx:213-215,266-271`). Copy/logic only.
8. **Header gutter alignment ≤620px (§1).** Add `.cand-header-inner,.cand-nav{width:min(1160px,calc(100% - 34px))}`
   inside the existing ≤620px block (`index.css:3477-3480`) so sticky header and content share
   the 17px mobile gutter. One rule.
9. **Overview next-step icon tile (§3).** Wrap the `ClipboardCheck` in the existing
   `.next-step-icon` tile (or a `.cand-nextstep-icon` equivalent) in
   `CandidateOverview.tsx:193-194` so the two next-step surfaces share one icon treatment.
10. **Referral table scroll hint (§7).** Add an edge fade/shadow on
    `.candidate-referral-table` ≤760px (e.g. `box-shadow: inset -24px 0 24px -24px …` on the
    scroll container) signalling clipped Reward column; structural stacked-card table remains a
    decision item.

## 10. Not fixable now / decision-owned / unverified

- **Stat-system and card-recipe unification (§1/§3)** — merging `.cand-*` and `.candidate-*`
  generations (one stat card, one panel, one next-step surface) is a design-system decision
  spanning admin too; the one-liner shadow (C9_08 V13) narrows but does not close it.
- **Sticky header height (§1)** — 127/173px is a product choice (identity+nav always visible);
  shrinking it (single row, hide nav into the identity bar ≤760px) changes navigation pattern and
  needs an owner call. 44px nav targets are fixable now (C9_08 V13) regardless.
- **Referral activity table → cards on mobile (§7)** — structural responsive-table redesign;
  scroll-hint (fix 10) is the interim.
- **"Welcome, there" / profile-name-at-zero copy (§2)** — chip rendering is fix 6, but whether a
  zero-application, blank-profile account should greet by email localpart at all is copy/owner
  territory (AGENTS.md: never fabricate profile data from unverified sources — the verified token
  email is safe to display, a guessed display name is not).
- **Unverified in this run:** dark-mode rendering (portal is light-only by design; `cand-*`
  colours are hard-coded hex with no dark variants to audit), `prefers-reduced-motion` behaviour
  of card/button hover lifts (no candidate-scoped rule found — spinner handled under C9_08 V13),
  forced-colors mode, and real-device scrollbar widths (10px variance noted in Method). Long
  *email/URL* values in detail contact cells were not overflow-tested beyond the synthetic data
  (short `example.com` values); the unbroken-token risk class is proven by the filename rows.
