# Cycle 2 C2-09 — Accessibility fixes verification (READ-ONLY)

Date: 2026-12-12
Baseline: `AUDIT/2026-12-12/CYCLE1_V9_A11Y.md` items F1–F9
Method: static code/CSS inspection only (`read`/`grep`). No browser,
screen-reader, rendered measurement, typecheck, or build was performed —
anything needing one is marked UNVERIFIED. No code was edited; this file is
the sole output.

Paths below are relative to `artifacts/swiftjob-systems/src/` unless stated.
Line numbers are current (post-fix), not Cycle 1's.

## Verdict summary

| Item | Verdict |
|---|---|
| F1 Skip-link class + Landing/Campaign/Admin shells | **FIXED** |
| F2 Nested `<main>` removal (candidate pages) | **FIXED** |
| F3 Focus-ring token `hsl(171 58% 32%)` | **FIXED** |
| F4 LandingPage mobile-menu disclosure | **FIXED** (minor residual, see F4) |
| F5 Brand accessible names (Campaign/Admin) | **FIXED** |
| F6 Sticky CTA bottom clearance | **FIXED** (both pages) |
| F7 Footer `<h2>` labels | **FIXED — markup valid** |
| F8 Target-size hardening | **PARTIAL** (prescribed hardening done; conditional items await rendered check) |
| F9 Admin small a11y items | **FIXED** (all required parts; optional Escape outstanding) |

No F-item's required edit is still broken. Outstanding items are the
explicitly optional/conditional parts of F1/F8/F9 plus Cycle 1's
rendered-check list (below).

## Per-item evidence

### F1. Shared skip-link class + shells — FIXED

- Class appended verbatim as prescribed: `index.css:10483`
  (`.sj-skip-link{…}` visually-hidden base) and `:10484` (`:focus` reveal,
  fixed, z-index 100), inside the labelled append block `:10472-10482`.
- Landing: `pages/LandingPage.tsx:158` skip anchor is the first child of
  `.landing-v2` (`:157`), before `<header>` (`:159`);
  `:221` `<main id="main-content" tabIndex={-1}>`.
- Campaign: all three mutually exclusive return branches —
  `:100` + `:107`, `:126` + `:133`, `:159` + `:167` — skip anchor first
  child of each `.campaign-shell`, each `<main className="campaign-main…">`
  carries `id="main-content" tabIndex={-1}`. One id per render (branches
  never co-render).
- Admin: `pages/Admin/AdminLayout.tsx:171` skip anchor first child of
  `.admin-shell` (`:170`); `:243-245` `<main id="admin-content"
  tabIndex={-1} className="admin-main">`. Distinct id avoids any collision
  with the public `#main-content`.
- Optional follow-up **not done** (explicitly optional in F1):
  `SiteLayout.tsx` still uses its inline-state skip link
  (`skipLinkFocused` at `:24`, style at `:128`; no `sj-skip-link` there).
  Deferring it was the Cycle 1 recommendation — not a defect.

### F2. Nested `<main>` removal — FIXED

Per-file grep for `<main|</main>` returns **no matches** in all four pages.
Replacements verified in place:

- `CandidateApplications.tsx:340` `<div className="candidate-main">`,
  closes `:422` `</div>` (shell closes `:423`, `</SiteLayout>` `:424`).
- `CandidateReferrals.tsx:90` `<div className="candidate-main">…`,
  `:100` `</div></div>`, shell `:101`.
- `CandidateProfile.tsx:34` single-line return now
  `<div className="candidate-main">` inside `SiteLayout`.
- `ApplicationSuccess.tsx:150` `<div className="success-col-main">`,
  closes `:259` `</div>` (grid sibling `<aside>` follows at `:262`;
  `</SiteLayout>` `:287`).

The only `<main>` left on these routes is SiteLayout's
(`SiteLayout.tsx:267`). Repo-wide `<main` grep now hits only SiteLayout,
LandingPage, CampaignLanding (×3 branches), AdminLayout, and unrelated
non-src files.

### F3. Focus-ring token — FIXED

All three prescribed lines now read `outline: 3px solid hsl(171 58% 32%)`:

- `index.css:428` global `:focus-visible`
- `index.css:10342` `.locale-switcher-select:focus-visible`
- `index.css:10392` `input/select/textarea:focus-visible`

The `.button:focus-visible` alternative branch was taken instead of
unifying: `index.css:728-731` still uses `var(--blue)`, plus the prescribed
footer override appended at `:10486`
(`.site-footer .button:focus-visible{outline-color:hsl(var(--accent))}` —
7.82:1 on the footer per Cycle 1's table).

`--accent`/`--ring` definitions are untouched at `171 58% 50%`
(`:127,136,271,281,311,324,350,360`), as required — non-focus roles
preserved. Append-block comment `:10474-10477` records this.

### F4. LandingPage mobile menu — FIXED

- `useRef` imported (`LandingPage.tsx:1`); `mobileMenuButtonRef` declared
  (`:75`); Escape effect (`:97-109`) closes on `Escape` and refocuses the
  toggle (`:104`).
- Toggle (`:180-190`): `ref`, `type="button"`, `aria-expanded={mobileOpen}`,
  `aria-controls="landing-mobile-nav"`, open/close `aria-label`, icons
  `aria-hidden="true"` (`:189`).
- Panel (`:193`): `<nav id="landing-mobile-nav" className="landing-v2-mobile"
  aria-label="Mobile navigation">` (was a plain `<div>`).
- Brand (`:162`): `alt="" aria-hidden="true"` beside the visible span.
  Optional consistency item also done: desktop nav now
  `aria-label="Main navigation"` matches SiteLayout (`:165`).

Residual (not F4-scoped; Cycle 1 V6 noise-level): `ArrowUpRight` icons at
`LandingPage.tsx:174,177,215,677` still lack `aria-hidden`. Their links carry
text, so this is announcement noise, not a failure.

### F5. Brand accessible names — FIXED

- `CampaignLanding.tsx:103,129,162` (all three branches):
  `alt="" aria-hidden="true"` beside visible "SwiftJob" span.
- `AdminLayout.tsx:174`: same change.
- Candidate portal headers correctly **retained** `alt="SwiftJob"` per F5's
  instruction (image is the link's only content):
  `CandidateApplications.tsx:318`, `CandidateReferrals.tsx:87`,
  `CandidateProfile.tsx:34`. The optional `aria-label="SwiftJob home"` on
  those links was not added — harmless, optional (link name already comes
  from the alt text).
- Out of F5 scope, noted only: `AdminLogin.tsx:86`, `CandidateLogin.tsx:124`,
  `CandidateVerify.tsx:77,108,141` still carry `alt="SwiftJob"`; not
  re-verified here.

### F6. Sticky CTA clearance — FIXED

- Landing (prescribed spacer form): `LandingPage.tsx:683`
  `sticky-mobile-cta-spacer` after `<SiteFooter />` (`:682`) with
  `height: calc(76px + env(safe-area-inset-bottom, 0px))`; hidden ≥761px by
  the inline `<style>` at `:713`. Always ≥ the bar (72px + safe-area,
  `:692`).
- Campaign (prescribed equivalent alternative — spacer div, not shell
  padding): `CampaignLanding.tsx:218` `<div className="campaign-sticky-spacer"
  aria-hidden="true" />` after `<SiteFooter />` (`:217`) in the main branch;
  CSS `index.css:10489-10490` (`height:0` base,
  `calc(76px + env(safe-area-inset-bottom,0px))` ≤860px). The bar hides
  ≥861px (`index.css:10449-10453`), complementary with the spacer breakpoint.
  The loading/missing branches render no sticky bar, so no spacer is needed
  there — footer is fully scrollable.
- Bonus beyond F6: `index.css:10485`
  `html{scroll-padding-bottom:calc(88px + env(safe-area-inset-bottom,0px))}`
  — this also closes Cycle 1 V11's bottom half generally. It applies on all
  pages (including desktop/no-bar), harmless extra clearance; worth one
  rendered eyeball.
- Unchanged, as before: Landing sticky CTA remains last in tab order (bar
  markup after footer) — keyboard experience unchanged, not an F6 item.

### F7. Footer headings — FIXED, markup valid

Hand-edit verified by full read of `components/site/SiteFooter.tsx`:

- All three labels are now headings with matching closes:
  `:40` Explore (`<nav aria-label="Explore">` `:39-48`),
  `:51` For candidates (`<nav …>` `:50-57`),
  `:60` For employers (cta `<div>` `:59-65`) — the third column's optional
  promotion was taken.
- Markup validity: balanced and correctly nested — `h2` inside `nav`/`div`
  is valid flow content; no orphan `</span>` remnants (grep for
  `site-footer-label` hits only the three `<h2>`s and CSS); column closes
  match (`</nav>` `:48,:57`; `</div>` `:65`).
- CSS neutralisation present as an appended rule `:10487`
  (`.site-footer-label{margin-top:0}`) rather than an edit to the original
  rule (`:7885-7892`, which sets only `margin-bottom:7px`). Functionally
  equivalent — later cascade wins over the UA `h2` top margin.
- Minor note (not invalid): the two `nav`s also carry `aria-label`s duplicating
  the heading text ("Explore"/"For candidates"). Redundant but harmless;
  heading now provides the name programmatically either way.
- Out of F7 scope, unchanged: "LinkedIn" placeholder `<span>` still at
  `:73` (product decision, per Cycle 1).
- Visual spacing after promotion (flex column, `gap:11px`) is UNVERIFIED
  rendered.

### F8. Target sizes — PARTIAL

- Done (the prescribed hardening bullet): `index.css:10488`
  `@media (max-width:900px){.mobile-menu{width:40px;height:40px}}` — the
  761–900px band is no longer a ~24px box.
- Not done (both were conditional on a rendered spacing-exception check
  failing, with a visual check required): desktop nav/footer link padding
  unchanged; `.locale-switcher-select` still `min-height:36px`
  (`index.css:10325`). Statically these still pass WCAG 2.5.8 Minimum
  (24px) by size; whether the spacing exception holds needs measurement.
  Verdict: required hardening FIXED; conditional tail UNVERIFIED, not
  STILL-BROKEN.

### F9. Admin small items — FIXED (required parts)

- Brand `AdminLayout.tsx:174` blanked (see F5).
- Icons `aria-hidden="true"` at all three prescribed sites: toggle
  Menu/X (`:189`), LogOut (`:196`), nav item icons (`:235`).
- Optional Escape-to-close **not implemented**: grep `Escape` in
  `AdminLayout.tsx` — no matches. Cycle 1 marked this "Optional… Low
  priority (disclosure, not modal)", so F9's required scope is complete.
- Admin skip link is covered under F1 (`:171`, `:243-245`).

## FIXABLE_NOW — remaining trivial edits (not applied)

1. **Admin Escape-to-close** (F9 optional tail): copy the
   `SiteLayout.tsx:108-120` pattern with a ref on the AdminLayout toggle
   (`:179-190` already has `aria-expanded`/`aria-controls`). Parity only.
2. **Landing decorative icons** (V6 residual): add `aria-hidden="true"` to
   `ArrowUpRight` at `LandingPage.tsx:174,177,215,677`. Noise reduction.
3. **SiteLayout skip-link migration** (F1 optional): swap inline-state link
   (`SiteLayout.tsx:24,128-175`) for `.sj-skip-link` and delete the state.
   Cycle 1 advised deferring to avoid churn in the working shell — leave
   unless touched anyway.
4. **F8 conditional items** — only after a rendered spacing-exception
   measurement at desktop widths: pad nav/footer text links and/or raise
   `.locale-switcher-select` 36→44px (`index.css:10325`). Do not apply blind;
   both change header/footer height.

## Not fixable now / still needs a browser

Carried from Cycle 1, unchanged by these fixes:

- **LinkedIn placeholder** (`SiteFooter.tsx:73`): real URL or deletion —
  product decision.
- **UX7 #7 / V14**: backdrop-filter header contrast; no NVDA/VoiceOver run
  in any cycle. All ratios remain computed-on-solid-colours.
- **Rendered checks**: skip-link activation (visual + `:focus-visible`
  around `<main>` cosmetic), F6 clearance at mobile widths (last footer
  line + focused footer links scroll clear of both bars), F7 footer spacing
  after heading promotion, F8 spacing exception, admin topbar at 320px,
  landing hero `white-space:nowrap` at 761–900px, 400% zoom pass.

## Verification performed for this report

- Full reads: `SiteFooter.tsx`; relevant ranges of `LandingPage.tsx`
  (imports, menu, sticky tail), `CampaignLanding.tsx` (all three branches),
  `AdminLayout.tsx` (shell/toggle/main), candidate-page openings/closings,
  `index.css` focus rules (`:427-430`, `:728-731`, `:10341-10344`,
  `:10389-10394`), footer-label rule (`:7885-7892`), sticky-bar rules
  (`:10434-10453`), and the appended F-block (`:10472-10490`).
- Grep sweeps: `sj-skip-link`; `Skip to main content|#main-content|
  #admin-content|id="main-content"|id="admin-content"`; `<main` repo-wide
  and per candidate file (`<main|</main>` — zero hits in all four);
  `171 58% 32%` and `--accent:/--ring:` definitions; LandingPage
  `aria-expanded|landing-mobile-nav|mobileMenuButtonRef|Escape`;
  `alt="SwiftJob"` across `pages/`; `candidate-main|success-col-main`;
  `site-footer-label`; sticky/safe-area rules; `Escape` in AdminLayout
  (none); `sj-skip-link|skipLinkFocused` in SiteLayout.
- No typecheck/build/browser run (read-only cycle). No files changed other
  than this report.
