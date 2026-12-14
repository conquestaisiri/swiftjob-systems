# C9_11 — Admin ops visual audit: Jobs / Mail / Campaigns / Contacts / Referrals / Rewards (2026-12-14)

Read-only **visual** audit. No code edited except this file. This is the visual
companion to `C8_11_ADMIN_OPS.md` (functional/payload audit of the same
surfaces); where C8 covered contracts and state machines, this file covers
what the admin actually sees: editors, pickers, tables, the import modal,
badges, empty/error/loading states, overflow, contrast, and controls that
look like they do something they do not.

Files traced:

- `artifacts/swiftjob-systems/src/pages/Admin/JobsAdmin.tsx`,
  `MailAdmin.tsx`, `CampaignsAdmin.tsx`, `ContactsAdmin.tsx`,
  `ImportModal.tsx`, `ReferralsAdmin.tsx`,
  `CandidateReferralRewardsAdmin.tsx`, `AdminLayout.tsx` (shared shell)
- `artifacts/swiftjob-systems/src/index.css` (admin blocks at
  3657–5178 plus later override layers at 5465, 6351, 7247–7744,
  7951–7983, 8307–8418, 8664–8682, 8911–8944 — the cascade matters, see §1.4)

Method: static source + CSS cascade tracing only. No authenticated browser
run was performed (no admin credentials in this audit), so no pixel
measurements are claimed; layout statements are structural (DOM nesting,
min-widths, nowrap, scroll containers) and contrast ratios were computed
from the exact hex values in the stylesheet (WCAG relative-luminance
formula, §8). Line numbers are to the tree as audited 2026-12-14.

Re-verified against C8_11 before writing (credit where fixed since):

- Expired jobs are now filtered out of the Mail picker
  (`MailAdmin.tsx:157-159`) and the Campaign destination picker
  (`CampaignsAdmin.tsx:474-479`) — C8-11-03 is fixed in current source.
- JobsAdmin save/delete/toggle now check 401 and surface `data.error`
  (`JobsAdmin.tsx:674-679, 698-705, 740-745`) — C8-11-02's handling gap is
  closed (the remaining visual issue there is native `alert()`, §1.5).
- The contacts importer now sends the extended fields
  (`ImportModal.tsx:334-340`) and `contactRepository.importMany` stores
  city/country/source/notes/referredBy/jobTitle/meetingUrl
  (`workers-api/src/repositories.ts:1277-1305`). The *visual* honesty
  problem remains in a different shape: those fields are stored but nowhere
  displayed in the Contacts UI (§5.2).

## Verdict

**CONDITIONAL FAIL (visual).** The admin is one coherent-looking system at
desktop width — same table, badge, modal and button classes everywhere —
but the coherence is skin-deep. The load-bearing visual defects are:

1. **Counts that look identical but measure different things** — Contacts
   chips mix a server total with current-page counts in the same pill row
   (`ContactsAdmin.tsx:295-329`); Referrals chips recompute over the
   filtered subset (`ReferralsAdmin.tsx:1152-1181`); every page header
   flashes "0 total" during load and on error.
2. **Controls that promise what they do not do** — Mail's "Send test to me"
   only fills a field (`MailAdmin.tsx:215-224, 615-622`); the language
   selector is inert yet green-checked (`:334-342`); recipient chips and
   the "Outreach stream" chip look interactive but are static
   (`:448-461, 467`); the import dropzone accepts no drops
   (`ImportModal.tsx:394-416`); the picker footer promises "Add N" for a
   count the search filter silently reduces (`MailAdmin.tsx:1030-1037`).
3. **False-empty and double states** — a failed load renders the error
   banner *and* the "No … yet" empty panel; filtered-to-zero results in
   Contacts/Referrals announce "No contacts/referrals yet" with no way back.
4. **Small grey text below AA contrast** throughout the editors and hints
   (`#8f9eb3` at 11px = 2.72:1, slate-400 hints = 2.56:1, "Not visited"
   badges = 4.15:1, nav group labels = 2.22:1 — §8).

| # | Severity | Finding |
|---|----------|---------|
| V-01 | **High** | Mail picker "Add N to recipients" counts hidden selections the search filter excludes from the actual add |
| V-02 | **High** | Referral ContentEditor shows editable global values before the per-referral seed loads; Email tab has no preview at all; preview omits `{referredBy}` substitution |
| V-03 | **High** | False-empty states: load-error + empty panel together; search/filter-zero announced as "No contacts/referrals yet"; Contacts empty is a bare `<p>` with no recovery |
| V-04 | **High** | Misleading counts: page-local chips presented as totals (Contacts, Referrals); header totals flash 0 during load/error; Rewards stats render real-looking $0 on error |
| V-05 | Medium | Hint/help text below AA contrast (`.opt` 2.72:1, slate-400 2.56:1, dropzone small, campaign preview caption 2.65:1) |
| V-06 | Medium | Tables: 820px floor + nowrap badges/dates push Actions off-screen with no scroll cue, no sticky header or first column; narrow screens get nested horizontal scrollers |
| V-07 | Medium | Misleading inert controls: test-send, locale check, chips, dropzone, phantom "set a default below", paused-campaign Copy/Open, single-option Remote select |
| V-08 | Medium | Icon-only actions are `title`-only (no aria-label, no touch label) at 32px, with the Eye icon meaning three different things across screens |
| V-09 | Medium | Every editor modal discards edits on overlay click and on Cancel with no unsaved-changes guard; Cancel/Close stay live while saving |
| V-10 | Medium | Save errors render at the top of long scroll bodies while Save sits in the pinned footer — the failure is off-screen at the moment of clicking |
| V-11 | Medium | Native `confirm/prompt/alert` dialogs break the visual system (incl. Contacts referral conversion via two `prompt()`s) |
| V-12 | Medium | Badge semantics overloaded: `status-live` = Live *and* Sent, `status-pending` = Expired *and* Pending, `status-hidden` = Hidden *and* Paused; footprint cells stack up to four badges + emoji glyphs |
| V-13 | Low | Labels in Jobs/Campaign/Referral/Content editors are not associated with their inputs (no `htmlFor`/`id`); `.job-editor-help` has no CSS at all |
| V-14 | Low | Modal footers inconsistent: pinned (Jobs/Campaigns/Content) vs scrolling inside the body (Import, Edit-referral); timeline modal has two stacked padded bodies |
| V-15 | Low | Import modal: badges cover 5 columns while 12 are detected/stored/displayed in preview; Import button enabled with 0 rows; stored rich fields invisible in Contacts table |
| V-16 | Low | Focus visibility only defined for `.button`; custom buttons/chips/tabs/timeline buttons have no `:focus-visible` rule |
| V-17 | Low | Referrals batch-count input inherits 42px search padding inside a 92px box; copy-link has no success feedback; timeline labels every unknown event "Visited the page" |
| V-18 | Low | Rewards: disabled Payout select unexplained; row-edit errors appear in a page-top banner far from the row; identical stat-card icons |

---

## 1. Shared system (all six surfaces)

### 1.1 Tables

- `.admin-table { min-width: 820px }` inside
  `.admin-table-wrapper { overflow-x: auto }` (`index.css:3897-3907`).
  Several columns force the real width well past 820px: header cells and
  `.date-cell` are `nowrap` (`:3918, 3970`), `.footprint-badge` is `nowrap`
  (`:4259`), `.click-at` is `nowrap` (`:6345`). On a laptop the admin main
  column is roughly 1,100px, so Campaigns (10 columns, one of them a
  300px break-all URL cell, `CampaignsAdmin.tsx:624-631`) and Referrals
  (8 columns plus a stacking footprint cell) scroll horizontally by
  default — with **no scroll affordance** (no shadow, fade, or sticky
  first/last column), so the rightmost **Actions** column, the column you
  came for, starts off-screen.
- No sticky header on any admin table (no `position: sticky` on
  `.admin-table thead`; the only sticky admin element is the content
  editor's tab bar, `:4174-4181`). On long tables (Contacts paginates at
  25, Referrals and Rewards are unbounded) the column labels scroll away.
- Long unbroken strings have no containment: no `overflow-wrap` on
  table cells, so a long email (`ContactsAdmin.tsx:458-462`,
  `ReferralsAdmin.tsx:1357-1376`), referral code, or UA string stretches
  its column instead of wrapping. The one mitigation in the codebase is
  Campaigns' inline `wordBreak: "break-all"` on the UTM cell — applied
  nowhere else.
- Row heights are wildly uneven within single tables: Campaigns UTM rows
  run 3–4 lines while stat cells are one line; Referral footprint cells
  stack badge + hesitant label + blocked badge + timeline button
  (`ReferralsAdmin.tsx:1417-1472`). Scanning becomes vertical zig-zag.
- On narrow screens the layout gets **two nested horizontal scrollers**:
  `AdminLayout` sets `overflowX: "auto"` on `<main>` itself under 720px
  (`AdminLayout.tsx:268-278`), and the table wrapper scrolls inside it.
  Page-level and table-level sideways scrolling fight each other; the
  same inline style masks component overflows (`.search-wrapper`
  `min-width: 260px`, `index.css:3837`) instead of fixing them.

### 1.2 Badges

One badge system, three meanings:

| Class | Jobs (`JobsAdmin.tsx:920-934`) | Campaigns (`:660-664`) | Referrals (`:1386-1391`) |
|---|---|---|---|
| `status-live` (green) | Live | Live | **Sent** |
| `status-pending` (yellow) | **Expired** | — | Pending |
| `status-hidden` (grey) | Hidden | **Paused** | — |

An admin moving between these screens in the same sidebar learns green =
"good/active?" for two, and yellow = "warning" for both an expired job
(needs attention) and a fresh referral (needs sending). Text labels differ,
so this is not a colour-only failure, but the hue vocabulary is
contradictory. Footprint badges add a second, incompatible system
(visited green `✓`, hesitant amber `⚠`, clicked blue, blocked red `🔒`,
none grey) rendered with text glyphs/emoji while the rest of admin uses
Lucide icons; emoji render differently per platform and are announced
literally by screen readers. In the Contacts footprint cell the clicked
badge sits in a separate branch (`ContactsAdmin.tsx:520-532`) while in
Referrals it nests inside the visits branch (`ReferralsAdmin.tsx:1446-1453`)
— the same data reads as two different badge stacks on two screens.

### 1.3 Buttons and icon actions

- Row actions are 32×32px icon buttons (`.action-btn`, `index.css:3977-3989`)
  — under the 44px comfortable target — labelled **only** by the `title`
  attribute (Jobs `:942-968`, Campaigns `:668-704`, Referrals
  `:1476-1508`, Contacts `:541-552`). No `aria-label` on any of them (grep:
  the only aria-labels in Campaigns/Referrals are modal-close and the
  batch input). Touch users get no label at all; keyboard users get a
  tooltip that may or may not become the accessible name.
- The Eye icon means three things: publish/hide in Jobs (`:948-952`),
  "Featured" on/off in the job editor (`:479-484` — featured is not
  visibility), and "edit this referral's page & email" in Referrals
  (`:1494-1500` — an edit action wearing a view icon, next to a Pencil
  that edits details, so the pair reads as view/edit-details).
- Feedback idioms differ per screen for the same verb: Campaigns copy
  swaps icon to a check for 1.6s with no text (`:531-541, 674-678`);
  Referrals copy gives **no feedback at all** on success
  (`ReferralsAdmin.tsx:1118-1125`) and falls back to a `window.prompt`
  showing the URL as editable text. Jobs delete is disabled for *all*
  rows while any row is busy (`JobsAdmin.tsx:962`) but Edit is never
  disabled, so a job can be opened for editing mid-toggle from a stale
  snapshot.
- `:focus-visible` is styled only for `.button` (`index.css:728-731`).
  `.action-btn`, `.stats-chip`, `.admin-tab`, `.mail-mode-btn`,
  `.modal-close`, `.footprint-timeline-btn` define hover but no focus
  style (V-16) — keyboard position is invisible on most row actions.

### 1.4 Cascade fragility (why colours here are hard to reason about)

The admin look is decided by stacked override layers rather than one
definition: `.button-blue` is defined three times (`:749`, `:5256`,
`:7740`), `.admin-table thead th` three times (`:3908`, `:6379`, `:7459`),
`.modal-content` border-radius four times (`:4943`, `:5487`, `:6387`,
`:7467`), and a blanket `.admin-shell .button { background:#10251d
!important }` (`:7697-7703`) sits under `.site-shell .button.button-outline`
(`:7962-7966`). The end state today is *readable* (primary = near-black
ink 16.10:1 on white text, outline = sage `#49634b` 6.63:1, thead =
`#5f6761` on `#e9ece6` ≈4.89:1 — all pass), but any editor touching the
first definition of a class will change nothing and conclude the rule is
dead. Flagged as maintenance risk, not a visual defect in itself.

### 1.5 Native dialogs

Delete/send/revert confirmations and result messages use
`window.confirm`, `window.prompt` and `alert` throughout: Jobs
(`:687-691, 708, 750`), Campaigns (`:513-517, 525, 537-540`), Contacts
(`:144-148, 192-197, 248-252`, results via `alert` at `:234-236,
270, 609`), Referrals (`:846-847, 868-872, 992-994, 1035-1040,
1082-1087`, alerts at `:861, 890, 1059, 1106-1108, 1112, 1144`). They
render in the OS/browser chrome, unrelated to the modal styling around
them, and in one case — Contacts "add to referrals" — the *primary data
entry* for referrer name and job title is two sequential browser
`prompt()`s (`ContactsAdmin.tsx:199-210`), where cancelling the second
discards the first answer. One alert also promises something the UI
cannot show: after a partial referral send it says failures are "in the
list" (`ReferralsAdmin.tsx:1107`) but no failed row is highlighted or
filtered.

### 1.6 Modals (shared)

- Every editor modal closes on overlay click (`JobsAdmin.tsx:229`,
  `CampaignsAdmin.tsx:254`, `MailAdmin.tsx:941`, `ImportModal.tsx:370`,
  `ReferralsAdmin.tsx:306, 525, 1528`) and on Cancel, with **no
  unsaved-changes guard** — the ContentEditor even tracks a `dirty` ref
  (`ReferralsAdmin.tsx:256`) but uses it only for seed syncing. A slip
  click on the dimmed backdrop discards a full job editor. Cancel/Close
  are also not disabled while a save is in flight (Jobs `:241-243,
  554-560`; Campaigns `:415-421`; ContentEditor `:436-442`), so an admin
  can close mid-save and the completion reload lands behind a closed
  modal.
- Modal padding never shrinks on small screens: overlay 20px +
  body/header/footer 26px sides leave ≈228px of content at 320px wide
  (`index.css:4938, 4956, 5013, 5115`). The job grid collapses to one
  column at 640px (`:4923-4927`) but the chrome around it does not.
- Footer placement is inconsistent (V-14): in Jobs/Campaign/Content
  editors the footer is a sibling of the scrolling body and stays pinned;
  in `ImportModal` (`:492-517` inside `.modal-body` opened at `:384`)
  and `EditReferralModal` (`:691-713` inside the body-form opened at
  `:539`) the footer scrolls away with content.

## 2. Jobs

Table side is the best in admin: Live/Expired/Hidden partition with
counts duplicated in header, tabs and badges consistently
(`JobsAdmin.tsx:596-602, 761-767, 802-838`), and the filtered-empty state
is the only one with a recovery button ("Clear filter",
`:865-874`). Remaining visual issues:

- **Editor errors are off-screen when they occur (V-10).** The error
  banner renders at the top of the scrolling `.modal-body`
  (`:247-253`); the Save button lives in the pinned footer. Submitting
  from the bottom of the ~18-field editor inserts the error above the
  fold of the scroll area — the modal appears to do nothing. Same
  pattern in Campaigns (`:273-278`) and both Referral editors
  (`ReferralsAdmin.tsx:338-343, 541-545`).
- **Labels are decorative (V-13).** No `htmlFor` anywhere in
  `JobsAdmin.tsx` (grep: 0) and no input `id`s; clicking a label does not
  focus its field, and the required `*` (`#c43b3b`, 5.20:1 — passes) has
  no "required" legend. The helper class `.job-editor-help` used five
  times (`:376, 410, 420, 451, 541`) **has no CSS rule anywhere in
  `src/`**, so help text inherits body size/colour and competes with —
  rather than whispers under — its label.
- **Auto-generated textarea labels** read "required Qualifications",
  "software Tools", "hiring Process" (`:207-212` inserts a space before
  each capital), each trailed by "(one per line)" in 11px `.opt` grey at
  2.72:1 (§8).
- **Status toggle shows a state you cannot select.** The button reads
  "Expired" (styled already-off) when a live job is past expiry
  (`:453-470`), but it is a two-state isActive toggle: clicking "Expired"
  hides the job and the label becomes "Hidden". There is no hint that
  Expired is derived from the date field two rows up. The Featured
  toggle next to it uses Eye/EyeOff (`:472-486`) — see §1.3.
- **Work arrangement is a one-item `<select>`** ("Remote" only,
  `:311-326`): a dropdown affordance with exactly one choice reads as a
  broken control. Department is the opposite mismatch — a text input
  with a datalist (`:283-294`) that looks like a picker but accepts
  anything, with browser-variable rendering.
- **Stale slug chip.** The modal header shows the *original* slug
  (`:237-239`) while the Slug field below is editable and auto-syncs
  from the title until touched (`:158-160, 272-275`); after touching the
  slug, title edits stop syncing with no visual difference. Header and
  field can disagree for the whole edit.
- **Cents fields explain themselves badly at width.** "Salary minimum
  (cents)" placeholders like "e.g. 300000 = $3,000.00" (`:408, 418`)
  truncate inside the input on narrow screens — the one field where the
  unit trick most needs the full text.
- Header count (`:761-767`) renders "0 total · 0 live · 0 expired ·
  0 hidden" during initial load and on load error, above the spinner /
  empty panel (V-04).
- The editor is a single unbroken scroll of ~18 fields + 8 textareas
  with no grouping or jump nav; Save's icon is a Briefcase (`:569`)
  where every other editor's save uses Pencil/Check/FileUp or nothing —
  trivial, but part of the pattern that each modal was dressed separately.

## 3. Mail

- **Test send does not send (V-07).** "Send test to me"
  (`:615-622`, Mail icon) only *fills* the recipients box
  (`fillTestRecipient`, `:215-224`). The clarifying hint exists
  (`:590-596`) but sits under the label, while the button verb says
  *Send*. It also exists only in custom mode — switching to Referral
  invite makes the whole test block vanish.
- **Checklist theatre.** Two of the four pre-send items are hard-coded
  `ok: true` (`:334-342`): "Outreach unsubscribe attached automatically"
  and "Language en-US — saved on this device only" both render with the
  green check. A green tick for a language that is explicitly *not sent
  with the message* (`:494-498`) reads as "ready", the opposite of the
  hint two panels above. Conversely the Send button stays enabled
  (dark ink on white) while checklist rows show red ✗ for missing role /
  subject / body (`:671-690` disables only on recipients) — the button
  looks ready exactly when the checklist says it is not, and the
  resulting error appears in a banner at the top of the page
  (`:384-389`), far from the button.
- **Chips that aren't chips.** Recipient pills (`:448-461`) mimic
  removable-tag UI but are inert text; the "+N more in the list above"
  pill is styled identically. The "Outreach stream" label in the Message
  hint (`:467`) reuses `.recipient-chip` and looks like a selectable
  stream filter; it is a static noun.
- **Picker modal (V-01).** Header subtitle reads "{loaded} with email ·
  {selected} selected" (`:953-955`) where "loaded" is just the first
  100-row page — presented as a database total. Worse, the footer button
  says "Add {selected.size} to recipients" (`:1030-1037`) but the handler
  adds only selections present in the *currently filtered* list
  (`filtered.filter(i => selected.has(i.id))`, `:1033`): select 5,
  type a search that hides 2, click "Add 5" — 3 arrive, no message says
  so. The picker's empty state (`:983-987`) shows the same "No
  {source} with an email address found" for a failed load (error banner
  also rendered above it), for an empty database, and for a search with
  no hits — three different situations, one sentence, no clear-search.
  "Load more" (`:1005-1019`) sits at the bottom of the same scroll area
  as the list it extends (`.picker-modal .modal-body` ends up
  `max-height:46vh` from the later rule at `index.css:8664-8669`,
  overriding the 62vh at `:4721`), so it is discoverable only by
  scrolling to the end of 100 rows. Rows have no `min-width:0`/
  `overflow-wrap` on `.picker-info` (`:4751-4763`), so a long email can
  push past the modal edge.
- **Delivery summary panel** (the newest Mail surface) uses one icon
  colour (`--blue`) for bounces, complaints and suppression alike
  (`:367-373` + `index.css:3740`), so severity is text-only; "Delayed"
  uses a (non-spinning) `Loader2` glyph (`:371`), which reads as
  perpetually loading. Its load-error state is a grey `.admin-panel-hint`
  with `role="status"` (`:360-363`) — an error dressed as information,
  identical in style to the loading line above it. The 7 stat cards in a
  4-column grid leave a ragged second row on desktop and stack four rows
  tall at ≤760px, pushing the composer below the fold.
- **Result panel** (`:695-747`) renders up to 100 result rows in an
  unbounded list (no max-height/scroll, unlike the 160px-capped
  recipient chips), and prints any server `code` as a raw tag
  (`:731-733`) — an internal-looking label in admin-facing UI.
- Inline recipient validation (`:407-433`) is the good pattern the rest
  of the page should copy: specific, adjacent to the field, capped at
  4 lines shown + "And N more".
- The job select lists titles only (`:548-552`); the Campaigns picker
  shows "Title — Department" (`CampaignsAdmin.tsx:359-364`). Two
  same-role-VA listings are indistinguishable here.

## 4. Campaigns

- **Paused rows keep live controls (V-07).** Copy-link and the ↗
  "Open landing page" actions render identically for `isEnabled=false`
  rows (`:668-688`); only the badge text changes to "Paused" (in the
  grey class shared with Hidden jobs, §1.2). A copied link to a paused
  campaign 404s — the UI gives no hint at copy time.
- **Two destinations, two URLs.** The UTM column shows the full
  public-origin URL with UTM params as plain (unclickable) text
  (`:624-631`), while the ↗ icon opens a *relative* `/campaign/<slug>`
  with **no UTM params** (`:680-688`). Both present as "the link";
  they go to different origins/attribution. In the editor the URL
  preview (`:405-411`) uses the production-origin fallback — in any
  build without `VITE_FRONTEND_URL` set, the preview confidently shows
  swiftjob.online as "Your ad destination".
- **Destination column fails silently.** Titles resolve through a map
  built only from currently-live jobs (`:453-456, 474-479`); a deleted
  or expired destination falls back to the raw slug (`:634-636`) with
  the same styling as a real title — no warning colour or icon that the
  campaign CTA now lands on the generic careers page. The editor's
  disabled placeholder option (`:353-358`) at least names the problem,
  but as a greyed-out selected option it also reads as a broken control,
  and its long text truncates inside the closed select.
- The UTM cell's `wordBreak: break-all` + 300px max-width makes every
  row 3–4 lines tall (§1.1); conversion subtext under CTA clicks
  (`:640-654`) adds a second ragged line type. The editor's channel and
  slug help paragraphs are 11px `.opt` grey (2.72:1) wrapping 4–5 lines
  in a half-width column, making the name/slug/channel row uneven
  (`:306-345`).
- "Live/Paused" in the editor is a text pill (`.admin-toggle`,
  `index.css:8931-8944`) styled like a status badge, not a switch —
  indistinguishable at a glance from the non-interactive badges in the
  table behind it.
- Empty state (`:582-590`) has icon/heading/copy but no CTA, and on
  load-error renders *under* the error banner while the header still
  claims "0 total" (V-03/V-04).

## 5. Contacts + Import modal

### 5.1 Contacts list

- **The empty state is one bare sentence.** `<p>No contacts found.</p>`
  inside `.admin-empty` (`:405-408`) — no icon, no heading, no
  clear-search/import action — and it is shown identically for an empty
  database, a search with no hits, a footprint filter with no hits, and
  a load error (with the error banner stacked above it). The search box
  keeps its query, invisible in the message.
- **Chips with two denominators (V-04).** The "All" chip shows the
  server total while Visited/Hesitant/Blocked count only the current
  25-row page, all in identical pills (`:295-329`). "All 1,000 ·
  Visited 3" is the expected reading; the truth is "Visited 3 *on this
  page*". Re-clicking an active chip toggles it off (`:320-323`) with no
  pressed state to explain the toggle.
- **"Add all to referrals" is visually benign.** It sits in the filter
  row as a plain outline button (`:351-362`) although it converts the
  *entire database ignoring search* — the warning exists only in the
native confirm after the click (§1.5). It is also enabled at zero
  contacts.
- Name cell prints the name twice when `fullName` mirrors first+last —
  exactly what the import path stores (`:442-453` vs
  `repositories.ts:1270-1273`) — a big-font line over a grey duplicate of
  itself. Email/phone render as grey 12px text with 12px icons and no
  underline (`.candidate-contact a`, `index.css:3944-3951`): links that
  don't look like links. The address cell shows a MapPin icon even when
  the value is an em-dash (`:473-477`).
- Header/row checkboxes (16px, `index.css:4234-4239`) have no
  `aria-label`, and the header box never shows an indeterminate state
  for partial selection (`:416-422, 433-441`). Pagination appears only
  when `totalPages > 1` (`:560-580`) and its buttons are not disabled
  during reload. The Suspense fallback for the lazy ImportModal is a
  full-page spinner panel (`:585-595`) — clicking Import briefly
  replaces the page instead of opening a modal skeleton.

### 5.2 Import modal

- **Dropzone that cannot drop (V-07).** The dashed UploadCloud panel is
  a `<button>` that opens the file picker (`:394-416`); there are no
  drag/drop handlers anywhere in the file (grep: 0). "Choose an .xlsx
  file" button would be honest; a dropzone-shaped button is not.
- **Phantom instruction.** Under the column badges: "you can set a
  default below" (`:443-447`). There is no default-setting control
  anywhere below (§5.2 badges, paste box, footer). The sentence tells
  the admin to use UI that does not exist.
- **Badge panel understates the import (V-15).** Badges cover only the
  5 legacy columns (`:436-442`) while the parser detects 12, the payload
  now sends all 12 (`:334-340`), and the preview prints `jobTitle`
  (`:485`) — but phone/address/zip are never previewed, so the admin
  cannot verify the columns the badges claim, and city/country/source/
  notes/referredBy/meetingUrl land in storage that the Contacts table
  has no columns to show. "Detected" in the preview is thus partly
  unverifiable and partly invisible after import.
- **Import is clickable with nothing to import.** The button disables
  only while busy (`:501-515`); at 0 preview rows it reads "Import" and
  only *then* produces the error "No rows detected". Preview also
  re-parses on every keystroke of the paste box (`:266-270`), so the
  row count and button label tick upward mid-typing on partial lines,
  and switching file↔paste silently replaces the preview.
- Footer scrolls inside the body (V-14, §1.6) and Cancel stays live
  mid-import. The error banner uses one-off Tailwind red classes
  (`:387-389`) instead of `.admin-alert` — a fourth error style beside
  `.admin-alert`, the mail inline validations, and native alerts.
  Badge colours themselves are fine (found 5.21:1, unmapped 5.91:1,
  icon + text redundancy — §8).

## 6. Referrals

- **ContentEditor seed problem (V-02, the worst visual defect in this
  audit).** For a selected-referral edit, the editor opens immediately
  with the *global* content (`content={editorSeed ?? content}`,
  `:1646`; draft initialised from it, `:250`) while the per-referral
  seed fetches. Inputs are **not disabled** during this window (only
  Save is, `:445`); whatever is on screen looks like the referral's own
  content. If the admin types before the seed lands, the dirty guard
  (`:261-263`) stops the seed overwriting those fields — while Save
  later diffs against the fetched seed — so untouched fields can be
  silently saved as overrides that flatten the referral's customisation
  back to global values. The screen shows the wrong baseline, editable,
  with a spinner only on the Save button.
- **Preview gaps.** The preview box appears on Page and CTA tabs but
  shows Page fields (hero/intro/cta) that are not editable on the CTA
  tab (`:393-416`); the **Email tab has no preview at all** — subject,
  greeting, body and closing, the highest-risk copy in the system, are
  edited blind. Interpolation replaces only `{name}`, `{position}`,
  `{code}` (`:218-226`), so an intro using the documented
  `{referredBy}` (`:99`) previews literally while the live page
  substitutes it. The preview's CTA is a `<span>` styled as a button
  (`.shortlist-preview-link`, `index.css:6241-6253`) — a fake button.
- Tabs (`:325-335`) are bare buttons with no `tablist`/`tab` semantics,
  unlike the Jobs tabs which implement them (`JobsAdmin.tsx:797-800`) —
  two tab idioms in one admin. Field hints are `.opt` grey at 11px
  (2.72:1); labels unassociated (V-13). The "Reset selected to defaults"
  destructive action is a plain outline button identical in weight to
  Cancel (`:421-435`); its only warning is a native confirm inside the
  parent handler.
- **Table cells.** The Referral cell concatenates email · phone · city ·
  "Referred by …" into one wrapping grey line (`:1357-1376`); the
  Clicks cell labels any non-"mobile" device string "PC/laptop"
  (`:1400-1404`) and formats the timestamp with bare
  `toLocaleString()` (`:1409`) — the only non-`en-GB` date on these
  screens, so its format follows the admin's browser locale instead of
  the house style. The Timeline button (11.5px text-button,
  `index.css:4494-4505`) is a ~16px-tall target and exists only when a
  footprint object is present — "No activity" rows have no way to open
  the (empty) timeline. The Private link cell shows only the code;
  copying gives no feedback (§1.3).
- **Timeline modal.** Two separate `.modal-body` divs stack with double
  22px padding creating a visible seam mid-modal (`:1549, 1569`); every
  event that is not click/proceed is labelled "Visited the page"
  (`:1590-1595`), including blocked/download events, whose dot classes
  have no CSS rule (`index.css:4526-4539` defines only visit/click/
  proceed) — invisible dot, wrong label. Full UA strings render
  unwrapped in the meta line (`:1607-1612`). Empty timeline state is a
  small icon + sentence (`:1576-1579`) — acceptable — but a timeline
  *load error* is a native `alert` behind the modal (`:1143-1145`).
- **Filter/empty/count traps (V-03/V-04).** Search + status + footprint
  filters feed one `referrals.length === 0` branch that announces "No
  referrals yet — Add contacts on the Contacts tab…" (`:1309-1316`)
  even when the admin just searched for a name that doesn't match, and
  offers no link to the Contacts tab it names. Footprint chips count
  the filtered subset (`:1152-1181`) next to a header server total
  (`:1188`). The search icon is `Link2` (`:1232`) where Jobs/Contacts/
  Picker use a magnifier. The daily-limits strip is simply absent if
  its secondary fetch fails (`:794-796`) — no "unknown", Send looks
  unlimited. Load failures render error + "No referrals yet" together.
- **Batch-count input (V-17).** `className="filter-input
  batch-count-input"` (`:1277-1287`) inherits `.filter-input`'s 42px
  left padding (meant for a search icon that isn't there,
  `index.css:3846`) inside `.batch-count-input{width:92px}` (`:4136-4139`):
  the usable text box is ~36px, the "Send first N" placeholder
  truncates, and centred text sits off-centre. The selection bar also
  appears/disappears with layout shift on selection change, as in
  Contacts.
- Edit-referral modal hints are `text-slate-400` (2.56:1, §8), its
  error banner is the one-off Tailwind red style (`:541-545`), its
  footer scrolls inside the body (V-14), and its field order separates
  City from Address with Source between them (`:610-677`).

## 7. Rewards (`CandidateReferralRewardsAdmin.tsx`)

- **Zero is indistinguishable from error (V-04).** On load failure the
  page renders the error banner *and* a full stats row of zeros —
  "Tracked referrals 0 … Paid rewards $0" (`:67-73`) — plus the empty
  panel. $0 paid on error looks exactly like $0 paid in truth; for a
  money surface this is the worst place in admin for that ambiguity.
  The same pattern (header count 0 during load) affects Jobs/Campaigns.
- **Row selects explain nothing.** Payout is `disabled` until status is
  hired (`:74`) with no title, hint or lock icon — a greyed select that
  reads as broken. Status is always enabled, so the one invalid move
  (paid → rejected) is selectable, fails server-side, and the error
  appears in the page-top banner (`:67`) while the select snaps back in
  its row — for a long table the admin is scrolled at the row and sees
  only the snap-back. The green "Saved" flag lives 1.6s (`:57`) next to
  the payout select only, with no `aria-live`.
- **Money is rounded to whole dollars everywhere** (`money()`, `:18`):
  $80.50 displays as $81 in rows and totals, so the column looks exact
  while drifting from the sum of cents (same in Jobs' Referral column,
  `JobsAdmin.tsx:909`).
- All four stat cards use the identical `WalletCards` icon (`:69-72`),
  so Pending vs Paid vs counts rely entirely on text. The table's
  inline `<select>` editors save on change-event (no Save button), yet
  they share `.admin-table select`
  styling (12px, `index.css:3753-3761`) with nothing to signal
  "changes save instantly" except the transient Saved flag.
- The loading state replaces the *entire* page (header, Refresh,
  stats) with a spinner (`:63`), so Refresh reads as a page crash and
  back; there is no pagination — the list is unbounded.

## 8. Contrast (computed, WCAG AA thresholds: 4.5:1 normal text, 3:1 large)

| Pair (fg on bg) | Ratio | Verdict | Where |
|---|---|---|---|
| `#8f9eb3` on `#ffffff` (`.opt`, 11px) | **2.72** | FAIL | Jobs editor hints, Campaign slug/channel/UTM help, ContentEditor field hints |
| `text-slate-400` `#94a3b8` on white (12px) | **2.56** | FAIL | Edit-referral hints (`ReferralsAdmin.tsx:573,588,604`), picker-email secondary |
| `#8a97a8` on `#f4f2ec` (11px uppercase) | **2.65** | FAIL | Campaign URL preview caption (`index.css:8924-8930`) |
| `#8f9eb3` on `#faf9f5` (12px) | **≈2.6** | FAIL | Import dropzone subtext (`index.css:4816-4819`) |
| `#9aa1ad` on `#efede6` (11px) | **2.22** | FAIL | Admin nav group labels, all admin pages (`index.css:8380-8388`) |
| `#6b7480` on `#eef0f3` (11.5px, 600) | **4.15** | FAIL (normal text) | `.footprint-badge-none` — "Not visited" / "No activity" |
| `#96650d` on `#fdf0d9` (11.5px, 600) | **4.48** | FAIL (marginal) | `.footprint-badge-hesitant` |
| `#94a3b8` on `#ffffff` (11.5px) | **2.56** | FAIL | `.click-at` timestamps (`index.css:6341-6346`) |
| `#c1cedc` on `#ffffff` | 1.60 | Decorative* | `.admin-empty svg` icons — *acceptable only while purely decorative; the heading carries the meaning |
| `#5f6e82` on `#ffffff` | 5.20 | Pass | `.position-experience`, admin-stat labels |
| `#047857` on `#ecfdf5` | 5.21 | Pass | `status-live`, import found badges |
| `#854d0e` on `#fef9c3` | 6.38 | Pass | `status-pending` (Expired/Pending) |
| `#1c7a3d` / `#1d4f91` / `#a11c1c` badges | 4.76 / 6.89 / 6.63 | Pass | footprint visited/clicked/blocked |
| `#49634b` on white | 6.63 | Pass | Mail checklist green, outline-button sage |
| `#10251d` bg, white text | 16.10 | Pass | primary `.button` in admin shell |
| `#5f6761` on `#e9ece6` | 4.89 | Pass | table headers (final cascade layer) |

The pattern is consistent: body/table text passes; **every** secondary
hint, caption, timestamp and "none" badge fails. These are exactly the
texts an admin reads to decide what to do next.

## 9. Verified visually sound (no action)

- Jobs status tabs (real `tablist` semantics, `JobsAdmin.tsx:797-838`),
  counts agreeing across header/tabs/badges, and the filtered-empty
  "Clear filter" recovery — the reference implementation other pages
  should copy.
- Mail recipient validation block, mode toggle active fill, picker
  checkbox rows' hover/targets (16px aside), delivery-summary honesty
  copy ("does not confirm inbox placement", `MailAdmin.tsx:375-377`).
- Import mapped badges: icon + text + colour redundancy, both states
  pass contrast.
- Campaign conversion suppression at zero visits
  (`CampaignsAdmin.tsx:642-653`) and break-all URL containment.
- Rewards selects carry `aria-label`s (`:74`) — more than any other
  table editor in admin.
- Modal focus-visible ring on `.button` (3px outline,
  `index.css:728-731`) and input focus shadow in editors (`:4911`).

---

## FIXABLE_NOW

Frontend/CSS only, existing routes/APIs, no schema or product decisions.
Ordered by impact. (Items needing a decision are listed after the
checklist, mirroring the FIXABLE_NOW.md convention.)

- [ ] **F1 — Picker Add-count honesty (V-01).** In `PickerModal`
  (`MailAdmin.tsx:1033`), add `selected` items regardless of the current
  search filter (or disable/relabel: "Add N visible"), and label the
  header `X loaded · N selected` (`:953-955`). Add a "Clear search"
  action in the picker empty state (`:983-987`) and separate its
  load-error / no-data / no-match messages.
- [ ] **F2 — ContentEditor seed blanking (V-02).** While `!seedReady`,
  render field values empty/disabled with a loading row instead of the
  global `content` fallback (`ReferralsAdmin.tsx:1646, 250, 373-390`):
  pass `editorSeed ?? {}` and `disabled={!seedReady}` on inputs.
  Add an Email-tab preview (subject/greeting/body with the same
  interpolation) and teach `interpolatePreview` (`:218-226`) the
  documented `{referredBy}` token (`:99`); make the preview CTA a
  clearly inert styled span (dashed border + "button" caption) or a
  real `<button type="button" disabled>`.
- [ ] **F3 — Honest empty/error/loading states (V-03, V-04).** Suppress
  each page's empty panel while its error banner is showing (Jobs
  `:789-794`, Campaigns `:582-590`, Contacts `:405-408`, Referrals
  `:1309-1316`, Rewards `:74`); give Contacts a real empty block
  (icon + heading + "Clear search and filters" / "Import contacts"
  actions, distinguishing filtered-zero from database-empty); make
  Referrals' empty copy filter-aware with a "Clear filters" button and
  a link to `/admin/contacts`; hide header counts while `loading`
  (Jobs `:761-767`, Campaigns `:560`, Rewards stats `:68-73` — render
  skeleton/— instead of 0), and render Rewards stats as unavailable
  (not $0) when `error` is set.
- [ ] **F4 — Chip denominators (V-04).** Label Contacts chips "on this
  page" (`ContactsAdmin.tsx:295-329`) until per-filter totals exist;
  do the same for Referrals chips (`ReferralsAdmin.tsx:1166-1181`).
  Add `aria-pressed` to all stats chips.
- [ ] **F5 — Contrast pass (V-05, §8).** Darken `.opt` from `#8f9eb3`
  to ≥4.5:1 on white (e.g. `#5f6e82`, 5.20:1) — one token fixes Jobs,
  Campaigns and ContentEditor hints (`index.css:4890-4894`); replace
  `text-slate-400` hints in Edit-referral with `text-slate-600`
  (`ReferralsAdmin.tsx:573,588,604`); darken `.footprint-badge-none`
  text and `.click-at` (`index.css:4273-4276, 6341-6346`), the campaign
  preview caption (`:8924-8930`), dropzone small text (`:4816-4819`),
  and nav group labels (`:8385`). Define `.job-editor-help` (12.5px,
  `#5f6e82`) so the five Jobs help strings stop inheriting body text.
- [ ] **F6 — Misleading controls sweep (V-07).** Rename Mail's test
  button to "Fill my address" (or make it actually send a custom-mode
  test) (`MailAdmin.tsx:621`); drop the green-check from the locale
  checklist row or mark it neutral/info (`:340-342`); restyle recipient
  pills non-interactively (square, dashed border) and the "Outreach
  stream" hint as plain text (`:467`); rename the dropzone to a file
  *button* ("Choose spreadsheet…") or implement drag/drop handlers
  (`ImportModal.tsx:394-416`); delete the phantom "set a default below"
  sentence (`:444-447`); disable/warn Copy and ↗ for paused campaigns
  (`CampaignsAdmin.tsx:668-688`) with `title="Paused — link will not
  load"`; replace the one-option Remote `<select>` with static text
  (`JobsAdmin.tsx:311-326`); disable Mail Send when the checklist has a
  red row (missing role/subject/body), not only on recipient validity
  (`MailAdmin.tsx:671-679`).
- [ ] **F7 — Table overflow containment (V-06).** Add
  `overflow-wrap:anywhere` (or ellipsis + `title`) to
  `.admin-table td` text cells; add `position:sticky` to
  `.admin-table thead th`; add a right-edge scroll shadow on
  `.admin-table-wrapper`; drop `white-space:nowrap` from
  `.footprint-badge` and `.click-at` or raise their cell max-widths;
  cap the Campaigns UTM cell to 2 lines with ellipsis (full URL stays
  in Copy) (`CampaignsAdmin.tsx:625-631`); remove `overflowX:auto` from
  the narrow `<main>` inline style and fix `.search-wrapper`
  min-width instead (`AdminLayout.tsx:268-278`, `index.css:3837`).
- [ ] **F8 — Icon action labels (V-08).** Add `aria-label` mirroring
  every `title` on Jobs/Campaigns/Referrals/Contacts row actions;
  raise `.action-btn` to 36–40px; swap the Referrals per-row Eye to a
  Pencil-variant (e.g. `FilePen`/text "Page") and the Jobs Featured
  toggle icons to Star; add a visible "Copied" text state to Referrals
  copy-link matching Campaigns' check feedback
  (`ReferralsAdmin.tsx:1118-1125`).
- [ ] **F9 — Modal discard + error placement (V-09, V-10, V-14).**
  Guard overlay-click/Cancel in Jobs/Campaign/Content editors with the
  existing dirty tracking (confirm when dirty, or at minimum ignore
  overlay clicks while `saving`); disable Cancel/Close while saving in
  all three; move each editor's error banner into the pinned footer
  (above the buttons) or `scrollIntoView` the body top on error;
  move Import and Edit-referral footers outside the scrolling body to
  match Jobs/Campaigns (`ImportModal.tsx:492-517`,
  `ReferralsAdmin.tsx:691-713`); merge the timeline's two modal-bodies
  into one (`ReferralsAdmin.tsx:1548-1569`).
- [ ] **F10 — Label association (V-13).** Add `id`/`htmlFor` pairs in
  Jobs editor, Campaign editor, Edit-referral modal and ContentEditor
  (pattern already used for Mail locale/test,
  `MailAdmin.tsx:479, 587`); add `aria-label`s to Contacts/Referrals/
  Picker search inputs (Jobs search already has one, `:850`).
- [ ] **F11 — Import modal honesty (V-15).** Disable Import at 0
  preview rows (label "Import 0" stays truthful); preview phone/
  address/zip alongside name/email/jobTitle (`ImportModal.tsx:481-487`);
  extend the badge row to the 12 detected columns or state "5 columns
  are shown in Contacts; 7 more are stored" — copy-only honesty; use
  `.admin-alert` for its error banner (`:387-389`).
- [ ] **F12 — Small concrete bugs (V-16, V-17, V-18).** Remove the
  42px search padding from the batch-count input
  (`index.css:4136-4139` — add `padding-left:14px`); add
  `:focus-visible` rules for `.action-btn`, `.stats-chip`,
  `.admin-tab`, `.mail-mode-btn`, `.modal-close`,
  `.footprint-timeline-btn`; render timeline events by mapping unknown
  events to their raw name instead of "Visited the page"
  (`ReferralsAdmin.tsx:1590-1595`) and add the missing dot classes;
  title-case the auto-generated Jobs textarea labels (`:210-211`);
  give the Rewards disabled Payout select a `title` ("Mark hired
  first") and a per-row error slot; format money with cents
  (`CandidateReferralRewardsAdmin.tsx:18`, `JobsAdmin.tsx:909`);
  replace the four identical Rewards stat icons with distinct ones.
- [ ] **F13 — Badge vocabulary (V-12).** Rename the shared classes'
  usage per surface (e.g. referral `status-sent` green,
  job `status-expired` amber, campaign `status-paused` grey) — CSS-only
  additions reusing existing hex values, no design decision needed
  beyond naming.

Excluded from FIXABLE_NOW (need a product/backend decision, not just
code): replacing native `confirm/prompt/alert` with an in-app dialog
system (V-11 — worthwhile but a component decision); deciding whether
Contacts should gain columns for the 7 stored-but-invisible import
fields or whether import should stop storing them (V-15 backend half);
per-filter server totals for Contacts/Referrals chips (V-04 backend
half — the labelling half is F4); a real drag-and-drop implementation
vs the F6 button rename (owner's choice); sticky Actions column /
responsive card-transform for tables on phones (F7 contains overflow
but a card layout is a design decision); unifying the Eye/Pencil
action vocabulary beyond F8's swaps if a fuller icon system is planned.
