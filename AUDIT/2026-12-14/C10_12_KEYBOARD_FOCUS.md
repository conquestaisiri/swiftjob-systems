# C10_12 — Keyboard-only walkthrough & focus audit (code trace)

Date: 2026-12-14 · Auditor: read-only subagent · Method: static code trace of
`artifacts/swiftjob-systems/src` (no browser run, no edits). Surfaces traced in
Tab order: landing → careers → job/apply → auth (candidate + admin) → candidate
portal → technical check / assessment → admin (layout, tables, modals).

Severity key: **P1** = keyboard user cannot complete / cannot see focus ·
**P2** = major disorientation or reliance on non-keyboard cues ·
**P3** = friction, fragile, or pointer-size only.

## Summary (ranked)

| ID | Sev | Finding | Where |
|---|---|---|---|
| K-01 | P1 | Apply resume upload is mouse-only: non-focusable `div onClick` + `display:none` file input; required field unreachable by Tab | `JobPage.tsx:1462-1471,1516-1526` |
| K-02 | P1 | `:focus-visible` outline gutted on the main candidate forms (apply, careers search/filters, assessment scenario, portal password) — only a faint shadow or a 1px border-colour change remains | `index.css:2622-2628,1854-1858,1946-1949,3238-3241,9862-9865` |
| K-03 | P1 | All 11 hand-rolled modals: no Escape, no trap, no initial focus, no return focus; 10/11 have no dialog semantics at all; the dialog is last in Tab order (rendered after the tables) | §3 table |
| K-04 | P2 | 15 admin row icon buttons/links are `title=`-only (no text, no `aria-label`) — name is a hover tooltip, identical on every row | §4 |
| K-05 | P2 | Focus repeatedly drops to `<body>` on view/route/state changes (SPA nav, portal list→detail swap, step changes, self-unmounting focused controls, buttons disabled while focused) | §2.5 |
| K-06 | P2 | "Apply" CTAs and validation errors scroll the viewport but never move focus; most apply errors are not programmatically associated with fields | `JobPage.tsx:689-702,597-605` |
| K-07 | P2 | Assessment: submit-error and "Answer all questions" scroll without focusing (a focus-ready `tabIndex={-1}` target exists but is never focused); scenario/typing textareas have no `<label>` | `AssessmentPage.tsx:108-115,984-993,1043-1059,955-981` |
| K-08 | P3 | Sub-24px targets: careers clear-search (~14px), admin notice dismiss (22px), AdminLogin dismiss (~16px), careers inline-clear (~15px tall), bare 16px table checkboxes | §5 |
| K-09 | P3 | Skip links present in all shells except AdminLogin (no skip link, no `<main>`); skip activation relies on native anchor behaviour — no programmatic focus to `<main>` anywhere | §6 |
| K-10 | P3 | Fragile-by-tie-break outlines: several `outline:none` bases survive only because a later equal-specificity `:focus-visible` rule wins; one dead-but-gutted rule (`.contact-form`) | §2.2 |

Already queued in earlier cycles and **re-verified still unfixed**: C9-13-03
(modal floor), C9-13-04 (title-only buttons), C9-13-06 (route-change focus),
C9-13-08 (unsuppressed outlines), C9-13-13 (target floor), C9-03-02/03 (apply
error focus, upload operability), C9-10-10 (admin dialog floor). This report
adds the cascade proof, the per-modal inventory, and the focus-loss patterns
that none of those items fully cover.

---

## 1. Tab-order sanity (global)

Good baseline, worth stating first:

- **No positive `tabIndex` anywhere** in `src` (grep: zero matches). Every
  `tabIndex` is `-1` (programmatic targets: shell `<main>`s, assessment error
  div, CandidateLogin success heading).
- DOM order matches visual order in all three shells and on landing/careers:
  skip link → brand → nav → actions → main → footer.
- Conditional UI is **mounted/unmounted**, not hidden-focusable: mobile navs
  (`SiteLayout.tsx:238-266`, `LandingPage.tsx:289-318`), careers filters
  (`CareersPage.tsx:380-468`), admin sidebar (`display:none` when closed,
  `AdminLayout.tsx:231-244`). `display:none` subtrees correctly leave the tab
  sequence.
- Portal password form uses native `<details>/<summary>` (`CandidatePasswordForm.tsx:41-42`) — keyboard-correct for free.

Structural problems are dynamic (focus loss, §2.5) rather than static ordering,
plus two ordering/visual mismatches:

- **JobPage DOM vs visual**: detail column (incl. related-job links,
  `JobPage.tsx:944-946`) → sidebar Apply (`:1006-1012`) → form (`:1021`). The
  header Apply CTA (`:779`) is followed in Tab order by "All positions" and
  the entire detail column before the form fields — see K-06.
- **Sticky/back-to-top**: SiteLayout's Back-to-top button is last in DOM
  (`SiteLayout.tsx:273-282`, after the footer) though visually fixed
  bottom-right whenever scrolled >480px (`:102-106`). A keyboard user meets
  it only after the footer; activating it smooth-scrolls to top, the button
  unmounts (scroll ≤480) while focused → focus to body (K-05 pattern).

## 2. Focus visibility — the cascade, precisely

### 2.1 The good rules

- Global: `:focus-visible{outline:3px solid hsl(171 58% 32%);outline-offset:4px}` in `@layer base` (`index.css:427-430`).
- `.button:focus-visible` 3px (`index.css:728-731`), locale select (`:10298-10301`), skip link on `:focus` (`:10441`).
- Restoration block: `input/select/textarea:focus-visible{outline:3px solid …}` (unlayered, `index.css:10346-10351`).

### 2.2 Why K-02 wins anyway (and which rules are merely fragile)

Cascade layers: unlayered author styles beat layered ones regardless of
specificity. Within the unlayered tier, specificity decides. A keyboard Tab
matches **both** `:focus` and `:focus-visible`, so:

**Gutted** — scoped `:focus` rules (specificity 0-2-1 / 0-2-0) beat
`input:focus-visible` (0-1-1), and remove the outline:

| Rule | Location | Consumer | What remains visible |
|---|---|---|---|
| `.app-field input/select/textarea:focus{outline:0}` | `index.css:2622-2628` | **Apply form** — ~16 fields + role textareas (`JobPage.tsx:1050-1426`) | `box-shadow:0 0 0 3px rgba(14,131,114,.10)` on `#f7f5f0` — a 10%-alpha ring, effectively invisible |
| `.careers-search:focus{outline:0}` | `index.css:1854-1858` | Careers search (`CareersPage.tsx:339-348`) | same 10% shadow |
| `.filter-group select:focus{outline:0}` | `index.css:1946-1949` | Careers filter selects (`CareersPage.tsx:387-460`) **and** admin selects inside `.filter-group` (Applications/Jobs/Contacts/Referrals/Activity) | border-colour change only, **no shadow** |
| `.assessment-textarea:focus{outline:none}` | `index.css:3238-3241` | Assessment scenario (`AssessmentPage.tsx:962-981`) | border-colour change only (1.5px), no shadow — worst of the set |
| `.password-row input:focus{outline:none}` | `index.css:9862-9865` | Portal password (`CandidatePasswordForm.tsx:48-53`) | 1px border `#cfd6cf`→`#10251d` only |
| `.contact-form …:focus{outline:0}` | `index.css:1670-1676` | **none** — no `contact-form` class anywhere in tsx (dead CSS) | would be gutted if revived; delete or fix |

**Rescued-but-fragile (K-10)** — base `outline:none` with no `:focus` outline
removal; the later `input:focus-visible` rule wins on specificity (0-1-1 >
0-1-0) or on source order at equal specificity (0-1-1 tie → `:10346` is later):
`.filter-input` (`index.css:3852`, admin search + modal inputs),
`.status-select` (`:4008`), `.filter-select` (`:3865`, portal profile selects),
`.job-editor-field input…` (`:4904`, Jobs/Campaigns editors),
`.input-wrapper input` (`:5685`, candidate auth — outline **does** show),
`.landing-v2-form input…` (`:7045`, landing hero search + contact form).
These render a correct 3px outline today, but only by tie-break luck: any
reorder, or a future scoped `:focus{outline:0}`, silently guts them again,
and mouse-focus (`:focus` without `:focus-visible`) still shows only the
shadow/border these rules define. Note the comments at `index.css:10332-10336`
claim the global rule "already covers every element" — false for the gutted
set above.

Minor: global `outline-offset:4px` on controls inside
`.modal-content{overflow:hidden}` (`index.css:4941-4950`) clips the offset
ring at dialog edges.

### 2.3 Per-surface trace

- **Landing**: hero search + contact form = rescued set (above) — outline OK.
  Popular-search pills, nav links, buttons: global rule — OK.
- **Careers**: search = gutted (10% shadow); 4 filter selects = gutted
  (border only); clear-search × = global outline on a 14px box (K-08);
  job cards = whole-card link outline + `:focus-within` CTA reveal
  (`index.css:10529`) — OK. SavedJobsButton carries its own `aria-label`/
  `aria-pressed`, min-h 40px (`SavedJobsButton.tsx:94-112`) — OK.
- **Apply**: every `.app-field` control gutted (above). Read-only fields
  (position `:1235-1241`, verified email `:1077`) remain in the tab sequence —
  harmless but two wasted stops. Buttons (`button-blue`) keep `.button` outline.
- **Auth (candidate)**: `.input-wrapper` rescued — OK. Mode toggle
  (`CandidateLogin.tsx:135-160`) are `aria-pressed` buttons, both in sequence;
  activating swaps the form below while focus stays on the toggle — usable,
  though `aria-pressed` on a mutually-exclusive pair is the wrong primitive
  (tabs/radio would be honest; Tab still works).
- **Auth (admin)**: Tailwind `focus:ring-2 focus:ring-blue-500`
  (`AdminLogin.tsx:154,176`) — ring + global outline both apply — OK.
- **Portal**: profile inputs unclassed → global outline OK; password row
  gutted (above); `.filter-select` selects rescued.
- **Assessment**: MCQ option `<button>`s — global outline OK; scenario
  textarea gutted; PreChecks typing textarea has no outline override → global
  rule OK (`PreChecks.tsx:842-860`).
- **Admin**: editor/modal inputs mostly rescued set — OK; status selects
  rescued; **but** row status `<select>` has no accessible name (K-12, §4).

### 2.4–2.5 Focus loss on state change (K-05) — the systemic pattern

No route/view change in the app moves focus (no `.focus()` calls outside
mobile-menu Escape handlers, `CandidateLogin` success, and PreChecks
autoFocus — grep-verified). Consequences, by surface:

1. **SPA navigation** (all shells): `SiteLayout` location effect scrolls to
   top/hash but never focuses `<main>` (`SiteLayout.tsx:120-141`); `App.tsx`
   has no focus logic. Activating a nav Link unmounts it → focus to body →
   next Tab restarts at the skip link. Predictable, but every page change
   costs a full re-Tab through the header. (Skip link mitigates *within* a
   page only.)
2. **Portal list→detail swap**: application card `<button>` unmounts on click
   (`CandidateApplications.tsx:359-365`); the detail's Back button
   (`:924-926`) is first in the new view but never focused → Tab restarts at
   shell top. The card also hardcodes `aria-expanded={false}` (`:362`) — the
   detail replaces the list, it is not a disclosure.
3. **Assessment step swaps**: PreChecks stage buttons unmount on advance
   (`PreChecks.tsx:592-603`); assessment step changes only scroll
   (`AssessmentPage.tsx:95-106`). The typing stage is the exception —
   `autoFocus` on its textarea (`PreChecks.tsx:847`) correctly lands focus.
4. **Self-unmounting focused controls** (activate → element disappears → body):
   careers clear-search (`CareersPage.tsx:349-357`, unmounts when query
   cleared), clear-filters ×2 (`:462-466`, `:501-505`), Back-to-top
   (SiteLayout above), Saved-only unsave removing its own card
   (`CareersPage.tsx:521-537` region), admin row delete after `window.confirm`.
5. **Disabled-while-focused**: submit buttons flip to `disabled` on submit in
   apply (`JobPage.tsx:1550`), auth (`CandidateLogin.tsx:138,151,233,314,336,345`),
   assessment (`AssessmentPage.tsx:939,964,1030`), admin editors — the focused
   element drops out of the sequence mid-request; focus lands on body until
   the next view mounts (CandidateLogin magic-link success rescues via
   `autoFocus` heading `:168`; password success relies on route change, §1).

### 2.6 Apply CTAs & validation (K-06)

- `scrollToForm` (`JobPage.tsx:689-702`): `preventDefault()` + smooth
  `scrollIntoView` on a non-focusable div (`:1021`, no `tabIndex`). Enter on
  the header CTA (`:779`) scrolls but focus stays on the link; next Tab →
  "All positions" (`:782-788`), related links (`:944`), sidebar CTA, *then*
  the form. The sidebar CTA (`:1006`) is accidentally fine (form is next in
  DOM). Sticky mobile CTA (`:1573-1582`) is last in DOM → next Tab is footer.
- Invalid submit (`:597-605`): scrolls the first `.field-error` into view,
  never focuses the invalid control. Only LinkedIn/portfolio wire
  `aria-invalid`+`aria-describedby` (`:1184-1199,1211-1226`); role textareas
  get `aria-invalid` only (`:1425`); the other ~14 fields get neither, and
  error spans have no `id`s. `noValidate` (`:1037`) means native focus-first-
  invalid behaviour is off, so nothing compensates.
- Assessment equivalents (K-07): submit-error effect scrolls only
  (`AssessmentPage.tsx:108-115`) although the div is focus-ready
  (`tabIndex={-1}` `:984-993`); "Answer all questions to submit" scrolls to
  the question div (also non-focusable, `:922-927`) without focusing its first
  option (`:1043-1059`), and the real Submit is `disabled` until all answered
  (`:1030`) so it is absent from the sequence entirely.

## 3. Modals (K-03) — inventory of all 11 hand-rolled instances

Grep-verified: 11 `.modal-overlay` instances in tsx (C9-13-03 said 12; 11 is
the count at trace time). Radix `components/ui/dialog.tsx` / `sheet.tsx`
exist but **no page imports them** — every modal below is hand-rolled.
Shared pattern (10/11): overlay `onClick={close}`, content
`stopPropagation`, close `<button class="modal-close" aria-label="Close">`
(34px, CSS `index.css:4974-4986` — named and ≥24px, good).

Missing in **all 11**: Escape handler (the only three Escape listeners in
`src` are the two mobile menus and AdminLayout's nav — and AdminLayout
explicitly bails when a modal is open, `AdminLayout.tsx:163-167`, so Escape
in admin modals does literally nothing), focus trap, initial focus, return
focus, `inert`/scroll-lock on the background (no `document.body` manipulation
anywhere). Consequence: opening a modal leaves focus on the trigger *behind*
the overlay; Tab then walks the background page (focus ring moving on
invisible rows) and reaches the dialog last, because every modal is rendered
after its table in the component tree.

| # | Modal | Rendered | Semantics | Escape / trap / initial / return |
|---|---|---|---|---|
| M1 | NextStepFlow (candidate portal + referral page) | `NextStepFlow.tsx:212-218` | **only one with** `role="dialog" aria-modal="true" aria-labelledby` ✅ | none / none / none / none; overlay has **no** `onClick` (`:212`) — no click-out either. Opens on parent state while user may be mid-page; heading swaps at phase change (`:221-234`) with no announcement |
| M2 | Campaign editor | `CampaignsAdmin.tsx:254-268` | none | none ×4; rendered after table (`:714`) |
| M3 | Application timeline | `Applications.tsx:736-754` | none | none ×4; after pagination (`:735`) |
| M4 | Application detail (tabs) | `Applications.tsx:984-1021` | none | none ×4 |
| M5 | Shortlist / next-step | `Applications.tsx:1445-1466` | none | none ×4 — but has the guard any fix must reuse: `handleClose` respects `submitting` (`:1407-1409`), close btn `disabled={submitting}` (`:1463`) |
| M6 | Job editor | `JobsAdmin.tsx:229-243` | none | none ×4; rendered at `:980-985`, after the table |
| M7 | Import contacts | `ImportModal.tsx:370-382` | none | none ×4 (its dropzone *is* a real `<button>`, `:394-416` — keyboard-OK) |
| M8 | Referral content editor | `ReferralsAdmin.tsx:306-335` | none | none ×4 |
| M9 | Edit referral | `ReferralsAdmin.tsx:525-537` | none | none ×4 |
| M10 | Referral timeline | `ReferralsAdmin.tsx:1528-1546` | none | none ×4 |
| M11 | Mail recipient picker | `MailAdmin.tsx:941-959` | none | none ×4; search input inside has no label (`:964-970`, placeholder only) |

Modal-internal notes: tab bars are plain buttons without `tablist`
semantics (`Applications.tsx:996-1021`, `ReferralsAdmin.tsx:325-335`) —
keyboard-operable (Tab+Enter, focus stays on the tab), so P3 semantics,
not a blocker. Editor modals M2/M6/M8 close on overlay click even
mid-save/dirty (no guard like M5's) — an Escape fix must not make that worse.

Mobile menus are the honourable exception and the in-repo pattern to copy:
Escape closes **and returns focus to the toggle**
(`SiteLayout.tsx:156-168`, `LandingPage.tsx:187-199`); no initial-focus move
(correct for a disclosure nav). AdminLayout nav-toggle does the same
(`AdminLayout.tsx:158-174`), though its Escape fires whenever the nav is
open regardless of where focus is (modal case excepted).

## 4. Unnamed icon buttons (K-04) + adjacent naming gaps

15 row actions carry **only `title=`** — no text, no `aria-label`; Lucide
icons render bare `<svg>`. `title` is at best a last-resort accessible-name
fallback (implementation-dependent, hover-only tooltip, identical on all
~25 rows — it cannot say *which* application/job/referral). Keyboard users
hear "button" (or the title, inconsistently) 25 times per table.

| File | Lines | Buttons |
|---|---|---|
| `pages/Admin/Applications.tsx` | 648-654, 656-662, 696-702 | View details / Edit shortlist / Delete application |
| `pages/Admin/CampaignsAdmin.tsx` | 668-679, 680-688 (`<a>`), 689-696, 697-704 | Copy UTM link / Open landing page / Edit / Delete |
| `pages/Admin/JobsAdmin.tsx` | 938-953, 954-960, 961-968 | Hide-Publish / Edit / Delete |
| `pages/Admin/ReferralsAdmin.tsx` | 1476-1482, 1487-1493, 1494-1500, 1501-1507 | Copy link / Edit details / Edit page&email / Delete |
| `pages/Admin/ContactsAdmin.tsx` | 541-552 | Delete contact |

Adjacent (same tables/forms, P3): apply-form new-file remove × has **no**
`aria-label` (its saved-CV sibling does — `JobPage.tsx:1492-1503` vs
`:1476-1486`); Applications row status `<select>` is unnamed
(`Applications.tsx:664-695` — contrast the labelled selects in
`CandidateReferralRewardsAdmin.tsx:74`); admin search inputs are
placeholder-only (`Applications.tsx:447-453`, `MailAdmin.tsx:964-970`);
assessment scenario textarea prompt is a `<p>`, not a `<label>`
(`AssessmentPage.tsx:955-981`); PreChecks typing textarea likewise
(`PreChecks.tsx:842-860`). All are Tab-reachable with (mostly) visible
focus — the failure is the announced name, not reachability.
Counter-examples done right: `SavedJobsButton`, all `.modal-close`,
`search-clear` (`CareersPage.tsx:353`), LocaleSwitcher (`<label>` + sr-only
span, `LocaleSwitcher.tsx:79-91` — its `title` is redundant, harmless),
AdminLogin dismiss (`aria-label="Dismiss"`, `:121`).

## 5. Sub-24px targets (K-08) — WCAG 2.5.8 floor (24px Crop/AA)

Real sub-24 interactive boxes (decorative 16px checkbox *glyphs* inside
wrapping `<label>`s — saved-CV `JobPage.tsx:1443-1460`, picker rows
`MailAdmin.tsx:991-1008` — have label-sized hit areas and are excluded):

| Target | Size | Evidence |
|---|---|---|
| Careers clear-search × | ~14×14px (icon 14, no padding) | `index.css:1867-1878`; `CareersPage.tsx:350-356` |
| Admin status-notice dismiss × | 22×22px (16 icon + 3px padding) | `index.css:3809-3820`; `Applications.tsx:433-439` |
| AdminLogin error dismiss × | ~16px (inline `fontSize:16,lineHeight:1`, no padding) | `AdminLogin.tsx:118-134` |
| Careers inline "Clear filters" | ~12px text, `padding:0` → ~15px tall | `index.css:1988-1997`; `CareersPage.tsx:501-505` |
| Bare admin table checkboxes | 16×16px, not label-wrapped | `index.css:4234-4239`; `ReferralsAdmin.tsx:1323-1329,1347-1352`, `ContactsAdmin.tsx:417,437` |
| Apply upload-remove × | exactly 24×24px — passes AA floor, fails any margin | `index.css:2702-2712` |

Passing (for calibration): `.action-btn` 32px (`index.css:3977-3989`),
`.modal-close` 34px, `.mobile-menu` 40px (`index.css:5513-5522,10445`),
`.landing-v2-menu` 40px (`:6523-6533`), `.back-top` 43px (`:1745-1760`),
`.admin-logout-btn` ~36px (`:8347-8360`), SavedJobsButton min-h 40px.
These pass 24px AA but fail 44px AAA/coarse guidance — already queued as
C9-13-13; only the rows above breach the AA floor.

## 6. Skip links (K-09)

Present and correctly targeted in every shell: `SiteLayout.tsx:175-177` →
`#main-content` (`:269`, `tabIndex={-1}`); `CandidateLayout.tsx:55-57` →
`:101`; `AdminLayout.tsx:191` → `#admin-content` (`:264-266`);
`LandingPage.tsx:248` → `:321`; `CampaignLanding.tsx:150,176,209` → its
three `<main>` states (`:157,183,217`). Reveal-on-focus styling is shared
(`index.css:10440-10441`, `:focus` not `:focus-visible` — also shows on
click, fine).

Gaps:
1. **AdminLogin has none** — it is the only route outside a shell
   (`App.tsx:286`; all other `/admin/*` wrapped `App.tsx:287-337`), renders
   no `<main>` at all (`AdminLogin.tsx:95-215`). Impact is low (short page,
   first Tab stop is the email field) but it is the one keyboard user who
   gets no landmark/skip. (Main-wrapper half already queued C9-13-12.)
2. **Activation never programmatically focuses `<main>`** — native anchor +
   `tabIndex={-1}` sets the sequential-focus starting point in supporting
   browsers and SiteLayout scrolls on hash change (`SiteLayout.tsx:122-137`),
   but nothing calls `.focus()`; combined with K-05.1, after a *route change*
   (not a skip) focus is simply gone to body.

## 7. Surface walkthroughs (condensed traces)

- **Landing**: skip → brand → 3 nav → locale → sign-in → Browse → hero
  search (outline rescued) → submit → popular pills → … → contact form
  (rescued) → footer → (SiteLayout pages only) Back-to-top last. Mobile:
  menu button ↔ panel, Escape+return ✅. No route-change focus onward (§2.5.1).
- **Careers**: header → search (**invisible focus**) → clear × (14px;
  unmounts on activate) → Filters toggle → Saved-only → [filter selects
  (**invisible focus**)] → results: per card, card-link then Save pill
  (sibling overlay, `CareersPage.tsx:113-123` — valid nesting, sane order).
  `aria-live` results count announces filtering ✅.
- **Apply (JobPage)**: header Save/Apply ("All positions" next) → detail
  links → sidebar Apply → form fields (**all invisible focus**) in DOM/grid
  reading order → saved-CV checkbox (if any) → **resume upload: nothing —
  Tab jumps from checkbox straight to Submit** (K-01) → Submit (disabled
  while submitting) → sticky bar is last DOM item.
- **Auth**: candidate — header (SiteLayout) → mode toggle → email
  (`input-wrapper`, outline OK) → Turnstile iframe (third-party tab stop) →
  submit. Success (magic): focus auto-moves to "Check your inbox" ✅.
  Admin — email → password → Turnstile → Sign In; error dismiss × 16px.
- **Portal**: skip → brand → Sign out → 4 nav links → main. Overview:
  links/buttons all native ✅. Applications: card buttons (focus lost on
  detail swap, K-05.2) → detail Back/assessment/download all native buttons.
  Profile: label-wrapped inputs (outline OK), password `<details>` native,
  password input focus gutted. Referrals: native confirm dialog for revoke
  (`CandidateReferrals.tsx:67`) — keyboard-fine.
- **Assessment/PreChecks**: SiteLayout header → intro/stage buttons
  (unmount on advance → body) → checks (Recheck/Continue) → typing
  (`autoFocus` ✅, no label) → questions: each option is its own Tab stop
  (`aria-pressed` buttons — operable, ~4–5 stops/question, no arrow keys),
  scenario textarea (invisible focus, no label), disabled Submit absent
  until all answered, scroll-only error/hint buttons (K-07).
- **Admin**: skip → brand → nav-toggle → Logout → 10 sidebar links →
  main filters (search outline rescued; selects in `.filter-group`
  gutted) → table rows [checkbox 16px → title-only icon buttons →
  unnamed status select] → pagination → **modal content last, untrapped**
  (K-03). Escape anywhere (nav open, no modal) collapses the sidebar.

## 8. What already works (do not regress)

No positive `tabIndex`; conditional-not-hidden panels; mobile-menu
Escape+return-focus (×3 implementations); skip links in 4 shells;
`CandidateLogin` success `autoFocus`; PreChecks typing `autoFocus`;
`SavedJobsButton` naming/pressed/size; modal-close naming/size; global
3px `:focus-visible` + `.button` outline + the `:10346` restoration for the
rescued set; JobCard `:focus-within` CTA reveal; `aria-live` careers count;
native `<details>`; ShortlistModal submitting close-guard (the pattern an
Escape fix must preserve).

## 9. Not fixable from this trace / decisions

- Full modal trap vs. floor (Escape+initial+return) — pattern decision
  (C9-13-03 already frames the floor; K-03 is the evidence for going further).
- Radiogroup arrow-key behaviour for assessment options — semantics decision
  (C9-07-03 territory); buttons are operable today.
- 44px AAA target pass — design decision; K-08 lists only the 24px breaches.
- All copy-dependent fixes (aria-labels in other languages) — existing
  English strings are reused in the FIXABLE_NOW items, no new copy invented.
