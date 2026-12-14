# C9.12 — Admin Settings & Activity Log — VISUAL audit (read-only)

Date: 2026-12-14 · Scope: visual only — card layout, field labels/hints, save
states, the daily-send gauge, the Activity Log table/filter/empty states, and
decorative or misleading controls. Files traced:
`artifacts/swiftjob-systems/src/pages/Admin/Settings.tsx`,
`…/Admin/ActivityAdmin.tsx`, the cascade blocks in
`…/src/index.css` (settings `:8601-8655`, alerts `:3770-3781`, buttons
`:701-755` + admin overrides `:7697-7710,7952-7978`, table `:3897-3932` +
`:7452-7466`, status badges `:4075-4094`, progress bars `:8496-8507`), and
`AdminLayout.tsx` for shell context. Functional/persistence findings live in
`C8_12_SETTINGS_ACTIVITY.md`; this pass does not re-litigate them except where
a visual signal misrepresents the underlying state.

Working-tree note: the daily-limit ceiling change (100 → 100,000, default 100)
landed during this audit as commit `7b520b3`; line refs below are to that
committed tree.

## Verdict in one paragraph

The two pages share one admin visual system (white cards, `.admin-count`
pills, `.admin-alert` banners, `.button` variants, `.admin-table`), but the
system is applied inconsistently enough that a sighted admin can be actively
misled in three places: a **successful save renders in the red error banner**
(§3.1 — the one-line-defect class is literally undefined), **failed Activity
rows render in muted grey** (the badge class for jobs `hidden`, §5.3), and the
**Activity header count and the Settings gauge both omit the denominator a
reader needs** (§2, §5.1). Around those sit a displaced, 2.5-second save
confirmation (§3.2), a cramped daily-limit input inheriting a search field's
42px left padding (§1.3), non-functional/decorative chrome (a `+` icon, pills
that look like counts, read-only cards dressed as editable ones, §6), and
hint text whose contrast genuinely fails (2.56:1, §1.4). Post-C8 fixes are
visible and credited where they landed (§7) — this pass is about what the
pages now *look* like, not a re-run of C8.

| # | Severity | Finding |
|---|---|---|
| C9-12-01 | **High** | Save-success banner renders red/error-styled (`.admin-alert-ok` undefined) |
| C9-12-02 | **High** | Save feedback appears at page top, away from both save buttons, and vanishes in 2.5s |
| C9-12-03 | Medium | Daily-limit input keeps `.filter-input`'s 42px search-icon padding inside a 110px box |
| C9-12-04 | Medium | Gauge shows no denominator, no at-limit state, and is a ~0% sliver at raised limits |
| C9-12-05 | Medium | Activity "failed" badge is grey (`status-hidden`); "ok" badge is job-semantics green (`status-live`) |
| C9-12-06 | Medium | Activity pill count vs the hard 200-row window: filtered/total ambiguity, no "showing" caption |
| C9-12-07 | Medium | Any Refresh/filter change unmounts the whole table into a full-page spinner card |
| C9-12-08 | Low | Field hints at 2.56:1 and card hints at 3.86:1 contrast; thead labels at 4.36:1 |
| C9-12-09 | Low | Decorative/misleading chrome: `+` icon, count-pineapple pill, read-only cards, hardcoded-domain link |
| C9-12-10 | Low | Activity Details column is raw JSON with `word-break: break-all`; Target column mixes three data types |
| C9-12-11 | Low | Unfiltered empty state: plain-<p> title, unconstrained paragraph, unlinked "Overview" reference |

---

## 1. Settings — card layout, fields, labels, hints

### 1.1 One long column, save buttons at the ends of the scroll

Five `.settings-card`s stack full-width down `.admin-main`
(`Settings.tsx:249-393`; card chrome `index.css:8602-8608`: white, 1px
`#e4e1d6`, radius 14, padding 22, margin-bottom 18). Card 2 ("Next step
flow") holds eight fields and its save button (`:344-357`) sits after all
eight — on a laptop viewport the admin editing `roomLink` (field 1) or
`roomNote` (field 8) must scroll the whole card to reach the only way to
commit it. There is no sticky save bar, no top-of-card save, and no
unsaved-changes indicator of any kind: both Save buttons are enabled
whenever the page has loaded (`:284`, `:347`), changed or not, so neither
card visually distinguishes *clean* from *dirty*. Two independent forms
share the page, so an admin can edit both, save one, and the other still
looks exactly as it did — saved and unsaved states are visually identical.

Heading structure reinforces the flatness: `h1` 24px (`:223`,
`index.css:3713-3718`) steps straight to card `h3`s at 15px (`:250,300,362,
372,384`; `index.css:8609-8614`) with no `h2` anywhere — every card,
editable or informational, carries the same visual weight.

### 1.2 Two different field systems on one page

Card 1's daily-limit field uses the admin system: `.settings-inline-form`
label 13px/600 (`index.css:8639-8643`) + `.filter-input` (see §1.3).
Card 2's eight fields use one-off Tailwind utilities instead
(`Settings.tsx:310,323,338,341`): labels `text-sm font-medium
text-slate-700`, inputs `px-4 py-3 border-slate-300 rounded-lg
focus:ring-2 focus:ring-blue-500`, hints `text-xs text-slate-400`. Tailwind
is imported (`index.css:1`), so these classes exist — but they fight the
admin-shell overrides: `.admin-shell input/textarea` forces
`border-color: var(--bp-ui-line) !important; background:#fff !important`
(`:7704-7710`), which silently kills the utilities' `focus:border-transparent`
while leaving the blue-500 focus ring. Net visual result on card 2: a blue
glow ring (the only true-blue element in admin — the gauge is
`--blue:#087568` teal, `:547`; the Save buttons are forced near-black
`#10251d` by `:7697-7703`) around a sage-grey border. Three different
"blue/green" accents coexist within a single card (gauge, ring, button).

Widths are likewise inconsistent: the daily limit is a 110px number box
(`.settings-number`, `:8644-8646`) while `nextStepDelay` — the other number
field — is a full-width (~900px) text input (`:326-339`), and short copy
fields (titles, button label) also stretch the full card width with no
`max-width`. Long lines are not illegible here (labels sit directly above
each field), but the eye has to travel far to bind label → value, and the
porthole-like 110px box next to a full-width number box reads as accidental
rather than designed.

### 1.3 The daily-limit input is padded for a search icon that isn't there

The input carries `className="filter-input settings-number"`
(`Settings.tsx:280`). `.settings-number` overrides only `width:110px`
(`index.css:8644-8646`), but `.filter-input` sets
`padding: 12px 14px 12px 42px` (`:3844-3853`) — the 42px left pad exists for
the absolutely-positioned search icon in `.search-wrapper` (`:3839-3843`),
which this field doesn't have. With border-box sizing the editable text
area is ~52px wide: the value starts 42px into its box, and at the new
100,000 ceiling (6 digits + spinners) the entry is tight-to-clipped.
This is the single most visibly "broken" control on the Settings page and
a one-line CSS fix (§FIXABLE_NOW-4).

### 1.4 Labels are associated now; hints are neither linked nor legible

Post-C8 credit: every card-2 field now has `htmlFor`/`id` pairing
(`Settings.tsx:310,313,326`) and the daily-limit label was always correct
(`:272-274`). What remains visual:

- **Hint contrast genuinely fails.** Hints use `text-slate-400` (#94a3b8)
  at 12px on white = **2.56:1** (computed); card-level `.settings-hint`
  (#7a8292, 13px, `:8615-8620`) = **3.86:1**. Both are below the 4.5:1
  small-text floor. These hints carry load-bearing meaning ("Between 5 and
  300…", "referrals use their own link first") in the palest text on the
  page. (Method and other pairs in §8.)
- **Hints are not programmatically tied to fields** — plain `<p>` at
  `:341` with no `id`/`aria-describedby`. Visually they sit *below* each
  field, which is fine, but for the wait-time field the hint duplicates
  the label's "(seconds)" and never says what blank means — and blank is
  a legal, silently-meaningful state (validation skips empty,
  `:175-176`; consumers fall back to 12s). No field on the page says
  "leave blank for the default" where that is the truth.
- **No placeholders anywhere.** Empty `roomLink` and empty `nextStepDelay`
  render as featureless blank boxes, indistinguishable from "not loaded
  yet" or "broken". `roomLink` is a plain `type="text"` (`:326-328`)
  visually identical to a title field — no `url` type, no
  `https://…` placeholder to signal format. An admin pastes display text
  into it and only learns otherwise downstream.
- Label text itself is good and specific (units, ranges, button-on-screen
  names) — the failure is purely presentation: pale, unlinked, below-only.

### 1.5 The three text-only cards wear editable cards' clothes

Account, Email streams, and Service (`:361-393`) use the identical
`.settings-card` + `h3` + `.settings-hint` chrome as the two real forms.
Nothing in their appearance says "read-only" — the admin discovers it by
reading prose that is honest about it ("intentionally not editable here",
`:379`; "change it in your hosting provider's secret settings, not here",
`:364-367`). That copy is commendably candid, but it is a wall of text:
env-var tokens (`EMAIL_FROM_TRANSACTIONAL`, `EMAIL_POSTAL_ADDRESS`) are
dumped inline in running prose without `<code>` styling, and
`.settings-hint`'s `margin-bottom:16px` (`:8618`) applies even when the
hint is the card's last element, leaving a dead band of empty card at the
bottom of all three. The documentation-vs-settings blur is the main visual
cost; a muted "Read-only · server-configured" chip or de-emphasised card
would fix the affordance without touching copy.

The Service card's link (`:385-390`) labels itself `swiftjob.online` but
points at `href="/"` — correct on the production origin, wrong anywhere
else the admin shell is served (preview/staging), where the text asserts
a domain the click won't reach.

---

## 2. Settings — the send gauge

Markup (`Settings.tsx:257-270`): one line —
`Sent today: <strong>X</strong> · Remaining: <strong>Y</strong>` — over a
borrowed `.overview-progress-track/bar` (6px track `#e9e7de`, bar
`var(--blue)`, `:8496-8507`). As a visual instrument it has four defects:

1. **No denominator.** The limit itself is never printed next to the bar;
   the reader must infer it from `sent + remaining` (wrong whenever
   `remaining` is clamped at 0 while `sent > limit` — `referrals.ts:539`
   `Math.max(0, …)` — the exact moment the gauge matters most) or walk
   down to the editable input below, which may itself hold an unsaved
   edit that differs from the saved limit the bar is drawn against.
2. **No threshold states.** The bar is the same teal at 5%, 95%, and
   100%+ (percent is clamped to 100, `:210-218`); at the limit there is
   no colour shift, no "Limit reached" text — only `Remaining: 0` in the
   same navy as every other number. A healthy day and an exhausted day
   look the same except for bar length.
3. **Invisible at raised limits.** With the new ceiling, a limit of
   100,000 with 40 sent draws a 0.04% bar — an empty track that reads as
   "gauge broken / no data". (At the new default of 100 this is fine;
   the defect appears precisely when an admin uses the feature just
   added.) No `role="progressbar"`/`aria-valuenow` either — the numbers
   line is its only text alternative, which is why defect 1 matters.
4. **Vanishes silently.** `{sendStatus && …}` (`:257`) — if the status
   payload carries no status, the gauge area collapses with no
   "usage unavailable" placeholder, shoving the form up; when a post-save
   refetch succeeds (`:155-159`) it pops back, shifting layout. Numbers
   also lack `tabular-nums`, so digits jitter width on update.

The hint above it (`:251-256`) now explains the Resend plan coupling in
prose — good copy, but it is the only place the day boundary, timezone,
or "what happens at zero" could be stated, and it states none of them.

---

## 3. Settings — save states and alerts

### 3.1 C9-12-01 (High): success is styled as an error

Both saves set `savedNotice` (`:160,192`) rendered as
`<div className="admin-alert admin-alert-ok">` with a `CheckCircle2`
(`:242-247`). **`.admin-alert-ok` is defined nowhere** — the only
occurrence of the class name in `src` is this usage. The banner therefore
inherits `.admin-alert` wholesale (`index.css:3770-3781`): pale-red
background `#fef2f2`, red border `#fecaca`, red text `#b91c1c` — icon
included (it inherits `currentColor`). "Daily send limit saved." and
"Next step defaults saved." announce themselves in the error palette,
directly above the genuine error banner (`:227-241`) which uses the same
styles. An admin scanning colour alone cannot tell save from failure.
A success style already exists in the same stylesheet —
`.admin-status-notice.success` (`:3794-3798`, green on `#effaf3`) — it is
simply not the class this banner uses.

### 3.2 C9-12-02 (High): the confirmation is nowhere near the button

`savedNotice` and `error` both render once, between the page header and
card 1 (`:227-247`). The daily-limit Save (`:282-293`) is close enough
that its banner is usually visible; the card-2 Save (`:344-357`) sits
below eight fields and routinely below the fold — clicking it produces a
red banner (per §3.1) at the top of the page the admin isn't looking at,
which then **auto-dismisses after 2.5s** (`:161,193`; each save arms its
own timeout with no ref to clear a previous one, so a second save inside
2.5s can have its notice killed early by the first save's timer). The
button itself shows nothing on success — no check state, no inline
"Saved" (contrast the inline-saved pattern other admin pages use,
`.admin-inline-saved` `index.css:3743-3752`). Failure has the same
displacement problem plus no locality: the wait-time validation error
(`:178-181`) appears at page top; the offending field gets no red
border, no inline message, no focus move. The native `min/max` on the
number inputs (`:276-277,329-330`) further muddies this — for spin-box
entries the browser's own bubble pre-empts the app's banner, so the same
mistake can surface in two different visual languages.

### 3.3 Saving affordances disagree with each other

- Daily-limit button: icon swaps Save → spinner, **text stays "Save"**
  (`:287-292`). Content button: icon swaps *and* text morphs to
  " Saving…" (`:350-355`), changing the button's width mid-click inside
  the flex `.button` (gap 11px, `index.css:701-719`). One card says
  "working", the other relies on a spinning icon alone.
- **Inputs stay editable during a save.** Only the buttons are disabled
  (`:284`, `:347`); no fieldset/input is disabled. For card 2 this is
  actively destructive-looking: the response handler merges the server's
  echo of the *submitted* snapshot over current state
  (`:191`, `{...prev, ...data.content}`), so anything typed during the
  flight is silently overwritten on arrival — the admin watches their
  keystrokes revert with no explanation.
- `.button:hover` lifts every save button `translateY(-2px)` with a
  shadow (`:720-723`) — a marketing-page gesture transplanted into a
  dense ops form; harmless, but it makes the primary commit action feel
  toy-like next to the flat cards around it.
- Loading failure is now handled visually correctly (post-C8): saves are
  disabled until `loaded` (`:284,347`) and the error banner gains a
  Retry (`:231-239`). Residual nit: the form fields themselves remain
  typeable while saves are disabled, so edits made against a
  not-yet-loaded form are discarded when Retry reloads — minor, and
  subsumed by the fieldset-disable fix in §FIXABLE_NOW-2.

One behavioural trap with a visual face: Enter in any card-2 single-line
field implicitly submits the whole form (`:307`, no keydown guard) and
saves all eight fields. While editing `roomLink`, Enter = "commit
everything, right now", announced (if at all) by the off-screen banner.

---

## 4. Settings — decorative & misleading controls (inventory)

| Element | Where | Visual claim | Reality |
|---|---|---|---|
| `+` (`Plus`) icon | `:298-300`,-import `:2` | Add / expand affordance (universally) | Static slate glyph; the only icon-card on the page; heading rows of cards 1/3/4/5 are iconless. Pure decoration wearing a control's uniform |
| "Global defaults" pill | `:222-225` via `.admin-count` (`index.css:3762-3769`) | Same pill component that elsewhere shows a live count (Activity `:129` "`{total}` events") | Static label; a reader primed by sibling pages expects a number or a filter chip |
| Account / Email streams / Service cards | `:361-393` | Editable settings (identical chrome to cards 1–2) | Read-only prose; honesty is in the text, not the treatment (§1.5) |
| `swiftjob.online` link | `:386-389` | Goes to that domain | `href="/"` — goes to the current origin's root |
| Ghost success banner | `:243` | Green confirmation | Red error styling (§3.1) |

Nothing else on the page is a fake control — no dead buttons, no
decorative toggles. The page's honesty problem is costume, not content:
everything is grouped and coloured as if it were equally editable and
equally live.

---

## 5. Activity Log

### 5.1 Header, count pill, and the missing 200

Title + right-aligned `.admin-count` pill (`{total} events`, `:129`) +
Refresh (`:130-141`), then the filter row (`:152-168`). Three visual
ambiguities stack here:

- The pill is the *filtered* total when a filter is active (server counts
  with the action) but nothing on the page says so — "0 events" over a
  full log reads as "the log is empty" (the filtered-empty card at
  `:180-187` mitigates, but the pill itself never changes label).
- The table is hard-capped at the newest 200 rows (`limit=200`, `:100`;
  no offset/pagination anywhere in the component) while the pill can
  cheerfully read "450 events". There is no "Showing 200" caption, no
  load-more — the table silently presents a window as if it were the
  whole. Count and rows disagree with no on-screen reconciliation.
- Refresh is `.button-outline.button-sm` inline with the pill — correct
  secondary styling (the admin-shell cascade does resolve outline
  correctly via `.site-shell .button.button-outline`, `index.css:7962`),
  but because `.button-sm` has no admin-scoped definition it only works
  through that site-shell rule (`:7957`); noted here because the same
  class pair is one refactor away from rendering as full-size primary
  buttons.

### 5.2 The filter: invisible label, unsorted 28-item list

The only filter is a bare `<select>` (`:154-166`) with `aria-label` but
**no visible label** — a sighted admin's first encounter is an unlabelled
dropdown reading "All actions". It sizes to its widest option
("Referrals created from contacts"), so even at rest it is a wide box
whose content doesn't match its width. Its 28 options follow
`ACTION_LABELS` insertion order (`:20-49`) — mail first, jobs and
campaigns buried at the end — neither alphabetical nor grouped. There is
no search, no actor/date filter, and no per-option counts. Post-C8
credit: the four previously-missing labels now exist (`:45-48`), so every
emitted action is at least reachable in the list.

### 5.3 The table

Six columns (`:204-212`), `.admin-table` min-width 820px inside an
`overflow-x:auto` wrapper (`index.css:3897-3907`) — on phones the wrapper
scrolls the table horizontally while `.admin-main` *also* scrolls
(`AdminLayout.tsx:268-277` narrow inline `overflowX:auto`), a nested-
scroll trap. Row rendering issues, in eye order:

- **Status colours invert severity (C9-12-05).** `failed` maps to
  `status-hidden` — grey text on `#efede6` (`:4087-4090`,
  `ActivityAdmin.tsx:244-246`) — the palette this system uses for
  *hidden jobs*. Failure is the quietest thing in its cell (the red
  `.activity-error` line under it, `#c43b3b` at 11.5px truncated to
  260px with the full text only on hover `title`, `:254-258` /
  `index.css:4777-4784`, is the only alarm). `ok` maps to `status-live`
  (green, `:4083-4086`) — live-job semantics transplanted onto logins
  and saves — and the badge text is the raw lowercase token (`ok` /
  `failed`, `:252`), internal vocabulary worn as UI copy. The `pending`
  branch (`status-pending`, yellow) appears unreachable — no emitter was
  identified in C8_12 §6.5 — dead styling kept warm.
- **Details is raw JSON.** Everything except `download.requested`
  (humanised at `:65-81` — proof the pattern exists) renders
  `JSON.stringify(detail)` (`:82`) into `.activity-code`: 11.5px grey,
  `word-break: break-all` (`index.css:4772-4776`), non-monospace.
  `{"limit":100}`, `{"fields":[…]}` etc. wrap mid-token, making the
  column a noisy grey smear whose width the browser negotiates ad hoc
  against the other five columns (no `<col>` widths, no fixed layout).
  Row heights consequently vary wildly down a 200-row page.
- **Recipient / Target mixes three datatypes.** Header is a slash
  compromise (`:209`); cells show a mailto-linked email, **or** the raw
  internal `targetType` word (`application`, `job`… via `:60-62`), **or**
  "—" for downloads' special "Meeting app". The column cannot be scanned
  because each row's cell type changes. The mailto itself makes an
  audit log double as a mail composer — an accidental click drafts mail
  to a candidate mid-investigation. `targetId` is stored but never
  shown, so rows can't be cross-checked against the Applications panel
  from this screen (C8_12 §6.5; still true).
- **When** is `toLocaleString()` (`:219`) — locale-dependent order, always
  with seconds, `white-space:nowrap` (`index.css:4764-4767`) forcing the
  column wide; no `<time dateTime>`. **Actor** alternates raw admin
  emails with the friendly "Anonymous visitor" (`:223-225`).
- No sticky header (thead has no positioning, `:3908-3919`), no zebra
  striping (bottom borders only, `:3920-3929`; hover tint resolves to
  the last override `#f1f3ee`, `:7464-7466`) — across 200 rows the eye
  loses its row, especially with the variable heights above. Headers
  themselves are fine (11px uppercase) except their colour `#5f6e82` on
  `#e9ece6` computes to **4.36:1** — just under the small-text floor.

### 5.4 Loading, error, empty — three states, three surprises

- **Refresh/filter flicker (C9-12-07).** The render ternary
  (`:170-175`) puts `loading` *before* the table branch, and `load()`
  sets `loading=true` on every invocation (`:97`) — filter change
  (via effect `:120-122`) and manual Refresh alike. Every interaction
  therefore unmounts the table and shows the 90px-padded full-card
  spinner (`.admin-loading`, `index.css:3868-3883`) — a tall blank
  flash where the data was, even though the Refresh button itself also
  spins (`:135-136`). First-load and refresh are visually identical.
- **Error + stale rows.** If a refresh fails after rows have loaded, the
  red banner (`:145-150`) stacks over the *previous* table with no
  "showing last loaded results" qualifier and — unlike Settings — **no
  Retry button** in the banner; the header Refresh is the only, unlabelled-as-retry, way back. (Error + zero rows is now handled correctly:
  the empty card is suppressed, `:175`.)
- **Empty states (C9-12-11) — half fixed.** Filtered-empty is now right:
  icon, "No activity matches this filter.", working Clear filter
  (`:178-188`). Unfiltered-empty still: (a) title is a plain `<p>` at the
  same 13px as body copy (`:191`; the `.admin-empty h3` style at
  `index.css:3888-3892` exists but is unused here — sibling admin pages
  do use `<h3>`), so heading and explanation have identical weight and
  zero gap (`p{margin:0}`, `:3893-3896`); (b) the explanatory paragraph
  has no `max-width`/centre constraint inside the `align-items:center`
  card, so it wraps as a ragged near-full-width block under a 44px icon;
  (c) copy still overpromises — it enumerates sign-ins/status/job/mail
  events and omits the referral/settings/campaign actions that fill most
  of the log (C8_12 §6.3, unchanged), and points at "the Analytics
  insights on the Overview page" as plain text with no link to `/admin`.
  The whole empty treatment is also heavy: 90px vertical padding around
  two sentences.

---

## 6. Settings — what is *not* misleading (for balance)

The two editable cards do exactly what they appear to do; there are no
dead controls (the C8-era phantom stats fields are gone —
`NEXT_STEP_FIELDS` is now the honest 8 keys, `:36-85`); the card-2 hint
(`:302-305`) now correctly scopes the wording fields to the referral
confirmation page instead of claiming candidate-wide effect; `roomNote`'s
hint no longer promises `{hrEmail}` interpolation, and the referral
renderer now does interpolate it (`ReferralPage.tsx:390`), so that pairing
is consistent. The Account/Email copy, whatever its costume problem
(§1.5), never invites an edit it can't honour. The audit trail of
*intent* is good; the wardrobe is the problem.

---

## 7. Post-C8 fixes verified present (not re-reported)

Labels `htmlFor`/`id` paired (`Settings.tsx:310,313,326`); saves gated on
`loaded` (`:284,347`) with Retry on load error (`:231-239`); dead
`employedSoFarDisplay`/`countriesDisplay` fields removed (`:36-85`);
Activity filtered-empty distinct with Clear filter (`ActivityAdmin.tsx:
178-188`); error suppresses empty card (`:175`); four missing action
labels added (`:45-48`); card-2 hint narrowed to referral page
(`Settings.tsx:302-305`). C8_12 findings §2.1/§2.2/§6.1/§6.2 are closed;
its backend items (campaign logging, pagination, `waitUntil`) are out of
this visual pass's scope.

---

## FIXABLE_NOW

Frontend-only, no backend or product decision needed except where marked.
Ordered by impact. (The shared `AUDIT/2026-12-14/FIXABLE_NOW.md` belongs to
C8_13; per brief this list lives here like C8_12's did.)

1. **[C9-12-01] Make success look like success.** Define `.admin-alert-ok`
   (green palette — reuse `.admin-status-notice.success`,
   `index.css:3794-3798`) or switch the banner to that class combo; add
   `role="status"` so it's announced, not just coloured.
2. **[C9-12-02] Put save feedback next to the save.** Render a per-card
   inline notice inside each card's save row (and keep it ≥4s or until
   dismiss; clear the timeout ref on each new save). Disable the form's
   inputs/`fieldset` while its save is in flight (stops the
   typed-during-flight clobber at `Settings.tsx:191`). Unify saving text:
   "Saving…" on both buttons with a `min-width` so the button doesn't
   resize. Attach validation errors to their fields (inline message +
   `aria-invalid`/`aria-describedby` + focus) instead of the page-top
   banner — at minimum for `nextStepDelay` (`:179`) and the daily limit
   (`:143`).
3. **[C9-12-04] Finish the gauge.** Print "sent of limit · remaining"
   (use `sendStatus.dailyLimit` — it's already in the payload), add
   `role="progressbar"` + `aria-valuenow/min/max`, shift colour at
   ≥75% (amber) and remaining=0 (red + "Limit reached" text), render an
   explicit "usage unavailable" line instead of collapsing when
   `sendStatus` is null, and add `font-variant-numeric: tabular-nums`.
4. **[C9-12-03] Fix the limit input's padding.** Add
   `padding-left:14px` to `.settings-number` (or stop reusing
   `.filter-input` outside search fields); widen slightly (≈140px) now
   that 100,000 is legal, and add the same tabular-nums.
5. **[C9-12-08] Darken hint text.** Card-2 hints from `slate-400` to a
   ≥4.5:1 colour (e.g. `#5f6e82` ≈ 5.0:1 on white, already the admin
   muted token); `.settings-hint` (#7a8292, 3.86:1) likewise. Wire hints
   with `id` + `aria-describedby`.
6. **[§1.2/§1.4] Unify the field system; size fields to their content.**
   Replace card-2's slate/blue-500 utilities with the admin input tokens
   (or add a `.settings-input` class) so focus rings match the brand;
   give `nextStepDelay` a short width with a "seconds" suffix; make
   `roomLink` `type="url"` with an `https://…` placeholder; add
   placeholders / "leave blank for the default" notes where blank is
   meaningful. Align card-2 label style with card-1's.
7. **[C9-12-09] Remove misleading chrome.** Delete the decorative `Plus`
   (`Settings.tsx:299`) or replace with a real disclosure; restyle the
   three read-only cards (muted/"server-configured" chip, `<code>` for
   env vars, drop the dead `margin-bottom` on last-child hints); point
   the Service link at the configured public URL or label it by its
   actual `href="/"`.
8. **[C9-12-05] Fix status badge semantics.** Map `failed` to a red-tinted
   badge (reuse the `.admin-alert` palette), relabel `ok` → "Succeeded",
   and delete or repurpose the unreachable `pending` branch.
9. **[C9-12-06/07] Stop the table flicker; label the count.** Keep rows
   mounted during refresh/filter (button spinner + `aria-busy` on the
   wrapper); reserve the full-card spinner for first load. Change the
   pill to reflect reality — e.g. "Showing N of M" (+ "filtered by X"
   when active) — and add a visible Retry to the error banner
   (mirroring `Settings.tsx:232-239`). True pagination needs an API
   offset (C8_12 §6.4) — follow-up, not this list.
10. **[C9-12-10/11] Table legibility pass.** Humanise common `detail`
    keys the way downloads already are (`:65-81`) — "Limit set to 100",
    "8 fields saved" — falling back to truncated JSON with `title`;
    cap Details column width; make the Target column one datatype
    (target email/type as primary, `targetId` as small secondary text)
    and drop the mailto (plain text) so the log can't draft mail by
    accident; add sticky `thead` + subtle zebra striping in the
    wrapper CSS.
11. **[§5.2] Label and order the filter.** Add a visible "Action" label;
    order options alphabetically or groups (`optgroup`s); optionally
    append per-action counts from the filtered/total data already
    returned.
12. **[C9-12-11] Empty-state hierarchy.** Use `<h3>` for the title,
    constrain the explanation to `max-width:560px` centred, link
    "Overview" to `/admin`, and replace the enumerated copy with a
    generic accurate line ("Admin actions you perform will appear
    here…") until C8's coverage gaps close.

Explicitly not fixable-now (visual pass): Activity pagination/load-more
(needs offset in `workers-api` route + repository, C8_12 §6.4); candidate
copy parity for the six referral-only fields is now honestly labelled
but wiring them into the candidate payload remains the C8_12 backend
decision (§3 of its FIXABLE_NOW), unaudited here beyond the hint text.

## Verification performed

- Read `Settings.tsx` (full, post-`7b520b3`), `ActivityAdmin.tsx` (full),
  `AdminLayout.tsx`, and every CSS rule cited, in cascade order —
  including the four repeated `.admin-table-wrapper`/thead blocks
  (`:3897`, `:5482`, `:6373`, `:7452`) to confirm which declaration wins.
- Grep-verified `.admin-alert-ok` has no definition anywhere in `src`
  (sole hit is the usage), `.button-outline`/`.button-sm` have no
  admin-scoped base definition (they resolve only via
  `.site-shell …` rules at `:7957-7967`), and the candidate next-step
  payload still carries no copy fields (`workers-api/src/index.ts:
  3461-3485`) so the narrowed Settings hint at `:302-305` is accurate.
- Computed contrast ratios (WCAG relative luminance) for the pairs
  cited: slate-400/white 2.56:1, `.settings-hint`/white 3.86:1,
  thead `#5f6e82`/`#e9ece6` 4.36:1, failed-badge `#5f6e82`/`#efede6`
  4.44:1, activity-code `#6b7480`/white 4.74:1, error `#c43b3b`/white
  5.20:1, ok-badge `#047857`/`#ecfdf5` 5.21:1.
- Cross-checked `C8_12_SETTINGS_ACTIVITY.md` so closed items (§7) are
  credited, not re-reported; its persistence/backend claims were not
  re-audited in this visual pass.

Not performed (read-only scope, and per brief no other files written):
no authenticated live browser render of either page was made in this
pass — findings are traced from JSX + computed cascade, so exact
pixel-level outcomes (e.g. spinner clipping at 100,000) are stated as
the CSS arithmetic guarantees them rather than screenshot-verified.
The stored DOM captures in `AUDIT/evidence/dom-local-admin-*.txt`
pre-date the C8 fixes (they show the since-removed stats fields) and
were not relied on for any current-state claim.
