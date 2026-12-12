# Cycle 4 C4-09 — Accessibility re-verification after Cycle 3 H9 (READ-ONLY)

Date: 2026-12-12
Baseline: `AUDIT/2026-12-12/CYCLE3_09_A11Y.md` (C3-09 §6, §7, FIXABLE_NOW 1–3;
footer in §5, skip links in §1)
Method: static code/CSS inspection only (`read`/`grep`, plus regex tag counts
on the footer via PowerShell). No browser, screen-reader, rendered
measurement, typecheck, or build was performed — anything needing one is
marked UNVERIFIED / residual below. No code was edited; this file is the
sole output.

Paths below are relative to `artifacts/swiftjob-systems/src/` unless stated.
Line numbers are current.

## Verdict summary

| Item (per brief) | Verdict |
|---|---|
| Coarse-pointer `.landing-v2-links` rule present + selector exists | **FIXED** (`index.css:10450`; selector at `LandingPage.tsx:210`) |
| Campaign icons `aria-hidden` complete | **FIXED** — 6/6 lucide JSX usages covered; all decorative (table §2) |
| AdminLayout Escape ungated (desktop too) + focus return | **FIXED** (`AdminLayout.tsx:158-170`, no `isNarrow` gate) |
| Footer `<h2>` balance re-count | **FIXED — balanced**, identical counts to C3 §5 |
| Skip links, all shells, still first child | **FIXED** — all six shell roots unchanged in structure |

One optional remainder from the C3 list survives: `.landing-v2-login` was
not added to the coarse-pointer rule (C3 FIXABLE_NOW 1 marked it optional).
See FIXABLE_NOW 1.

## Per-item evidence

### 1. Coarse-pointer `.landing-v2-links` rule — FIXED

- New rule present as the last line of `index.css`:
  `index.css:10450`
  `@media (pointer:coarse){.landing-v2-links a{padding-block:6px}}`,
  immediately after the C2 G9 block at `:10449`. No later rule overrides it.
- Selector exists in rendered markup: `LandingPage.tsx:210`
  `<nav className="landing-v2-links" aria-label="Main navigation">` wrapping
  four anchors — wouter `Link` at `:211` (`/careers`) and `:214`
  (`/for-employers`), plain `<a>` at `:212` (`#work`) and `:213` (`#process`).
  Both `Link`s render real `<a>` elements, so `.landing-v2-links a` matches
  all four.
- No competing padding: base rule `index.css:6467-6472` sets font/color only
  (12px/600), so the coarse `padding-block:6px` applies.
- Scope as before: the nav is hidden ≤760px (`index.css:7098-7101`), so the
  rule matters on coarse-pointer viewports >760px (tablets landscape, touch
  laptops) — exactly the C3 gap.
- Not covered by the new rule: `.landing-v2-login` (`LandingPage.tsx:218-220`)
  sits in the sibling `.landing-v2-actions`, outside `.landing-v2-links`;
  base style `index.css:6482-6486` is `display:flex` with no min-height.
  The adjacent `.landing-v2-button` already has `min-height:44px`
  (`:6492`), so no gap there. See FIXABLE_NOW 1.
- Rendered heights on a coarse device remain UNVERIFIED (static inference
  only, as in C3).

### 2. Campaign icons `aria-hidden` — FIXED, complete

Grep for `ArrowRight|Loader2|ShieldCheck|<img|<i |aria-hidden` in
`CampaignLanding.tsx` finds exactly three imported lucide icons (`:3`) and
six JSX usages. Every usage now carries `aria-hidden="true"`:

| Icon | Lines | Context | Decorative or meaningful? |
|---|---|---|---|
| `ArrowRight` | `:184` | Inside `Browse open roles` link (`:180-185`) | Decorative — link text + href carry the destination |
| `ArrowRight` | `:233` | Hero CTA after `{campaign.ctaLabel}` (`:228-234`) | Decorative — dynamic text label present |
| `ArrowRight` | `:253` | Sticky mobile CTA after `{campaign.ctaLabel}` (`:247-254`) | Decorative — same label |
| `ShieldCheck` | `:187` | Trustline beside `Free for candidates` (`:186-189`) | Decorative — meaning in adjacent text |
| `ShieldCheck` | `:237` | Trustline beside `Free for candidates · …` (`:236-242`) | Decorative — meaning in adjacent text |
| `Loader2` | `:148-153` | Spinner above `role="status"` `Loading…` (`:154-156`) | Decorative — status text announces loading; spinner must stay silent |

The five usages flagged in C3 FIXABLE_NOW 3 (`:184,187,233,237,253`) are
all covered; `Loader2` already had it. **No icon in this file is the sole
content of a control** — there is no icon-only button/link anywhere in
`CampaignLanding.tsx`, so `aria-hidden` is correct on all six and none is
meaningful content being hidden.

Remaining non-lucide items in the same grep, both correctly silent:

- Brand `<img>` ×3 (`:143,169,202`): `alt="" aria-hidden="true"`, adjacent
  `<span>SwiftJob</span>` text names the wrapping link. Decorative.
- `<i />` at `:210` (campaign eyebrow, before the channel text): empty
  element, presumably a CSS dot; carries no content and is not focusable,
  so assistive tech ignores it. Not an icon usage; no attribute needed.
- Sticky spacer div (`:258`) already `aria-hidden="true"`.

### 3. AdminLayout Escape ungated, desktop too, focus return — FIXED

- Effect `AdminLayout.tsx:158-170` now gates **only** on `navOpen`
  (`:159` early return, dependency array `[navOpen]` at `:170`). The
  `isNarrow` condition flagged in C3 §7 is gone — `isNarrow` does not
  appear in the effect at all.
- Desktop coverage is real, not just theoretical: initial state opens the
  nav on wide viewports (`:137-141`, `!matchMedia("(max-width: 720px)")
  .matches`), so on desktop the listener arms on mount and Escape closes
  the sidebar exactly as on narrow.
- Focus return intact: on `Escape` (`:163`) it calls `setNavOpen(false)`
  (`:164`) then `navToggleRef.current?.focus()` (`:165`). Ref declared
  `:142`, attached to the toggle `:195-196` (with `aria-expanded` `:200`,
  `aria-controls="admin-sidebar"` `:201`, icon `aria-hidden` `:206`). The
  toggle lives in the always-rendered topbar, so focus return works even
  though the nav itself becomes `display:none` (`:228-229`).
- Listener lifecycle unchanged: added only while open, removed on cleanup
  (`:168-169`). This is now at parity with `LandingPage.tsx:105-117` and
  `SiteLayout.tsx:107-119` (gate on open only). C3 FIXABLE_NOW 2 closed.
- Rendered keyboard behaviour UNVERIFIED (no browser run).

### 4. Footer `<h2>` balance re-count — FIXED, balanced

Fresh regex occurrence counts over the raw `SiteFooter.tsx` (77 lines,
PowerShell `[regex]::Matches`, `<tag[\s>]` for opens so the multiline
phone anchor at `:28` counts correctly). Identical to C3 §5:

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

Headings unchanged: `<h2 className="site-footer-label">` at `:40`
(Explore), `:51` (For candidates), `:60` (For employers). No drift since
C3. The `<img>` at `:20` has `alt=""` (decorative) inside the
`aria-label="SwiftJob home"` link (`:18`) — correct as is.

### 5. Skip links — all shells still first child — FIXED

Shared class unchanged: `index.css:10440-10441`. Every shell still opens
with the skip anchor as first child of its root element, before `<header>`:

| Shell | Root | Skip anchor (first child) | Target `<main … tabIndex={-1}>` |
|---|---|---|---|
| Landing | `LandingPage.tsx:202` `.landing-v2` | `:203` | `:266` `id="main-content"` |
| Campaign (loading) | `CampaignLanding.tsx:139` `.campaign-shell` | `:140` | `:147` `id="main-content"` |
| Campaign (missing) | `:165` | `:166` | `:173` `id="main-content"` |
| Campaign (main) | `:198` | `:199` | `:207` `id="main-content"` |
| Admin | `AdminLayout.tsx:186` `.admin-shell` | `:187` `href="#admin-content"` | `:260-263` `id="admin-content" tabIndex={-1}` |
| SiteLayout | `SiteLayout.tsx:125` `.site-shell` | `:126-128` | `:220` `id="main-content" tabIndex={-1}` |

Line numbers shifted slightly since C3 (Landing root `:165→202`, main
`:229→266`) due to intervening edits above them, but structure and order
are unchanged: no shell renders two mains (Campaign branches are mutually
exclusive returns), and Admin's `#admin-content` cannot collide with the
public `#main-content`. Rendered activation (reveal, focus landing) remains
UNVERIFIED — needs a browser.

## FIXABLE_NOW — remaining trivial edits (not applied)

1. **`.landing-v2-login` coarse-pointer parity** (optional, carried from
   C3 FIXABLE_NOW 1): add `.landing-v2-login` to the rule at
   `index.css:10450` so the Landing "Sign in" text link gets the same 6px
   block padding as `.landing-v2-links a`. It is currently a 12px flex
   link with no min-height (`:6482-6486`), visible on coarse pointers
   >760px. One selector appended to the existing rule.
2. **Footer nav-label duplication** (optional polish, carried from C3
   FIXABLE_NOW 4, still present): `SiteFooter.tsx:39,50`
   `aria-label="Explore"` / `"For candidates"` duplicate the `<h2>` text
   at `:40,51`. Harmless; removing the `aria-label`s lets the heading name
   the nav.

No other fixable-now items found under this brief. In particular the
Campaign `<i />` (`:210`) needs nothing — it is an empty, unfocusable
element — and the footer brand `<img>` (`SiteFooter.tsx:20`) is correctly
`alt=""` decorative.

## Not fixable now / only verifiable rendered (residual)

- **Rendered skip-link activation** in all six shells: visual reveal,
  focus landing on `<main id="main-content"…>` / `#admin-content`.
- **Escape behaviours end-to-end** (Landing, SiteLayout, Admin now
  ungated): close + focus return needs a keyboard/browser pass; a
  screen-reader pass has still never been run in any cycle.
- **Coarse-pointer measurements**: computed heights of `.desktop-nav a`,
  `.site-footer-column a`, `.locale-switcher-select`, `.landing-v2-links a`,
  and the `.landing-v2-login` gap (FIXABLE_NOW 1) on a real/emulated
  coarse pointer.
- Carried from C3, still open: focus-ring visibility on real backgrounds,
  footer heading-promotion spacing rendered, LinkedIn placeholder
  (`SiteFooter.tsx:73`) product decision, latent nested-main trap in the
  unused `SidebarInset`, sticky-bar clearance at mobile widths, admin
  topbar at 320px, landing hero `nowrap` at 761–900px, 400% zoom pass.

## Verification performed for this report

- Reads: `CYCLE3_09_A11Y.md` (baseline, in full); `CampaignLanding.tsx`
  (full); `AdminLayout.tsx:130-289`; `LandingPage.tsx:195-249`;
  `SiteLayout.tsx:100-139`; `SiteFooter.tsx` (full); `index.css`
  `:6458-6497`, `:7090-7114`, `:10435-10450` (file tail — `:10450` is the
  last line).
- Greps: `pointer:coarse|landing-v2-links|landing-v2-login` (rule at
  `:10450`, selector in markup/CSS, no other coarse rules);
  `sj-skip-link|Skip to main` (all six shell anchors + CSS `:10440-10441`);
  `id="main-content"|id="admin-content"` (all six targets with
  `tabIndex={-1}`); `ArrowRight|Loader2|ShieldCheck|<img|<i |aria-hidden`
  in CampaignLanding (complete icon inventory, §2); `Escape` in
  AdminLayout (single handler, `:163`).
- Tag-balance sanity: regex occurrence counts on `SiteFooter.tsx` raw text
  (table in §4; `<a[\s>]` = 6/6, identical to C3).
- No typecheck/build/browser run (read-only cycle). No files changed
  other than this report.
