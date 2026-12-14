# C10-10 — Admin ops: C9 regression-check + fresh hunt (read-only)

Date: 2026-12-14 · Remit: regression-check the C9-10/C9-12-era fixes named
below, plus two fresh hunts (ContentEditor seed-before-load; Mail Send
enabled with a red checklist). No code was edited; writes are limited to
this report and the appended C10.10 section of `FIXABLE_NOW.md`.
Companion C9 reports: `C9_10_ADMIN_APPS.md`, `C9_11_ADMIN_OPS.md`,
`C9_12_SETTINGS_ACTIVITY.md`. Fix commits traced: `5386aa7` (Cycle 8 —
JobsAdmin 401, picker expiry, contacts import + migration 023) and
`1422a54` (Cycle 9 — picker Add-count, Settings banner/timer/echo-merge/
disabled, gauge denominator text).

Files traced: `JobsAdmin.tsx`, `MailAdmin.tsx`, `CampaignsAdmin.tsx`,
`ImportModal.tsx`, `ContactsAdmin.tsx`, `Settings.tsx`,
`ReferralsAdmin.tsx` (ContentEditor), `index.css` (alert rules),
`lib/adminApi.ts`, `lib/adminAuth.ts`, `workers-api/src/index.ts`,
`workers-api/src/repositories.ts`, `workers-api/src/schema.ts`,
`workers-api/src/services/schema.ts`, `workers-api/src/services/jobs.ts`,
`workers-api/src/services/campaigns.ts`, `workers-api/src/services/referrals.ts`,
`workers-api/migrations/023_contacts_import_columns.sql`.

Method: static trace of client → API → repository for each claimed fix,
including the failure branches. No browser session, live DB, or build was
run (read-only remit); contrast computed from exact hex values.

## Verdict

| # | Claimed fix | Verdict |
|---|---|---|
| R1 | JobsAdmin 401 on save/delete/toggle | **PASS** |
| R2 | Expired jobs excluded from Mail/Campaign pickers | **PASS** (fetch-time; server also enforces for Mail) |
| R3 | Contacts import sends + stores extended fields (migration 023) | **PASS** (chain complete; fields still invisible in Contacts UI) |
| R4 | Mail picker Add-count honesty | **PARTIAL** — button count fixed; header/dedupe/hidden-selection lies remain |
| R5 | Settings success banner green (`.admin-alert-ok`) | **PASS** |
| R6 | Gauge denominator | **PARTIAL** — denominator printed, bound to the wrong number; no aria/threshold/unavailable states |
| R7a | Save-notice timer race | **PASS** (placement/duration unchanged) |
| R7b | Save echo-merge | **PASS** |
| R7c | Disabled-while-saving | **PARTIAL** — card-2 fields miss the `!loaded` disable; failed status-refetch turns a good save into an error |
| F-A | Fresh: ContentEditor seed-before-load | **FAIL (partial)** — Save is gated, but typing before the seed lands still flattens overrides; seed-fetch failure strands the editor on a perpetual "Loading…" |
| F-B | Fresh: Send enabled with red checklist (MailAdmin) | **CONFIRMED** — deliberate per code comment; click yields an off-screen error, nothing sent |

## R1 — JobsAdmin 401 on save/delete/toggle: PASS

All four fetch sites in `JobsAdmin.tsx` 401-check before touching the body:
`loadJobs` (`:642-645`), `saveJob` (`:674-677`), `deleteJob` (`:698-701`),
`toggleActive` (`:740-743`) — each calls `isUnauthorized` →
`handleAdminUnauthorized()` (`lib/adminAuth.ts:7-18`, clears token +
`location.assign("/admin/login")`) and returns. Non-401 failures surface
`data.error` (`:679, 704, 745`). Delete/toggle reset `busy` in `finally`
(`:709-711, 751-753`). `saveJob` has no local try/catch; the editor's
`handleSave` catches (`:200-204`) — on 401 `saveJob` resolves, so the
editor's `saving` stays true, but the redirect navigates away immediately;
benign. No fifth fetch site exists in the file (grep-verified).

## R2 — Expired jobs excluded from Mail/Campaign pickers: PASS

- Mail: `availableJobs` filters `job.isActive !== false && !isExpiredJob(job.expiresAt)`
  (`MailAdmin.tsx:156-160`); the select renders only those (`:548-552`).
- Campaigns: `loadJobs` applies the identical filter (`CampaignsAdmin.tsx:474-479`)
  before `setJobs`, feeding both the editor's destination options (`:359-364`)
  and the table's `jobTitles` map (`:453-456` per C9-11).
- The predicate is duplicated in three files (`JobsAdmin.tsx:43-50`,
  `MailAdmin.tsx:21-28`, `CampaignsAdmin.tsx:17-24`) but identical:
  date-only `expiresAt` is read as end-of-day UTC. That matches storage —
  `normalizeInput` stamps date-only values at `23:59:59.999Z`
  (`services/jobs.ts:342-344`, tested at `jobs.test.ts:181-187`) — and the
  server's public filter `expiresAt > now` (`repositories.ts:255-257, 278`).
- Server backstop (Mail): `/api/admin/mail/send` resolves the slug via
  `getBySlug` with public semantics (`services/jobs.ts:412-415` →
  inactive/expired excluded) and rejects with "That role is no longer
  open" (`index.ts:4261-4267`), so a stale picker selection cannot send.
  Campaigns: `getPublic` similarly drops an expired destination to
  `job: null` (`services/campaigns.ts:14-23`).

Residuals (not regressions): the picker filter is fetch-time only — a job
expiring while the page sits open stays selectable in Mail until reload
(server rejects the send). An existing campaign pointing at a now-expired
job keeps the slug: the editor's disabled placeholder mislabels the cause
as "hidden or removed role" (`CampaignsAdmin.tsx:353-358`) even on a
successful load, the table falls back to the raw slug with no warning
styling (`:634-636`), and the server accepts the retained slug on save
without validation (`services/campaigns.ts:44-86`).

## R3 — Contacts import extended fields (migration 023): PASS

The full chain is present end to end:

1. **Parse**: `parseGrid` extracts all 12 fields (`ImportModal.tsx:174-187`);
   `detectColumnMap` recognises the extended headers (`:64-110`).
2. **Send**: payload includes city/country/source/notes/referredBy/jobTitle/meetingUrl
   (`ImportModal.tsx:328-341`) to `POST /api/admin/contacts/import`.
3. **Route**: rows pass through under a 2 MB cap (`index.ts:4982-4993`).
4. **Store**: `importMany` trims all seven and inserts them (`repositories.ts:1277-1283, 1319-1337`);
   for an existing email it fill-only-if-empty patches them (`:1299-1305`).
5. **Schema**: migration `023_contacts_import_columns.sql:6-12` adds the
   seven columns `IF NOT EXISTS`; Drizzle declares them
   (`schema.ts:318-324`); the startup guard requires them
   (`services/schema.ts:78-84, 111`), so a DB missing the migration fails
   loudly at boot instead of silently dropping imports. (Whether 023 is
   applied in production is an ops fact this read-only pass cannot check.)

Residuals: the stored fields are still nowhere displayed — `ContactRow`
omits them (`ContactsAdmin.tsx:23-34`) although the API spreads the full
row (`index.ts:4918-4921`), so the data arrives and is discarded by the UI.
Re-import never overwrites a non-empty existing value, and a no-op row is
counted as "updated" (`repositories.ts:1313-1315`). The paste path is
positional 5-field only (`ImportModal.tsx:207-213`) and cannot carry the
extended fields. The detected-column badges still cover only the legacy
5 (`:436-442`).

## R4 — Mail picker Add-count honesty: PARTIAL

Fixed (`1422a54`): the footer label, disabled state, and payload now all
use the *visible* selected count —
`filtered.filter(i => selected.has(i.id)).length` (`MailAdmin.tsx:1032-1037`).
The literal C9-11 V-01 bug ("Add 5" that adds 3) no longer mislabels.

Remaining dishonesty in the same modal:

- **Header contradicts footer**: "{items.length} with email · {selected.size}
  selected" (`:953-955`) counts search-hidden selections, so "5 selected"
  sits above an "Add 3" button with no explanation that 2 are hidden.
- **Hidden selections are silently dropped**: Add passes only filtered
  items (`:1033`) and the parent immediately unmounts the picker
  (`:755-769`), losing the hidden selections with no warning.
- **Dedupe silently shrinks the add**: the parent drops addresses already
  in the recipients box before appending (`:756-761`), so "Add N" can
  append fewer than N lines with no notice.
- "{items.length} with email" is the loaded count (first 100-row page for
  contacts), presented as a total (`:954`).
- The empty state still conflates load-error / empty-database /
  search-no-match in one sentence, no clear-search (`:983-987`).

## R5 — Settings success banner green: PASS

`.admin-alert-ok` is now defined (`index.css:10501`:
`background:#e9f6ee; border:#bfe3cd; color:#14532d`), later in the file
than `.admin-alert` (`:3770-3781`) at equal specificity, so the green
palette wins the cascade; the `CheckCircle2` icon inherits `currentColor`
and renders green. Text-on-background contrast computes to **8.19:1**
(vs the error palette's 5.91:1). Residual nits: no `role="status"` on the
banner (`Settings.tsx:264-269`), and the rule lives in the EOF landing
stratum — works, but undiscoverable.

## R6 — Gauge denominator: PARTIAL

The limit is now printed from server data (`sendStatus.dailyLimit`,
`referrals.ts:537-539`): "Sent today: X · Remaining: Y of Z"
(`Settings.tsx:282-284`), and the bar percent is `sentToday/dailyLimit`
clamped (`:232-240`). But the denominator is syntactically bound to
*Remaining*, not to *Sent* — the C9-12 ask was "sent of limit ·
remaining" (`C9_12_SETTINGS_ACTIVITY.md` FIXABLE 3). Read generously
("60 remaining of 100") it communicates the total; read as written next
to "Sent today: 40" it invites the wrong pairing, and when
`sentToday > dailyLimit` the line reads "Sent today: 120 · Remaining:
0 of 100" with the bar pinned at 100% and no explanatory state. Still
missing from C9-12 §2: `role="progressbar"`/`aria-valuenow`, any
threshold/at-limit colour or "Limit reached" text, an explicit
"usage unavailable" line when `sendStatus` is null (the gauge still
collapses silently, `:279`), and `tabular-nums`.

## R7 — Settings save-notice timer / echo-merge / disabled-while-saving

### R7a Timer: PASS (race fixed; placement/duration unchanged)

`flashSavedNotice` clears the previous timer before arming a new one
(`Settings.tsx:97-107`), closing the "second save killed by first save's
timer" race from C9-12 §3.2. The notice itself is still a single page-top
banner (`:264-269`) auto-dismissed at 2500 ms — the card-2 Save
(`:371-384`) is below eight fields, so its confirmation still appears
off-screen (C9-12-02's placement half not landed). No unmount cleanup of
the timer (harmless under React 18).

### R7b Echo-merge: PASS

The submitted snapshot is captured (`Settings.tsx:200`) and the server
echo is merged only into fields whose current value still equals the
submitted one (`:204-214`), so server normalisation (trim/clamp) is
adopted where untouched and typing is never clobbered. Two precision
notes: the snapshot line sits after the `await` (`:196-200`) but reads
the handler's closure value, which is the submitted state — correct.
And because the fields are now disabled during the save (R7c), the guard
is mostly belt-and-braces; it remains the right logic if disabling is
ever relaxed.

### R7c Disabled-while-saving: PARTIAL

Landed: daily-limit input + button (`:301, 309`), card-2 button (`:374`)
don
...[truncated 7378 chars]