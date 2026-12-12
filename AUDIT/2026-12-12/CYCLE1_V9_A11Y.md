# Cycle 1 V9 — Accessibility + responsive verification (READ-ONLY)

Date: 2026-12-12
Baseline: `AUDIT/2026-12-12/UX7_ACCESSIBILITY.md` (remaining issues #1–#8)
Method: static code/CSS inspection only (`read`/`grep` over the files below;
contrast recomputed in JS with the WCAG relative-luminance formula against the
solid colours declared in `index.css`). No browser, screen-reader, or rendered
measurement was performed — anything needing one is marked UNVERIFIED.
No code was edited. This file is the sole output.

Files inspected: `components/site/SiteLayout.tsx`, `SiteFooter.tsx`,
`LocaleSwitcher.tsx`, `pages/LandingPage.tsx`, `pages/CampaignLanding.tsx`,
`pages/CandidateApplications.tsx`, `CandidateProfile.tsx`,
`CandidateReferrals.tsx`, `ApplicationSuccess.tsx`, `pages/Admin/AdminLayout.tsx`,
`AdminLogin.tsx`, `App.tsx`, and the relevant blocks of `src/index.css`
(focus rules, nav/footer target sizes, admin shell, sticky-CTA rules,
scroll-padding, reduced-motion).

## Verdict summary

- UX-7's `SiteLayout`/`SiteFooter` work is **still present and correct** in
  current code (skip link, landmarks, mobile disclosure).
- Of UX-7 remaining #1–#8: **#8 is now statically verified OK**; **#5 top
  clearance is code-mitigated** (`scroll-padding-top: 84px`); **#1, #2, #3, #4
  (partly), #6, #7 remain**. #2 is worse than UX-7 recorded: a fourth nested
  `<main>` exists in `ApplicationSuccess.tsx`, which UX-7 did not list.
- New findings beyond UX-7: `LandingPage` mobile menu lacks the disclosure
  attributes `SiteLayout` has; `AdminLayout` has no skip link; the campaign
  sticky CTA has **no bottom clearance at all** (its own CSS comment requires
  it); the fixed admin mobile fallback **is implemented** (JS workaround) but
  has minor gaps.

## Fixed vs remaining

Status key: **FIXED** = verified in current code · **VERIFIED OK** = was OK,
re-confirmed · **PARTIAL** = mitigated but a gap remains · **STILL FAIL** ·
**UNVERIFIED** = needs a rendered/AT check.

| # | Item (WCAG) | Status | Evidence (file:line) |
|---|---|---|---|
| V1 | Skip link first focusable, target `#main-content` + `tabIndex={-1}` on SiteLayout pages (2.4.1 Bypass Blocks, A) | **FIXED** | `SiteLayout.tsx:24,125-175` (link before `<header>`), `:267` `<main id="main-content" tabIndex={-1}>`; grep for `Skip to`/`href="#main` in `src/` hits only `SiteLayout.tsx:169,174` |
| V2 | Landmarks distinct + labelled: Main/Mobile/Explore/For candidates; footer root `<footer>` (1.3.1 A, 2.4.6 AA) | **FIXED** | `SiteLayout.tsx:176-177` header/nav, `:237` mobile `nav`, `:267` main; `SiteFooter.tsx:12` `<footer>`, `:39` `aria-label="Explore"`, `:50` `"For candidates"` |
| V3 | Mobile menu disclosure: `aria-expanded`/`aria-controls`, Escape closes + refocuses toggle (2.1.1 A, 4.1.2 A) | **FIXED** (SiteLayout) | `SiteLayout.tsx:223-233` toggle, `:108-120` Escape handler + `:115` refocus, `:90-93` close on route change |
| V4 | `aria-current="page"` on active nav links (4.1.2 A) | **FIXED** | `SiteLayout.tsx:194` desktop, `:243` mobile (`isNavActive` helper `:122-123`) |
| V5 | Brand accessible name not duplicated ("SwiftJob SwiftJob") (2.4.6 AA, 4.1.2 A) | **FIXED in SiteLayout; STILL FAIL elsewhere** | Fixed: `SiteLayout.tsx:179-185` (`alt="" aria-hidden="true"` + span). Not fixed: `LandingPage.tsx:138`, `CampaignLanding.tsx:102,127,159`, `Admin/AdminLayout.tsx:173`, `CandidateApplications.tsx:318`, `CandidateReferrals.tsx:87`, `CandidateProfile.tsx:34` — all `alt="SwiftJob"` next to a visible "SwiftJob" span (or link text) |
| V6 | Decorative icons `aria-hidden`: chrome | **FIXED in SiteLayout/SiteFooter; PARTIAL elsewhere** | `SiteLayout.tsx:210,212,219,232,247,254,261,278`; `SiteFooter.tsx:33,63`. LandingPage header icons (`:150,153,161,187`) and Admin icons (`AdminLayout.tsx:188,195,234`) lack it (links/buttons carry text or `aria-label`, so impact is noise, not failure) |
| V7 | UX7 #1 — pages bypassing SiteLayout have no skip link (2.4.1 A) | **STILL FAIL — confirmed** | `LandingPage`: own header `:135`, own `<main>` with **no id/tabIndex** `:193`, imports `SiteFooter` directly `:21,655`; route `/` is a bare sibling in `App.tsx:183`. `CampaignLanding`: 3 independent shells, `<main>` at `:106,131,164` none with id/tabIndex; `App.tsx:208`. Extra beyond UX7: `AdminLayout.tsx:242` `<main>` has no id/tabIndex and no skip link anywhere in the file (`App.tsx:210-259`); `AdminLogin.tsx:81` has no `<main>` at all (low severity — no repeated block to bypass) |
| V8 | UX7 #2 — nested `<main>` inside SiteLayout's `<main>` (1.3.1 A) | **STILL FAIL — confirmed, +1 new instance** | `CandidateApplications.tsx:311` SiteLayout → `:340` `<main className="candidate-main">` … `:422`; `CandidateReferrals.tsx:84` → `:90` … `:100`; `CandidateProfile.tsx:34` (single-line return, `<main className="candidate-main">` inside SiteLayout). **New:** `ApplicationSuccess.tsx:109` SiteLayout → `:141` `<main className="success-col-main">` … `:250` — UX7 did not list this page |
| V9 | UX7 #3 — global focus outline contrast on light backgrounds (1.4.11 AA non-text 3:1, 2.4.7 AA) | **STILL FAIL** | `index.css:127` `--accent: 171 58% 50%`; `:427-430` `:focus-visible` uses it; repeated at `:10341-10344` (locale select) and `:10389-10394` (inputs), `--ring` same value `:136,311`. Recomputed: rgb(54,201,179) = **1.89:1 on `#f7f5f0`**, 2.06:1 on white, 7.82:1 on footer `#10251d`. `.button:focus-visible` (`:728-731`, `var(--blue)` `#087568` at `:547`) = 5.13:1 light / 2.88:1 on footer — passes light, marginal fail on dark |
| V10 | UX7 #4 — target sizes (2.5.8 Minimum AA 24px; 44px is AAA 2.5.5) | **PARTIAL / borderline items unchanged** | Pass AA by size: `.back-top` 43×43 (`index.css:1745-1752`), `.button-small` min-height 41 (`:738-741`), locale select 36 (`:10325`), `.landing-v2-menu` 40×40 (`:6566-6576`), admin nav links ~37 (`:8432-8446`). Still borderline: `.mobile-menu` is **40×40 only ≤760px** (`:5513-5522`); at 761–900px only `display:block` is set (`:3400-3402`) over a `display:none` base with a 24px svg (`:763-772`) → ~24px box, exactly at the floor. Desktop nav/footer text links are unpadded 12px text (~17px tall, `SiteFooter.tsx` links styled at `index.css:7893-7897`; desktop nav `:660-668`) — pass 2.5.8 only if the spacing exception holds (29px desktop gap `:655-659`; 11px footer gap `:7882`). Rendered measurement still needed |
| V11 | UX7 #5 — anchor targets vs fixed header (2.4.11 Focus Not Obscured, AA) | **Top: FIXED in code. Bottom (sticky CTAs): STILL FAIL** | Top: `index.css:390-393` `scroll-behavior:smooth; scroll-padding-top:84px` exceeds the 72px nav-bar min-height (`:5225-5227`) and the 76px landing nav (`:6478-6485`) — so `/#work`, `/#process` etc. clear fixed/sticky headers statically. Bottom: **no `scroll-padding-bottom` exists anywhere** (only `:392`), which is what sticky bottom bars need (see V13) |
| V12 | UX7 #6 — footer group labels are spans, not headings; "LinkedIn" placeholder text (1.3.1 A, 2.4.6 AA) | **STILL FAIL (minor)** | `SiteFooter.tsx:40,51,60` `<span className="site-footer-label">` (styled `index.css:7885-7892`; column is flex `gap:11px` `:7878-7884`); `:73` plain `<span>LinkedIn</span>` non-interactive placeholder (its bogus `aria-label` was correctly removed in UX-7) |
| V13 | Sticky mobile CTA overlaps content / focused elements (2.4.11 AA; 1.4.10 Reflow AA) | **LandingPage: PARTIAL. CampaignLanding: STILL FAIL** | Landing: fixed bar `:657-685` (min-height 48 link + 12/12 padding ≈72px + safe-area) with an in-flow spacer after the footer `:656` (`height:76`) hidden ≥761px by inline style `:686` — footer can scroll clear, **but** spacer 76px < bar height once `env(safe-area-inset-bottom)` > 4px, and the bar is the last DOM element so it is tabbed to after all footer links. Campaign: `.sj-sticky-mobile-cta` fixed (`index.css:10434-10448`, hidden ≥861px `:10449-10453`) rendered `CampaignLanding.tsx:203-212` with **no spacer and no shell padding-bottom** (`.campaign-shell` `:8737-8740` is min-height/background only) — the last ~72px+safe-area of the footer can never be scrolled clear. The CSS comment at `:10384-10386` explicitly requires the consuming page to leave bottom padding; CampaignLanding does not |
| V14 | UX7 #7 — contrast computed on solid colours; header uses backdrop-filter; no AT run | **STILL UNVERIFIED** | `.nav-wrap`/landing header use `backdrop-filter: blur` over scrolling content (`index.css:5220-5224,6470-6477,7300-7304`); this audit is likewise static-only |
| V15 | UX7 #8 — duplicate LocaleSwitcher instances (desktop + mobile) | **VERIFIED OK (static)** | Mobile instance renders **only** when open (`SiteLayout.tsx:236-238`; `LandingPage.tsx:164-166`); desktop instance is in `.nav-actions`, `display:none` ≤900px (`index.css:3396-3399`) so it leaves the a11y tree/tab order; ids unique via `useId()` (`LocaleSwitcher.tsx:25`) |
| V16 | LocaleSwitcher labelling (1.3.1 A, 3.3.2 A, 4.1.2 A) | **VERIFIED OK, one minor note** | `LocaleSwitcher.tsx:61-66`: `<label htmlFor>` with sr-only "Language and currency" (`:62`, Tailwind utility) and visible "Region" `aria-hidden="true"` (`:63-65`) — correct no-double-announce pattern; visible text hidden ≤767px (`index.css:10345-10352`) while sr-only name survives. Native `<select>`, options named "Label (CURRENCY)" (`:75-79`). Minor: `title={LOCALES[locale].label}` (`:73`) duplicates the selected option as a description in some AT — harmless redundancy. Its `:focus-visible` inherits V9 |
| V17 | Admin sidebar mobile fallback (responsive; 1.4.10 Reflow AA) | **FIXED via JS workaround, minor gaps** | `AdminLayout.tsx:126-154` documents the cascade bug (≤720px CSS at `index.css:5134-5171` loses to the later shell block `:8407-8461`) and restores the stacked layout with inline styles: body block `:201-204`, sidebar static/full-width/`overflow-x:auto` `:209-222`, main full-width `:244-253`; `navOpen` starts closed on narrow screens `:131-140`, resets on breakpoint change `:146-154`; toggle has `aria-expanded`/`aria-controls`/`aria-label` `:178-189`, nav `aria-label="Admin navigation"` `:205-208`, `aria-current` `:232`, closed nav `display:none` (removed from tree) `:210-211`. Gaps: no Escape-to-close (cf. V3), toggle/menu icons lack `aria-hidden` (`:188,234`), brand name duplicated (V5), no skip link (V7), group labels `display:none` on mobile (`index.css:5159-5161`) loses grouping context (links still named). Topbar has no wrap (`:8354-8364`) — 320px squeeze is UNVERIFIED |
| V18 | LandingPage mobile menu semantics (4.1.2 A, 2.1.1 A, 1.3.1 A) | **STILL FAIL (new vs UX7 — UX7 only had SiteLayout)** | Toggle `LandingPage.tsx:156-162`: has `aria-label` but **no `type`, no `aria-expanded`, no `aria-controls`**, no Escape/refocus (grep `aria-expanded\|Escape` in file: no matches); panel `:164-190` is a plain `<div className="landing-v2-mobile">`, not a labelled `<nav>`; icons not `aria-hidden`. (Size is fine: 40×40, V10; links have 13px vertical padding `index.css:6585-6593`) |
| V19 | Reduced motion (2.3.3 is AAA; noted for completeness) | **VERIFIED OK in CSS; one JS exception** | Global block `index.css:5555-5563` forces `scroll-behavior:auto` and near-zero transitions; `.reveal` forced visible `:3380-3394`. Exception: back-to-top uses JS `window.scrollTo({behavior:"smooth"})` unconditionally (`SiteLayout.tsx:275`) — CSS cannot override a JS scroll. Low severity |
| V20 | Routes with no `<main>` landmark at all (1.3.1 A) | **Minor** | `AdminLogin.tsx:81` is a bare `<div>` (single-purpose form page; content order is still logical). All public routes have exactly one main except the V8 nested cases |

Paths above are relative to `artifacts/swiftjob-systems/src/` unless stated.

## Focus-outline fix — computed candidate

Recomputed with the WCAG formula (solid-background assumption, V14):

| Colour | on `#f7f5f0` | on white | on footer `#10251d` |
|---|---|---|---|
| Current `hsl(171 58% 50%)` rgb(54,201,179) | 1.89 | 2.06 | 7.82 |
| `hsl(171 58% 32%)` rgb(34,129,115) | **4.33** | **4.72** | **3.41** |
| `var(--blue)` `#087568` (current `.button` ring) | 5.13 | 5.59 | 2.88 |

`hsl(171 58% 32%)` clears the 3:1 non-text threshold (1.4.11) on **both** light
and dark surfaces, so a single-token change works everywhere; the existing
`--accent` token itself should **not** be darkened (it is also used for
backgrounds/charts `--chart-2` etc., `index.css:127-138`).

## FIXABLE_NOW — exact edits (not applied)

### F1. Shared skip-link class + LandingPage/CampaignLanding/Admin shells

There is currently **no class to reuse**: grep finds no `.visually-hidden`,
no `.sr-only` rule, and no skip-link class in `index.css` — SiteLayout uses
inline styles driven by React state (`SiteLayout.tsx:125-164`), and `sr-only`
exists only as a Tailwind utility. So: add the class once (append block at end
of `index.css`, following the file's append-only convention), then reuse it.
This mirrors SiteLayout's proven focused styling without per-page state.

Append to `artifacts/swiftjob-systems/src/index.css`:

```css
.sj-skip-link{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0}
.sj-skip-link:focus{position:fixed;top:12px;left:12px;z-index:100;width:auto;height:auto;padding:12px 18px;margin:0;overflow:visible;clip:auto;clip-path:none;white-space:normal;border-radius:8px;background:#0b1f33;color:#fff;font-size:14px;font-weight:700;text-decoration:none;outline:3px solid #fff;outline-offset:2px;box-shadow:0 0 0 5px #0b1f33,0 10px 24px rgba(11,31,51,.3)}
```

(`:focus`, not just `:focus-visible`, so mouse focus also reveals it;
z-index 100 clears the 64px fixed header and the z-30 landing header.)

`pages/LandingPage.tsx`:
- After `:134` `<div className="landing-v2">`, insert as first child:
  `<a className="sj-skip-link" href="#main-content">Skip to main content</a>`
- `:193` `<main>` → `<main id="main-content" tabIndex={-1}>`

`pages/CampaignLanding.tsx` — all **three** return branches:
- Insert the same link as first child of each `.campaign-shell` div
  (`:99`, `:124`, `:156`), and change each `<main className="campaign-main…">`
  (`:106`, `:131`, `:164`) to add `id="main-content" tabIndex={-1}`.

`pages/Admin/AdminLayout.tsx` (same pattern, id differs to stay unique):
- After `:170` `<div className="admin-shell">` insert
  `<a className="sj-skip-link" href="#admin-content">Skip to main content</a>`
- `:242` `<main` → `<main id="admin-content" tabIndex={-1}`

Optional follow-up (not required): migrate `SiteLayout.tsx:168-175` to the
class and delete the `skipLinkFocused` state (`:24,128-164`) — visual parity
is intentional, but deferring avoids churn in the working shell.

### F2. Remove nested `<main>` elements (V8) — class styles are element-agnostic

`.candidate-main` rules set only width/margin/padding/background
(`index.css:5946-5950,6292,7491-7494`), and `.success-col-main` has **no CSS
at all**, so swapping the tag is visually inert:

- `CandidateApplications.tsx:340` `<main className="candidate-main">` →
  `<div className="candidate-main">`; `:422` `</main>` → `</div>`
- `CandidateReferrals.tsx:90` `<main className="candidate-main">` →
  `<div className="candidate-main">`; `:100` `</div></main>` → `</div></div>`
- `CandidateProfile.tsx:34` (single-line return): replace
  `<main className="candidate-main">` → `<div className="candidate-main">` and
  its matching `</main>` on the same line → `</div>`
- `ApplicationSuccess.tsx:141` `<main className="success-col-main">` →
  `<div className="success-col-main">`; `:250` `</main>` → `</div>`

### F3. Focus ring token (V9)

In `index.css`: `:427-430` change `hsl(var(--accent))` →
`hsl(171 58% 32%)`; same replacement at `:10341-10344` and `:10389-10394`.
For `.button:focus-visible` (`:728-731`): either unify to
`hsl(171 58% 32%)`, or keep `var(--blue)` and add
`.site-footer .button:focus-visible{outline-color:hsl(var(--accent))}`
(7.82:1 on the footer). Do **not** change `--accent`/`--ring` definitions
themselves (`:127,136,271,281,311,324,350,360`) — they serve non-focus roles.

### F4. LandingPage mobile menu disclosure (V18), mirroring SiteLayout

- `:1` import line: add `useRef` →
  `import { FormEvent, useEffect, useRef, useState } from "react";`
- Add `const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);` and the
  Escape effect copied from `SiteLayout.tsx:108-120` (adapted names).
- Toggle `:156-162`: add `ref={mobileMenuButtonRef}`, `type="button"`,
  `aria-expanded={mobileOpen}`, `aria-controls="landing-mobile-nav"`;
  icons → `<X aria-hidden="true" />` / `<Menu aria-hidden="true" />`.
- Panel `:165` `<div className="landing-v2-mobile">` →
  `<nav id="landing-mobile-nav" className="landing-v2-mobile" aria-label="Mobile navigation">`
  and `:190` `</div>` → `</nav>`.
- Brand `:138`: `alt="SwiftJob"` → `alt="" aria-hidden="true"`.
- Optional consistency: desktop nav `aria-label="Primary navigation"` (`:141`)
  → `"Main navigation"` to match SiteLayout (2.4.6/3.2.3).

### F5. Campaign brand + Admin/Candidate brand names (V5)

Same one-attribute change everywhere `alt="SwiftJob"` sits beside visible
"SwiftJob" text: `CampaignLanding.tsx:102,127,159` → `alt="" aria-hidden="true"`;
`AdminLayout.tsx:173` likewise. (Candidate portal headers at
`CandidateApplications.tsx:318`, `CandidateReferrals.tsx:87`,
`CandidateProfile.tsx:34` have **no** visible text beside the img — there the
link's only content is the image, so keep `alt="SwiftJob"`; optionally add
`aria-label="SwiftJob home"` to those `<Link>`s instead. Do not blank those.)

### F6. Sticky CTA bottom clearance (V13)

- Campaign (CSS-only, appended): 
  `@media (max-width:860px){.campaign-shell{padding-bottom:calc(76px + env(safe-area-inset-bottom,0px))}}`
  — matches the bar's own ≥861px hide breakpoint (`index.css:10449-10453`)
  and the requirement stated at `:10384-10386`. (A spacer div after
  `SiteFooter` in `CampaignLanding.tsx:214` is an equivalent alternative.)
- Landing: `:656` spacer `style={{ height: 76 }}` →
  `style={{ height: "calc(76px + env(safe-area-inset-bottom, 0px))" }}` so it
  always ≥ bar height (72px + safe-area, `:665,680`).
- Note the breakpoint inconsistency while there: Landing sticky hides ≥761px
  (`:686`) vs Campaign ≥861px — harmless, not a WCAG issue.

### F7. Footer headings (V12, minor)

`SiteFooter.tsx:40,51,60`: `<span className="site-footer-label">` →
`<h2 className="site-footer-label">` (and closing tags). `.site-footer-label`
(`index.css:7885-7892`) sets no top margin and the column is flex (`:7878-7884`),
so add `margin-top:0` to that rule to neutralise the UA `h2` margin; verify
spacing visually after. The third column ("For employers", `:59-65`) is a div
with a paragraph + CTA — leave as `<div>`, or promote its label to `<h2>` the
same way for consistency.

### F8. Target-size hardening (V10, optional AA-hardening — verify spacing exception first)

- `.mobile-menu` at ≤900px (`index.css:3400-3402`): add `width:40px;height:40px`
  (already the ≤760px size at `:5519-5520`) so 761–900px is not borderline.
- Only if the rendered spacing-exception check fails: pad desktop nav/footer
  text links (e.g. `.desktop-nav a,.nav-login{padding:10px 2px}` near
  `:660-668`; footer links near `:7893-7897`) and raise
  `.locale-switcher-select` min-height 36→44px (`:10325`). These change header
  height — visual check required; not needed for AA if V10's exception holds.

### F9. Admin small a11y items (V17)

- Brand `:173` per F5. Icons `aria-hidden="true"` at `AdminLayout.tsx:188`
  (Menu/X), `:195` (LogOut), `:234` (`<item.icon>`).
- Optional Escape-to-close for the admin nav: copy the `SiteLayout.tsx:108-120`
  pattern with a ref on the `:178` toggle. Low priority (disclosure, not modal).

## Not fixable now / needs a decision or a browser

- **LinkedIn placeholder** (`SiteFooter.tsx:73`): needs a real URL or deletion
  — product decision, not an a11y edit.
- **UX7 #7 / V14**: backdrop-filter header contrast and all "computed" ratios
  need a rendered pass; no NVDA/VoiceOver run has been done in any cycle.
- **V10 spacing exception** and **V17 topbar at 320px**, **landing hero
  `white-space:nowrap`** (`index.css:7549`, mitigated ≤760px at `:7159-7164`,
  untested 761–900px): rendered checks at 320/768/1024px and 400% zoom.
- **2.4.11 in practice**: confirm at mobile widths that (a) anchor jumps clear
  the 84px top padding over both header styles, and (b) after F6, the last
  footer line and any focused footer link can scroll fully clear of both
  sticky bars; tab order reaching the Landing sticky CTA only after the footer
  (`LandingPage.tsx:657-685`) should be eyeballed with a keyboard.
- **Skip-link activation outline**: some browsers paint `:focus-visible`
  around the whole `<main id="main-content">` after activation — cosmetic,
  worth one visual check (UX7 #5 tail).

## Verification performed for this report

- Full reads of every file listed under Method; grep sweeps for
  `Skip to|href="#main`, `<main`, `visually-hidden|sr-only|skip-link`,
  `scroll-margin|scroll-padding`, `aria-expanded|Escape`, `focus-visible`,
  `sticky.*cta`, admin-shell CSS, and SiteLayout importers (15 pages).
- Contrast recomputed independently (JS, WCAG luminance): current accent
  1.89:1 on `#f7f5f0` (UX7 said 1.90 — rounding), candidate 32% token table
  above.
- No typecheck/build run (read-only cycle; UX7's typecheck notes for
  SiteLayout/SiteFooter remain the last recorded result). No files changed
  other than this report.
