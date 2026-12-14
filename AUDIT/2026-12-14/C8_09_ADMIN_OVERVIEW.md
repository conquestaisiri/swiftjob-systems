# C8-09 — Admin Overview + Analytics audit (read-only)

Date: 2026-12-14 · Auditor remit: every displayed number on the admin Overview
page traced to its raw query in `workers-api`; needs-attention cards; recent
table; analytics window/grouping; labels; fresh-DB empty state.
No code was edited. Line references are to the current tree.

Files audited:

- `artifacts/swiftjob-systems/src/pages/Admin/Overview.tsx`
- `artifacts/swiftjob-systems/src/pages/Admin/AnalyticsInsights.tsx`
- `artifacts/swiftjob-systems/src/lib/adminApi.ts` (error/status propagation)
- `workers-api/src/index.ts` — `GET /api/admin/stats` (`:2723`),
  `GET /api/admin/analytics/summary` (`:2473`), `GET /api/admin/referrals/status`
  (`:4318`), analytics ingest (`:2350-2469`), schema-guard middleware (`:139-147`)
- `workers-api/src/repositories.ts` — `findAll` (`:176`), `countSentToday`
  (`:815`), `getSettings` (`:1039`)
- `workers-api/src/services/referrals.ts` — `getSendStatus` (`:530`)
- `workers-api/src/services/applications.ts` — `list()` (`:109`)
- `workers-api/src/services/schema.ts` — startup guard
- `workers-api/src/schema.ts` — `application_status` enum (`:17`), `analyticsEvents` (`:448`)
- `workers-api/migrations/001_init.sql`, `019_analytics_events.sql`
- Producers: `App.tsx` PageViewTracker (`:179`), `tracking.ts` (12-event enum `:263`),
  `JobPage.tsx:374`, `ApplicationSuccess.tsx:64`, `CandidateLogin.tsx:96`,
  `CandidateVerify.tsx:45`
- Destination check: `pages/Admin/Applications.tsx` (`:175-216`) · gate check:
  `workers-api/src/services/assessmentAccess.ts`

## Verdict

The arithmetic is honest: every headline number on Overview is a faithful
count of database rows (verified per-number in §1). There are no fabricated,
hard-coded, or double-counted headline figures, and both admin endpoints are
behind `adminAuth` with PII trimmed from payloads.

The defects are in **labelling, failure isolation, and empty/error states**,
not in counting:

1. **Analytics server errors are silently masked as "no data"** (500 body
   `"Failed to fetch analytics summary"` matches the frontend's
   `/failed to fetch/i` "not ready" regex — §5.1). This is the most serious
   finding: a broken analytics query looks exactly like a quiet week.
2. **"Shortlisted — assessments unlocked" overclaims**: assessments require
   Shortlisted **and** a completed tech check (`assessmentAccess.ts:6`); the
   stats payload carries no tech-check count, so the card asserts a gate
   state it cannot know (§3).
3. **All three needs-attention links land on the unfiltered Applications
   page**, and that page does not read a `?status=` parameter at all (§3).
4. **One failed sub-request blanks the whole Overview** (`Promise.all` over
   stats + referral status, §5.2), which also prevents the deliberately
   isolated analytics panel from mounting.

Fresh-DB behaviour splits cleanly into two cases (§6): a *migrated* empty DB
renders correct zero/empty states everywhere; an *unmigrated* DB returns 503
from the schema guard on every request and Overview collapses to a single
alert — correct in refusing to guess, but with no per-panel degradation.

None of the numbers are wrong for the wrong reason today; several labels
promise more (or different things) than the query behind them delivers.

---

## 1. Every displayed number, traced to its raw query

### 1.1 `GET /api/admin/stats` → Overview cards/sections (`Overview.tsx:49-65,99-102`)

Backend (`workers-api/src/index.ts:2723-2757`): loads
`applicationService.list()` → `applicationRepository.findAll()` →
`SELECT * FROM applications ORDER BY created_at DESC` (no `WHERE`, no
`LIMIT`, `repositories.ts:176-179`), then reduces in JS:

```ts
total: applications.length,
byStatus: reduce(acc[a.status]++),
byPosition: reduce(acc[a.position]++),
recentApplications: applications.slice(0, 10).map(trimmed row)
```

| Displayed number | Frontend derivation | Raw source | Verdict |
|---|---|---|---|
| **Applications** card (`Overview.tsx:124`) | `stats.total ?? 0`, raw, no `toLocaleString` | `applications.length` (all rows, all statuses, all time) | ✅ Exact. Label "total received" (`:125`) is accurate — but see §1.3 on window ambiguity vs the analytics "Applies" card. |
| **Applications by status** chips (`:148-160`) | `byStatus[status]` for the 5 hard-coded `STATUS_ORDER` values; zero-count statuses omitted | JS reduce over `applications.status` (pgEnum `New/Reviewing/Shortlisted/Rejected/Hired`, `schema.ts:17-23`, migration `001:6`) | ✅ Exact today — the hard-coded order is identical to the enum and to `Applications.tsx:45 STATUS_OPTIONS`. ⚠ Unknown future enum values would be counted in `total` but silently invisible here (and in Needs attention). |
| **Top positions** chips (`:171-179`) | `Object.entries(byPosition).sort(desc).slice(0,6)` | JS reduce over `applications.position` — free **text snapshot** taken at apply time, not a join to `jobs` | ⚠ Faithful count of the stored string, with caveats in §4.2. |
| **Recent applications** rows (`:200-224`) | `recent.slice(0, 8)` rendered as table rows | Server `slice(0,10)` of the `created_at DESC` list | ⚠ Order correct (most recent first); 2 of the 10 server rows are discarded client-side (§2). |
| **Needs attention** counts (`:246-263`) | `byStatus.New / .Reviewing / .Shortlisted` verbatim | Same `byStatus` reduce | ⚠ Numbers exact; what they *mean* is the problem (§3). |
| Status badge colours (`:215-218`) | `STATUS_COLORS[app.status]` with `#94a3b8` fallback | — | ✅ Colour is decorative only; status text always rendered. |

Privacy (verified good): the stats payload is trimmed server-side to
`id, fullName, position, status, createdAt` (`index.ts:2742-2750`, with an
explicit comment). No email/phone/cover letter leaves the Worker — even
though the Worker internally loads full `SELECT *` rows (performance note §7).

### 1.2 `GET /api/admin/referrals/status` → "Daily email limit" card (`Overview.tsx:104-141`)

Backend (`index.ts:4318-4326` → `referrals.ts:530-538`):

```ts
settings  = referralRepository.getSettings()        // referral_settings id=1
sentToday = referralRepository.countSentToday()     // COUNT(*) WHERE status='Sent'
                                                    //   AND email_sent_at >= today 00:00 UTC
remaining = max(0, settings.dailySendLimit - sentToday)
```

`countSentToday` (`repositories.ts:815-826`) sets the boundary with
`start.setUTCHours(0,0,0,0)` — **the "day" is UTC midnight**, not admin-local
or candidate-local time.

| Displayed | Derivation | Verdict |
|---|---|---|
| `remaining / dailyLimit` (`:131`) | Direct from payload | ✅ Exact for referral sends. |
| Progress bar width (`:136-140`) | `min(100, round(sentToday / max(1,dailyLimit) * 100))` (`:104-112`) | ✅ Arithmetic right (capped at 100 when the limit was lowered below sends already made). Bar has no `role="progressbar"`/`aria-valuenow` — the percentage exists only as a pixel width (§4.3). |
| "—" when `sendStatus` null (`:132`) | `sendData.status ?? null` | Only reachable on a malformed 200 body; on a real failure `Promise.all` rejects first (§5.2), so this branch is effectively dead defensive code. |

Label mismatch (the card's real defect): the heading says **"Daily email
limit"** but the counted population is *referral outreach sends only* —
rows in `referrals` with `status='Sent'` (`markSent`, `repositories.ts:868`).
Application confirmations, status-update emails, magic links, and admin mail
(`emailDeliveryService`, `/api/admin/mail/*`) do **not** consume this budget.
The sub-label "referral emails left today" (`:134`) does say this, so a
careful reader is not misled — but the heading alone overclaims, and neither
label discloses that "today" is a UTC day (§4.1).

### 1.3 `GET /api/admin/analytics/summary` → Analytics insights (`AnalyticsInsights.tsx`)

Backend (`index.ts:2473-2559`). Default `days=7` (no query param is sent by
the frontend, `:151`), clamped `1..30` (`:2475-2478`), rolling window
`since = now − days·24h` (`:2479`), applied as `occurredAt >= since` to all
three queries:

1. `byEvent`: `SELECT event_name, count(*)::int … GROUP BY event_name ORDER BY count DESC`
2. `byJob`: `… WHERE job_slug IS NOT NULL GROUP BY job_slug, event_name`
3. `recent`: `… ORDER BY occurred_at DESC LIMIT 10`

JS aggregation: `totalEvents = Σ byEvent counts`; `byJob` keeps only
`job_view → views` and `apply_submit → applies` (`:2529-2530`), drops
zero rows, sorts by `views+applies`, slices 8 (`:2533-2536`).

| Displayed card (`:298-303`) | Frontend derivation | Raw source | Verdict |
|---|---|---|---|
| **Total events** | `toCount(totalEvents) || Σ byEvent` (`:190-191`) | Server Σ of per-event counts in window | ✅ Exact. Note the `\|\|` fallback only fires if the server sends `0`/absent while `byEvent` is non-empty (inconsistent payload) — harmless. |
| **Page views** | `pickCount(["page_view",…]) ?? sumMatching(==="page_view")` (`:193-195`) | `count(event_name='page_view')` in window | ⚠ Exact for `page_view`, but the label invites misreading (§4.4): job pages fire `page_view` *and* `job_view`, and `job_view` is not in this number. Admin routes are correctly excluded at source (`App.tsx:189`). |
| **Applies** | `pickCount(["apply_submit",…]) ?? (byJobApplies>0 ? byJobApplies : sumMatching(apply+submit))` (`:201-214`) | `count(event_name='apply_submit')` in window (primary path) | ⚠ Primary path exact. Fallback path (only if the key is absent) sums `byJob.applies`, which counts **only rows with a non-null `jobSlug`** — a silently smaller population. Event ≠ application row (§4.4). |
| **Logins** | `login_success + login_password` if `login_success` present, else sum of `*login*` minus magic/logout (`:216-235`) | `count(event_name='login_success')` | ⚠ Exact for the real event. `login_password` does not exist in the ingest enum (`index.ts:2352-2365`) or client list (`tracking.ts:263-276`) — dead branch. Both real producers (password `CandidateLogin.tsx:96`, magic link `CandidateVerify.tsx:45`) emit `login_success` with a `method` property the summary ignores. Label doesn't say "candidate" (§4.4). |
| **Top events** chips (`:324-332`) | `byEvent` entries `>0`, sort desc, `slice(0,10)` (`:237-240`) | Per-event counts (above) | ✅ Counts exact; raw snake_case names shown to the owner with no human labels and no window label on the section (§4.5). |
| **Top jobs** chips (`:342-352`) | Per slug: `views`, `applies`, sort by `views+applies` then `views`, `slice(0,8)` (`:242-255`) | `byJob` (server already sliced to 8 by the same key) | ⚠ Numbers exact per their definitions; definitions are narrower than the heading (§4.6). |
| **Recent events** table (`:373-392`) | `recent.slice(0,10)`; Path = `safePath(path) ?? jobSlug` | Server `LIMIT 10 … occurred_at DESC` | ✅ Order/count exact. The Path column mixes two semantics (pathname *or* slug) in one cell (§4.5). |

Window/grouping facts (all verified in code):

- The window is a **rolling 7×24 h** interval keyed on `occurred_at`
  (client-supplied, see §5.3), **not** calendar days — unlike the referral
  card's UTC-midnight day. Two cards on the same page use two different
  notions of "today/week" with no disclosure.
- The frontend **never sends `?days=`** (`AnalyticsInsights.tsx:151` calls the
  bare URL), so the backend's 1–30 clamp and the frontend's `periodLabel`
  (`in the last N days`, `:182-184`, defaulting to 7) are currently only
  reachable at N=7. There is no UI to change the window.
- `byEventTotal`/card values exclude anything with `occurred_at < since`,
  including events *received* late but timestamped earlier.
- No distinct-user/session counting anywhere: "Page views" is raw hits
  (route-change deduped once per pathname by `PageViewTracker`,
  `App.tsx:185`), includes the owner testing candidate flows, and is not
  bot-filtered (the stored `device` column is never used in aggregation).
  Admin routes themselves are excluded at capture (`App.tsx:189`), which is
  correct and worth stating because the panel's own views are not counted.

---

## 2. Recent applications table (`Overview.tsx:186-238`)

What is right: rows are the newest applications first (server order
`created_at DESC` survives both slices), the payload is PII-trimmed, and the
"View all applications" link is always present.

Defects:

1. **10 sent, 8 shown, heading says neither.** Server slices 10
   (`index.ts:2742`); frontend slices 8 (`:200`). Two rows are fetched and
   thrown away on every load, and "Recent applications" discloses no count,
   so an admin cannot tell whether the table is complete for "today".
2. **Date-only "Applied" column.** `toLocaleDateString()` (`:209`) with no
   time and no explicit locale/timezone — a same-day pile-up is ordered
   correctly but *displayed* as identical dates. (The analytics recent-events
   table right below it does use `toLocaleString()`, `:389` — inconsistent.)
3. **Rows are dead ends.** No link to the application detail; the only exit
   is the generic "View all applications" link to the unfiltered list
   (`:231-237`), where the admin must search again for a row they can
   already see. All rows render full name + position even when the
   application was for a since-hidden/renamed job (position is a snapshot
   string, §1.1).

## 3. Needs-attention cards (`Overview.tsx:240-268`)

Condition: shown iff `New>0 || Reviewing>0 || Shortlisted>0`; otherwise
"Nothing needs attention right now." Each card is a link, and **all three
links are the identical bare `/admin/applications`** (`:247,253,259`).

1. **Links don't filter.** There is no `?status=` on any card, and the
   destination cannot honour one anyway: `Applications.tsx` initialises
   `statusFilter` to `""` (`:181`) and reads only `?search=` from the URL
   (`:175-180`) — even though its own fetch already supports a `status`
   query param (`:216`). Clicking "3 new applications to review" lands on
   the full unfiltered list (page 1, newest first). The count and the
   destination disagree.
2. **"shortlisted — assessments unlocked" is false as stated.**
   `canAccessRoleAssessment` requires `status === "Shortlisted" &&
   techCheckStatus === "completed"` (`assessmentAccess.ts:6`); the Overview
   stats payload contains **no tech-check data at all**, so a Shortlisted
   candidate who hasn't completed (or been sent) the technical check is
   counted here as "assessments unlocked". This also collapses exactly the
   distinctions repo guidance says to keep separate (application status vs
   technical-check completion vs assessment availability).
3. **The selection itself is debatable.** `Reviewing` ("N in review",
   `:255`) is work *in progress*, not an alert; `Shortlisted` is forward
   progress. Meanwhile nothing here considers age/staleness, pending tech
   checks, or in-progress assessments — the things that genuinely become
   "needs attention" over time. As built, the section is a status-count
   restatement with an alert icon on the middle card. (Numbers exact;
   semantics need an owner decision — §8.)
4. **Copy asymmetry.** Only the New card handles singular/plural
   (`:249`); "N in review" omits the noun entirely. Minor, but on a card
   whose whole job is to prompt an action, precision matters.
5. Fresh/terminal-only databases: if every application is `Hired` or
   `Rejected`, the section correctly reports nothing — but on a brand-new
   system it says "Nothing needs attention right now." about a database
   with no applications at all (§6). Vacuously true, slightly reassuring
   where "No applications yet" would be more informative.

## 4. Labels and terminology

### 4.1 "Daily email limit" vs referral-only budget
§1.2. Heading should name the population it counts. Neither label discloses
UTC-day boundaries: an email sent at 01:00 local (previous UTC day) expires
from the count at UTC midnight, which can be mid-morning local time. The
admin is never told which clock "today" uses.

### 4.2 "Top positions" is top 6 *stored position strings*
- Grouping key is the verbatim `applications.position` text: case variants
  ("Data Analyst" vs "data analyst") form separate buckets, and a renamed
  job splits its historical applications across two chips.
- Sort (`:172`) has **no tie-breaker**: equal counts keep JS-object
  insertion order, which here means "whichever position's newest
  application happens to appear first in the DESC-by-date list". Ties thus
  present as a ranking they aren't.
- Positions ranked 7+ are invisible with no "…and N more" affordance;
  the heading doesn't say "(top 6)".

### 4.3 Progress bar semantics
`<div style={{width}}>` (`:135-140`) with no `role="progressbar"`,
`aria-valuenow/min/max`, or text alternative. The numbers beside it carry
the information for sighted users; assistive tech gets nothing from the bar.

### 4.4 Analytics card labels vs their populations
- **"Applies"** counts `apply_submit` *events* fired on the success page
  (`ApplicationSuccess.tsx:64`), deduped per `applicationId` in
  `sessionStorage` — but the code itself notes that when storage is blocked
  it still records per mount (`:60-63`), so duplicates are possible exactly
  where storage is unavailable. It is **not** the same population as the
  "Applications — total received" card three sections above (all-time DB
  rows, no window): the two numbers will routinely differ (7-day event
  window vs all-time; success-page views vs submitted rows; events without
  a reachable success page never counted) and nothing on the page explains
  the discrepancy an admin will inevitably spot.
- **"Page views"** = `page_view` events only. A job page generates both a
  `page_view` (route tracker) and a `job_view` (slug tracker,
  `JobPage.tsx:374`), so job traffic is represented in this card *and* in
  Top jobs' "views" — under two different definitions of "view" on one page.
- **"Logins"** = candidate `login_success` events only. Admin sign-ins emit
  no such event, failed attempts emit nothing, and account *creation*/magic
  -link requests are not counted. The label doesn't say "candidate".
- All four cards carry the `in the last 7 days` sub-label (`:316`) — good —
  but the three sections below them (Top events / Top jobs / Recent events)
  carry **no window label at all**, inviting an all-time reading.

### 4.5 Raw event names and the mixed Path column
Top events and Recent events display raw snake_case (`page_view`,
`apply_start`, …) to the owner with no humanised mapping, despite there
being a fixed 12-event taxonomy in two places (`tracking.ts:263`,
`index.ts:2352`). The Recent events "Path" cell falls back from pathname to
job slug (`:384-387`), so one column silently alternates between a URL
path and a job identifier.

### 4.6 "Top jobs" definition (heading promises more than the query)
Per slug, `views` = `job_view` events **with that `jobSlug`** only (not
`page_view`s on the job page, not `apply_start`, `job_save`, or campaign
clicks — all of which carry `jobSlug` upstream but are ignored by
`index.ts:2529-2530`). `applies` = `apply_submit` with non-null slug.
Sorting by `views + applies` (`:2535`, re-done `:254` frontend) adds a
top-of-funnel count to a bottom-of-funnel count with no conversion view.
Labels are slugs, never job titles (no join to `jobs`), so deleted/renamed
jobs still chart under their old slug. Server slices to 8 *before* the
frontend re-sorts/slices to 8 — consistent today only because both sort by
the same key.

### 4.7 Smaller label points
- Header strapline "Hiring at a glance" (`:118`) is the only unquantified
  line in the header area; harmless.
- Applications total is rendered without thousands separators while every
  analytics number uses `toLocaleString()` (`:314,329,349`) — cosmetic
  inconsistency once counts pass 999.
- Status dots are colour-only enhancers; the status text is always present
  (`:157`), so this is **not** a colour-alone failure. ✔

## 5. Failure handling and data integrity

### 5.1 Analytics 500s are masked as the empty state — highest severity
`adminFetch` throws `new Error(data?.error || \`Request failed (${status})\`)`
and discards the numeric status (`adminApi.ts:40-43`). `AnalyticsInsights`
then classifies "not ready" by regex over the *message*
(`/404|not found|failed to fetch|network/i`, `:161-163`). The summary
endpoint's own 500 body is `{error: "Failed to fetch analytics summary"}`
(`index.ts:2557`) — which **matches `/failed to fetch/i`** and is therefore
rendered as `state="empty"`: *"Analytics will appear here once events are
flowing."* A genuinely broken analytics backend (dropped table permissions,
query failure) is indistinguishable from a quiet week. Browser network
`TypeError`s ("Failed to fetch") legitimately land in the same bucket, which
is presumably how the collision went unnoticed. The 503 schema-guard message
("Service temporarily unavailable") does *not* match, so that failure mode
does surface as an error — the two real failure modes are handled
inconsistently. The stale header comment (`:5-11`, "endpoint … is being
built separately", 404 → empty state) no longer describes the deployed
system: the endpoint exists (`index.ts:2473`); the 404 branch now only
matters for frontend/backend version skew.

### 5.2 `Promise.all` coupling blanks the whole page
`Overview.tsx:55-62` fetches stats and referral status with `Promise.all`,
then parses both bodies with a second `Promise.all`. Any single failure —
referral-status 500, malformed JSON in either body — rejects the load,
and the `catch` replaces the entire page with one alert (`:66-97`).
Consequences: (a) a referral-settings hiccup hides application counts that
loaded fine; (b) because the early error return precedes the JSX,
`<AnalyticsInsights/>` (`:270`) never mounts, defeating that panel's
explicit design goal that "Overview never breaks because of analytics"
(and, symmetrically, analytics' isolation is one-directional). The
component was clearly built for independent degradation
(`PanelState` loading/ready/empty/error, `:69`) but the parent negates it.

### 5.3 Client-supplied `occurredAt` is trusted backwards
Ingest (`index.ts:2433-2439`) replaces only *invalid* or **future**
(> now+5 min) timestamps with `now`. Arbitrarily old timestamps are stored
as-is, and the summary window filters on `occurred_at` (not the
server-set `created_at`, which exists on the table, `schema.ts:473`).
A client bug pushing a stale clock therefore *removes* its own events from
the 7-day window, and a manipulated client could backdate events into the
window. Impact is confined to this owner dashboard (no candidate-facing
decision reads these aggregates), but "server-side source of truth"
(`019_analytics_events.sql:1`) currently trusts the least trustworthy field
for the one aggregation that matters. Needs an owner policy decision (§8).

### 5.4 Defensive contract layer hides drift
`AnalyticsInsights` accepts wrapped payloads (`summary|analytics|data`),
array- or record-shaped `byEvent`, and half a dozen alternate field/event
spellings (`pageView`, `loginPassword`, `total_events`… `:60-119`). The
actual backend contract is flat and fixed (enum-constrained, §1.3), so most
branches are unreachable today; their effect is that any future backend
rename degrades the panel to silent zeros/empty instead of a visible
error — the same failure-silencing pattern as §5.1, in miniature.

## 6. Fresh-DB empty state

Two different "fresh" scenarios must be distinguished:

### 6a. Migrations applied, zero rows (the intended empty state) — PASS with notes
Server returns: `stats {total:0, byStatus:{}, byPosition:{}, recentApplications:[]}`;
referral status `{dailyLimit:5, sentToday:0, remaining:5}`;
analytics `{days:7, totalEvents:0, byEvent:{}, byJob:[], recent:[]}`.
Rendered page:

| Section | Fresh-DB rendering | Assessment |
|---|---|---|
| Applications card | `0` / "total received" | ✔ Correct zero. |
| Daily email limit | `5 / 5`, sub "referral emails left today", bar 0% | ✔ Correct — but note `getSettings()` **inserts** the `referral_settings` row (default 5) on this GET (`repositories.ts:1047-1051`): a read path that writes. Idempotent (`onConflictDoNothing`) and race-safe, but a "fresh DB" is mutated by merely viewing Overview. |
| Applications by status | "No applications yet." | ✔ |
| Top positions | "No applications yet." | ✔ |
| Recent applications | "No recent applications." + "View all applications" link | ✔ (link to an empty list is harmless). |
| Needs attention | "Nothing needs attention right now." | ⚠ Vacuously true; "No applications yet" would be the honest fresh-state copy (§3.5). |
| Analytics insights | Single line: "Analytics will appear here once events are flowing." — cards hidden entirely (`hasData` false, `:257-261,287-296`) | ⚠ Reasonable, but inconsistent with the Applications card showing a literal `0`. An admin cannot distinguish "panel working, no traffic" from §5.1's masked failure — the §5.1 fix matters most exactly here. |

(Related dead code, unreachable with the current backend: when
`hasData` is true the "Recent events" section is omitted entirely if
`recent` is empty (`:360`), and Top events/jobs have their own empty
lines (`:334,356`) that a consistent backend makes unreachable. Defensive
only — noted for completeness, not a live defect.)

### 6b. Migrations not (fully) applied — 503 everywhere, single alert
The startup guard (`services/schema.ts`, invoked for *every* request at
`index.ts:139-147`) throws if any required table/column is missing and the
middleware converts that to `503 {error:"Service temporarily unavailable"}`
for all routes, including all three Overview endpoints. `adminFetch`
surfaces that message; Overview's `Promise.all` rejects; the page becomes
the single top-level alert with no cards, no zeros, no analytics panel.
Refusing to invent numbers on a broken schema is the right call, and the
guard deliberately performs no DDL. The only criticism is presentational:
the admin gets one generic line with no pointer to the cause (the precise
missing-table list goes to Worker logs only, `index.ts:144`). Note the
guard caches per isolate and clears its cache on transient failure
(`schema.ts:124-129`), so recovery is automatic once the DB/migrations are
fixed — no restart semantics to document.

There is no third case: partial detail-page states (e.g. stats OK but
analytics table missing) cannot occur, because the guard fails the whole
Worker before any route runs.

## 7. Performance note (counts correct, cost unbounded)

`/api/admin/stats` is arithmetically exact because it loads **every**
application row (`SELECT *`, including cover letters) and reduces in JS
(`index.ts:2725-2751`). The same pattern serves `/api/admin/applications`
(`:2779`). Nothing truncates the counts (no pagination bug), but the cost
of a dashboard glance grows linearly with the whole applicants table on
every load, on an edge Worker. The numbers Overview needs are three
aggregates (`count`, `count group by status`, `count group by position`)
plus `limit 8/10 … order by created_at desc` — all expressible in SQL with
identical results. Listed as a hardening fix (§9 item 9), not a correctness
defect. The analytics endpoint by contrast is properly aggregated in SQL
(three indexed queries, `GROUP BY` + `LIMIT`); its only inefficiency is
running them sequentially.

## 8. Needs an owner decision (not fixable unilaterally)

1. **Needs-attention definition.** Should Reviewing/Shortlisted counts be
   called "attention" at all? Should the panel instead surface stale
   `New` (> N days), Shortlisted-without-completed-tech-check, or
   tech-check-complete-but-assessment-not-started? Each needs a backend
   aggregate (tech-check status is not in the stats payload) and a policy
   threshold. Minimum honest interim (copy-only) is in §9 item 2.
2. **Analytics window control.** Backend already accepts `?days=1..30`;
   adding a 7/30-day selector is a product decision, as is whether the
   window should become calendar-based (UTC or local) to match the
   referral card's day boundary.
3. **Day-boundary timezone** for the referral limit (UTC today vs
   admin-local) — product/ops decision; only the *disclosure* is fixable now.
4. **`occurredAt` trust policy** (§5.3): floor/clamp client timestamps
   (e.g. reject <30 days old, or aggregate on `created_at` instead) —
   changes what historic rows mean, so it is a data-policy call.
5. **Identity sources for Top positions / Top jobs** (verbatim position
   text vs `jobSlug`; slug vs joined job title) — reporting-model decision.

## 9. FIXABLE_NOW

Exact, code/copy-only edits (not applied — read-only audit). Prioritised.

1. **Stop masking analytics 500s as empty.** In `adminApi.ts:40-43`,
   attach the HTTP status to the thrown error
   (e.g. `Object.assign(new Error(msg), { status: res.status })`).
   In `AnalyticsInsights.tsx:156-170`, branch on `status === 404` (and
   genuine `TypeError` network failures) for the empty state; let 5xx
   fall through to the error alert. Remove `/failed to fetch/` from the
   message regex (it collides with the server's 500 body,
   `index.ts:2557`). Update the stale header comment (`:5-11`): the
   endpoint exists; 404 now means version skew only.

2. **Make the Shortlisted card truthful (copy-only interim).**
   `Overview.tsx:261`: change
   `"{n} shortlisted — assessments unlocked"` → `"{n} shortlisted"`.
   (A tech-check-aware count is §8.1.) While there, normalise card copy:
   `"{n} in review"` → `"{n} application(s) in review"` with the same
   singular/plural handling as the New card (`:249`).

3. **Filter the needs-attention destinations.**
   `Overview.tsx:247,253,259`: hrefs → `/admin/applications?status=New`,
   `?status=Reviewing`, `?status=Shortlisted`.
   `Applications.tsx:181`: initialise
   `statusFilter` from `new URLSearchParams(window.location.search).get("status")`
   validated against `STATUS_OPTIONS` (`:45`) — mirroring the existing
   `?search=` initialisation (`:175-180`). The fetch already forwards
   `status` (`:216`) and the API already filters on it (`index.ts:2798`).

4. **Decouple Overview's two fetches.**
   Replace the `Promise.all` pair (`Overview.tsx:55-62`) with independent
   loads (e.g. `Promise.allSettled`, or two effects): a referral-status
   failure renders the email card as "—" with an inline note while stats
   sections render normally, and vice versa. Ensure `<AnalyticsInsights/>`
   mounts regardless of stats failure (move its render above/outside the
   stats error early-return, `:90-97`).

5. **Name the email-limit population and its clock.**
   `Overview.tsx:128,134`: heading `Daily email limit` →
   `Daily referral email limit`; sub →
   `referral emails left today (UTC)`. Add to the progress bar (`:136`):
   `role="progressbar" aria-valuemin={0} aria-valuemax={100}
   aria-valuenow={sentPercent} aria-label="Referral emails sent today"`.

6. **Label windows and populations on the analytics cards/sections.**
   - `AnalyticsInsights.tsx:301`: `Applies` → `Apply submissions (events)`.
   - `:302`: `Logins` → `Candidate logins`.
   - `:300`: `Page views` → `Page views (excl. job views)` — or, if the
     owner prefers one "views" number, sum `page_view + job_view`
     server-side; do not leave two definitions of "view" (§4.4).
   - Add `{periodLabel}` sub-labels under the `Top events` (`:323`),
     `Top jobs` (`:339`) and `Recent events` (`:362`) headings, matching
     the cards.
   - `Overview.tsx:125`: Applications sub-label →
     `total received (all time)` to pre-empt the Applies comparison.

7. **Recent applications: one count, with time.**
   Align the slices — server `slice(0, 10)` → `slice(0, 8)`
   (`index.ts:2742`) or drop the frontend slice (`Overview.tsx:200`);
   either way stop fetching rows that are discarded. Heading →
   `Recent applications (8)` (or 10, per the choice), and
   `toLocaleDateString()` (`:209`) → `toLocaleString()` to match the
   analytics recent-events table (`AnalyticsInsights.tsx:389`).

8. **Honest section headings for the "Top" rows.**
   - `Overview.tsx:168`: `Top positions` → `Top positions (up to 6)`;
     sort comparator (`:172`) →
     `(b[1]-a[1]) || a[0].localeCompare(b[0])` for a stable tie-break.
   - `AnalyticsInsights.tsx:339`: `Top jobs` → `Top jobs (by job slug)`;
     humanise the 12 known event names (`tracking.ts:263`) in Top events /
     Recent events via a small label map (fallback: raw name), and rename
     the Recent events `Path` header to `Path / job`.
   - Render `total` with `toLocaleString()` (`Overview.tsx:124`) for parity
     with the analytics cards.

9. **Backend hardening, same numbers (code-only, no migration).**
   - `/api/admin/stats` (`index.ts:2723-2757`): replace the
     `findAll()` + JS reduce with SQL `count(*)`, `count(*) group by status`,
     `count(*) group by position`, and a `limit 8 order by created_at desc`
     trimmed select — identical output, bounded cost (§7).
   - `/api/admin/analytics/summary`: fire the three independent queries
     concurrently (`Promise.all`) instead of sequentially (`:2482,2492,2502`).
   - `referralRepository.getSettings` (`repositories.ts:1046-1051`): return
     the default `{id:1, dailySendLimit:5}` **without inserting** on the GET
     path; the row is already created by `setDailySendLimit`'s upsert
     (`:1054-1063`) when first needed. Keeps fresh-DB reads side-effect-free (§6a).

10. **Trim the unreachable analytics contract branches (optional cleanup).**
    Given the fixed backend contract, simplify `pageViews` to
    `byEvent.page_view`, `applies` to `byEvent.apply_submit`, and `logins`
    to `byEvent.login_success` (`AnalyticsInsights.tsx:193-235`), deleting
    the `login_password`/alternate-spelling fallbacks (§5.4) — or keep them
    but log a console warning when a fallback path is taken, so drift is
    visible instead of silent. No behaviour change against today's backend.

---

### Appendix — hypotheses checked and cleared

- *Admin's own page views inflating Page views?* No — `PageViewTracker`
  returns early for `/admin*` (`App.tsx:189`).
- *Double-counted `page_view` on route re-renders?* No — ref guard per
  pathname (`App.tsx:181-186`); `job_view` similarly ref-guarded per slug
  (`JobPage.tsx:372-375`).
- *Stats counts truncated by pagination?* No — `findAll()` is unbounded
  (§7); truncation risk is cost, not correctness.
- *PII in analytics summary/recent payloads?* No — select list is
  `eventName, occurredAt, jobSlug, path` only (`index.ts:2502-2512`), path
  query-stripped at ingest and again at read (`:2552`).
- *Unauthenticated access?* No — all three endpoints use `adminAuth`
  (`index.ts:2229`), and `/api/*` responses are `no-store` (`:132-134`).
- *Status chips vs DB enum drift?* No drift today (§1.1); the hard-coding
  is a future-risk note, not a current miscount.
- *Tests:* no tests reference `Overview`, `AnalyticsInsights`, or
  `/api/admin/stats` / `analytics/summary` (searched `*.test.*`) — the
  §9 items should land with at least a contract test for the summary
  payload shape, given §5.4.
