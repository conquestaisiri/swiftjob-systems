# Cycle 3 C3-09 — Accessibility re-verification after G9/G6/G7 (READ-ONLY)

Date: 2026-12-12
Baseline: `AUDIT/2026-12-12/CYCLE2_09_A11Y.md` (C2-09 F1–F9 + its FIXABLE_NOW 1–4)
Method: static code/CSS inspection only (`read`/`grep`, plus regex tag
counts on the footer via PowerShell). No browser, screen-reader, rendered
measurement, typecheck, or build was performed — anything needing one is
marked UNVERIFIED / residual below. No code was edited; this file is the
sole output.

Paths below are relative to `artifacts/swiftjob-systems/src/` unless stated.
Line numbers are current.

## Verdict summary

| Item (per brief) | Verdict |
|---|---|
| Skip links, all shells (Landing / Campaign ×3 / Admin / SiteLayout class) | **FIXED** — SiteLayout now uses `.sj-skip-link`; inline-state link gone |
| Nested `<main>` gone | **FIXED** |
| Focus token lines | **FIXED** |
| Landing mobile-menu Escape | **FIXED** |
| Footer `<h2>` validity (tag-balance sanity) | **FIXED — balanced** (counts below) |
| Coarse-pointer target rules present + selectors exist | **FIXED** for the prescribed selectors; minor Landing-nav coverage gap (FIXABLE_NOW 1) |
| AdminLayout Escape | **FIXED** (gated to narrow + open, see note) |

All four of C2-09's FIXABLE_NOW items have now been implemented in code
(Admin Escape, Landing decorative icons, SiteLayout skip-link migration,
coarse-pointer hardening). Remaining items are a small parity gap, optional
polish, and rendered-only checks.

## Per-item evidence

### 1. Skip links — all shells — FIXED

Shared class unchanged: `index.css:10440` (visually-hidden base) and
`:10441` (`:focus` reveal, fixed, z-index 100).

| Shell | Skip anchor (first child of shell) | Target `<main … tabIndex={-1}>` |
|---|---|---|
| Landing | `LandingPage.tsx:166`, first child of `.landing-v2` (`:165`), before `<header>` (`:167`) | `:229` `id="main-content"` |
| Campaign (loading) | `CampaignLanding.tsx:140`, first child of `.campaign-shell` (`:139`) | `:147` `id="main-content"` |
| Campaign (missing) | `CampaignLanding.tsx:166`, first child (`:165`) | `:173` `id="main-content"` |
| Campaign (main) | `CampaignLanding.tsx:199`, first child (`:198`) | `:207` `id="main-content"` |
| Admin | `AdminLayout.tsx:187` `href="#admin-content"`, first child of `.admin-shell` (`:186`) | `:260-263` `id="admin-content" tabIndex={-1}` |
| SiteLayout | `SiteLayout.tsx:126-128` `className="sj-skip-link" href="#main-content"`, first child of `.site-shell` (`:125`), before `<header>` (`:129`) | `:220` `id="main-content" tabIndex={-1}` |

- SiteLayout migration done: grep `skipLinkFocused` across `src/` returns
  no matches; the old inline-state link is gone. This closes C2-09
  FIXABLE_NOW 3 (which Cycle 1 had advised deferring).
- Campaign's three branches are mutually exclusive returns, so exactly one
  `id="main-content"` renders per view; Admin's distinct `#admin-content`
  cannot collide with the public id. No shell renders two mains (see §2).
- Rendered activation (reveal visibility, focus landing on `<main>`,
  cosmetic `:focus-visible` around main) is UNVERIFIED — needs a browser.

### 2. Nested `<main>` — FIXED

- Per-file grep `<main|</main>`: **no matches** in
  `CandidateApplications.tsx`, `CandidateReferrals.tsx`,
  `CandidateProfile.tsx`, `ApplicationSuccess.tsx` (unchanged from C2).
  Replacements still in place: `CandidateApplications.tsx:340`
  `<div className="candidate-main">`, `CandidateReferrals.tsx:90` same,
  `CandidateProfile.tsx:34` same (single-line return inside `SiteLayout`),
  `ApplicationSuccess.tsx:149` `<div className="success-col-main">`.
- Repo-wide `<main` in `src/` hits only: SiteLayout (`:220`), LandingPage
  (`:229`), CampaignLanding (`:147,173,207` — mutually exclusive branches),
  AdminLayout (`:260`), and one extra:
  `components/ui/sidebar.tsx:309` `SidebarInset` renders `<main>`.
  That component is exported (`sidebar.tsx:711`) but grep for
  `SidebarInset|ui/sidebar` finds **no importers** in `src/` — dead shadcn
  scaffold, so it cannot nest today. Residual only: if it is ever adopted
  inside SiteLayout/AdminLayout it would reintroduce a nested main.

### 3. Focus token lines — FIXED

All three prescribed lines still read `outline: 3px solid hsl(171 58% 32%)`
(line numbers shifted since C2 due to later appends):

- `index.css:427-430` global `:focus-visible` (line `:428`)
- `index.css:10298-10301` `.locale-switcher-select:focus-visible` (`:10299`)
- `index.css:10346-10351` `input/select/textarea:focus-visible` (`:10349`)

Unchanged alternatives, as before: `.button:focus-visible` at `:728-731`
still uses `var(--blue)`, plus the footer override `:10443`
(`.site-footer .button:focus-visible{outline-color:hsl(var(--accent))}`).
`--accent`/`--ring` definitions remain `171 58% 50%` at
`:127,136,271,281,311,324,350,360` — non-focus roles preserved.

### 4. Landing mobile menu + Escape — FIXED

- Escape effect `LandingPage.tsx:105-117`: registered only while
  `mobileOpen`; on `Escape` (`:110`) closes and refocuses the toggle
  (`:112`, ref declared `:83`, attached `:189`).
- Toggle (`:188-198`): `ref`, `type="button"`, `aria-expanded`,
  `aria-controls="landing-mobile-nav"`, open/close `aria-label`, icons
  `aria-hidden="true"` (`:197`). Panel (`:201`):
  `<nav id="landing-mobile-nav" className="landing-v2-mobile"
  aria-label="Mobile navigation">`.
- C2 residual also cleared: grep `<ArrowUpRight` in `LandingPage.tsx`
  returns 11 instances (`:182,185,223,322,418,456,504,530,596,684,717`),
  **every one** with `aria-hidden="true"` — the four flagged in C2
  (`:174,177,215,677` then) are covered by the current set.
- Keyboard behaviour itself (close + focus return) is code-verified only;
  rendered/SR confirmation is residual.

### 5. Footer `<h2>` validity — FIXED, markup balanced

Full read of `components/site/SiteFooter.tsx` (77 lines) plus regex
occurrence counts over the raw file (PowerShell `[regex]::Matches`):

| Tag | Opens | Closes |
|---|---|---|
| `footer` | 1 | 1 |
| `div` | 5 | 5 |
| `nav` | 2 | 2 |
| `h2` | 3 | 3 |
| `span` | 4 | 4 |
| `Link` | 8 | 8 |
| `p` | 2 | 2 |
| `a` | 6 | 6 |
| `img` | 1 (self-closing, `:20`) | — |

Note on method: a naive count of the literal `<a ` gives 5 opens vs 6
closes — a false alarm explained by the multiline phone anchor opening as
bare `<a` at `:28`. Counting `<a[\s>]` gives the balanced 6/6 above.

Structure: `<h2 className="site-footer-label">` at `:40` (Explore, inside
`<nav … aria-label="Explore">` `:39-48`), `:51` (For candidates,
`<nav …>` `:50-57`), `:60` (For employers, cta `<div>` `:59-65`) — `h2`
inside `nav`/`div` is valid flow content, correctly nested, no orphan
closers. CSS neutralisation `:10444` (`.site-footer-label{margin-top:0}`,
later than the base rule `:7842-7849` which sets only `margin-bottom:7px`)
still present. Unchanged minors: the two `nav` `aria-label`s duplicate
their heading text (redundant, harmless), and the "LinkedIn" placeholder
`<span>` remains at `:73` (product decision, carried from C1/C2).

### 6. Coarse-pointer target rules — FIXED (prescribed selectors)

C2 FIXABLE_NOW 4 implemented as the G9 block (`index.css:10448-10449`):

```css
@media (pointer:coarse){.locale-switcher-select{min-height:44px}.desktop-nav a{padding-block:6px}.site-footer-column a{padding-block:6px}}
```

Selectors verified to exist in rendered markup:

- `.locale-switcher-select` → `<select className="locale-switcher-select">`
  at `components/site/LocaleSwitcher.tsx:67-69`, rendered by SiteLayout
  (`:156` desktop bar, `:191` mobile nav) and LandingPage (`:180`, `:202`).
  Base `min-height:36px` (`index.css:10282`); the coarse rule has equal
  specificity and is last, so 44px wins on coarse pointers.
- `.desktop-nav a` → `SiteLayout.tsx:141` `<div className="desktop-nav">`
  wrapping the anchors at `:142-152`. No competing padding in any base
  rule (checked `:660-668`, `:5232-5238` font/color only; `:7265-7268`
  color only), so `padding-block:6px` applies on coarse pointers.
- `.site-footer-column a` → `SiteFooter.tsx:39,50` (nav columns) and
  `:59` (cta column div) with links inside. Base column rules
  (`:7835-7841` flex/gap, `:7850-7858` link font/line-height) set no
  padding on the links, so the coarse padding-block applies; the footer
  CTA link keeps its own `min-height:42px` (`:7866-7883`).

Coverage gap (minor): the Landing shell's own nav is **not** matched —
`.landing-v2-links a` (`LandingPage.tsx:173-178`) and `.landing-v2-login`
(`:181-183`) have no coarse padding (base styles `index.css:6467-6472` are
font/color only). They are hidden ≤760px (`:7098-7101`) but visible on
coarse-pointer viewports wider than 760px (tablets landscape, touch
laptops). See FIXABLE_NOW 1. The adjacent ≤900px `.mobile-menu` 40×40 rule
(`:10445`) is still present, and Landing's own menu button is already
40×40 in base (`:6523-6530`).

Actual rendered heights / WCAG 2.5.8 spacing-exception status on a coarse
device remain UNVERIFIED — the padding math (~12px font + 12px block
padding ≈ 29px for nav/footer text links) is static inference only.

### 7. AdminLayout Escape — FIXED (narrow-gated)

New since C2 (grep `Escape` in `AdminLayout.tsx` previously: no matches):

- Effect `AdminLayout.tsx:158-170`: returns early unless
  `isNarrow && navOpen` (`:159`); on `Escape` (`:163`) calls
  `setNavOpen(false)` and `navToggleRef.current?.focus()` (`:165`).
  Ref declared `:142`, attached to the toggle `:196`; toggle already had
  `aria-expanded`/`aria-controls="admin-sidebar"` (`:200-201`) and
  `aria-hidden` icons (`:206`, logout `:213`, nav items `:252`).
- Listener is added only while open-and-narrow and removed on cleanup
  (`:168-169`). Note the gate: on wide viewports Escape does nothing even
  with the sidebar toggled — acceptable for the persistent desktop nav,
  but not full parity with Landing/SiteLayout (which gate only on open).
  Optional parity tweak in FIXABLE_NOW 2.
- Rendered keyboard behaviour UNVERIFIED (no browser run).

## FIXABLE_NOW — remaining trivial edits (not applied)

1. **Landing coarse-pointer parity** (one selector added to
   `index.css:10449`): add `.landing-v2-links a` (and optionally
   `.landing-v2-login`) to the `(pointer:coarse)` rule so the Landing
   shell's desktop nav gets the same 6px block padding as SiteLayout's
   `.desktop-nav a`. Only affects coarse pointers >760px wide.
2. **Admin Escape parity** (optional): drop the `isNarrow` condition at
   `AdminLayout.tsx:159` so Escape also closes/refocuses on wide
   viewports, matching `SiteLayout.tsx:107-119` / `LandingPage.tsx:105-117`.
3. **Campaign decorative icons** (noise only, observed while reading
   `CampaignLanding.tsx`): `ArrowRight`/`ShieldCheck` at `:184,187,233,237,253`
   lack `aria-hidden="true"`. Their links carry text, so this is
   announcement noise, not a failure — add the attribute for parity with
   Landing/SiteLayout.
4. **Footer nav-label duplication** (optional polish): `SiteFooter.tsx:39,50`
   `aria-label="Explore"` / `"For candidates"` duplicate the `<h2>` text.
   Harmless; removing the `aria-label`s lets the heading name the nav.

## Not fixable now / only verifiable rendered (residual)

- **Rendered skip-link activation** in all six shells: visual reveal,
  focus landing on `<main id="main-content"…>` / `#admin-content`, and
  any cosmetic focus outline around main.
- **Escape behaviours end-to-end** (Landing, SiteLayout, Admin-narrow):
  close + focus return needs a keyboard/browser pass; a screen-reader
  pass has still never been run in any cycle (carried V14/UX7 #7).
- **Coarse-pointer measurements**: computed heights of `.desktop-nav a`,
  `.site-footer-column a`, `.locale-switcher-select`, and the Landing-nav
  gap (FIXABLE_NOW 1) on a real/emulated coarse pointer; 2.5.8 spacing
  exception at desktop widths.
- **Focus-ring visibility on real backgrounds**, incl. the backdrop-filter
  header contrast question carried from C1 — all ratios to date are
  computed on solid colours.
- **Footer heading-promotion spacing** rendered (flex column
  `gap:11px`, `:7835-7841`, plus the `margin-top:0` append rule).
- **LinkedIn placeholder** (`SiteFooter.tsx:73`): real URL or removal is a
  product decision, unchanged since C1.
- **Latent nested-main trap**: unused `SidebarInset` (`sidebar.tsx:309`)
  renders `<main>`; adopting it inside any current shell would nest a
  main. Not a current defect (no importers).
- Carried rendered checks from C2, still open: sticky-bar clearance at
  mobile widths, admin topbar at 320px, landing hero `nowrap` at
  761–900px, 400% zoom pass.

## Verification performed for this report

- Reads: `CYCLE2_09_A11Y.md` (baseline, in full); `SiteLayout.tsx` (full),
  `SiteFooter.tsx` (full); `AdminLayout.tsx:140-289`;
  `LandingPage.tsx:70-239`; `CampaignLanding.tsx:120-259`;
  `index.css` ranges `:420-439`, `:720-739`, `:650-694`, `:5225-5249`,
  `:6455-6484`, `:6520-6537`, `:7085-7114`, `:7260-7279`, `:7830-7909`,
  `:10275-10359`, `:10425-10449`; `LocaleSwitcher.tsx:55-83`;
  `sidebar.tsx:295-334`.
- Greps: `sj-skip-link|skipLinkFocused|Skip to main content`; `<main` /
  `</main>` repo-wide in `src/` and per candidate file (zero hits in all
  four); `171 58% 32%` + `:focus-visible`; `--accent:|--ring:`;
  `Escape` in `src/` (Landing `:110`, SiteLayout `:112`, Admin `:163`);
  `(pointer:coarse)`; `locale-switcher-select|desktop-nav|site-footer-column`;
  `candidate-main|success-col-main`; `ArrowUpRight` in LandingPage;
  `SidebarInset|ui/sidebar` (no importers); `landing-v2-links`.
- Tag-balance sanity: regex occurrence counts on `SiteFooter.tsx` raw text
  (`<a ` 5 vs `</a>` 6 initially; resolved — multiline `<a` at `:28`,
  `<a[\s>]` = 6/6; all other paired tags equal, table in §5).
- No typecheck/build/browser run (read-only cycle). No files changed
  other than this report.
