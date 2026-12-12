# UX-7 — Accessibility of public site chrome (WCAG 2.2 AA spot audit)

Date: 2026-12-12
Scope (exclusive files): `artifacts/swiftjob-systems/src/components/site/SiteLayout.tsx`,
`artifacts/swiftjob-systems/src/components/site/SiteFooter.tsx`, this report.
Not edited: `LandingPage.tsx`, `index.css`, `LocaleSwitcher.tsx` (read-only reference).
Method: static code + CSS audit of the two chrome components, `grep` for existing
visually-hidden patterns, and computed contrast ratios (node, WCAG relative-luminance
formula) against the solid background colours declared in `index.css`. No browser or
assistive-technology run was performed; items needing a rendered check are listed
under "Remaining issues".

## Changes made

### 1. Skip-to-content link (WCAG 2.4.1 Bypass Blocks — A)

- `SiteLayout` now renders, as the **first focusable element** inside `.site-shell`
  (before `<header>`): `<a href="#main-content">Skip to main content</a>`.
- `<main>` gained `id="main-content"` and `tabIndex={-1}` so activation scrolls to
  and programmatically focuses the main landmark.
- Pattern choice (grep first): `index.css` has **no literal `.visually-hidden` rule**
  and **no literal `.sr-only` rule** — `sr-only` is used in `LocaleSwitcher.tsx:62`
  only as a Tailwind utility generated from `@import "tailwindcss"`. Because
  `index.css` is out of scope, the link uses a `<style>`-free, focus-state approach:
  inline styles switched by `onFocus`/`onBlur` state (`skipLinkFocused`). Unfocused
  it is the standard 1×1px clipped pattern; focused it becomes a fixed, high-contrast
  pill (`position: fixed; top/left: 12px; z-index: 100` — above the fixed 64px
  `.nav-wrap` at z-index 20, so it is not obscured).
- Focused colours: white text on `#0b1f33` = **16.69:1** (AA/AAA pass), plus a white
  3px outline with a navy `box-shadow` ring. This deliberately avoids relying on the
  global `:focus-visible` outline (see contrast risk below).

### 2. Landmarks and navigation labels (WCAG 1.3.1 Info and Relationships — A, 2.4.6 — AA)

- `<header>` / `<nav>` / `<main>` were already present in `SiteLayout`; the mobile
  panel was a plain `<div className="mobile-nav">` and is now
  `<nav id="site-mobile-nav" aria-label="Mobile navigation">` (same class, no CSS
  change needed).
- `SiteFooter` root was already a `<footer>` (implicit `contentinfo`) — verified,
  unchanged. Its two link columns were plain `<div>`s and are now
  `<nav className="site-footer-column" aria-label="Explore">` and
  `aria-label="For candidates"` (same classes, layout unchanged). The third
  "For employers" column is a paragraph + single CTA link, not a link list, so it
  stays a `<div>`.
- Nav landmark labels in chrome are now all distinct: **Main navigation**,
  **Mobile navigation**, **Explore**, **For candidates**.
- Active desktop/mobile nav links now expose `aria-current="page"` (`isNavActive`
  helper, same condition as the existing `.nav-active` styling).
- Brand link accessible name fixed: the logo `<img>` had `alt="SwiftJob"` next to a
  visible "SwiftJob" `<span>`, yielding the duplicated name "SwiftJob SwiftJob".
  The image is now `alt="" aria-hidden="true"` (the span provides the name).
- Decorative Lucide icons in the header/footer chrome now carry `aria-hidden="true"`
  (mobile toggle, chevrons, arrows, avatar, back-to-top, footer CTA; the footer
  phone icon already had it).
- Removed `aria-label="LinkedIn profile not configured"` from a plain `<span>` in
  the footer bottom bar: `aria-label` on a generic element with no role is ignored
  by assistive technology, so it only gave a false impression of labelling. The
  (non-interactive) "LinkedIn" text remains — see remaining issues.

### 3. Mobile menu disclosure (WCAG 2.1.1 Keyboard — A, 4.1.2 Name Role Value — A)

- Toggle button now has `type="button"`, `aria-expanded={mobileOpen}` and
  `aria-controls="site-mobile-nav"`, keeping its existing dynamic
  `aria-label` ("Open navigation" / "Close navigation") and rendering its
  Menu/X icons `aria-hidden`.
- Pressing **Escape** while the mobile nav is open closes it and returns focus to
  the toggle button (`useEffect` keydown listener, only attached while open;
  `mobileMenuButtonRef`). Closing by selecting a link, and closing on route
  change, were already handled and are unchanged.
- This is a disclosure (not a modal menu), so no focus trap / `role="menu"` was
  added — adding menu semantics would be incorrect for site navigation links.

## WCAG 2.2 AA checks performed

| Criterion | Check | Result |
|---|---|---|
| 2.4.1 Bypass Blocks (A) | Skip link is first focusable element; target `#main-content` with `tabIndex={-1}` present | **Pass** for all `SiteLayout` pages (see remaining issue #1 for pages that bypass `SiteLayout`) |
| 1.3.1 / 2.4.6 Landmarks & labels (A/AA) | Distinct `aria-label`s on Main / Mobile / Explore / For candidates navs; `<footer>` root verified | **Pass** in chrome |
| 4.1.2 Name, Role, Value (A) | `aria-expanded`, `aria-controls`, `aria-current`, static/dynamic labels on icon-only buttons (menu toggle, back-to-top), decorative icons hidden | **Pass** in chrome |
| 2.1.1 Keyboard (A) | All chrome controls are native `<a>`/`<button>`/`<select>`; Escape closes mobile nav and refocuses the toggle | **Pass** (static) |
| 2.4.3 Focus Order (A) / 2.4.7 Focus Visible (AA) | DOM order = visual order (skip → brand → nav → actions → toggle → main → footer → back-to-top). Global `:focus-visible` exists in `index.css:427` (3px, offset 4px) plus `.button:focus-visible` | **Pass for presence; contrast risk** — see below |
| 1.4.3 Contrast — text (AA) | Computed vs solid declared backgrounds (node): desktop nav `#4e5c6e` on header `#f7f5f0` **6.26:1**; navy `#0b1f33` on header **15.32:1**; active nav `--blue #087568` on header **5.13:1**; footer links 72% off-white on `#10251d` **8.29:1**; footer brand text 70% **7.92:1**; footer labels/email `#d9e6d2` **12.42:1**; footer bottom 55% (10px text) **5.45:1**; skip link white on `#0b1f33` **16.69:1**; white on `.button-blue #087568` **5.59:1** | **All ≥ 4.5:1 (AA normal text)** on solid-background assumption; weakest is the 10px footer bottom line at 5.45:1 — passes AA, fails AAA, and is the first thing to re-check if the footer colour changes |
| 1.4.11 Non-text Contrast (AA) | Global focus outline `hsl(171 58% 50%)` ≈ rgb(54,201,179): vs header `#f7f5f0` **1.90:1** (needs 3:1), vs footer `#10251d` 7.79:1; borders in chrome (`--line`, footer divider rgba 0.18) are decorative/status-independent | **Fail on light backgrounds** for the *global* outline — noted, not fixed (`index.css` out of scope). The new skip link does not depend on it (own high-contrast outline/ring) |
| 2.5.8 Target Size — Minimum (AA, 24×24px) | Spot-checked from CSS: `.back-top` 43×43px; `.button-small` min-height 41px; `.locale-switcher-select` min-height 36px; `.mobile-menu` 40×40px at ≤760px (`index.css:5513`); mobile nav links padding 16px vertical | **Pass** (all ≥ 24px). All are below the 44px AAA/touch-guideline size — see remaining issue #4 |
| 2.4.11 Focus Not Obscured — Minimum (AA) | Fixed header is 64px and `<main>` has `paddingTop: 64px`; skip link renders at z-index 100 above the header | **Pass** for skip link; anchor-section scrolling under the fixed header was not browser-checked (remaining issue #5) |
| 3.2.3 Consistent Navigation (AA) | Same header/footer landmarks and order on every `SiteLayout` page; footer link groups consistent | **Pass** in chrome |

## Remaining issues (not fixed — out of exclusive-file scope or need a browser)

1. **Pages that bypass `SiteLayout` have no skip link.** `LandingPage.tsx` renders
   its own `<main>` (line 193) and imports `SiteFooter` directly (line 608);
   `CampaignLanding.tsx` has its own `<main>`/header/footer structure. The home
   page is therefore the least accessible entry point for 2.4.1. Fix belongs in
   those pages (or by routing them through `SiteLayout`) — both files were
   explicitly out of scope for UX-7.
2. **Nested `<main>` landmarks on candidate pages.** `CandidateApplications.tsx`,
   `CandidateProfile.tsx` and `CandidateReferrals.tsx` render their own
   `<main className="candidate-main">` *inside* `SiteLayout`'s `<main>`, producing
   two `main` landmarks (invalid; screen readers may only announce one). The skip
   link lands on the outer `main`, which still contains the content, so 2.4.1
   works, but 1.3.1 is violated by those pages. Fix: remove the inner `<main>`
   elements in those page files (out of scope).
3. **Global focus outline contrast 1.90:1 on light backgrounds** (`index.css:427`,
   `hsl(var(--accent))`) fails 1.4.11/2.4.7 3:1 for non-text indicators whenever
   focus lands on the light header/page background (it passes on the dark footer).
   Recommended fix in `index.css`: a darker outline colour for light surfaces.
   Header controls (brand, nav links, sign-in, locale select) currently rely on it.
4. **Target sizes below 44px / text-link targets below 24px height.** Desktop nav
   links and footer text links are 12px text with no padding (~17px tall); they
   pass 2.5.8 only via the spacing exception (29px desktop gaps; 11px footer gaps)
   — this needs a rendered measurement to confirm. `.mobile-menu` has no explicit
   size between 761–900px (~24px icon box, borderline). `.button-small` (41px),
   back-to-top (43px), locale select (36px) pass AA 24px but not AAA 44px. All
   fixes live in `index.css` (out of scope).
5. **Anchor targets vs fixed header (2.4.11) unverified in a browser:** in-page
   links (`/#work`, `/#process`, `/#employers`, `#contact`) may scroll their
   targets underneath the fixed 64px header. `scroll-margin-top` fixes belong in
   `index.css`/page CSS. Also, after skip-link activation some browsers show the
   `:focus-visible` outline around the whole `<main>`; acceptable but worth a
   visual check.
6. **Footer structure polish:** `.site-footer-label` spans ("Explore", "For
   candidates", "For employers") are not headings, so footer groups are announced
   as labelled navs without heading semantics (2.4.6 improvement: use `<h2>` with
   the same class). The footer "LinkedIn" text is a non-interactive placeholder —
   either link it or remove it (product decision). Neither was changed to avoid
   visual/CSS risk in this slice.
7. **Contrast computed, not rendered:** ratios above assume the solid colours
   declared in CSS. The header uses `backdrop-filter: blur` over scrolling page
   content, so effective header background varies; re-check nav text and the
   focus outline over hero imagery in a real browser. No screen-reader pass
   (NVDA/VoiceOver) was performed in this slice.
8. **Duplicate `LocaleSwitcher` instances when the mobile nav is open:** desktop
   (CSS-hidden at ≤900px, so removed from the accessibility tree by `display:none`)
   and mobile instances coexist in the DOM; each uses `useId()`, so ids stay
   unique. Verified statically; worth confirming visually once at a mobile
   viewport.

## Verification

- Frontend typecheck: `pnpm --filter @workspace/swiftjob-systems run typecheck`
  (`tsc -p tsconfig.json --noEmit`) was run after the edits. The working tree
  contains concurrent in-flight changes from other waves; the only errors
  reported are outside UX-7's files (`src/App.tsx:202` CategoryLanding route
  props, and transiently `CandidateApplications.tsx` during parallel editing).
  `tsc` reports all program errors, and **none reference `SiteLayout.tsx` or
  `SiteFooter.tsx`** — i.e. both edited files typecheck clean within the project
  program. A control run with the two UX-7 files temporarily stashed also
  confirmed the errors are independent of these changes. Re-run the typecheck
  once the parallel waves settle for a clean full pass.
- Encoding check: repo guard `node scripts/check-encoding.mjs` — **passed**
  ("no mojibake found"). Additionally, strict UTF-8 decode of the two edited
  `.tsx` files and this report: valid UTF-8, no BOM, no U+FFFD replacement
  characters.
- No other files changed by UX-7; no deploy, build, or sitemap regeneration
  performed.
