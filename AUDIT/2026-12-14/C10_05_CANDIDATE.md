# C10.05 — Candidate regression check of C9-05/C9-08 fixes + fresh shell hunt

**Verdict: PASS_WITH_REGRESSIONS** — six of the seven claimed fixes verify live, but the
header-bar flex fix breaks the Applications page header above 720px, the new cand-shell
outline rule silently de-reds the destructive Revoke button, and the ghost/sign-out
variant was never covered. The saved-CV fix prevents overflow only by crushing the
filename into a 44px-wide column.

**Method (live, not code-only).** Local Vite (`artifacts/swiftjob-systems`, port 5217,
HEAD `c58140f`) against a throwaway mock candidate API on 8787 (3 applications — `New`,
`Shortlisted` assessment-unlocked, `Rejected`; complete profile; 1 referral link/row),
plus zero-mode (0 applications, blank profile) and profile-failure mode (profile GET 500),
switched by synthetic JWT email claim. Geometry + computed styles at **1440×900** and
**390×844** via Playwright; 64-char resume filename
(`Ada_Lovelace_CV_2026_Senior_Customer_Support_Specialist_Remote.pdf`) throughout.
Claimed fixes live at `index.css:10508-10522` (late cascade block) plus
`CandidateLayout.tsx:43-51`, `CandidateOverview.tsx:119-120`, `CandidateApplications.tsx:309`.

## 1. Claimed fixes — regression results

| # | Claim | Verdict | Measured evidence |
|---|---|---|---|
| 1 | Header-bar flex, button top-right | ⚠️ **FAIL on Applications** (pass Profile/Referrals) | Profile/Referrals desktop: bar `display:flex`, button `132×46` at y155 = title y, right edge 1295/1300 = bar right edge ✓. ≤720px column rule still wins (button under subtitle, x17 y298) ✓. **Applications >720px: subtitle sits right of the title** — h1 `x140 w192`, subtitle `x730 w570`, both y155, bar height 42px (was ~62). Cause: `CandidateApplications.tsx:313-324` puts bare `<h1>`+`<p>` siblings (no inner wrapper div, no button) into the now-global flex container (`index.css:10508`); `justify-content:space-between` shoves the subtitle flush-right. At ≤720 the column rule masks it. |
| 2 | Outline buttons on cand-shell | ⚠️ **PASS narrowly, 2 side-effects** | `10509`: Applications/Retry buttons render white bg, `1px #c3d2c7` border, ink text ✓; Retry (fail mode) gets the same border/bg ✓. `10510` `button-sm` = `min-height:40px` only (Copy/Revoke measure 40px, but padding/font still base `.button` 49px recipe — site-shell sm is 36px/0 14px/11px). **Side-effect A:** `.cand-shell .button-outline` (0-2-0) beats `.candidate-link-revoke` (0-1-0, `:7330`) — Revoke now measures ink `#10251d`/sage border, **identical to Copy**; the only red/destructive cue on the row is gone. **Side-effect B:** `button-ghost` has no cand-shell rule at all — Sign out still measures transparent bg + transparent border (reads as text, `CandidateLayout.tsx:79-85`). |
| 3 | `--forest` token | ✅ PASS | `:root{--forest:#14532d}` (`10511`). Reward line measures `rgb(20,83,45)` exactly. Both usages resolve (link-row span `:5926`, reward callout `:5843`). |
| 4 | Saved-CV + detail resume rows wrap at 390, no off-screen actions | ⚠️ **PASS on overflow, saved-CV is a squeeze** | Both pages: `scrollWidth == clientWidth == 380` at 390 (was 608/677) ✓. Detail: text div `267w`, filename wraps 2 lines, "Open Resume" wraps to next line at `x56 right197` — fully on-screen ✓ (same `.resume-info` rule also covers the admin modal, `Admin/Applications.tsx:1141`). **Saved CV:** container `301×242` tall; filename span crushes to **44px wide × 215px tall** (broken per-character column), link drops to y674 — on-screen but barely readable. Chrome: `10517-10518` adds `flex-wrap` + `overflow-wrap:anywhere`, but span keeps `flex:1` (basis 0) so it shrinks instead of wrapping to its own line. |
| 5 | Next-step panel stacks ≤760 | ✅ PASS | `10522`: computed `flex-direction:column` at 390; icon `44×44` on top (not stretched), body `263px` wide (was 203px squeezed beside icon), panel `309×277` (was 335 tall) ✓. |
| 6 | Identity chip at zero applications, capitalised | ✅ PASS (chip only) | Zero-mode: chip present on Overview, Applications **and** Referrals (avatar + name), where C9 measured it absent on 2 pages. Fallbacks at `CandidateOverview.tsx:120` / `CandidateApplications.tsx:309` (`applications[0]?.email ?? candidateEmailFromToken(token)`) ✓. Capitalisation (`CandidateLayout.tsx:49`): Referrals desktop chip reads **"Ada"** (was lowercase "ada") ✓. Residuals in §2/F-K: greetings still disagree with the chip. |
| 7 | Profile form lockout on load failure intact | ✅ PASS (functional) | Fail mode measured: `fieldset[disabled]` (`CandidateProfile.tsx:35`), **12/12 controls match `:disabled`**, Save matches `:disabled`, Playwright `fill()` and Save `click()` both blocked (timeout, value stays `""`), `save()` JS guard `if (!token \|\| loadFailed) return` (`:29`) intact, Retry sits outside the fieldset and is enabled — now with visible outline. ⚠️ Test-writing caveat: the `.disabled` IDL property reads **false** under a disabled fieldset (attribute reflection only) — verify via `:disabled`/interaction, not `.disabled`. Visual residual unchanged from C9_08 §1.4: blank white-background form + "0 of 12…"/"No saved CV…" summary still render beneath the alert, so the locked form looks like an empty editable profile. |

**Collateral fixes in the same block, also verified live:** link-row actions are now a
side-by-side flex pair (Copy `114×40` + Revoke `102×40`, same y — C9_08 V-10 stacked-grid
bug gone, `10512`); `.info-item label` now `#5f6e82` (measured `rgb(95,110,130)`, was
2.72:1 `#8f9eb3`) — timeline steps and detail field labels readable.

## 2. Fresh hunt — remaining shell-generation inconsistencies

The portal still runs two generations (`cand-*` green system vs legacy
`candidate-*` navy/paper), and the fixes above papered over seams rather than merging:

- **F-A (P1, new regression) Applications header at >720px** — see table #1. The
  subtitle-as-right-column also persists into detail view: with an application open,
  the list header-bar (subtitle flush-right) and password card still render above the
  detail (`CandidateApplications.tsx:313-326` sit outside the list/detail branch;
  measured detail title y381 under password card y219 h69).
- **F-B (P1/P2, new) Revoke ≡ Copy** — table #2 side-effect A. Destructive action lost
  its red border/text to specificity.
- **F-C (P2) Sign-out + mobile header squeeze** — ghost unstyled (table #2B);
  ≤760px hides `.cand-user-name` but keeps the "Candidate Access" pill, which wraps
  `91×42` two-line at 390; nav wraps to 2 rows (Referrals alone, y120), links 38px
  tall (<44), sticky header 173px at 390. Unchanged from C9_05 §1/§2.
- **F-D (P2) Header/content gutter stagger ≤620px** — measured `cand-header-inner`
  x24 vs content x17 at 390 (`.container` 34px gutter vs cand 48px). C9-05-08 unfixed.
- **F-E (P2) Two stat systems persist** — Overview `.cand-stat-card` `280×106`,
  shadowed, green border, 30px numeral vs Referrals `.candidate-stat-card` `281×119`,
  `box-shadow:none`, `--line` border, 23px navy numeral + top icon. On Referrals
  itself the panels below carry the `:10498` shadow while its own stat cards don't.
- **F-F (P2) Two next-step surfaces persist** — Overview bare `22px` `ClipboardCheck`
  svg (transparent bg, no tile) vs detail 44px teal-filled `.next-step-icon` tile for
  the same concept. C9-05-09 unfixed.
- **F-G (P2) Title treatment only on Overview** — gradient hero (white 38px) vs flat
  navy 24px `#0b1f33` headings on tint for Applications/Profile/Referrals; plus F-A's
  two-column freak on Applications desktop.
- **F-H (P2) Timeline + mobile badges unchanged** — timeline still `ol.info-grid`
  2-column desktop (cells 544px, pairs row-wise, orphan last cell; `:8130-8132`
  re-asserts 2-col). Mobile app cards measure **155/315/155px** at 390: the ≤760px
  `.status-badge{display:none}` (`:8211`) is still dead because `StatusBadge`
  (`CandidateApplications.tsx:99-107`) renders Tailwind classes only.
- **F-I (P2) Contrast leftovers the token fix didn't reach** — `.candidate-profile-muted`
  still `#7a8796` (measured `rgb(122,135,150)` on both Profile and the Overview
  completeness panel, which reuses legacy classes inside the new shell); `.no-resume`
  body still `#8f9eb3` (`:5100`); referral `<code>` still `#64748b` nowrap/ellipsis
  (`:5927`, measured 271px @390 — `SJREF-` tail is the hidden part).
- **F-J (P3) Status language split** — Overview recent rows show raw status
  ("SJ-2026-101 · New", measured) where badges say "Received"; list/detail badges use
  Tailwind palette (purple Shortlisted) against the green cand system.
- **F-K (P3) Zero-state trim unfixed** — zero Overview: hero greets **"Welcome,
  there"** while the chip now says "Ada" (Overview's own fallback at `:116-118`
  untouched), 2× `/careers` links + "View all" into an empty list (measured);
  zero Applications subtitle still reads "…Tap an application to see its full
  details…" (measured at genuine zero; the loading/error gate at `:320-322` helps
  only transient states).
- **F-L (P3) Password card misplaced** — `.card-block` "Create a password…" sits
  between subtitle and list (and above detail, F-A) on the busiest page; third
  card recipe in the portal.
- **F-M (P3) Detail surfaces still legacy paper/navy** — detail card flat
  `var(--line)`, `.detail-text`/`.resume-info` on `#f7f5f0` paper, navy headings,
  under a teal-gradient next-step panel. The wrap fix contained the resume row
  without restyling it.
- **F-N (P3) Referral activity table unchanged** — contained 620px inner scroll with
  no hint, always-green `status-live` pill, raw slug (`senior-support`), and
  "pending" payout wording colliding with the $0 Pending-rewards card.

## 3. FIXABLE_NOW (frontend/CSS only)

1. **C10-05-01 [P1] Scope the header-bar flex.** Wrap Applications' `<h1>`+`<p>` in a
   `<div>` like Profile/Referrals (`CandidateApplications.tsx:313-324`), or scope
   `10508` to `:has(>.button)`. Re-test >720px: subtitle back under title.
2. **C10-05-02 [P1] Restore Revoke distinction.** After `10509` add
   `.cand-shell .candidate-link-revoke{color:#a53d3d;border-color:#e4bcbc}` (same
   0-2-0 specificity, later wins).
3. **C10-05-03 [P2] Cover ghost + finish button-sm on cand-shell.** Add
   `.cand-shell .button.button-ghost` equivalent (mirror site-shell `:7970`:
   transparent, sage text, hover wash) for Sign out; give `.cand-shell .button-sm`
   the site-shell padding/font (`0 14px`, 11px) instead of min-height only.
4. **C10-05-04 [P2] Stack saved-CV ≤760px.** `@media(max-width:760px){
   .candidate-profile-resume{flex-direction:column;align-items:flex-start}
   .candidate-profile-resume span{flex:none;width:100%}}` — filename full-width
   lines instead of the 44px column. (Detail resume row needs no change.)
5. **C10-05-05 [P2] Header gutter ≤620px** (carried C9-05-08): add cand header/nav
   `calc(100% - 34px)` widths to the ≤620 block.
6. **C10-05-06 [P2] Stat-card shadow parity** (carried C9_08 V13): add
   `.candidate-stat-card` to the `:10498` shadow/border list.
7. **C10-05-07 [P2] Overview next-step icon tile** (carried C9-05-09): wrap
   `ClipboardCheck` in `.next-step-icon` markup (`CandidateOverview.tsx:195`).
8. **C10-05-08 [P2] Contrast leftovers:** `.candidate-profile-muted` `#7a8796`→
   `#5f6e82`; `.no-resume` `#8f9eb3`→`#5f6e82`; `.candidate-link-row code`
   `#64748b`→`#526174` (one-line swaps; label fix `10521` is the template).
9. **C10-05-09 [P2] Mobile badge** (carried C9-05-02): add `status-badge` class in
   `StatusBadge` so the ≤760 hide works, or render short "Shortlisted" on list cards.
10. **C10-05-10 [P2] Timeline single column** (carried C9-05-03): scope
    `.candidate-detail-section ol.info-grid` to `grid-template-columns:1fr`.
11. **C10-05-11 [P3] Zero-state trim** (carried C9-05-07): Overview hides "View all"
    + duplicate bottom CTA at 0 and greets by the same token-email first name as the
    chip (display-only, no fabricated profile data); Applications suppresses "Tap an
    application…" when `applications.length===0` too.
12. **C10-05-12 [P3] Detail chrome:** render `CandidatePasswordForm` only in the
    list/empty branch, not above `ApplicationDetail` (`:326` vs `:349-355`).
13. **C10-05-13 [P3] Brand pill + nav targets** (carried C9_08 V13): hide
    `.cand-brand-label` ≤520px; `.cand-nav-link{min-height:44px}` inline-flex.
14. **C10-05-14 [P3] Recent-row label:** map raw status through the StatusBadge label
    logic ("New"→"Received") in `CandidateOverview.tsx:235`.

## 4. Not fixable now / decision-owned

- **Merging the two shell generations** (one stat card, panel, next-step surface,
  title treatment) — design-system decision; items 6–7 above only narrow the seams.
- **Sticky header height/nav pattern** (127px desktop / 173px mobile) — product call;
  item 13 fixes targets/pill without restructuring.
- **Referral table → stacked cards, timeline rail design** — structural redesigns;
  interim hints already queued (C9-05-10).
- **Admin `.resume-info` modal** shares the fixed rule (verified by code inspection
  only — admin pages were out of scope this run and not re-measured).
- Unverified: dark mode (portal light-only), reduced-motion, real-device scrollbars.
