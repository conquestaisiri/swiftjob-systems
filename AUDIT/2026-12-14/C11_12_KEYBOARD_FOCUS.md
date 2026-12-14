# C11_12 — Keyboard/focus verification after fixes (read-only)

Date: 2026-12-14 · Verifier: read-only subagent · Method: static code trace of
`artifacts/swiftjob-systems/src` at HEAD `edc473d` (no browser run, no edits).
Baseline: `C10_12_KEYBOARD_FOCUS.md` (K-01…K-10). Only the surfaces named in
the brief were re-verified: focus-visible restoration vs the gutting overrides,
apply upload dropzone + remove controls, assessment option buttons, the 11
hand-rolled modals, title-only admin row actions, AdminLogin landmark/skip.

Severity: **P1** = keyboard user cannot complete / cannot see focus ·
**P2** = major disorientation or a control unreachable/unannounced ·
**P3** = friction, fragile, or semantics-only.

## Verdict summary

| # | Brief item | Status now | Headline evidence |
|---|---|---|---|
| 1 | `:focus-visible` restoration vs gutting overrides | **RESTORED for 4 of 5 live rules**; portal password still gutted | `index.css:10555` (commit `6386f4a`) wins by equal-specificity + source order — §1 |
| 2 | Upload dropzone keyboard operability | **PASS (core)** — was mouse-only (K-01) | `JobPage.tsx:1502-1513` `role="button" tabIndex={0}` + Enter/Space handler — §2 |
| 3 | Remove-file label / target | **PASS new-file; PARTIAL saved-CV** | `aria-label` both ✅; new-file 36px ✅, saved-CV still 24px — §2 |
| 4 | Assessment options `aria-pressed` + `disabled` | **PASS** | `AssessmentPage.tsx:944-948` — §3 |
| 5 | Modal Escape / trap / initial / return ×11 | **FAIL — all 11 still exposed** on all four behaviours | §4 table; no Escape listener, trap, `autoFocus`, or `.focus()` in any modal |
| 6 | Title-only admin actions | **14** (was 15; Applications delete fixed) | §5 |
| 7 | AdminLogin `<main>` / skip link | **FAIL — still neither** | `AdminLogin.tsx:96` bare `<div>` root — §6 |

Ranked residuals are in §7; the fixable-now queue is the `C11.12` section
appended to `FIXABLE_NOW.md`.

---

## 1. Focus-visible restoration vs the gutting overrides — cascade proof

The fix (commit `6386f4a`, "Cycle 10 fixes") appended at the end of
`index.css:10555`:

```css
.app-field input:focus-visible,.app-field select:focus-visible,.app-field textarea:focus-visible,.careers-search:focus-visible,.filter-group select:focus-visible,.assessment-textarea:focus-visible{outline:2px solid #14532d;outline-offset:1px;border-color:#14532d}
```

Specificity (IDs, classes+pseudo-classes, types) and cascade tier (all rules
below are **unlayered**, so layers do not rescue anything; within the tier,
specificity then source order decides). A keyboard Tab matches both `:focus`
and `:focus-visible`:

| Gutting rule (sets `outline:0/none`) | Spec | Restoration rule | Spec | Winner on keyboard focus |
|---|---|---|---|---|
| `.app-field input/select/textarea:focus` `index.css:2622-2628` (apply form) | 0-2-1 | `.app-field …:focus-visible` `:10555` | 0-2-1 | **Restoration** — equal specificity, later in file |
| `.careers-search:focus` `:1854-1858` (careers search, `CareersPage.tsx:346`) | 0-2-0 | `.careers-search:focus-visible` `:10555` | 0-2-0 | **Restoration** — equal, later |
| `.filter-group select:focus` `:1946-1949` (careers selects `CareersPage.tsx:382,402,422,442`; admin selects inside `.filter-group`) | 0-2-1 | `.filter-group select:focus-visible` `:10555` | 0-2-1 | **Restoration** — equal, later |
| `.assessment-textarea:focus` `:3238-3241` (scenario box, `AssessmentPage.tsx:969`) | 0-2-0 | `.assessment-textarea:focus-visible` `:10555` | 0-2-0 | **Restoration** — equal, later |
| `.password-row input:focus` `:9862-9865` (portal password, `CandidatePasswordForm.tsx:48-52`) | 0-2-1 | — **not in the `:10555` list** | — | **GUTTING STILL WINS** (see below) |
| `.contact-form …:focus` `:1670-1676` | 0-2-1 | — not in the `:10555` list | — | Gutted, but **dead CSS** (zero tsx consumers, grep-verified) |

Why the password rule still wins: its only competitors are the layered global
`:focus-visible` (0-1-0, `@layer base`, `:427-430`) and the unlayered generic
`input:focus-visible` (0-1-1, `:10346-10351`). Both lose to 0-2-1 unlayered.
Keyboard focus on the portal password field therefore still shows only the
1px border change `#cfd6cf → #10251d`, no outline. This is the **only live
gutting rule the restoration missed** (residual R2).

Restoration quality where it lands: 2px solid `#14532d`, offset 1px —
computed contrast 9.11:1 on white and 8.36:1 on `#f7f5f0` (both apply-field
backgrounds per `:5450-5457` / `:1845`), comfortably above the 3:1 non-text
floor, and darker than the generic `hsl(171 58% 32%)` = `#228173` (4.71:1).
Border/shadow enhancements from the gutting rules remain underneath.

Caveats, unchanged by the fix:

- **`:focus-visible`-only.** Mouse/pointer focus (and any focus the browser
  heuristic does not class as focus-visible) still matches the gutting
  `:focus` rules alone — outline suppressed, shadow/border only. Deleting
  `outline:0/none` from the `:focus` rules (the C10-12-01 prescription) would
  cover both modalities; the appended rule covers keyboard only.
- **`.has-error` border is overridden on focused-invalid fields**: restoration
  `border-color:#14532d` (0-2-1, `:10555`) beats `.app-field …has-error`
  (0-2-1, `:2629-2633`) while keyboard-focused. Error text stays visible;
  cosmetic only.
- **Fragile rescued set unchanged** (K-10): base `outline:none` at
  `.filter-input` `:3852`, `.filter-select` `:3865`, `.status-select` `:4008`,
  `.job-editor-field input…` `:4904`, `.input-wrapper input` `:5685`,
  `.landing-v2-form input…` `:7045` still survive only because the generic
  `input/select/textarea:focus-visible` (`:10346`, 0-1-1) beats them — for
  `.input-wrapper`/editor bases (0-1-1) by source-order tie-break alone. Any
  reorder or new scoped `:focus{outline:0}` silently re-guts them; mouse focus
  on them still has no outline.
- `.modal-content{overflow:hidden}` (`:4946`) can clip the 4px offset of the
  global rule at dialog edges (carried from K-10, minor).

## 2. Apply upload dropzone + remove controls

### Dropzone — keyboard-operable now (K-01 fixed, commit `9eb6a61`)

`JobPage.tsx:1502-1520`: the zone is now
`<div role="button" tabIndex={0} aria-label="Upload CV (PDF, DOC or DOCX, max 10 MB)"
onClick={…fileInput.click()} onKeyDown={Enter/Space → preventDefault + fileInput.click()}>`,
with drag/drop retained. It is a real Tab stop between the saved-CV checkbox
and Submit (previously Tab jumped checkbox → Submit on a required field).
Focus visibility: no `.upload-drop-zone` outline override exists (grep), so
the global `:focus-visible` 3px outline (`:427-430`) shows. The hidden
`<input type=file style="display:none">` (`:1567-1577`) is now only the
activation target, not the (unreachable) control.

Residuals on the zone itself:

- **Button-inside-button (the remove controls, below)** — the serious one.
- Label association: `<label htmlFor="application-resume">` (`:1479-1481`)
  still points at the `display:none` input, not the dropzone (which has no
  `id`); the dropzone's accessible name ("Upload CV (PDF, DOC or DOCX, max
  10 MB)") also differs from the visible label text ("Choose your CV or
  resume *"). Clicking the visible label still activates the hidden input in
  browsers, so this is a name/association mismatch (P3), not a blocker.
- Once a file is chosen the zone's `aria-label` still says "Upload CV…" while
  its content is the filename — AT users get the action name, not the chosen
  file, from the zone itself (the filename span is inside the button).

### Remove-file controls — label fixed; keyboard activation intercepted; saved-CV target still 24px

| Branch | Label | Target | Evidence |
|---|---|---|---|
| New file | ✅ `aria-label="Remove selected file"` | ✅ inline `minWidth:36, minHeight:36` overrides `.upload-remove` 24×24 (`index.css:2702-2712`) → ≥36×36 | `JobPage.tsx:1541-1554` |
| Saved CV | ✅ `aria-label="Stop using saved CV"` (pre-existing) | ⚠️ exactly 24×24 from `.upload-remove`, no inline enlargement | `JobPage.tsx:1525-1535` |

Both are bare `<button>`s **nested inside the `role="button"` dropzone div** —
interactive-in-interactive nesting. Mouse removal works (`stopPropagation` on
click, `:1530`/`:1547`), but keyboard activation is intercepted: neither
button stops keydown propagation, so Enter/Space pressed on the remove button
bubbles to the dropzone's `onKeyDown` (`:1508-1513`), which calls
`preventDefault()` and opens the file picker unconditionally. For Enter this
also cancels the native button activation click (its default action). Net
effect traced from the code: **a keyboard user cannot remove the selected
file with Enter/Space** — the picker opens instead (they can still replace
the file, so submission is not blocked; hence P2, residual R3). After a
mouse removal the focused button unmounts and focus drops to `<body>`; the
dropzone is not refocused.

Fix shape (queue C11-12-02): move the remove buttons out of the
`role="button"` subtree (or `stopPropagation` on their `onKeyDown`), give the
saved-CV branch the same 36px inline minimum, and refocus the dropzone after
removal.

## 3. Assessment option buttons — `aria-pressed` + `disabled` PASS

`AssessmentPage.tsx:942-954`: each option is a native
`<button type="button" disabled={step === "submitting"} aria-pressed={selected}
className={assessment-option + is-selected} onClick={saveProgress}>`.
Both attributes are present and state-driven; the buttons are keyboard-operable
(native Enter/Space, one Tab stop per option). Two adjacent items also landed:
the scenario textarea is `disabled` while submitting (`:970`) and its focus
outline is restored (§1), and the submit-error effect now scrolls **and**
focuses the `tabIndex={-1}` error div (`:109-113`, was scroll-only in K-07).

Residuals (P3, semantics only): `aria-pressed` on a mutually-exclusive
single-choice set announces toggle buttons that do not toggle off; there is
no radiogroup/roving-tabindex/arrow-key behaviour (~4–5 Tab stops per
question). Operable today — recorded as the standing C9-07-03 semantics
decision, not a blocker. The scenario textarea still has no programmatically
associated label (prompt is a `<p>` at `:962-967`; textarea `:968-987` has no
`id`/`aria-label`) — name gap, focus now visible. Disabled-while-submitting
also drops focus to body if an option/textarea/submit held it at submit time.

## 4. Modals — all 11 still exposed on Escape / trap / initial / return

Grep-verified inventory: 11 `.modal-overlay` instances in tsx (count unchanged
from C10_12). Radix `components/ui/dialog.tsx`/`sheet.tsx` exist but no page
imports them (only `ui/command.tsx` and `ui/sidebar.tsx` use the primitives
internally). Shared pattern (10/11): overlay `onClick={close}`, content
`stopPropagation`, close `<button class="modal-close" aria-label="Close">`
(34px, `index.css:4974-4986` — named and ≥24px, good).

**Missing in all 11:** Escape handling, focus trap, initial focus, return
focus, background `inert`/scroll-lock. Evidence: the only `Escape` keydown
listeners in `src` are the two mobile menus (`SiteLayout.tsx:160-164` —
registered only while the menu is open; `LandingPage.tsx:284-290`) and
`AdminLayout.tsx:162-171`, which **explicitly returns without acting when a
`.modal-content`/`[aria-modal="true"]` exists** (`:165-167`) — Escape inside
any admin modal, and inside NextStepFlow (whose shells' handlers are
menu-gated), literally does nothing. No modal contains `autoFocus`; the only
`.focus()` calls in `src` are the mobile-menu toggles, `input-group`, and
`calendar`. Consequence unchanged: opening a modal leaves focus on the
trigger behind the overlay; Tab walks the background page and reaches the
dialog last, because every modal is rendered after its table; closing via ×
unmounts the focused button → focus to body, trigger never refocused.

| # | Modal | Definition | Semantics | Close paths / guards |
|---|---|---|---|---|
| M1 | NextStepFlow (candidate portal + referral page) | `NextStepFlow.tsx:212-238` | **Only one with** `role="dialog" aria-modal="true" aria-labelledby` ✅ | × only — overlay has **no** `onClick` (no click-out, no Escape). Rendered `CandidateApplications.tsx:455`, `ReferralPage.tsx:611`. Heading swaps at phase change (`:221-234`) with no focus move |
| M2 | Campaign editor | `CampaignsAdmin.tsx:254-268` | none | Overlay-click + ×, unguarded mid-edit. Rendered after table (`:714-715`) |
| M3 | Application timeline | `Applications.tsx:750-768` (inline) | none | Overlay-click + ×. Rendered after pagination (`:749`) |
| M4 | Application detail (tabs) | `Applications.tsx:999-1009` (`ApplicationModal`) | none | Overlay-click + ×. Rendered `:878-895`. Tab bar (`:1011-1036`) is plain buttons, no `tablist` |
| M5 | Shortlist / next-step | `Applications.tsx:1478-1500` | none | Overlay-click via `handleClose` (`:1440-1442`) + × `disabled={submitting}` (`:1496`) — **the submitting guard any Escape fix must reuse**. Rendered `:897-907` |
| M6 | Job editor | `JobsAdmin.tsx:229-243` | none | Overlay-click + ×, unguarded. Rendered after table (`:981`) |
| M7 | Import contacts | `ImportModal.tsx:370-382` | none | Overlay-click + ×, unguarded. Rendered `ContactsAdmin.tsx:597`. (Its inner dropzone is a real `<button>`, `:394-416` — keyboard-OK) |
| M8 | Referral content editor | `ReferralsAdmin.tsx:306-322` | none | Overlay-click + ×, unguarded. Rendered `:1647`. Tab bar (`:325-335`) plain buttons, no `tablist` |
| M9 | Edit referral | `ReferralsAdmin.tsx:527-539` | none | Overlay-click + ×, unguarded. Rendered `:1638` |
| M10 | Referral timeline | `ReferralsAdmin.tsx:1530-1548` (inline) | none | Overlay-click + ×. Rendered after table (`:1529`) |
| M11 | Mail recipient picker | `MailAdmin.tsx:949-967` | none | Overlay-click + ×. Rendered `:758`. Search input (`:972-978`) placeholder-only, no label |

**Which remain exposed: all 11** — on Escape, trap, initial focus, and return
focus alike. 10/11 additionally lack dialog semantics. M1 is exposed on
behaviour but is the semantics exemplar; M5 is exposed on behaviour but has
the guard pattern. Editor modals M2/M6/M8/M9 (and M7 while busy) also close on
overlay click mid-edit/mid-save — an Escape handler must honour the M5-style
guard or it makes data-loss-via-keyboard possible.

## 5. Title-only admin row actions — now 14 (was 15)

Icon-only `<button>`/`<a>` row actions carrying **only `title=`** — no text,
no `aria-label`; the Lucide icon renders a bare `<svg>`. Counted by reading
every `title=` in `pages/Admin` and excluding non-title-only uses (see below):

| File | Remaining title-only actions |
|---|---|
| `Applications.tsx` | View details `:663`, Edit shortlist details `:671` — **2** |
| `CampaignsAdmin.tsx` | Copy UTM link `:672`, Open landing page (`<a>`) `:685`, Edit campaign `:693`, Delete campaign `:701` — **4** |
| `JobsAdmin.tsx` | Hide/Publish `:942-946`, Edit job `:957`, Delete job `:965` — **3** |
| `ReferralsAdmin.tsx` | Copy public link `:1481`, Edit referral details `:1492`, Edit page & email `:1499`, Delete `:1506` — **4** |
| `ContactsAdmin.tsx` | Delete contact `:545` — **1** |
| **Total** | **14** |

The one fix since C10_12: Applications **Delete application** now has a
row-specific `aria-label={`Delete application from ${app.fullName}`}`
(`Applications.tsx:713`, title kept) — the pattern the other 14 should copy.
Still identical on every row for the rest: a keyboard/SR user meets 14
unnamed ("button") stops per table pass with no way to tell which
application/job/referral/campaign/contact the action targets.

Not counted (verified not title-only): stats chips with `title=` plus visible
count+label text (`ContactsAdmin.tsx:324`, `ReferralsAdmin.tsx:1217`); the
JobsAdmin stat `<div title>` (`:763`, non-interactive); the referral send-limit
input (`ReferralsAdmin.tsx:1286`, has `aria-label` `:1288`); the ActivityAdmin
error `<div title>` (`:255`, non-interactive).

Adjacent naming gaps unchanged: Applications row status `<select>` unnamed
(`Applications.tsx:676-707`); MailAdmin picker search placeholder-only
(`MailAdmin.tsx:972-978`); Applications search `aria-label`s exist at `:448,489`
for the notice/filter but row actions remain as above.

## 6. AdminLogin — still no `<main>`, still no skip link

`AdminLogin.tsx:96` root is still `<div className="admin-login-page">` (inner
divs `:97-98`, `<h1>` `:105`); there is no `<main>` landmark and no
`.sj-skip-link` anywhere in the file. It remains the only route outside a
shell (`App.tsx:286` bare vs `:287-337` wrapped in `AdminLayout`, whose skip
link `:191` → `#admin-content` `tabIndex={-1}` `:264-266` is the pattern to
mirror). The title + already-signed-in redirect half of the earlier finding
landed (`:15-24`) — the landmark half of C9-13-12 / C10-12-08 did not.
Impact stays low (short page; first Tab stop is the email field `:142-156`
unless an error is showing) but it is still the one keyboard route with no
landmark/skip. Also unchanged: error-dismiss × is still ~16px inline-styled
(`:118-134`, `aria-label="Dismiss"`), below the 24px floor.

## 7. Ranked residuals

| Rank | Sev | Residual | Where |
|---|---|---|---|
| R1 | P1 | All 11 modals: no Escape, no trap, no initial focus, no return focus; 10/11 no dialog semantics; dialog last in Tab order; AdminLayout Escape explicitly no-ops over modals | §4 (M1–M11) |
| R2 | P1 | Portal password focus still gutted — the one live `:focus{outline:none}` rule the `:10555` restoration omits; keyboard focus = 1px border change only | `index.css:9862-9865`; `CandidatePasswordForm.tsx:48-52` |
| R3 | P2 | Dropzone remove buttons nested in `role="button"` div; Enter/Space on remove bubbles to the zone handler → file picker opens, removal does not happen by keyboard; saved-CV remove still 24×24 (new-file sibling is 36px) | `JobPage.tsx:1508-1513,1525-1554` |
| R4 | P2 | 14 title-only admin row actions (icon-only, no `aria-label`, identical every row) | §5 |
| R5 | P3 | AdminLogin: no `<main>`, no skip link; error-dismiss × ~16px | `AdminLogin.tsx:96,118-134` |
| R6 | P3 | Fragile-by-tie-break rescued set + mouse-focus (`:focus` without `:focus-visible`) still outline-less on restored fields; dead-but-gutted `.contact-form` rule awaits any revival | §1 (`:3852,3865,4008,4904,5685,7045,1670-1676`) |
| R7 | P3 | Assessment semantics: `aria-pressed` interim on a single-choice set (no radiogroup/arrows); scenario textarea has no associated label | `AssessmentPage.tsx:942-954,962-987` |
| R8 | P3 | Dropzone label association/name mismatch (`htmlFor` → hidden input; zone name ≠ visible label; filename not in zone name); focus-to-body after mouse remove | `JobPage.tsx:1479-1506,1546-1551` |

Verified fixed / improved since C10_12 (do not regress): the four-field
`:focus-visible` restoration (`:10555`, equal-specificity later-wins — §1);
dropzone `role/tabIndex/Enter/Space` operability (§2); new-file remove label +
36px target (§2); assessment `aria-pressed` + `disabled`-while-submitting and
submit-error focus (`AssessmentPage.tsx:113`, §3); Applications delete
row-specific `aria-label` (15 → 14 title-only, §5). Mobile-menu
Escape+return-focus patterns (`SiteLayout.tsx:160-164`,
`LandingPage.tsx:284-290`) remain the in-repo template for the modal floor.
