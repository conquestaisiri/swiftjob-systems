# C9_09 — Admin Overview + AnalyticsInsights visual audit (read-only)

Date: 2026-12-14 · Remit: card layout, needs-attention, recent table,
charts/labels, error/empty states, and number honesty vs the backend.
No code was edited; this file (including its FIXABLE_NOW section) is the
only write. Line references are to the current tree.

Files audited:

- `artifacts/swiftjob-systems/src/pages/Admin/Overview.tsx` (285 lines)
- `artifacts/swiftjob-systems/src/pages/Admin/AnalyticsInsights.tsx` (404 lines)
- `artifacts/swiftjob-systems/src/index.css` — overview block `:8464-8599`,
  admin shell `:8306-8418`, tables `:3897-3932` and later cascades
  `:6372-6386`, `:7452-7466`, `.status-badge` `:4075-4082`, global
  `:focus-visible` `:427-430`, reduced-motion `:5555-5562`
- `artifacts/swiftjob-systems/src/lib/adminApi.ts` (`:22-48`)
- `artifacts/swiftjob-systems/src/pages/Admin/AdminLayout.tsx` (`:223-290`,
  shell and narrow-screen inline styles the Overview renders inside)
- `artifacts/swiftjob-systems/src/pages/Admin/Applications.tsx`
  (needs-attention destination, `:181-187,222,456`)
- Backend: `workers-api/src/index.ts` — stats `:2851-2885`, analytics
  summary `:2601-2687`, analytics ingest `:2478-2597`, referral status
  `:4497-4505`; `workers-api/src/services/referrals.ts:530-538`;
  `workers-api/src/repositories.ts` — `findAll` `:176-179`,
  `countSentToday` `:821-832`, `getSettings` `:1045-1058`;
  `workers-api/src/services/applications.ts:109-110`;
  `workers-api/src/schema.ts:17-23` (status enum)
- Producers: `App.tsx:179-194` (PageViewTracker), `JobPage.tsx:382-387`
  (job_view), `ApplicationSuccess.tsx:56-71` (apply_submit),
  `CandidateLogin.tsx:100-102` and `CandidateVerify.tsx:46-48`
  (login_success), event taxonomy `lib/tracking.ts:263-276`
- Prior cycle: `AUDIT/2026-12-14/C8_09_ADMIN_OVERVIEW.md` (re-verified below)

Method and limits: static source + CSS-cascade audit. Contrast ratios were
computed from the hex values in source (WCAG relative-luminance formula,
run locally). Grid geometry was derived arithmetically from the CSS
(`.admin-body`/sidebar/main widths vs the `auto-fit` track minimums).
No authenticated live render of `/admin` was captured in this pass — there
is no admin-overview screenshot under `AUDIT/qa-screenshots/` — so
pixel-level claims are stated as derived from the cascade, not observed.
No tests reference either component or either endpoint (grep of
`*.test.*`: no matches), so nothing below is contradicted by a passing
contract test.

## Verdict

The numbers are still honest against the backend (§6 traces every one):
no fabricated, hard-coded, or double-counted headline figure was found,
and four of C8's headline defects are genuinely fixed (stats/email
decoupling, analytics 5xx masking, needs-attention `?status=` filtering,
the "assessments unlocked" overclaim). The remaining problems are
**visual**: status-badge text that fails contrast by a wide margin, grey
microcopy that fails everywhere it appears, a 4-card analytics row that
orphans its last card at exactly typical laptop widths, a
needs-attention section that sits below a 10-row table, tables forced to
820px minimum width inside a page whose content column is often
narrower, and three different clocks/populations sharing one page under
labels that do not disclose the difference.

## What C8 got fixed (verified in current source, not assumed)

- **Decoupling:** `Overview.tsx:55-76` now uses `Promise.allSettled`; a
  referral-status failure degrades only the email card (`—` +
  "status unavailable right now", `:137-146`), and on stats failure
  `<AnalyticsInsights/>` still mounts (`:95-105`). C8 §5.2 closed.
- **Analytics 5xx masking:** `adminApi.ts:42-45` attaches `{status}` to
  thrown errors; `AnalyticsInsights.tsx:166-172` branches only on
  `status === 404` / `TypeError` for the empty state, so the backend's
  500 `"Failed to fetch analytics summary"` (`index.ts:2685`) now renders
  the error alert. C8 §5.1 closed (the alert copy is still raw server
  text — V-09).
- **Needs-attention destinations:** links now carry `?status=New |
  Reviewing | Shortlisted` (`Overview.tsx:259,265,271`) and the
  destination honours them: `Applications.tsx:181-187` initialises and
  validates the filter against `STATUS_OPTIONS`, `:222` forwards it to
  the API, `:456` shows it in the select. C8 §3.1 closed.
- **Shortlisted overclaim:** card now reads `"{n} shortlisted"`
  (`Overview.tsx:273`); the Reviewing card gained its noun and
  singular/plural handling (`:267`). C8 §3.2/§3.4 closed (copy is now
  terse to the point of incompleteness — V-05).
- **Recent slice alignment:** server `slice(0,10)` (`index.ts:2870`) and
  frontend `slice(0,10)` (`Overview.tsx:212`) agree; C8's discarded-rows
  defect is gone (the heading still discloses no count — V-06).
- **Focus visibility:** the global `:focus-visible` rule
  (`index.css:427-430`, 3px outline) covers needs-attention links; the
  missing component-level `:focus` style is not a keyboard black hole.
- **Reduced motion:** the global rule at `index.css:5555-5562` collapses
  animation/transition durations, so both spinners and the progress-bar
  transition stop moving under `prefers-reduced-motion`.

## Findings summary

| # | Finding | Severity | Where |
|---|---|---|---|
| V-01 | Status-badge text fails contrast on every status (1.99:1–3.95:1 at 11px); inline `borderColor` never paints (no border in `.status-badge`); Shortlisted/Hired greens are mutually indistinguishable (1.11:1) | P1/P2 visual | `Overview.tsx:14-20,224-233`; `index.css:4075-4082` |
| V-02 | Grey microtext fails AA everywhere it is used: card labels 3.77:1, card subs and **all empty-state lines** 3.13:1; table headers 4.36:1 on their tint | P2 visual | `index.css:8477-8495,8570-8574,7458-7462` |
| V-03 | Analytics 4-card row orphans card 4 (3+1) at ~1020–1265px viewport widths with nav open — the common laptop band; needs-attention row orphans 2+1 in the tablet band | P2 layout | `index.css:8465-8470,8575-8579`; shell `:8364-8418` |
| V-04 | Three clocks/populations on one page, undisclosed: Applications = all-time DB rows; analytics cards = rolling 7×24h `occurred_at` events; email limit = UTC calendar day | P2 honesty/labels | §6 |
| V-05 | Needs-attention sits below the 10-row recent table (below the fold with a full table); all three cards visually identical despite different urgency; `AlertCircle` (error icon) on "in review", `Check` (done) on "shortlisted"; count not emphasised; Shortlisted copy is a fragment | P2 visual | `Overview.tsx:198-280` |
| V-06 | Recent tables: 820px `min-width` forces horizontal scroll on laptops ≤~1140px and phones (Status column off-screen, no scroll cue); row hover implies clickability on dead rows; date-only vs analytics date-time inconsistency; headings disclose no counts | P2 visual | `index.css:3903-3932`; `Overview.tsx:200-250`; `AnalyticsInsights.tsx:364-401` |
| V-07 | There are no charts: status/position/event/job rankings are equal-weight text chips with no proportional encoding, no rank numbers, and undisclosed truncation (top 6 / 10 / 8), no tie-breaks | P2/P3 labels | `Overview.tsx:156-196`; `AnalyticsInsights.tsx:326-362` |
| V-08 | Malformed-200 bodies render as genuine zeros/empties: stats `{}` → "0 / No applications yet"; email `null` → "—" beside "referral emails left today" and a 0% bar; analytics `{}` → "events are flowing" | P3 honesty (latent; needs version-skew/proxy mangling) | `Overview.tsx:60-76,107-153`; `AnalyticsInsights.tsx:151-156,291-299` |
| V-09 | Error/loading states: no Retry anywhere; raw server error strings; no `role="alert"`; parent loading blocks the analytics fetch from even starting (sequential spinners + layout jump, no skeleton); analytics loading box is a white card inside a white section | P2/P3 states | `Overview.tsx:86-105`; `AnalyticsInsights.tsx:267-299` |
| V-10 | Section-empty inconsistency: analytics hides all four cards when `hasData` is false (vs Applications' literal `0` card) and omits "Recent events" entirely when empty while sibling sections print empty lines; fresh-DB needs-attention says "Nothing needs attention" about zero applications | P3 states | `AnalyticsInsights.tsx:261-300,364`; `Overview.tsx:107,277-279` |
| V-11 | Number formatting splits the page: Overview renders raw integers, Analytics uses `toLocaleString()`; no tabular figures on card values | P3 polish | `Overview.tsx:132,139,169,189,261-273` vs `AnalyticsInsights.tsx:318,333,353` |
| V-12 | Heading structure skips h2 (h1 → every section is h3); raw snake_case event names and job slugs are owner-facing labels; "Path" column mixes pathname and slug; "Top jobs" *views* (`job_view`) collides with the *Page views* card (`page_view`) | P3 labels | `Overview.tsx:157,180,199,253`; `AnalyticsInsights.tsx:198,326-401` |

---

## 1. Card layout and grid geometry

The page is a stack of boxes on the `#efede6` shell: two free-standing
cards (`Overview.tsx:129-154`, on the beige shell background), then eight
white `.overview-section` boxes with identical border/radius/padding
(`index.css:8508-8520`) — Applications by status, Top positions, Recent
applications, Needs attention, Analytics insights (a section that itself
contains four more white cards), Top events, Top jobs, Recent events.
Because every container shares one visual treatment, scannability rests
entirely on the 15px h3s; the two chip-cloud sections (status at
`:159-173`, positions at `:182-192`) are near-identical rows of pills
under successive headings, and the analytics cards are white cards on a
white section, separated only by the same `#e4e1d6` border (1.31:1
against white, 1.12:1 against the shell — boundaries are faint by
design, but two nested card levels at the same tone read as one flat
panel with lines in it). The table wrapper inside Recent applications is
a third nesting level: section (radius 14) → wrapper (final cascade
radius 18 + shadow, `index.css:7453-7456`) → table. None of this is
broken, but the page has no visual hierarchy beyond size: card values
(30px) outweigh the section headings (15px) that organise them.

Concrete geometry, derived from the cascade (`.admin-body`
`width:min(100%-40px,1400px)` `:8367`; sidebar 238px `:8371`; main
padding-left 20px `:8417` ⇒ content width = `min(vw−40,1400) − 258`):

- **Top two cards** (`repeat(auto-fit,minmax(230px,1fr))` `:8467`): at
  the 1400px body cap each card is ~550px wide holding one number at the
  left edge and 500px of empty card. Not incorrect, but the eye must
  travel half a screen between the two headline numbers, and the email
  progress track stretches ~500px wide for a single percentage.
- **Analytics four cards** (same grid, `AnalyticsInsights.tsx:313`):
  four columns need ≥968px content (`4×230 + 3×16`); three need ≥722px.
  The 3+1 orphan band is content 722–967px ⇔ viewport **1020–1265px
  with the nav open** (the default) — i.e. most laptop widths. There,
  "Logins" sits alone on row 2 at one-third width with two empty cells
  beside it. Below 1020px it falls to a balanced 2+2; above 1265px to
  4-across. Toggling the nav closed widens the column and masks it,
  which makes the defect width-dependent in a hard-to-report way.
- **Needs-attention row** (`minmax(170px,1fr)` `:8577`): three-across
  needs ≥530px content; the 2+1 orphan band is ~721–827px viewport
  (tablet, nav open). The three links are also each ~365px wide at
  desktop content width — very large click targets whose text occupies
  the left third.

The two top cards also have unequal density: the email card carries the
progress track (`Overview.tsx:147-152`) and the Applications card does
not, so under grid stretch the first card ends in a dead strip equal to
the track height. Minor, but visible side by side.

Header: `Overview` h1 (24px) plus the `.admin-count` pill (`:3762-3769`)
rendering the strapline "Hiring at a glance" (`Overview.tsx:126`). The
pill styling (blue text on tint, 5.04:1 — passes) is the stylesheet's
*count badge* treatment, but the content is not a count; it reads as a
statistic badge with no number in it. At ≤720px the header bar stacks
(`index.css:5182-5186`) and the pill drops under the title, left-aligned
— acceptable.

## 2. Colour and contrast (computed from source hexes)

**Status badges in the recent table are the worst visual defect on the
page.** `Overview.tsx:224-231` sets badge text to the raw status colour
on a 10%-alpha tint of the same colour (`${color}1a` over white rows).
Computed contrast of that text on its own tint, at 11px bold
(`index.css:4075-4082` — not "large scale" text, so 4.5:1 applies):

| Status | Text colour | Text on its 10% tint |
|---|---|---|
| New | `#6366f1` | 3.95:1 |
| Reviewing | `#f59e0b` | **1.99:1** |
| Shortlisted | `#10b981` | 2.31:1 |
| Rejected | `#ef4444` | 3.29:1 |
| Hired | `#22c55e` | 2.09:1 |
| unknown (fallback) | `#94a3b8` | 2.37:1 |

Every status fails WCAG AA for the badge text; Reviewing amber on its
tint is effectively illegible at 11px. Status *identity* is not
colour-alone (the word is always printed, `:232`), so this is a legibility
failure rather than a meaning failure — but the word is the thing that
cannot be read. Two compounding details: (a) the inline `borderColor`
(`${color}40`, `:229`) never paints, because `.status-badge`
(`index.css:4075-4082`) declares no `border` width/style — Chrome
computes `border-style:none` by default, so the intended ring is dead
code; (b) the Shortlisted (`#10b981`) and Hired (`#22c55e`) dots/badges
contrast with each other at only 1.11:1 — at 8px dot size in the status
chips (`index.css:8542-8547`) they are the same green.

**Grey microtext fails everywhere it appears.** `.overview-card-label`
(#7b8494, 12px uppercase bold, `:8477-8483`) computes 3.77:1;
`.overview-card-sub` and `.overview-empty-line` (#8a92a0, 12.5–13.5px,
`:8491-8495,8570-8574`) compute 3.13:1. The empty-line colour is the one
used by *every* empty state on the page (status, positions, recent,
needs-attention, all three analytics empties), so the states an admin
sees precisely when there is nothing to read are the least readable text
on the page. Table headers (#5f6e82 on the final-cascade `#e9ece6`,
`:7458-7462`) compute 4.36:1 at 11px — a marginal AA miss.

Verified passing, for the record: alert text 5.91:1; position-chip and
header-pill blue (`--blue` #087568) on their tints 5.04:1; status-chip
text 8.93:1; needs-attention link text 9.92:1; date cells 8.24:1; navy
headings/values high. The fix is colour darkening only — see FIXABLE_NOW
items 1–2 for pre-computed passing hexes.

## 3. Needs attention (`Overview.tsx:252-280`)

Placement first: the section renders **after** Applications by status,
Top positions, and the full Recent applications table (up to 10 rows ×
~49px + header + section chrome ≈ 550px). With the topbar, header row and
two card rows above it, the section begins roughly 1,000px+ down the
content column — below the fold at common viewport heights (768–950px)
whenever the recent table is full. The one section whose purpose is to
prompt action is the last thing the main Overview body shows before the
analytics block. (Estimate derived from the CSS box sizes; it is also
simply last-in-DOM before `AnalyticsInsights` at `:282`.)

Semantics next. The destinations are now honest (§"What C8 got fixed"),
and the counts are verbatim `byStatus` values. What remains is visual
weighting: all three cards are the same neutral box (`.overview-quick-link`,
`index.css:8580-8599`; slate-ink text, white fill, hover turns blue) with
no urgency differentiation — "N new applications to review" (the only
genuinely actionable card) looks exactly like "N applications in
review" (work already in progress) and "N shortlisted" (forward
progress). The icons argue against the text: `AlertCircle` is the
stylesheet's error glyph (`admin-alert`, `:3771-3781`, used for both
error states on this page) and it decorates the innocuous Reviewing
card; `Check` decorates Shortlisted, implying completion of a process
that has barely started. The count itself carries no emphasis — the
whole link is uniformly weight 700, unlike the status chips which put
the number in `<strong>` (`:169`). Finally, the Shortlisted copy lost
its overclaim but also its noun: "12 shortlisted" next to "12 new
applications to review" and "12 applications in review" reads as a
fragment (12 *what*, to do *what*?). Empty state: with zero applications
of every kind (including a fresh DB) the section says "Nothing needs
attention right now." (`:278`) — vacuously true, and less honest than
the "No applications yet." used two sections above. That last point is
copy; whether Reviewing/Shortlisted belong in an "attention" panel at
all remains an owner definition (see Exclusions).

## 4. Recent applications table (`Overview.tsx:198-250`)

Rows are honestly ordered (server `created_at DESC`, §6) and the payload
is PII-trimmed server-side. Visually:

- **Width:** `.admin-table` imposes `min-width:820px` (`index.css:3906`)
  inside `.admin-table-wrapper{overflow-x:auto}` (`:3897-3902`), itself
  inside a section with 22px side padding. Horizontal scrolling starts
  when the section's inner width drops below 820px — content ≲864px ⇔
  viewport ≲1140px (nav open). At 1024px viewport ~140px of table is
  hidden; at 390px phone width roughly 470px is hidden and the **Status
  column — the most decision-relevant column — is off-screen** until the
  admin discovers sideways scroll. The wrapper has no scroll cue (no
  fade/shadow affordance, no `tabIndex`/label for keyboard scrolling).
  At ≤720px the layout adds a second scroller: `AdminLayout` puts
  `overflowX:"auto"` on `<main>` itself (`AdminLayout.tsx:268-277`), so
  phones get nested horizontal scrolling.
- **False affordance:** rows get a hover background (`:3930-3932`,
  final cascade `:6383-6386`) but nothing in the row is a link; the only
  exit is "View all applications" below the table (`:243-250`, rendered
  even when the table is empty). Hover that promises clickability and
  delivers nothing is worse than no hover.
- **Dates:** `toLocaleDateString()` (`:221`) — date only, implicit
  locale. A same-day batch renders as ten identical dates (order is
  correct in data, invisible in display), and it disagrees with the
  analytics recent-events table directly below, which uses
  `toLocaleString()` (`AnalyticsInsights.tsx:393`). One page, two
  timestamp precisions.
- **Badges:** see V-01 — the Status column is also the illegible column.
- Candidate cell is a lone name (`:214-218`); position is the apply-time
  snapshot string, printed in full with no truncation — a long position
  title widens the 820px floor further on mobile.

The analytics Recent events table (`AnalyticsInsights.tsx:364-401`)
shares the 820px floor for three columns, so on a phone the admin
side-scrolls ~450px to read Event/Path/When.

## 5. Charts and labels

**There are no charts on this page.** Neither file imports a chart
library or renders svg; the only proportional visual encoding is the
email-limit progress bar (`Overview.tsx:147-152`). Everything else —
status distribution, top positions, top events, top jobs — is rows of
equal-weight text chips (`index.css:8521-8569`) where a count of 100 and
a count of 1 occupy identical visual weight and chip width is driven by
label length, not value. The numbers are printed in every chip, so
nothing is *hidden*, but the "at a glance" promise of the header
strapline is not kept by the encoding: ranking must be read, not seen,
and once the rows wrap (narrow widths) rank order breaks across lines
with no rank numerals to re-anchor it.

Label/truncation specifics:

- Headings disclose no truncation: "Top positions" is top 6
  (`Overview.tsx:185`), "Top events" is top 10
  (`AnalyticsInsights.tsx:241-244`), "Top jobs" is top 8 by sum
  (server `index.ts:2661-2664`, re-sliced frontend `:259`), "Recent
  applications/events" are 10 (`Overview.tsx:212`,
  `AnalyticsInsights.tsx:377`). For positions and events the frontend
  holds the full map before slicing, so "…and N more" is computable
  today; for top jobs the server slices first, so it is not (Exclusions).
- No tie-breaks: positions sort by count only (`Overview.tsx:184`) —
  equal counts keep object-insertion order, i.e. whichever position's
  newest application appears first in the date-descending list, which
  presents as a ranking. Top jobs gets a views tie-break in the
  frontend (`:258`) but the server's byJob query has no `ORDER BY`
  (`index.ts:2620-2628`) and its sort (`:2663`) is sum-only, so a full
  tie retains unspecified DB group order. Top events inherits the
  server's count-desc order with no secondary key (`index.ts:2618`).
- The email progress bar has no `role="progressbar"`, no aria values,
  and no percentage text (`Overview.tsx:147-152`; CSS `:8496-8507`).
  Its direction is also ambiguous at a glance: the bar grows as sends
  are *consumed*, while the number beside it counts what *remains*
  ("5 / 5" next to an empty bar reads naturally as "nothing there").
  When the status fetch failed, the track still renders at 0% width —
  a near-invisible pale track (1.24:1 vs white) that reads as a broken
  or empty widget rather than "unavailable".
- Analytics labels vs populations (detail in §6): "Page views" counts
  `page_view` only (§6, job pages also fire `job_view`, shown separately
  under Top jobs as "views" — two definitions of *view* on one page);
  "Applies" counts success-page `apply_submit` events in 7 days, not
  application rows; "Logins" counts candidate `login_success` events
  (admin sign-ins emit none). The four cards repeat "in the last 7
  days" four times (`:320`) while the Top events / Top jobs / Recent
  events headings beneath them carry **no window label at all**
  (`:327,343,366`) — the sections most likely to be misread as all-time
  are the ones with no period stated. The Applications card ("total
  received", `Overview.tsx:133`) likewise never says "all time", which
  is the comparison an admin will inevitably make against "Applies".
- Owner-facing raw strings: Top events and Recent events print
  snake_case (`page_view`, `campaign_cta_click`, …) with no humanised
  map, despite a fixed 12-event taxonomy existing in two places
  (`tracking.ts:263-276`, `index.ts:2480-2493`). Top jobs labels are
  slugs (`jobSlug ?? slug ?? "Unknown job"`, `:251`), never job titles.
  The Recent events "Path" header (`:372`) fronts a cell that falls
  back from pathname to job slug (`:388-391`) — two semantics in one
  column under one name. (Query strings are stripped before display,
  `:137-141` + server `:2680` — that part is correct and privacy-sound.)
- Heading outline: h1 "Overview" then every section is h3 — there is no
  h2 on the page (all `.overview-section h3`, `index.css:8515-8520`).
  Sighted impact is nil; the skipped level is a document-structure defect
  worth one CSS selector to fix.

## 6. Number honesty vs the backend

Every number below was traced to its query. Arithmetic is exact
throughout; the honesty gaps are labelling (what population/window),
zero-suppression, and the malformed-200 path (V-08).

### 6.1 `/api/admin/stats` → Overview (backend `index.ts:2851-2885`)

`applicationService.list()` → `findAll()` =
`SELECT * FROM applications ORDER BY created_at DESC` (no WHERE/LIMIT,
`repositories.ts:176-179` — exact, at unbounded I/O cost; counts are
correct because nothing truncates), reduced in JS (`index.ts:2854-2869`).

| Displayed | Derivation | Source | Verdict |
|---|---|---|---|
| Applications card (`Overview.tsx:132`) | `stats.total ?? 0`, raw integer | `applications.length`, all rows/statuses/time | Exact. "total received" (`:133`) never says *all time* — see V-04. No `toLocaleString` (V-11). |
| By-status chips (`:160-172`) | 5 hard-coded statuses; zero counts omitted (`:162`) | JS reduce over `status`; enum is exactly those 5 (`schema.ts:17-23`) | Exact today. Omission hides zeros; a future 6th enum value would count in `total` but appear nowhere on the page. |
| Top positions (`:183-191`) | sort desc, `slice(0,6)` | JS reduce over the apply-time `position` text snapshot | Faithful to the stored string. Case variants / job renames split buckets; ties have no tie-break (V-07). |
| Recent rows (`:212-236`) | `slice(0,10)`, server-trimmed `{id,fullName,position,status,createdAt}` (`index.ts:2870-2878`) | date-desc list, first 10 | Order and content exact; payload correctly carries no email/phone/cover letter. |
| Needs-attention counts (`:261,267,273`) | `byStatus` verbatim | same reduce | Numbers exact; panel *definition* is the open question (Exclusions). |

### 6.2 `/api/admin/referrals/status` → email-limit card (`index.ts:4497-4505`)

Backend: `getSendStatus()` (`referrals.ts:530-538`) returns
`{dailyLimit, sentToday, remaining:max(0, limit−sentToday)}` where
`countSentToday` (`repositories.ts:821-832`) counts `status='Sent'`
referral rows with `email_sent_at ≥ today 00:00 UTC`
(`setUTCHours` `:824`) — **referral sends only**, and **"today" is a UTC
day**. Displayed `remaining / dailyLimit` is exact for that population;
the width formula `min(100, round(sentToday/max(1,limit)×100))`
(`Overview.tsx:112-120`) is correct including the lowered-limit cap.
The heading "Daily email limit" (`:136`) names a broader population
than the query (application confirmations, magic links and admin mail
do not consume this budget); the sub-label "referral emails left today"
(`:145`) narrows it, but neither label discloses UTC. Side note: the
GET path inserts the settings row on first read
(`repositories.ts:1053-1057`, current default 100) — viewing Overview
mutates a fresh DB, idempotently; not a display defect.

### 6.3 `/api/admin/analytics/summary` → AnalyticsInsights (`index.ts:2601-2687`)

Window: `days` defaults 7, clamped 1–30 (`:2603-2606`); the frontend
never sends `?days=` (`AnalyticsInsights.tsx:152` calls the bare URL),
so 7 is the only reachable value. Window is **rolling** `now − 7×24h`
(`:2607`) on **`occurred_at`, which is client-supplied**: ingest
(`:2561-2567`) replaces only invalid or >5-min-future timestamps with
server `now`; arbitrarily old client timestamps are stored as-is and
then filtered *out* of the window. All three queries filter
`occurredAt ≥ since`: byEvent `GROUP BY event_name ORDER BY count DESC`
(`:2610-2618`), byJob `WHERE job_slug IS NOT NULL GROUP BY job_slug,
event_name` (no ORDER BY, `:2620-2628`), recent `ORDER BY occurred_at
DESC LIMIT 10` (`:2630-2640`). Server aggregation: `totalEvents =
Σ byEvent` (`:2642-2647`); byJob keeps only `job_view→views` and
`apply_submit→applies`, drops zeros, sorts by `views+applies`,
`slices 8` (`:2649-2664`).

| Displayed card | Frontend derivation (`AnalyticsInsights.tsx`) | Raw source | Verdict |
|---|---|---|---|
| Total events (`:303`) | `toCount(totalEvents) \|\| ΣbyEvent` (`:194-195`) | Σ per-event counts in window | Exact. The `\|\|` fallback only fires on an inconsistent payload. |
| Page views (`:304`) | `page_view` via pick-list/fallback (`:197-199`) | `count(event_name='page_view')` | Exact for `page_view`, which excludes `/admin*` at source (`App.tsx:189` — the panel's own views are not counted ✔) and excludes `job_view`, fired separately per job slug (`JobPage.tsx:386`). Label collision with Top jobs' "views" (V-12). Raw hit count: route-change deduped once per pathname (`App.tsx:185`), includes owner testing, not bot-filtered (stored `device` never aggregated). |
| Applies (`:305`) | `apply_submit` pick, else Σ byJob applies, else string-match fallback (`:205-218`) | `count('apply_submit')` in window | Primary path exact — but it counts **events**, fired on the success page (`ApplicationSuccess.tsx:64`), sessionStorage-deduped per application, with the source itself noting duplicates are still recorded per mount when storage is blocked (`:60-63`). Not the same population as the all-time Applications card above it (V-04). The byJob fallback counts only slug-bearing rows — a smaller population, reachable only if the key is absent. |
| Logins (`:306`) | `login_success` (+ dead `login_password`) or `*login*` sum (`:220-239`) | `count('login_success')` | Exact for the real event. Producers are candidate-only (`CandidateLogin.tsx:100`, `CandidateVerify.tsx:46`); admin sign-ins emit nothing; `login_password` does not exist in either taxonomy — dead branch. Label omits "candidate". |
| Top events (`:330-335`) | byEvent >0, sort desc, `slice(0,10)` (`:241-244`) | per-event counts | Counts exact; names raw snake_case (V-12); no window label (V-07). |
| Top jobs (`:346-357`) | per slug views/applies, sort sum then views, `slice(0,8)` (`:246-259`) | server byJob (already ≤8) | Numbers exact per their narrow definitions: `views`=`job_view` with slug only (not page_view on the job page, apply_start, saves, campaign clicks — all slug-bearing upstream, all ignored at `index.ts:2657-2658`); slug labels, never titles; `views+applies` adds funnel-top to funnel-bottom with no conversion view. |
| Recent events (`:377-395`) | `slice(0,10)`; Path = `safePath(path) ?? jobSlug` (`:387-391`) | server LIMIT 10, path query-stripped at ingest and read (`index.ts:2680`) | Order/content exact, no email/PII fields selected (`:2630-2636`). Path column mixes pathname and slug (V-12). |

Zero-representation asymmetry worth naming: `groupBy` produces no row
for zero-count events, so with any data present the four cards show
truthful `0`s — but with *no* data the cards vanish entirely (V-10),
while the Applications card on the same page shows a literal `0`. An
admin cannot distinguish "panel working, quiet week" from "panel
empty-state" without noticing the one-line copy, and (V-08) not from a
malformed payload either.

### 6.4 The three clocks (V-04, summary)

One screen, three undisclosed time semantics: Applications/status/
positions/recent = **all-time** DB rows; analytics cards = **rolling
7×24h on client timestamps**; email limit = **UTC calendar day**. The
only period disclosure anywhere is the four repeated card sub-labels.
This is the page's main honesty risk: not wrong numbers, but numbers an
admin will inevitably compare across incompatible windows ("Applies 3"
under "Applications 41") with nothing on screen to explain the gap.

## 7. Error / empty / loading states (visual behaviour)

| State | What renders | Assessment |
|---|---|---|
| Overview loading (`Overview.tsx:86-93`) | Full replaces page: 90px-padded white loading card, spinner + "Loading overview…" | No skeleton: header/cards/sections pop in and push content down (CLS-style jump). Critically, `<AnalyticsInsights/>` is *below* this early return, so its fetch does not start until stats+email settle — the admin watches spinner #1, then content, then spinner #2 inside the analytics section (`AnalyticsInsights.tsx:267-276`). Two sequential loading experiences for one page. |
| Stats rejected (`Overview.tsx:95-105`) | Red alert (no title, no cards) + analytics panel mounts below | Isolation fixed vs C8 ✔, but the loaded email-card data is discarded unseen, and there is no Retry — recovery is a manual reload. Alert has no `role="alert"`; copy is the raw server string (e.g. "Failed to retrieve statistics", `index.ts:2883`; schema-guard 503 "Service temporarily unavailable"). Contrast of the alert itself passes (5.91:1). |
| Stats 200 but malformed | Zeros everywhere: `0`, "No applications yet." ×2, "No recent applications.", "Nothing needs attention…" | **False-zero display** (V-08): `setStats(statsData?.stats ?? {})` (`:62`) + `?? 0` defaults render a broken payload identically to a fresh DB. Current backend always sends the shape, so this needs version skew/a mangling proxy — latent, but the failure mode chosen is "confident zeros". |
| Email rejected | `—` value, "status unavailable right now" sub, 0%-width bar still rendered | Degradation works; the empty track (1.24:1) still paints, reading as a broken widget (V-07). |
| Email 200 but malformed | `—` value, sublabel **"referral emails left today"**, 0% bar | The worst micro-state on the page: dash + a "left today" claim + empty bar invites reading as "0 left / exhausted". `sendFailed` is set only on rejection (`:72-76`), not on fulfilled-null (`:70-71`). |
| Analytics loading (`:267-276`) | Section card containing `.admin-loading` (itself a bordered white box) with inline `padding:30` | White-box-in-white-box nesting; appears mid-page after Overview's own loader disappears. |
| Analytics error (`:279-289`) | Section + red alert, raw message, no Retry | 5xx now reaches here correctly ✔. Message is server jargon ("Failed to fetch analytics summary"). No `role="alert"`. |
| Analytics empty (`:291-299`) | One grey line (3.13:1), all cards/sections hidden | Conflates three causes in one copy: 404 (version skew), `TypeError` network failure (deliberate per `:160-168` — an offline admin is told events simply aren't flowing), and genuine zero traffic **or a malformed 200** (`hasData` false path). The most ambiguous state on the page. |
| Analytics partial data | Cards show; Top events/jobs print their own empty lines if empty — but "Recent events" section is omitted entirely when `recent` is empty (`:364`) | Inconsistent empty treatment within one panel; a truncated-looking page bottom. (With today's backend, recent-empty + events-present is possible, so this is reachable, not just defensive.) |
| Fresh migrated DB (all zeros) | Applications `0`; email card real values (settings row auto-created, §6.2); three "No applications yet/recent" lines; needs-attention "Nothing needs attention right now."; analytics one-liner | Mostly correct zeros ✔. Notes: needs-attention copy is vacuous at zero total (V-05/V-10); analytics hides its `0`s (V-10); every empty line is 3.13:1 grey (V-02). Unmigrated DB → schema-guard 503 on all three endpoints → single alert + analytics error/empty per above; refusing to guess numbers is correct, the generic copy is the only complaint. |

## 8. Hypotheses checked and cleared

- *Admin's own browsing inflates Page views?* No — tracker returns early
  for `/admin*` (`App.tsx:189`).
- *Recent table shows stale/wrong slice?* No — 10 sent, 10 shown, order
  preserved (`index.ts:2870`, `Overview.tsx:212`, `repositories.ts:178`).
- *Needs-attention counts ≠ destination list?* No — `?status=` is
  honoured and validated end-to-end (`Applications.tsx:181-187,222`).
- *Shortlisted card overclaims assessment access?* No longer — copy no
  longer asserts unlock (gate itself: Shortlisted **and** completed tech
  check, unchanged). C8 §3.2 closed.
- *Badges/dots are the only carrier of status meaning?* No — status word
  is always printed in chips and badges. The V-01 failure is legibility
  of that word, not missing text.
- *Keyboard focus invisible on quick links?* No — global `:focus-visible`
  (`index.css:427-430`).
- *Spinners animate under reduced-motion?* No — global kill rule
  (`index.css:5555-5562`) applies.
- *PII in either payload?* No — stats recent trimmed (`index.ts:2870-2878`);
  analytics selects only event/time/slug/path (`:2630-2636`), query-stripped.
- *Header pill / position chips contrast?* Pass (5.04:1, §2).

---

## FIXABLE_NOW

Frontend/CSS/copy-only fixes using existing APIs and data. No schema,
env, deploy, or product-definition changes. Priority order; not applied.

1. **Make status badges legible and bordered (V-01).** In
   `index.css:4075-4082` add `border:1px solid transparent;` to
   `.status-badge` so the inline `borderColor` (`Overview.tsx:229`)
   finally paints. In `Overview.tsx:14-20` add a darkened text-colour
   map (keeping `STATUS_COLORS` for bg tint/border) with values computed
   to pass ≥4.6:1 on their own 10% tint — New `#595cd9`, Reviewing
   `#935f07`, Shortlisted `#0a7854`, Rejected `#bf3636`, Hired
   `#147638`, fallback `#606a78` — and use it for the badge `color` at
   `:228`. Optionally widen the Shortlisted/Hired separation by using
   the darkened pair above for the status-chip dots too (`:167`).
2. **Darken the grey microtext (V-02).** `index.css:8482` (#7b8494 →
   `#6b7280`, 4.83:1 on white) and `:8493,8573` (#8a92a0 → `#6b7280`).
   For table headers, scope a passing colour to overview tables rather
   than touching the shared `--bp-ui-muted`: add
   `.overview-section .admin-table thead th { color:#525f70; }`
   (5.45:1 on `#e9ece6`) near the overview block.
3. **Kill the grid orphans (V-03).** Give the analytics grid its own
   rule instead of sharing `.overview-grid`: add class
   `overview-grid--4` at `AnalyticsInsights.tsx:313` with
   `grid-template-columns:repeat(4,minmax(0,1fr))` and media queries
   `≤1000px → repeat(2,minmax(0,1fr))`, `≤560px → 1fr`. Similarly pin
   `.overview-quick-row` (`index.css:8575-8579`) to
   `repeat(3,minmax(0,1fr))` above 720px and `1fr` at ≤720px, so the
   tablet band never shows 2+1.
4. **Label the clocks and populations (V-04, V-12).** Copy-only:
   Applications sublabel (`Overview.tsx:133`) →
   `total received (all time)`; email heading (`:136`) →
   `Daily referral email limit`, sublabel (`:145`) →
   `referral emails left today (UTC)`; analytics cards
   (`AnalyticsInsights.tsx:304-306`) → `Page views` stays but add the
   population words: `Apply submissions (events)`, `Candidate logins`;
   append `{periodLabel}` sub-lines under the `Top events` (`:327`),
   `Top jobs` (`:343`) and `Recent events` (`:366`) headings, matching
   the cards. Rename the Recent events header `Path` (`:372`) →
   `Path / job`.
5. **Promote and differentiate needs-attention (V-05).** Move the whole
   section (`Overview.tsx:252-280`) above "Recent applications" in JSX
   (no data change). Emphasise counts with `<strong>` in each link;
   swap icons — New keeps `ClipboardList`, Reviewing
   `AlertCircle` → `Eye` (already used in admin, e.g.
   `Applications.tsx:10`), Shortlisted `Check` → `ClipboardList` is
   taken, so use `ArrowRight`-style continuation or drop to text-only
   with the strong count; complete the Shortlisted copy to
   `"{n} application(s) shortlisted"` with the same singular/plural
   handling as `:261`. Fresh-DB copy: when `total === 0` render
   "No applications yet." instead of "Nothing needs attention right
   now." (`:278`).
6. **Disclose truncation; add proportional weight (V-07).** Headings:
   `Top positions (top 6)` (`Overview.tsx:180`), `Top events (top 10)`
   (`AnalyticsInsights.tsx:327`), `Recent applications` →
   `Recent applications (latest 10)` (`Overview.tsx:199`). Where the
   frontend holds the full map, append ` · +{n} more` — positions
   (`Object.keys(byPosition).length − 6`, `:181-195`) and events
   (`Object.keys(byEvent).length − 10`, `:241-244`); do **not** fake
   this for top jobs (server pre-slices — Exclusions). Add a stable
   tie-break to the positions sort (`:184`):
   `(b[1]-a[1]) || a[0].localeCompare(b[0])`. For visual weight without
   new data, render a thin count-proportional bar inside position/event
   chips: a `<span>` with inline `width:${count/max*100}%` under the
   chip text (new `.overview-chip-bar` CSS), keeping the printed number.
7. **Progress bar semantics (V-07).** Wrap the track
   (`Overview.tsx:147-152`): `role="progressbar" aria-valuemin={0}
   aria-valuemax={100} aria-valuenow={sentPercent}
   aria-label="Referral emails sent today"`. Render the track only when
   `sendStatus` is non-null, so the unavailable state shows the `—`
   value and sublabel without a misleading 0% bar.
8. **Stop rendering malformed 200s as zeros (V-08).** In
   `Overview.tsx:60-76`: treat a fulfilled stats response whose
   `stats.total` is not a finite number as an error (reuse the rejection
   branch wording) instead of `?? {}`; treat a fulfilled send response
   without numeric `dailyLimit/sentToday/remaining` as `setSendFailed(true)`.
   In `AnalyticsInsights.tsx:151-156`: if the unwrapped payload carries
   none of `totalEvents/total_events/byEvent/byJob/recent`, route to the
   error state with "Analytics data was unavailable" rather than the
   events-flowing empty line.
9. **Retry + announced errors + non-sequential loading (V-09).** Extract
   each component's load into a callable function and add a Retry button
   beside the alert text in `Overview.tsx:98-101` and
   `AnalyticsInsights.tsx:283-286`; add `role="alert"` to both
   `.admin-alert` containers. Mount `<AnalyticsInsights/>` during
   Overview loading as well (render it under the loading card at
   `:86-93`, or replace the full-page loader with card-shaped skeleton
   shells so both fetches start together) and the page stops
   jumping. Replace the analytics loading box-in-a-box
   (`AnalyticsInsights.tsx:269-275`) with a plain centred spinner inside
   the section (drop the nested `.admin-loading` card classes).
10. **Consistent zero/empty rendering (V-10).** In
    `AnalyticsInsights.tsx:291-300`, when the endpoint responded
    successfully but `hasData` is false, keep the four cards visible
    with `0` values (mirroring the Applications card) and keep the
    "events are flowing" line as the sub-note — reserving the bare
    one-liner for the 404/network `empty` state, with copy that names
    the cause ("Analytics isn't available yet" vs "No events in the
    last 7 days"). Render the "Recent events" section shell with its
    empty line (matching `:338,360`) instead of omitting it at `:364`.
11. **Recent tables: width, hover honesty, timestamps (V-06).** Add an
    `overview-table` modifier class on both tables
    (`Overview.tsx:202`, `AnalyticsInsights.tsx:368`): under 760px set
    `.overview-table{min-width:600px}` (recent applications) /
    `min-width:480px` (recent events is 3-column — use a second modifier
    or a shared 560px), and `overflow-wrap:anywhere` on position/path
    cells so long strings wrap instead of widening the floor. Remove
    the hover background for these static tables
    (`.overview-table tbody tr:hover{background:transparent}`) or make
    the candidate name a link to
    `/admin/applications?search={encodeURIComponent(fullName)}` using
    the destination's existing `?search=` support
    (`Applications.tsx:175-180`). Change `toLocaleDateString()` (`:221`)
    → `toLocaleString()` to match the analytics table. Add
    `scope="col"` to both tables' `<th>`s while touching them.
12. **Formatting and heading parity (V-11, V-12).** Apply
    `toLocaleString()` to every Overview number: total (`:132`),
    email value (`:139`), status counts (`:169`), position counts
    (`:189`), needs counts (`:261,267,273`); add
    `font-variant-numeric:tabular-nums` to `.overview-card-value` and
    chip `strong` rules. Change section headings h3→h2 in both files
    (extend the selector at `index.css:8515` to
    `.overview-section h2, .overview-section h3`). Humanise event names
    with a 12-entry label map keyed by the existing taxonomy
    (`tracking.ts:263-276` — e.g. `page_view→Page view`,
    `apply_submit→Application submitted`, `login_success→Candidate
    login`, fallback raw name) applied at `AnalyticsInsights.tsx:332,385`;
    retitle `Top jobs` → `Top jobs (by job slug)` (`:343`) and the
    `Page views` card label (`:304`) → `Page views (excl. job views)`.

Excluded from FIXABLE_NOW (need a decision or a backend change, not
just code/copy):

- **Needs-attention definition** (V-05, C8 §8.1 stands): whether
  Reviewing/Shortlisted belong in an "attention" panel at all, and
  whether it should surface stale `New`, Shortlisted-without-completed-
  tech-check, or tech-check-complete-but-assessment-not-started. Needs
  new backend aggregates (tech-check state is not in the stats payload)
  and an owner threshold. Item 5 fixes placement/copy only.
- **Analytics window control and clock unification** (V-04): a 7/30-day
  selector (backend already accepts `?days=1..30`), calendar-ising the
  rolling window, and the referral card's UTC-vs-local day boundary are
  product/ops decisions. Item 4 fixes disclosure only.
- **Top-jobs "+N more" and job titles** (V-07/V-12): the server slices
  byJob to 8 before the client sees it (`index.ts:2661-2664`) and
  aggregates by slug with no join to `jobs` titles. Showing true totals
  or titles needs a backend payload change; counting "and N more" for
  jobs from the client would be fabrication.
- **Client-timestamp trust** (`index.ts:2561-2567`, §6.3): flooring
  `occurredAt` or aggregating on server `created_at` changes what
  historic rows mean — a data-policy decision. The visible symptom
  (events silently falling out of the 7-day window) is noted for that
  decision.
- **Stats aggregation cost** (`index.ts:2853-2869` loads every
  application row to count): SQL `count/group by` would return identical
  numbers at bounded cost, but it is a backend change outside this
  visual pass; flagged so the fix list is complete.
- **Live-render verification** of the derived geometry (V-03 orphan
  band, V-05 fold position, V-06 scroll amounts): needs an authenticated
  browser session at representative widths; static derivation is stated
  as such throughout.
