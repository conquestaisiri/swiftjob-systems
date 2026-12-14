# C9-10 — Admin Applications: VISUAL audit (read-only)

Date: 2026-12-14 · Remit: visual audit of admin Applications — table/list
layout, status controls + ShortlistModal, detail modal/tabs, assessment
column, resume actions, delete flow, empty/error states, mobile.
No code was edited; writes are limited to this report and the appended
C9-10 section of `FIXABLE_NOW.md`. Companion functional audit:
`C8_10_ADMIN_APPS.md` (several C8 items have since landed — assessment
summaries are now attached server-side `workers-api/src/index.ts:2954-2961`,
the ShortlistModal now has a room-link field
`Applications.tsx:1513-1527`, `?status=` is seeded `:181-187`, search is
trimmed and id-aware server-side — so this report audits the current tree,
not C8's snapshot).

Files audited:

- `artifacts/swiftjob-systems/src/pages/Admin/Applications.tsx` (1584 lines, read in full)
- `artifacts/swiftjob-systems/src/pages/Admin/AdminLayout.tsx` (shell, narrow-screen JS `:132-156,223-277`)
- `artifacts/swiftjob-systems/src/index.css` — admin table/filters/badges
  `:3702-4023`, footprints/assessment `:4240-4558`, modals/tabs `:4929-5187`,
  later cascade overrides `:5481-5489, 6068-6085, 6200-6208, 6372-6389,
  7244-7264, 7430-7469, 7692-7720, 7740-7744, 7951-7983, 8306-8418`, focus
  `:427-430, 10346-10351`, wave/base button `:701-737, 5246-5266, 10353-10379`
- `artifacts/swiftjob-systems/src/App.tsx:269-278` (admin routes are NOT
  wrapped in `.site-shell` — this matters for §9.1)
- `AUDIT/screenshots/baseline-local-admin-applications-settled.png` +
  `AUDIT/evidence/dom-local-admin-applications.txt` — **stale** baseline
  (pre-dates the current AdminLayout narrow fix; used only as evidence of
  the previously-shipped squeezed-sidebar mobile state, §8)
- Contrast ratios computed from the exact hex values in the code
  (Node WCAG relative-luminance script; results in §9.3). No live login,
  build, or screenshot session was performed (read-only remit).

## Verdict

The page is coherent at desktop width in its calm state — cream shell,
one white table card, restrained badges — but four visual defects are
load-bearing:

1. **Every secondary/destructive button renders as a solid dark-green
   primary.** `.admin-shell .button { background:#10251d !important;
   color:#fff !important; border-color:#10251d !important }`
   (`index.css:7697-7703`) beats both the site-shell-only
   `.button-outline` rule (`:7962`, never matches — admin routes are not
   inside `.site-shell`, `App.tsx:269-278`) and `.modal-delete`'s red
   `!important` outline (`:5124-5127`, lower specificity). Pagination
   Prev/Next, modal Cancel/Close/Edit-shortlist, timeline actions and the
   detail-modal **Delete** are all filled `#10251d` with white text —
   visually identical to "Shortlist & Email". The destructive action has
   no distinct visual identity anywhere it appears as a `.button`.
2. **Status badges are not legible as coloured text.** The badge puts the
   raw status hue on a 10%-tint of itself (`Applications.tsx:148-158`):
   Reviewing is 1.99:1, Shortlisted 2.31:1, Hired 2.09:1 (computed, §9.3) —
   all far below WCAG AA 4.5:1 for 11px text. The intended dot
   (`<span className="status-dot">`, `:156`) has **no CSS rule anywhere**,
   so no dot renders; the badge is a pale pill whose text is the only
   signal, in the worst-contrast colours on the page.
3. **On any viewport under ~820px the primary actions are off-screen.**
   The table is `min-width:820px` (`index.css:3906`) inside an
   `overflow-x:auto` wrapper (`:3901`), and Actions is the last column.
   There is no sticky column, scroll hint, or card fallback, so View /
   status / Delete require ~500px of un-signposted horizontal scrolling —
   compounded on mobile by a second nested horizontal scroller on
   `.admin-main` (`AdminLayout.tsx:270-275`).
4. **The detail modal's tab bar does not fit a phone.** Four tabs
   ("Overview / Details / Resume & Files / Role assessment",
   `Applications.tsx:996-1021`) in a non-wrapping, non-scrolling flex row
   (`index.css:4991-5007`) need ≈440px against ≈298px available at 390px
   viewport (overlay padding 20×2 + tab padding 26×2). Tabs wrap to
   uneven two-line heights or clip against `overflow:hidden` on
   `.modal-content` (`:4946`), and "Role assessment" is the casualty.

Secondary visual issues (detailed below): duplicated status
representation (badge + uncoloured `<select>` in adjacent columns),
unlabelled icon-only buttons whose meaning is hover-`title`-only, helpers
in `text-slate-400` at 2.45:1 in the ShortlistModal, a "—" assessment pill
at 2.39:1, 32px row targets, timeline dots that are transparent for most
event types, native `window.confirm`/`alert()` as the only delete/error
visual, empty+error states rendering together, and three stacked
generations of CSS overrides (radius 16→3→18px, button colours flipped
three times) whose net effect differs from what any single block says.

## 1. Area summary

| Area | Verdict | Headline evidence |
|---|---|---|
| List / header / filters | PARTIAL | Clean desktop rhythm; placeholder-only search label, 13px inputs (iOS zoom), no sticky header |
| Table layout | PARTIAL (FAIL <820px) | 8 cols, min-width 820, no sticky Actions/scroll hint; status shown twice (badge + select) |
| Status controls | PARTIAL | Badge contrast fails (2.0–3.9:1); dot unstyled; row select disabled-state only; modal select has no busy state at all |
| ShortlistModal | PARTIAL | Good grouping, but unassociated `<label>`s, slate-400 help text (2.45:1), footer buttons both solid dark (see §1) |
| Detail modal / tabs | PARTIAL (FAIL mobile tabs) | No status in header; tabs overflow at 390px; active tab is mint-bg + blue-text mishmash; blank fields render as empty labelled rows |
| Assessment column | PARTIAL | Now wired server-side; "—" pill 2.39:1 reads as disabled; colour-only state + unexplained `✓ 8/10` |
| Resume actions | PARTIAL | Desktop card is fine; no wrap on mobile, filename/button squeeze; failures are `alert()` |
| Delete flow | FAIL (visual) | Native confirm only; row trash is hover-red-only, modal Delete renders dark-green like primary; no busy/undo/success feedback |
| Empty / error / loading | PARTIAL | First-load error shows banner **and** "No applications found"; no retry/clear-filters; notice renders behind open modal |
| Mobile | FAIL | Table scroll-off-screen actions, tab overflow, double horizontal scroll, 32px targets, 13px inputs |

## 2. Table and list layout

Structure: header bar (`Applications.tsx:415-418`) → error banner →
status-notice → filters (`:443-486`) → table card (`:501-709`) →
pagination (`:711-731`). Column order: Candidate, Position, Location,
Applied, Status, Footprint, Role assessment, Actions (`:504-512`).

**Header.** Title 24px/800 navy (`index.css:3713-3718`) with a teal count
pill ("N total", `:3762-3769`: 13px `#087568`-blue text on 8% teal).
Legible, but the count is the *unfiltered* total while the table shows a
filtered page — at a glance it reads as the result count for the current
view (C8 §8 noted the totals machinery; visually there is no
"showing X of Y" line anywhere, and pagination disappears entirely at one
page, `:711`).

**Filters.** Search (`flex:1; min-width:260px`, `:3832-3853`) + status
select + footprint select in a wrapping flex row (`:3827-3831`). Three
visual problems:

- No visible labels. Search is placeholder-only ("Search by name, email,
  position…" — placeholder text truncates in the baseline screenshot and
  vanishes on typing); the status select's first option "All Statuses"
  doubles as its label; only the footprint select has an `aria-label`
  (`Applications.tsx:477`), none has a visible one. Three controls, three
  different labelling conventions, none visible.
- All three controls are forced 13px (`index.css:3850,3863`) — below the
  16px threshold that prevents automatic zoom-on-focus on iOS Safari.
- Heights land at ~41px (12px padding + 13px text) — acceptable, but the
  selects' native chevron + 14px padding make "All footprint states"
  wide; at tablet widths the row wraps to 2+1 with ragged left edges.

**Table frame.** White card, 1px `--line` border, radius is 18px after
three override generations (14px `:3900` → 3px `:5484` → 18px `:7455` —
the last wins; nothing in the file says so locally). Header row: 11px
uppercase letterspaced `#5f6e82` on `#e9ece6` (final value `:7459-7461`;
the intermediate `--bp-paper-deep` layer at `:6379-6382` is dead).
`t`head is not sticky — with 20 rows per page the column labels scroll
away immediately. No sort affordances (uppercase headers that look
sortable in most admin tables, but nothing is clickable).

**Candidate cell** (`:518-530`): name 14px/700 navy (`:3933-3937`), then
email/phone as 12px grey links with 12px icons (`:3938-3954`, colour
#5f6e82 = 5.20:1 ✓). No `overflow-wrap` on the email link — a long
address stretches the cell and pushes the table wider; the name is not a
button/link, so the only way into the detail modal is the 32px eye icon
at the far right of the row (see Actions). There is no row click handler.

**Position / Location / Applied** (`:531-548`): position title 600 +
raw `yearsExperience` string at 12px grey with no label ("itself" reads
as a stray sub-line). Location stacks city/country over timezone with
12px icons, 1.6 line-height (`:3963-3967`) — fine at desktop. Applied is
`white-space:nowrap` "MMM d, yyyy" (`:3968-3971`, `:547`) — no time, no
relative age; for a hiring queue, "today / 3d ago" would scan better, but
as-is it is at least tabular and unbreakable.

**Footprint cell** (`:552-614`, CSS `:4240-4284`): a vertical stack of up
to four `white-space:nowrap` 11.5px pills (visited / proceeded /
downloads / blocked) plus a hesitant caption and a text-only "Timeline"
button (`padding:0`, ~16px tall target, `:4494-4505`). Rows with rich
footprints are 3–4× taller than empty ones, so the Status/Applied columns
zig-zag vertically down the page and row-start alignment is lost. Pills
use OS emoji/text glyphs (✓ ⚠ ↓ 🔒, `:564,585,591`) in a UI that
otherwise uses Lucide icons exclusively — the 🔒 renders as a full-colour
emoji at 11.5px, visually louder than everything around it. The
`.hesitant-row` warm-tint wash exists (`index.css:4506-4511`) and is used
by ReferralsAdmin but **never applied here** (grep: no `hesitant-row` in
Applications.tsx), so hesitant candidates get only the small amber pill.

**Status duplication.** The Status column shows a coloured badge
(`:549-551`), and the Actions cell (~180px later, same row) shows an
uncoloured white `<select>` with the same value (`:664-695`). Two
representations of one fact, in different visual languages, 200px apart.
The select's text colour is plain navy (`:4000-4009`) — it does not adopt
the status hue, so the colour the admin scans down the Status column is
not the colour of the control they actually change. When the status is
Shortlisted, a third control (pencil, `:655-663`) appears mid-row and
shifts the select/trash right — row widths in the Actions column are not
constant, which reads as layout jitter while scanning.

**Actions cell** (`:646-704`, CSS `:3972-4012`): Eye (32×32), optional
Pencil (32×32), status select (~34px tall), Trash (32×32), `gap:8px`, no
wrap. All icon buttons are `title`-only (`:651,659,699` — no
`aria-label`; `title` is hover-only and inconsistently announced). At
rest, Trash is visually identical to Eye (same grey border/icon); the
destructive red appears only on hover (`:3995-3999`) — i.e. never on
touch. 32px is below the 44px coarse-pointer convention used elsewhere in
this codebase (`index.css:10449-10450` sets 44px floors for locale/nav
controls on coarse pointers, but no such rule covers `.action-btn`).

**Pagination** (`:711-731`, CSS `:4013-4023`): centred Prev / "Page X of
Y" / Next. Both buttons are `button button-sm button-outline` — which,
per Verdict §1, render as solid dark-green 46px blocks in admin (the
small/outline rules are `.site-shell`-scoped, `:7957-7969`, and admin is
not in `.site-shell`). Disabled state is the global `.button:disabled`
(`opacity:.65`, `:10361-10367`) — visible but subtle on dark green. No
first/last or numbered pages; at 1 page the whole control vanishes,
leaving the header count as the only scale cue.

## 3. Status controls and the ShortlistModal

**Row select.** Changing it fires a native `window.confirm` (except
Shortlisted → modal; `:666-686`). Visually the confirm is the browser's,
unbranded, centred — the only "modal" in this flow that cannot be
styled. While `updatingStatus`, only the select disables
(`.admin-table select:disabled {opacity:.6}`, `:3761`); Eye/Pencil/Trash
stay live. On success the row merges in place and an `.admin-status-notice`
banner appears at the top of the page (`:427-441`, tones in
`index.css:3782-3823` — success/warning/neutral are well differentiated,
6.8–7.5:1). But the banner renders above the filters: if the admin has
scrolled to row 18, the confirmation is off-screen and the only evidence
is the badge colour change (the 2:1-contrast badge, §9.3).

**Detail-modal select has none of this.** The footer select
(`:1201-1211`) carries class `status-select status-select-lg` —
`status-select-lg` has no CSS rule anywhere (grep: zero matches), and the
select has no `disabled` prop and is not inside `.admin-table`, so even
the disabled opacity rule cannot reach it. It changes status (with
candidate email) on a single change event, with no confirm, no spinner,
no busy state — and the resulting status notice pops up *behind* the
still-open modal (`:427-441` is page-level), so the email-sent/failed
outcome is invisible until the modal closes. Visually, the most
consequential control in the modal is a plain white dropdown identical to
the row selects, sitting adjacent to Delete (see §6).

**ShortlistModal** (`:1383-1584`, width 640px via `.shortlist-modal`
`:6206-6208`, shares `.modal-content` chrome):

- *Advancement notice* (new shortlists only, `:1478-1487`): Tailwind
  emerald box (`border-emerald-200 bg-emerald-50`, emerald-900/800 text =
  8.65:1 / 6.77:1 ✓). This is the best-labelled warning surface on the
  page — and it is written in a different styling system (Tailwind
  utilities) from everything around it (legacy CSS classes), radius
  `rounded-lg` vs the modal's final 18px.
- *Next-step box* (`:1489-1528`): slate-50 panel containing an orphan
  `<label>` ("Next step (optional…)", `:1491-1493`) that wraps no control
  and has no `htmlFor`, followed by two real fields whose labels likewise
  have no `htmlFor`/id pairing (`:1496-1499, 1514-1517`). Clicking the
  visible label does not focus the input; screen readers get three
  unassociated labels. Inputs are `px-4 py-3` (~46px tall ✓) with
  `focus:ring-blue-500` — a blue ring that matches neither the teal
  `--blue:#087568` nor the dark-green primary buttons.
- *Help text* under both fields is `text-xs text-slate-400` (`:1508,1524`)
  = **2.45:1 on slate-50** for the two sentences that explain what blank
  means ("Blank = use the app-wide default", "Overrides the app-wide room
  link for this candidate only"). The most decision-relevant microcopy in
  the modal is its least legible text.
- *Notify checkbox* (`:1530-1547`): the whole card is the label (good tap
  surface), but the box itself is 16px and the card's `hover:bg-slate-50`
  is invisible-on-touch. In edit mode the checkbox is checked by default
  while the backend never emails on a no-op save (C8 §2.2) — the button
  then reads "Save & Email Candidate" (`:1570-1573`) over a dark-filled
  button whose sibling "Cancel" is *also* dark-filled (Verdict §1):
  primary and cancel are photographically identical except for the label.
- *Error* (`:1471-1476`) is an `.admin-alert` at the top of the body —
  no `role="alert"`, no focus move; on a short viewport it may render
  above the fold of the scrollable body.
- *Stacking*: opened from the detail modal, two `.modal-overlay`s stack
  (both `z-index:100`, `:4937`); separation is DOM order only. Clicking
  the top overlay closes only the ShortlistModal (good), but both
  backdrops are the same rgba blur, so the detail modal behind reads as a
  dimmed page rather than a parent dialog. The form has no flex-column /
  `min-height:0` chain (`:1469-1580` vs `.modal-content` flex at
  `:4944-4949`), so on short viewports the footer (Cancel/Shortlist) is
  the element at risk of clipping at the 90vh cap — the Timeline modal
  avoids this with an explicit `max-height:60vh` body (`:4555-4558`), the
  ShortlistModal and ApplicationModal do not set one.

**Timeline modal** (`:735-862`, adjacent surface audited here because it
shares the chrome): rows are dot + head + meta (`:4512-4558`). The dot
colour classes exist only for `visit`/`click`/`proceed` (`:4533-4539`);
`statusChanged`, `assessmentStarted/Completed`, `download`, `blocked`,
`techCheckCompleted`, `applicationSubmitted` get
`footprint-timeline-dot--<event>` with **no rule** → transparent 10px
circle, i.e. the most important events (status change, assessment) have
invisible markers while visits get green dots. Meta lines embed the raw
user-agent (`:817-822`) in 11.5px grey with no wrap rule — a long UA
overflows the modal on mobile. Device is conveyed by 📱/💻 emoji
(`:813-816`) plus text (the text saves it). Footer buttons ("Reach out
to {firstName}" mailto + Close, `:832-859`) are again two dark-filled
`.button`s (Verdict §1) in a non-wrapping flex row (`:5119-5123`) that
can overflow a 320px modal.

## 4. Detail modal and tabs

Chrome: header (name + position pill + 34px close, `:984-994`, CSS
`:4951-4990`), tab bar (`:996-1021`), scrolling body, footer
(`:1199-1230`). The modal is 720px max, `max-height:90vh`,
`overflow:hidden` with `.modal-body{overflow-y:auto}` (`:5012-5015`) —
header/tabs/footer stay pinned while the body scrolls. That part is
right.

**Header context gap.** The header shows name + position pill only. There
is no status badge and no applied date at the top of the modal (applied
date is footer-right, 12px grey, `:1227-1229`; status is the footer
select). An admin who opens a candidate to check "where are we?" must
look past the tabs to the footer's dropdown — the answer to the modal's
primary question is in its least prominent element, in plain navy text.

**Tabs.** Native `<button>`s, no `role="tablist/tab"`, no
`aria-selected`, no arrow-key pattern (`:997-1020`). The active style is a
cascade accident: `.modal-tabs button.active{color:var(--blue);
border-bottom-color:var(--blue)}` (`:5008-5011`) layered over
`.modal-tabs button.active{background:var(--mint); color:var(--navy)}`
(`:4166-4169`) — different properties from both rules survive, so the
active tab is mint-filled, blue-text, blue-underlined: three signals, two
colour systems. Inactive tabs are grey text on white. On mobile the bar
overflows as computed in the Verdict (no `flex-wrap`, no `overflow-x`,
no shrink rules beyond defaults) — "Role assessment" wraps or clips.

**Overview tab** (`:1024-1102`, CSS `.info-grid/.info-item` `:5029-5055`):
two-column label/value grid, 11px vertical rhythm, hairline separators.
Labels are 10px uppercase `#8f9eb3` = **2.72:1** — fails AA for any text
size, and at 10px it is the smallest text on the page. Every field renders
its row even when empty (`education`, `englishProficiency`, etc. are
unconditional spans, `:1051-1075`): a blank value shows a label over
nothing. LinkedIn/Portfolio rows are conditional (`:1076-1099`) — two
behaviours for missing data in one grid. Values are 13px navy; email/
phone links (`inline-flex`, no wrap rule) can overflow a 320px
single-column grid cell. No status, footprint, or assessment summary
appears in Overview despite those being the columns the admin just
scanned — the modal makes them re-navigate via tabs/footer.

**Details tab** (`:1104-1136`, `.detail-text` `:5068-5078`): role-answer
prompts are bare `<strong>` (`:1111`) while answers sit in cream boxed
paragraphs — the *prompt* (what was asked) is visually subordinate to the
*answer*, and consecutive Q/A pairs have no divider, so long answers blur
into the next prompt. Skills always renders its box (even if empty);
Experience/Cover Letter render only when non-blank (`:1123-1134`) — again
two empty-state behaviours in one tab. `pre-wrap` is preserved ✓.

**Footer** (`:1199-1230`, CSS `:5110-5131`): `space-between` with the
status row (select + conditional Edit-shortlist + Delete) left and
"Applied <date>" right. All three row buttons are dark-filled (Verdict
§1) except Delete's text is also forced white by the same rule — Delete,
Edit, and the pagination-style primaries are indistinguishable. At
≤720px the footer stacks (`:5178-5181`) and the applied date drops below
the controls, fine — but the stacked row keeps `flex` nowrap, and
select + Edit + Delete at 320px is tight.

## 5. Assessment column and assessment tab

**Column** (`:615-645`, CSS `:4285-4325`). Now populated (server attaches
summaries since C8 fix, `index.ts:2954-2961`). States:

- completed → green pill `✓ {score}/{max}` (e.g. "✓ 8/10"). No word
  "score", no percent (the detail tab has %, `:1256-1261`) — the ✓+fraction
  must be decoded from the column header. Green `#1c7a3d` on `#e8f4ec` =
  4.76:1 ✓.
- in_progress → amber pill "In progress" (`#96650d/#fdf0d9` = 4.48:1 —
  a hair under AA for 11.5px).
- new → grey pill "Not started" (`#6b7480/#eef0f3` = 4.15:1 ✗ AA).
- no row → "—" in a borderless pill (`#9aa1ab/#f4f5f7` = **2.39:1**).
  This is the *majority* state for any list containing pre-shortlist
  candidates, and visually it reads as a disabled/broken chip rather than
  "not applicable yet". It is also semantically different from "Not
  started" (new) in a way the colours barely separate — two flavours of
  grey at 11.5px.
- Track label under the pill (`:629-638`, `.assessment-track-label`
  11px `#64748b` = 4.76:1 ✓) is good, but suppressed when `track==="none"`
  — so a synthetic tech-check-only completion (detail tab shows system
  specs, C8 §3 caveat) shows "—" in the column while the tab shows
  content: column and modal disagree about whether anything happened.

State is text-labelled, not colour-only ✓ — the failure is purely the
contrast of the two grey states and the "—" presentation. The row has no
click-through to the assessment tab (the eye opens Overview; the
assessment badge is a `<span>`, not a button) — an admin who spots a
"✓ 9/10" must open the modal and switch tabs.

**Assessment tab detail** (`:1172-1196` + `AssessmentDetailView`
`:1236-1381`, CSS `:4326-4447`): the strongest visual surface in the file.
Score box (min-width 72px, green tint, 16px value at 4.79:1 ✓, percent
below), uppercase slate section heads, MCQ option cards with correct =
green wash/border, picked = blue wash/border, both = darker green;
✓/✗/○ marks coloured by role; "Candidate's answer" tag at 11px
`#0369a1` (5.57:1 ✓). Issues are at the edges:

- `.assessment-picked-label{margin-left:auto; flex-shrink:0}` —
  on a narrow modal the option text yields to an unshrinkable tag and
  the line wraps under it raggedly; the option row has no `flex-wrap`.
- "No answer recorded" / unanswered italic is `#94a3b8` = 2.56:1
  (`:4433-4437`) — explanatory text at fail contrast.
- System-spec grid uses an inline style (`minmax(220px,1fr)`,
  `:1279-1295`) — works (1 col on mobile, 2 on desktop) but is the only
  inline-layout island in the modal; `dt` is slate-500 14px, `dd`
  wraps anywhere ✓.
- Empty state reuses the resume tab's `.no-resume` block and FileText
  icon (`:1185-1191`) for "No role assessment submitted" — a document
  icon for a test that was never taken, and the copy ("after the
  candidate is advanced and submits it") doesn't describe the
  tech-check-only synthetic case (C8 §3).
- Loading in-tab fetches on every modal open even if the admin never
  visits the tab (`:922-952` effect runs on mount) — invisible cost, but
  the tab also shows a spinner-to-empty flash on open if they do visit
  it immediately.

## 6. Resume actions

Tab (`:1138-1170`, CSS `.resume-info/.no-resume` `:5079-5109`): a cream
card, 32px blue FileText, filename (14px/600), "Uploaded with
application" in slate-500, and a Download button
(`button button-blue` → dark-green filled per Verdict §1, so it reads as
the modal's primary action even though it is a file download). No file
size, type, or date is shown (the API payload has only filename/path) —
the admin downloads blind. The card is `display:flex` with no wrap
(`:5080-5087`): icon + text block + button in one row. On a 320px modal
the filename (often long, unbreakable) and the button compete; the text
block has no `min-width:0`, so the button can be pushed partially out of
the card. The empty state is centred, 48px icon in `text-slate-300`
(#cbd5e1 on white ≈ 1.5:1 — decorative, acceptable) with slate-500 copy
✓. The button busy state swaps the icon for a spinner and adds a leading
space in " Downloading..." (`:1152-1157`) — a 1-character layout shift.
Failures are `alert("Failed to download resume")` (`:977`, server reason
discarded — C8 §5; visually the browser alert over the modal). There is
no resume affordance in the row at all: an admin who wants the CV must
know to open the modal and find the third tab.

## 7. Delete flow (visual)

Two entry points, both visually weak:

- **Row trash** (`:696-702`): 32px, grey at rest, red only on hover
  (`:3995-3999`). Identical rest-state to the adjacent View (eye) button,
  8px away, with a status dropdown between them. On touch there is no
  hover, no label (title-only), and no colour coding — the destructive
  action is camouflaged next to its safest neighbour.
- **Modal Delete** (`:1220-1225`): intended red outline
  (`.modal-delete{color:#ef4444!important; border-color:#fecaca!important}`,
  `:5124-5127`) but overridden by `.admin-shell .button{...!important}`
  (`:7697-7703`, higher specificity) → renders as a solid dark-green
  filled button with white text, indistinguishable from "Edit
  shortlist" beside it and from the primary actions in the ShortlistModal.
  This is the single most dangerous visual bug on the page: the
  irreversible action is dressed as the confirm action.

Confirmation is native `window.confirm` naming only the candidate
(`:364-367`) — no email/role disambiguation, no typed confirm, no
undo. There is no busy state on either trash button (double-fire
possible, C8 §6), no success feedback (row vanishes; header total stays
stale; if the last row of page N>1 is deleted the empty state replaces
the table and the pagination inside the non-empty branch unmounts,
stranding the admin — C8 §6, still true), and errors are generic
`alert()` (`:384-386`). Nothing on screen ever says "deleted".

## 8. Empty, error, and loading states

States present (`:420-441` banner/notice, `:488-498` loading/empty):
spinner card (90px padding, blue `Loader2` 32px), empty card
(48px FileText in `#c1cedc` ≈ 1.60:1 decorative ✓, heading 17px navy,
13px grey copy `:3884-3896`).

- **Error + empty simultaneously (still unfixed).** On first-load failure
  `applications` is `[]`, so the red banner (`:420-425`) renders *and* the
  empty branch renders "No applications found / Try adjusting your
  filters" (`:493-498`). A server outage photographs as an empty database.
- **Stale-data-under-banner.** On later failures the previous rows/total
  remain with no stale marker and no Retry button (fetch never clears
  state, `:214-251`). The banner is dismissless and undated — the admin
  cannot tell if the rows below are current.
- **Empty state has no recovery.** No "Clear filters" button, identical
  copy whether filters are active or the table is truly empty
  (`:494-498`), and the spinner→empty transition on every debounced
  keystroke replaces the whole table (layout thrash; no skeleton).
- **Status notice placement.** `.admin-status-notice` is well-styled
  (tone pills, dismiss X at `:433-439` — but the X's hit area is ~22px:
  16px icon + 3px padding, `:3809-3820`, no visible focus style of its
  own beyond the global outline). It renders above the filters while the
  triggering control is in a row or behind a modal (see §3) — the one
  piece of feedback that tells the admin whether the candidate email
  actually sent is the easiest to miss.
- **Errors are `alert()` in four places** (status `:352`, delete
  `:384-386`, timeline `:407`, resume `:977`) — blocking, unstyled,
  and (except status) discarding the server's message. In the
  ShortlistModal the alert appears over the modal the admin is trying to
  fix. Focus management throughout: opening a modal does not move focus
  into it, Tab cycles the page behind, Escape closes nothing (AdminLayout
  explicitly *refuses* to act on Escape when a modal exists,
  `AdminLayout.tsx:163-167`, and the modals add no handler of their own),
  and no modal has `role="dialog"`/`aria-modal`. The global
  `:focus-visible` outline (3px teal, `:427-430` + `:10346-10351`) is
  genuinely good — but it outlines controls in the hidden page behind the
  modal.

## 9. Mobile (≤720px) and cross-cutting visual system

### 9.1 The shell at small widths

`AdminLayout` compensates for the old CSS conflict with JS: below 720px
`matchMedia` collapses the sidebar to a hidden-until-toggled horizontal
strip and stacks `.admin-main` (`AdminLayout.tsx:132-156,223-277`).
Residual visual problems in the current tree:

- `.admin-main` gets inline `overflowX:"auto"` (`:273`) *and* the table
  wrapper has its own `overflow-x:auto` — two nested horizontal
  scrollers; swiping on the table can scroll the page container instead.
- The nav toggle is a Logout-styled pill with a bare 15px Menu/X icon
  (`:199-211`) sitting beside Logout — two similar pills, one labelled,
  one icon-only, at 40px height (`.admin-logout-btn` padding 8px 14px,
  `:8347-8363`). When open, the strip shows 10 nav items in a horizontal
  scroll with group labels hidden — discoverability is poor but functional.
- The stale baseline screenshot
  (`AUDIT/screenshots/baseline-local-admin-applications-settled.png`)
  shows the pre-fix state: 238px sidebar + squeezed main at narrow width,
  filters stacked full-width, "0 total" pill under the title. The JS fix
  addresses the squeeze; the screenshot is retained here only to show the
  failure mode the cascade created (see §9.4).

### 9.2 Page-level mobile

- Header bar stacks (`:5182-5186`) ✓. Filter group wraps: search goes
  full-width, selects share/drop rows ✓-ish, but 13px font triggers iOS
  focus zoom (§2).
- Table: min-width 820px in a ~350px viewport — roughly Candidate +
  half of Position visible; Status/Footprint/Assessment/Actions are
  300–500px of sideways scroll away with no shadow, fade, or hint.
  Padding stays 15px/18px per cell (no mobile density reduction), so the
  horizontal journey is long. Row action targets remain 32px.
- Pagination buttons are 46px dark blocks (§2) — comfortable targets,
  alarming appearance (they look like primary CTAs).
- Modals: overlay padding 20px at all widths (`:4938`) — at 360px the
  modal is 320px wide before its own 26px side paddings; header/footer
  stack at ≤720 (`:5178-5181`), info-grid goes 1 column (`:5171-5173`) ✓,
  but tabs (§4), resume row (§6), assessment option rows (§5), timeline
  footer (§3), and the ShortlistModal footer are not adapted. `safe-area`
  insets are unused anywhere in modal chrome (the codebase knows the
  pattern — `env(safe-area-inset-bottom)` at `:10400` — just not here).

### 9.3 Contrast ledger (computed, WCAG 2.x relative luminance)

Badge text is 11px bold; AA normal-text threshold 4.5:1 applies (11px is
not "large scale" text).

| Context | Colours | Ratio | Verdict |
|---|---|---|---|
| Status badge — New | #6366f1 on #eff0fe (10% tint) | 3.95:1 | ✗ |
| Status badge — Reviewing | #f59e0b on #fef5e7 | 1.99:1 | ✗✗ |
| Status badge — Shortlisted | #10b981 on #e7f8f2 | 2.31:1 | ✗✗ |
| Status badge — Rejected | #ef4444 on #fdecec | 3.29:1 | ✗ |
| Status badge — Hired | #22c55e on #e9f9ef | 2.09:1 | ✗✗ |
| Assessment — completed | #1c7a3d on #e8f4ec | 4.76:1 | ✓ |
| Assessment — in_progress | #96650d on #fdf0d9 | 4.48:1 | ~✗ (hairline) |
| Assessment — new ("Not started") | #6b7480 on #eef0f3 | 4.15:1 | ✗ |
| Assessment — none ("—") | #9aa1ab on #f4f5f7 | 2.39:1 | ✗✗ |
| Footprint — visited / clicked / blocked | greens/blues/reds | 4.76 / 6.89 / 6.63:1 | ✓ |
| Footprint — hesitant / none | #96650d / #6b7480 | 4.48 / 4.15:1 | ~✗ |
| Info-grid labels (10px) | #8f9eb3 on white | 2.72:1 | ✗✗ |
| Muted body text | #5f6e82 on white | 5.20:1 | ✓ |
| Track label / score value | #64748b / #15803d | 4.76 / 4.79:1 | ✓ |
| Alerts & notices | red/amber/green sets | 5.91–7.47:1 | ✓ |
| ShortlistModal help text | slate-400 #94a3b8 on #f8fafc | 2.45:1 | ✗✗ |
| Assessment "no answer" italic | #94a3b8 on white | 2.56:1 | ✗✗ |
| Empty-state icon | #c1cedc on white | 1.60:1 | decorative ✓ |

Border tints (`${color}40`, `:153`) are 25%-alpha hairlines — invisible
as separators at any contrast; the pill edge relies on the 10% fill.

### 9.4 Cascade strata (why the page looks accidental in places)

`index.css` is append-only stratified: base admin styles (`:3700-5200`),
"SWIFTJOB 2026 editorial" (`:5193-5563`, radius→3px at `:5487`), "final
audience overrides" (`:6348-6403`, radius 3px again at `:6387`), a
bp-ui layer (`:7244-7983`, radius→18px at `:7467`, admin button colour
at `:7697`), the "new admin shell" (`:8306-8418`), and Wave polish
(`:10330+`). Net computed values (radius 18px, thead `#e9ece6`,
`.button` dark-green-filled, `.button-blue` dark-green via *two*
independent `!important` rules `:7697` and `:7740`) are the residue of
order+specificity, not of any one block's intent. Dead rules that mislead
a reader (and a future editor): `.status-dot` (absent), `.status-select-lg`
(absent), `ASSESSMENT_STATUS_COLORS` (`Applications.tsx:39-43`, defined,
never referenced), `.hesitant-row` (unused on this page),
`.site-shell` button variants (unreachable from admin), the first
`.modal-tabs button.active` (`:4166`). Any fix in this file should be
appended as a new, scoped block rather than edited into a stratum.

### 9.5 Motion and focus

- `.button:hover{transform:translateY(-2px)}` (`:10353-10356`, guarded
  for `:disabled`) — pagination and modal-footer buttons physically lift
  on hover; in the modal footer that means Cancel/Delete jitter under the
  cursor. Reduced-motion guard exists (`:10417-10427`) ✓, but the global
  reduce block (`:5555-5562`) also caps `.animate-spin` duration to
  ~0ms, freezing every loading spinner on reduced-motion systems.
- Focus outlines are strong and consistent (§8) — the one accessibility
  element that fully works; modal focus containment is the gap, not
  visibility.
- No dark-mode adaptation: `.admin-shell` hard-codes light surfaces
  (`background:#efede6` at `:8308`, white cards, `#10251d` buttons) with
  no `prefers-color-scheme` rule anywhere in the file (grep: none). Acceptable
  for an ops surface if deliberate; currently it is accidental — the
  Tailwind dark: classes the ShortlistModal *doesn't* use would be the
  mechanism if wanted. Needs decision, §Needs decision.

## FIXABLE_NOW — exact edits (not applied; read-only cycle)

All items are frontend-only (CSS/JSX in `index.css` /
`Applications.tsx`), single-purpose, and need no backend or product
decision. Suggested implementation is append-a-scoped-block for CSS
(§9.4), not edits inside old strata. Suggested darker badge text colours
below were computed to ≥4.6:1 on their existing 10% tints.

1. **Un-darken secondary admin buttons (the Delete/Cancel bug).**
   Append after `index.css:7697-7703`:
   `.admin-shell .button.button-outline{background:#fff!important;
   color:var(--bp-ui-ink)!important; border-color:var(--bp-ui-line)!important}`
   and `.admin-shell .button.modal-delete{background:#fff!important;
   color:#b91c1c!important; border-color:#fecaca!important}` (specificity
   0,3,0 beats `:7697`'s 0,2,0), plus
   `.admin-shell .button.modal-delete:hover{background:#fef2f2!important}`.
   Also define the missing small size for admin:
   `.admin-shell .button.button-sm{min-height:38px;padding:0 14px}`.
   Result: pagination/Cancel become white outlines, Delete becomes the
   only red-outlined button in the modal, primary (Shortlist/Download)
   stays dark. Verify at `Applications.tsx:711-731,1199-1225,1550-1579`.
   *This is the highest-value single CSS block available; it also
   de-risks §7 without touching flow.*
2. **Status badge: legible text + a real dot.** In
   `Applications.tsx:31-37` keep hues for fill/border/dot but render text
   in computed darker steps (New `#595cd9`, Reviewing `#935f07`,
   Shortlisted `#0a7854`, Rejected `#bf3636`, Hired `#147638` — each
   ≥4.6:1 on its tint): split `STATUS_COLORS` into fill + text maps, or
   set `color` from a new `STATUS_TEXT_COLORS`. Append CSS:
   `.status-badge{gap:6px} .status-dot{width:7px;height:7px;border-radius:50%;flex:0 0 auto}`
   (the class the markup already emits at `:156`). Remove or use
   `ASSESSMENT_STATUS_COLORS` (`:39-43`) while there.
3. **Grey-state contrast.** Append:
   `.assessment-badge-new{color:#475569;background:#eef0f3}` (7.58:1 on
   white-equivalent… on its fill ≈6.9:1),
   `.assessment-badge-none{color:#5f6e82;background:#f4f5f7}` and render
   the no-row state as plain text "Not started" instead of a pill `—`
   (`Applications.tsx:640-644`), reserving pills for real states.
   Same bump for `.footprint-badge-none` and `.footprint-badge-hesitant`
   text to `#7c4a03`-family (≥4.5:1 on `#fdf0d9`). And
   `.assessment-unanswered{color:#52627a}` (§5: 2.56:1 → ≥5.6:1).
4. **Modal labels contrast + size.** `.info-item label{color:#5f6e82;
   font-size:11px}` (2.72:1→5.20:1); ShortlistModal help text
   `text-slate-400`→`text-slate-600` at `:1508,1524` (2.45:1→~5.9:1 on
   slate-50); section microcopy in `AssessmentDetailView` slate-400/500
   instances audited in §5 likewise.
5. **Tabs that fit phones.** Append ≤720px block:
   `.modal-tabs{overflow-x:auto;flex-wrap:nowrap;scrollbar-width:none}
   .modal-tabs::-webkit-scrollbar{display:none}
   .modal-tabs button{white-space:nowrap;flex:0 0 auto}` — horizontal
   swipe with visible first-tab cue; alternatively (simpler, no scroll):
   `flex-wrap:wrap` + smaller padding. Add `role="tablist"`,
   `role="tab"`, `aria-selected` at `:996-1021` in the same pass, and fix
   the double active-style accident by restating one active rule in the
   appended block (blue underline, no mint fill).
6. **Touch targets on coarse pointers.** Append
   `@media (pointer:coarse){.action-btn{width:40px;height:40px}
   .modal-close{width:40px;height:40px}
   .footprint-timeline-btn{min-height:36px;padding:6px 2px}
   .admin-status-notice button{min-width:36px;min-height:36px}}`
   (mirrors the existing coarse-pointer precedent at `:10449-10450`).
   Desktop density unchanged.
7. **Resume card wraps.** Append ≤640px:
   `.resume-info{flex-wrap:wrap} .resume-info>div{min-width:0}
   .resume-info h4{overflow-wrap:anywhere} .resume-info .button{margin-left:auto}`
   and show the button full-width under 480px. JSX: drop the leading
   space spinner label (`:1157`) to avoid the 1-char shift.
8. **Modal flex chain (footer-clip insurance).** Append:
   `.modal-content .modal-body{flex:1 1 auto;min-height:0}
   .shortlist-modal form{display:flex;flex-direction:column;min-height:0;flex:1}`
   so body scrolls and footer pins at 90vh on short screens, matching
   the Timeline modal's existing `max-height:60vh` behaviour
   (`:4555-4558`). Also `.modal-overlay{padding:12px}` under 480px.
9. **Inputs: 16px on touch (no iOS zoom) + real labels.** Append
   `@media (pointer:coarse){.filter-input,.filter-select,.status-select,
   .shortlist-modal input{font-size:16px}}`. JSX: add `id`+`htmlFor`
   pairs in ShortlistModal (`:1496-1507,1514-1522`), delete or associate
   the orphan label (`:1491-1493`), add `aria-label` to search input
   (`:447-453`) and to all three row icon buttons + row status select
   (`Status for ${fullName}`) at `:648-695` (title retained for hover).
10. **Dialog semantics + Escape (minimum viable).** Add
    `role="dialog" aria-modal="true" aria-label={...}` to the three
    `.modal-content` divs (`:738,985,1447`) and a per-modal Escape
    keydown (ShortlistModal already has the `submitting` guard to reuse,
    `:1407-1409`; AdminLayout's handler at `:162-174` already refuses to
    steal Escape when a modal is open, so no conflict). Focus-trap is
    item 13 (Needs decision) — this item is labelling + dismiss only.
11. **Detail header status + context (JSX, trivial).** Render
    `<StatusBadge status={application.status}/>` beside the position pill
    (`:988-989`) and move/applied-date duplication: keep footer date, add
    it to header sub-line. One component already exists (`:145-160`).
    Also apply `hesitant-row` in the row map (`:517`):
    `className={app.footprint?.hesitant ? "hesitant-row" : undefined}`.
12. **Status-consistent select colour (JSX attr + CSS).** Add
    `data-status={app.status}` to row + modal selects (`:664,1201`) and
    append rules colouring the select's text/border from the darkened
    text palette of FIXABLE 2 — the control finally matches the badge it
    sits beside. (Merging badge+select into one control is §Needs
    decision; colour-matching is the honest interim.)
13. **Empty/error recovery UI.** Render empty state only when `!error`
    (`:493-498`); add Retry to the banner (bumps a reload tick in the
    fetch deps, `:213-251`) and "Clear filters" in the empty state when
    search/status/footprint is active (resets the three states; page
    already resets via `:209-211`). Distinct copy for truly-empty vs
    filtered-empty. All within `:415-498`.
14. **Delete affordance (visual half of C8 §6).** With FIXABLE 1 the
    modal Delete reads red; additionally: add `deletingId` busy state
    disabling both trash buttons + modal Delete with a spinner swap on
    the clicked one (mirror `updatingStatus` `:192,265`), separated from
    the Edit/primary group in the footer by `margin-left:auto` on the
    delete. Native-confirm replacement remains a product decision (§Needs
    decision) — this item only makes the existing flow unmistakable.
15. **Footprint glyphs → Lucide + timeline dots.** Swap ✓/⚠/↓/🔒 spans
    (`:564,585,591`) for `<Check>/<AlertTriangle>/<Download>/<Lock>`
    size 11 (already imported set at `:2-23` needs three additions);
    append dot-colour rules for the seven uncoloured event types
    (`--statusChanged`, `--assessmentStarted`, `--assessmentCompleted`,
    `--download`, `--blocked`, `--techCheckCompleted`,
    `--applicationSubmitted`) reusing badge hues, and
    `.footprint-timeline-meta{overflow-wrap:anywhere}` for UA strings.
16. **Assessment option wrap.** Append
    `.assessment-option{flex-wrap:wrap} .assessment-picked-label{margin-left:auto}`
    already auto — add `@media (max-width:560px){.assessment-picked-label{margin-left:22px}}`
    so the tag drops under the option text aligned with it instead of
    squeezing the first line.
17. **Table scroll affordance (CSS only).** Append a right-edge fade on
    the wrapper when scrollable content exists:
    `.admin-table-wrapper{background:linear-gradient(to right,#fff 92%,#e9ece6)}`
    is *not* sufficient alone — use the standard trick `:not(:has(...))`
    alternative: give the wrapper `box-shadow: inset -24px 0 24px -24px
    rgb(0 0 0/.25)` only under 900px via media query. It is a hint, not
    a fix; the structural fix is Needs-decision #1. Do not ship a
    sticky-Actions CSS hack without testing row-hover backgrounds
    (`:7463-7466`) — flagged, not listed as fixable-now.

## Needs decision (not FIXABLE_NOW)

- **Mobile table strategy.** Card-list transform (à la
  candidate-app-card) vs sticky first+actions columns vs column-priority
  hiding (hide Location/Applied <640px). Each is a design commitment
  affecting what an on-call admin can do from a phone; FIXABLE 17 is only
  a scroll hint. Related: whether `.admin-main` keeps its nested
  `overflow-x:auto` at ≤720px (`AdminLayout.tsx:273`).
- **One status control or two?** Badge (read) + select (write) duplication
  (§2) vs a single coloured select styled as the badge (FIXABLE 12 is the
  interim). Removing the badge column loses scannability; merging loses
  the at-a-glance column. Design call.
- **Delete confirmation surface.** Native confirm (current) vs styled
  modal with email/role disambiguation + typed confirm vs soft-delete +
  undo toast. Legal/retention questions from C8 §6 ride along; visual
  styling alone (FIXABLE 14) does not answer them.
- **Dialog focus management.** Trap + return-focus requires a component
  decision (hand-rolled vs Radix/shadcn `Dialog`, which the repo already
  carries for other surfaces). FIXABLE 10 is the labelling floor.
- **Dark mode.** Admin is hard-coded light (§9.5) while the rest of the
  product has dark surfaces. Deliberate ops-surface choice or oversight?
  If wanted, token-level work across every stratum in §9.4 — not a
  toggle flip.
- **Table density/sort.** Sticky header, clickable sort, page-size
  choice, and replacing absolute dates with relative ages are IA choices
  that change the component's contract; listed here so they are decided
  once, not accreted per-row.

## Method & limits

Static visual audit: every claim is traced to cited lines in the current
tree; contrast figures were computed from the exact hex/rgba values in
`Applications.tsx`/`index.css` with a WCAG luminance script (tint blends
computed at the stated alpha over white, and over the actual card
backgrounds where material). Negative claims (`.status-dot` and
`.status-select-lg` have no CSS rule; `.hesitant-row` unused on this
page; no `prefers-color-scheme` rule; `ASSESSMENT_STATUS_COLORS`
unreferenced) were established by grep over
`artifacts/swiftjob-systems/src`. No browser session, login, build, or
screenshot refresh was performed (read-only remit; the one available
Applications screenshot predates the current AdminLayout — §9.1), so
runtime layout outcomes that depend on real data lengths (longest email,
filename, UA string, footprint stack height) are reasoned from the CSS
constraints (`nowrap`, `min-width`, flex settings) rather than observed.
C8_10's functional findings are cross-referenced where they have visual
consequences; server-side behaviour was not re-audited except where a
visual claim depended on it (assessment summaries, `App.tsx` shell
nesting).
