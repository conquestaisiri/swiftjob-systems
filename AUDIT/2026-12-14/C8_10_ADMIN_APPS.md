# C8-10 — Admin Applications audit (read-only)

Date: 2026-12-14 · Remit: admin Applications list/search, status modal
(incl. meeting fields), Shortlisted gate, resume download, delete confirm,
saved role answers, activity logging, pagination/scale, empty/error states.
No code was edited; the only file written is this report. Line references
are to the current tree.

Files audited:

- `artifacts/swiftjob-systems/src/pages/Admin/Applications.tsx` (1532 lines, read in full)
- `artifacts/swiftjob-systems/src/pages/Admin/Settings.tsx:25-53,294-303`
  (per-candidate override claim)
- `artifacts/swiftjob-systems/src/lib/adminAuth.ts` (401 handling)
- `artifacts/swiftjob-systems/src/App.tsx:86-88,274-278` (route)
- `workers-api/src/index.ts` — admin applications list `:2768`, assessment
  detail `:2837`, single get `:2895`, status PATCH `:2910`, resume `:3037`,
  delete `:3065`, `adminAuth` `:2229`, `logActivity` `:4030`,
  `/api/admin/activities` `:4236`, `/api/admin/footprints` `:4656`,
  candidate assessment read/write `:1090,:1195,:1350`,
  `candidateApplicationView` `:2691`, `resolveApplicationNextStep` `:3314`
- `workers-api/src/services/applications.ts` (create/list/updateStatus/delete)
- `workers-api/src/services/assessmentAccess.ts` + `.test.ts`
- `workers-api/src/services/assessments.ts` (`listSummariesForApplications :215`)
- `workers-api/src/services/email.ts:797-815,1036-1060,855-924` (HR links, status copy)
- `workers-api/src/repositories.ts` — `applicationRepository :89-226`,
  `summaryForApplications :1471`, `activityRepository :1550`
- `workers-api/src/schema.ts:25-99,365-399,556-607`;
  `workers-api/migrations/001_init.sql:37-39`, `010_footprints_activities.sql`
- `shared/application-questions.ts:216-258` + `.test.ts:59-92`

## Verdict

Core flows work and the security-critical gates hold server-side (adminAuth
on every route, candidate assessment gate, server-bound role answers,
`no-store` resume stream). The defects are contract drift between UI, API,
and email, plus an unbounded in-memory list implementation:

1. **HR email "Review application" links land on an empty list.** Both
   notification templates link to `?search=<application UUID>`
   (`email.ts:806,1042`), but the list search only matches
   name/email/position/referenceCode — never `id` (`index.ts:2802-2816`).
   The email test even enshrines the broken contract (`email.test.ts:62`).
2. **The list loads every application and every footprint event into
   memory on every request**, then filters/paginates in JS
   (`index.ts:2779-2820`, `repositories.ts:176,1480-1494`). Pagination is
   cosmetic; cost is O(table) per page view.
3. **The "Role assessment" list column is permanently "—".** The frontend
   renders `app.assessment` (`Applications.tsx:610-638`) but the list
   endpoint only attaches `footprint` (`index.ts:2784-2788`); the batch
   summary method exists and is never called
   (`assessments.ts:165,215` — grep finds no caller).
4. **Meeting fields are editable nowhere in the admin UI**, despite the
   edit-button title, the `Application` type, the PATCH handler, and the
   Settings copy all implying otherwise (§2).
5. **The detail-modal status `<select>` bypasses the list row's confirm**
   dialog, so Rejected/Hired (with candidate email) can fire with one
   select change from inside the modal (`Applications.tsx:1195-1205`
   vs `:658-689`).
6. **Resume downloads by admins are not audit-logged at all** (§7), and
   delete/status errors are collapsed to generic `alert()` text that
   discards the server's reason (§5, §9).

## 1. Area summary

| Area | Verdict | Headline evidence |
|---|---|---|
| List / search | PARTIAL | Debounced search, status+footprint filters work; deep-link search by id broken, no URL sync, races unguarded (§2.1) |
| Status modal + meeting fields | FAIL (drift) | Modal exposes only delay+notify; meetLink/instructions/key/backgroundUrl/roomLink have no UI; misleading labels (§2.2) |
| Shortlisted gate | PASS (server) | `canAccessRoleAssessment` + inline checks on candidate read/write; admin UI routes Shortlisted through modal (§3) |
| Resume download | PARTIAL | Auth + attachment + no-store correct; no audit log; generic frontend errors; filename/path gating mismatch (§4) |
| Delete confirm | PARTIAL | Native confirm + storage-first server delete; no busy state, stale totals/page trap, generic errors (§5) |
| Saved role answers | PASS (admin) | Prompt snapshot persisted server-side, rendered in Details tab; candidate view omits them (adjacent, §6) |
| Activity logging | PARTIAL | Status/delete logged fire-and-forget; resume download and views not logged; delete lacks targetEmail (§7) |
| Pagination / scale | FAIL (server) | Full-table scan + all-footprint aggregation per request; fixed limit 20; prev/next only (§8) |
| Empty / error states | PARTIAL | Loading/empty/timeline/assessment states exist; first-load error also shows "No applications found"; no retry/clear-filters; stale rows after error (§9) |

## 2. Status changes and meeting fields

### 2.1 List row vs detail modal (confirm asymmetry)

- List row select (`Applications.tsx:658-689`): choosing Shortlisted opens
  `ShortlistModal` and imperatively resets the DOM select
  (`e.target.value = app.status`); any other change goes through
  `window.confirm` naming the candidate, from/to status, and the email
  consequence — Rejected gets its own wording. Good.
- Detail modal footer select (`:1195-1205`, handler `:862-868`): any
  non-Shortlisted choice calls `handleStatusChange` immediately. No
  confirm, and the backend defaults `notifyCandidate` handling such that
  a real status change emails the candidate (`applications.ts:144,150-178`).
  One stray select in the modal therefore sends a live Rejected/Hired/
  Reviewing email. This neutralizes the list row's deliberate guard.
- Choosing Shortlisted in the modal opens `ShortlistModal` on top of the
  still-open detail modal (`:877-887`); on success both close/update via
  the merges at `:326-343`, on cancel the controlled select simply
  re-renders the old status. Workable, but two stacked overlays with
  independent click-outside-to-close is fragile.
- After a successful PATCH the row is merged in place (`:326-335`); if a
  status/footprint filter is active and the application no longer matches
  it, the stale row remains visible until the next fetch. Same for the
  header total after delete (§5, §8).

### 2.2 Meeting fields: present everywhere except the UI

- `ShortlistModal` (`:1357-1532`) renders exactly two inputs: next-step
  delay (seconds, 5-300 validated client-side `:1386-1394`, clamped
  server-side `index.ts:2958-2968`) and the notify checkbox. Its
  `onConfirm` type carries only `{nextStepDelay, notifyCandidate}`
  (`:1364-1367`), prefilled delay from `application.nextStepDelay`
  (`:1370-1372`), notify defaulting on for new shortlists, off for edits
  (`:1373`).
- `meetLink`, `interviewInstructions`, `meetingKey`, `backgroundUrl`,
  `roomLink` exist in the frontend type (`:72-76`), in
  `handleStatusChange` opts (`:251-256,272-289`), in the PATCH handler
  (`index.ts:2916-3004`), in the service (`applications.ts:124-164`), in
  the repository (`repositories.ts:181-216`), and in the schema
  (`schema.ts:54-59`) — but **no admin component renders an input for
  any of them** (grep over `pages/Admin`: only the type/opts/payload
  lines above). The pencil button's title promises "Edit shortlist
  details (link, key, instructions)" (`:649-657`) and Settings claims
  rooms "can still be overridden per candidate from the Applications
  panel" (`Settings.tsx:300-303`) — neither is true today; only the wait
  time can be overridden per candidate.
- Server validation is split: `backgroundUrl`/`roomLink` go through
  `validateNextStepUrl` requiring `^https?://` (`index.ts:2948-2955,3961-3963`),
  but `meetLink`, `interviewInstructions`, `meetingKey` are passed to
  Drizzle untyped and unbounded (`index.ts:2992-3004`). A direct API
  caller can store arbitrary-length/non-URL values; Drizzle errors then
  surface as generic 500.
- Downstream, the values are only partly live:
  `candidateApplicationView` exposes meetLink/instructions/key to the
  candidate only when Shortlisted (`index.ts:2712-2716`), but
  `resolveApplicationNextStep` **ignores per-application `backgroundUrl`
  entirely** (always returns `""`, `:3327`) and resolves the room as
  `roomLink || meetLink || global.roomLink` (`:3328-3333`). So even via
  direct API, `backgroundUrl` is a dead write, and `roomLink` and
  `meetLink` are two names for one slot.
- Edit-mode email trap: with status unchanged (Shortlisted → Shortlisted
  detail edit), the backend suppresses notification
  (`shouldNotify = notify && changed && status !== "New"`,
  `applications.ts:150-151`), yet the edit-mode submit button reads
  "Save & Email Candidate" while the checkbox is checked
  (`Applications.tsx:1518-1525`). The post-save notice is truthful
  ("No candidate email was sent", `:310-314`), but the button promised
  the opposite, and there is no resend path — re-saving the same status
  will again not email. The timeline likewise records nothing for
  detail-only edits (`applications.ts:180` gates the footprint write on
  an actual status change), so the activity log's repeated
  `application.status_changed` row is the only trace (§7).
- What does work: modal stays open on PATCH failure with inputs intact
  (`:881-885` closes only on `true`; `submitting` blocks overlay/close
  `:1377-1379,1426,1503-1511`), delay validation is inline, and the
  three-way email outcome notice (missing/sent/failed) is honest
  (`:302-325`).

## 3. Shortlisted gate

Pass, and enforced where it matters — server-side, for both gates:

- `canAccessRoleAssessment` requires `status === "Shortlisted"` **and**
  tech-check `"completed"` (`assessmentAccess.ts:2-7`), unit-tested
  across all six status/tech combinations (`assessmentAccess.test.ts:5-13`).
- Candidate read endpoints use it: public assessment GET
  (`index.ts:1116-1164`, returns `locked` otherwise) and the portal
  workflow view (`:2621-2678`).
- Candidate writes re-check independently (not via the helper, but
  equivalently): submit requires Shortlisted (403
  `assessment_locked`, `:1218-1227`) **and** a completed, usable
  tech-check report (`:1241-1250`); draft save likewise
  (`:1371-1395`). Scores are computed server-side (`:1277`), completed
  rows are immutable (`assessments.ts:252-266`).
- `candidateApplicationView` redacts next-step/room/meeting fields
  unless Shortlisted (`index.ts:2710-2716`).
- Admin side: every UI path to "Shortlisted" goes through
  `ShortlistModal` (list select, modal select, pencil-edit only rendered
  when already Shortlisted, `:649-657,1206-1213`), and the modal copy
  correctly states the assessment unlocks only once the technical check
  is also complete (`:1444-1448`).
- Caveat, not a gate breach: the admin assessment-detail endpoint
  (`:2837-2893`) is `adminAuth`-only and ungated by design; with no
  assessment row but a completed tech check it synthesizes a
  track-`none` "completed" detail (`:2867-2882`), which the modal tab
  renders as a Role Assessment with system specifications
  (`Applications.tsx:1230-1291`). Admins thus see tech specs before
  Shortlisted — apparently intentional internally, but the tab's empty
  copy ("appears here after the candidate is advanced and submits it",
  `:1182-1185`) does not describe this synthetic case.

## 4. List / search details

- Search is debounced 400 ms (`:194-201`), seeded from `?search=`
  (`:175-180`), and resets to page 1 on search/status/footprint change
  (`:203-205` plus redundant `setPage(1)` in the selects `:451-454,466-469`).
  Server matches name/email/position case-insensitively plus
  dash-insensitive referenceCode (`index.ts:2802-2816`).
- **Broken deep link:** HR/tech-check emails link with
  `?search=<applicationId UUID>` (`email.ts:806,1042`); UUIDs match none
  of the searched fields, so the promised "Review application" button
  lands on "No applications found". (The referenceCode the admin could
  search by is not displayed anywhere in this page — no
  `referenceCode` in `Applications.tsx` at all.)
- URL state is read-once: typing/paging/filtering never writes back to
  the query string, and only `search` is read — a hand-built
  `?status=Shortlisted` (or footprint/page) is silently ignored.
- No request cancellation/sequencing in the list fetch (`:207-245`); the
  `cancelled` flag in the debounce effect (`:195,198`) is assigned but
  never read. With two effects both reacting to a filter change
  (page-reset at `:203` runs after the fetch effect's render), a slow
  earlier response can overwrite a newer one. The assessment-tab fetch
  (`:916-946`) and detail resume fetch do guard correctly by contrast.
- Untrimmed search: backend lowercases but never trims
  (`index.ts:2803`); a pasted leading space yields zero results.
- Invalid filter values are inconsistent: unknown `status` returns an
  empty list (exact-match filter `:2798-2800`), unknown `footprint`
  matches everything (`matchesFootprintFilter` default `true`,
  `:3885-3887`).
- Footprint filter values offered in UI (`:123-131`) all map correctly
  server-side (`:3867-3888`); note "Hesitant" is derived
  (visits>0 && proceeds==0, `repositories.ts:1519-1521`), and the
  `No activity` frontend branch (`:603-607`) is dead because summaries
  are seeded for every id (`repositories.ts:1477-1479`).

## 5. Resume download

- Backend (`index.ts:3037-3063`): `adminAuth`, UUID-checked `findById`,
  distinct 404s (no application / no resumePath / object missing),
  stored content-type, `attachment` disposition with `"`/CR/LF stripped
  from the filename, `Cache-Control: private, no-store`. Sound.
- Frontend (`Applications.tsx:948-975,1132-1164`): blob download with
  busy state, 401 guard present. Two mismatches:
  - Tab visibility is gated on `resumeFilename` (`:1134`) while the
    handler silently returns without `resumePath` (`:949`). A row with a
    path but no filename shows "No resume uploaded"; a row with the
    inverse shows a button that does nothing.
  - All failures collapse to `alert("Failed to download resume")`
    (`:970-971`); the server's distinct 404 reasons are parsed away by
    the generic `throw new Error("Failed to download")` (`:962`).
- **No audit trail:** the admin resume handler calls neither
  `logActivity` nor a footprint record (contrast status PATCH
  `:3009` and DELETE `:3073`). The "↓ N resume downloads" badge and
  timeline "Downloaded resume" event count only the *candidate's own*
  portal download (`CandidateApplications.tsx:289` →
  `POST /api/candidate/footprint` `download`, `index.ts:3710`), so an
  admin exfiltrating resumes leaves no durable record in either log.
- Minor: non-ASCII filenames get no RFC 5987 encoding; the whole file
  is blob-buffered client-side (acceptable ≤10 MB upload cap).

## 6. Delete confirm

- Frontend (`:357-382`): native `window.confirm` naming only the
  candidate ("Delete the application from X? This cannot be undone.") —
  no email/role/reference to disambiguate same-name candidates, no
  typed confirmation, no reason, no undo/soft-delete. No busy state:
  the trash buttons (`:690-696`, modal `:1214-1219`) stay enabled during
  the DELETE, so a double-click can fire a second request and a
  confusing 404 alert.
- Server (`applications.ts:217-231`): storage object deleted **first**,
  then the row. If storage succeeds and the DB delete then fails/returns
  false, the application survives with its resume permanently gone; if
  storage deletion throws, the service's specific "retained for retry"
  message is flattened to a generic 500 by the route catch
  (`index.ts:3081-3084`) and again by the frontend (`:374`).
- Cleanup coverage: assessments and tech-check tokens cascade
  (`schema.ts:560-562,594-596`), referrals get `set null`, but
  `footprints.subject_id` has no FK (`schema.ts:365-376`) so timeline
  rows for deleted applications are orphaned indefinitely.
- Post-delete UI state: row filtered locally and detail modal closed
  (`:375-376`), but `total`/`totalPages` are **not** adjusted and the
  page is not stepped back — deleting the last row of page N>1 leaves an
  empty page whose pager (inside the non-empty branch, `:705`) no
  longer renders, with a stale "N total" header. The admin must change
  a filter to escape.
- HTTP errors are discarded (`throw new Error("Failed to delete
  application")`, `:374`) — 404 vs storage-retained vs 500 are
  indistinguishable to the operator.

## 7. Saved role answers

Pass in the admin review path:

- At submission the server re-derives prompts from the job's *current*
  questions and stores `{id, prompt, answer}` snapshots
  (`index.ts:833-844,941-945`); client-supplied prompt text is ignored
  (`application-questions.ts:239-256`), unknown/duplicate ids and
  missing required answers are rejected, answers are trimmed and
  capped at 5000 chars. Tests cover the forgery, duplicate, unknown,
  and required cases (`application-questions.test.ts:59-92`).
- Storage is `jsonb NOT NULL DEFAULT '[]'`
  (`schema.ts:64,94-98`); later job edits cannot rewrite what was
  answered (prompt travels with the answer).
- Admin rendering (`Applications.tsx:1098-1112`): Details tab lists
  prompt + answer per item, `white-space: pre-wrap` preserved
  (`index.css:2530-2534`), empty state copy present. Data arrives via
  the list payload (no separate detail fetch in this page), which is
  also a scale/privacy cost (§8).
- Gaps: (a) empty answers are omitted server-side
  (`application-questions.ts:255`), so "skipped optional question" and
  "legacy application predating questions" render identically as "No
  role-specific answers were recorded"; (b) answers are only in the
  Details tab, not Overview; (c) **adjacent contract break** — the
  candidate portal renders `application.roleAnswers`
  (`CandidateApplications.tsx:130,1033-1043`) but
  `candidateApplicationView` never includes the field
  (`index.ts:2696-2711`), so candidates never see their own saved
  answers despite `AGENTS.md` requiring exactly that.

## 8. Activity logging

- Status change: `logActivity` after success with actor (admin email
  from JWT, `:2240-2244`), `targetEmail`, and `{status,
  notifyRequested, notifySent}` (`index.ts:3009-3020`); footprint
  timeline separately records from→to + notify outcome
  (`applications.ts:180-203`), rendered faithfully in the timeline
  modal (`Applications.tsx:776-794`). Failed validations/404s are not
  logged.
- Delete: logged (`:3073-3078`) but **without `targetEmail`** and with
  no detail — the Activity log's email filter therefore cannot find
  deletions, and the row only carries the bare UUID.
- Logging is fire-and-forget: `logActivity` does not await and does not
  use `c.executionCtx.waitUntil` (which other handlers use,
  `:969,1764,3933,4014`), so on Workers the insert can be dropped when
  the response returns; failures only hit `console.error`
  (`:4030-4039`). The main action reporting success while its audit row
  may not exist is the core risk.
- Not logged at all: admin resume downloads (§5), application detail/
  list/timeline/assessment fetches, ShortlistModal detail-only edits
  beyond the repeated status row (§2.2), and any failed attempts.
- Activity reads are properly bounded (`:4236-4246`), and the footprint
  timeline endpoint caps at 100 events (`:4664-4668`) — though the UI
  never indicates truncation (`Applications.tsx:762-823`).

## 9. Pagination / scale

- Frontend: `limit=20` hard-coded (`Applications.tsx:213-215`); pager is
  Prev/Next + "Page X of Y", rendered only when `totalPages > 1`
  (`:705-725`), disabled-state bounds correct. Totals are read from the
  nested `pagination` object (`:232-235`) — that earlier bug stays
  fixed. No page-size selector, numbered pages, first/last, or jump.
- Backend (the real defect): `applicationService.list()` →
  `findAll()` selects **all columns of all rows** ordered by
  `createdAt DESC` (`repositories.ts:176-179`); summaries are then
  computed for **every** application id by scanning **every** footprint
  event (`index.ts:2781-2783`, `repositories.ts:1480-1494`); status/
  search/footprint filtering and `slice()` pagination happen in JS
  (`index.ts:2790-2820`). Cost per page-view is O(applications +
  footprints + full cover letters/roleAnswers in the payload), on a
  Workers request path. Indexes that would support real pagination
  exist (`001_init.sql:38-39` status + created_at;
  `010:17-18` footprints subject) — the code just doesn't use them.
  Contrast contacts, which does DB count+limited list
  (`index.ts:4686-4690`).
- Malformed params: `parseInt("abc")` → `Math.max(1, NaN)` is NaN
  (`index.ts:2770-2774`), yielding NaN slice bounds / `totalPages: null`
  in JSON instead of a 400. Only reachable by direct API calls; the UI
  always sends valid integers.
- Payload/minimization: list responses carry full rows incl.
  `resumePath`, cover letters, and roleAnswers for 20 rows at a time —
  acceptable for an authorized admin, but it is also why the detail
  modal never needs its own GET (`:id` endpoint at `index.ts:2895` is
  unused by this page).

## 10. Empty / error states (incl. modal behaviour)

- States present: list loading spinner (`:482-486`), empty state
  (`:487-492`), timeline loading/empty (`:751-760`), assessment-tab
  loading/error/empty (`:1168-1185`), resume-tab empty (`:1154-1162`),
  ShortlistModal inline validation (`:1434-1439`), status-email outcome
  notice (`:421-435`).
- First-load failure shows the error banner **and** the "No
  applications found / Try adjusting your filters" empty state together
  (`:414-419` + `:487-492` on an initially-empty array) — a 500 looks
  like an empty database.
- On a later fetch failure, previous rows and the previous total stay on
  screen under the banner with no "stale" indication and no Retry
  button (`:207-245` never clears `applications`/`total`).
- Empty results give no recovery affordance: no Clear-filters button,
  and the same copy whether filters are active or the table is truly
  empty.
- Error surfacing is `alert()` in four places (status `:346`, delete
  `:378-380`, timeline `:401`, resume `:971`) — blocking, unstyled,
  and (except status) discarding server messages; the ShortlistModal
  server errors therefore appear as a browser alert over the modal.
- Modals: overlay click-to-close everywhere, `stopPropagation` inside;
  no Escape handling, no `role="dialog"`/`aria-modal`, no focus
  trap/return (grep: only close-button `aria-label`s at
  `:745,985,1425`). Icon-only row buttons rely on `title` alone
  (`:642-648,690-696`); the row status `<select>` has no accessible
  name. Timeline "Reach out" mailto uses unencoded name interpolation
  into the body template via `encodeURIComponent` on the whole string —
  safe, but it embeds footprint-derived claims (§2 of C8-09 unaffected).

## FIXABLE_NOW — exact edits (not applied; read-only cycle)

1. **Deep-link search by application id (server + test).** In
   `workers-api/src/index.ts:2802-2815`, trim the search term and add
   `|| a.id.toLowerCase() === s` to the filter predicate (ids are UUIDs;
   exact match avoids accidental substring hits). Keep
   `email.ts:806,1042` unchanged. Optionally also trim in
   `matchesFootprintFilter` callers. Update/extend
   `email.test.ts:51-63` with a list-filter test asserting
   `search=<uuid>` returns that application. One predicate line + test;
   makes both HR buttons ("new application", "tech check completed")
   work as promised.
2. **Read `?status=` (and optionally `?footprint=`) on load (frontend).**
   In `Applications.tsx:181-182`, initialise
   `statusFilter`/`footprintFilter` from
   `new URLSearchParams(window.location.search).get("status") ?? ""`
   validated against `STATUS_OPTIONS`/`FOOTPRINT_FILTERS` (ignore junk).
   Mirrors the existing `search` seeding at `:175-180`; lets Overview or
   emailed links preselect filters. (Syncing state back to the URL is a
   larger follow-up, not required for this fix.)
3. **Attach assessment summaries to the paginated page (server).**
   After the slice at `index.ts:2820`, call
   `assessmentRepository.listSummariesForApplications(paginated.map(a => a.id))`
   (already implemented, `assessments.ts:215-232`) and map
   `assessment: summaries.get(a.id) ?? null` onto each row before
   `c.json`. Fixes the permanently-"—" column (§1.3) using only the
   ≤20 (≤100 via API) ids on the page. Pairs with #4 so the batch is
   not computed for the whole table.
4. **Paginate/filter in SQL (server; the scale fix).** Replace
   `applicationService.list()` + in-memory filtering at
   `index.ts:2779-2820` with a repository method (in
   `repositories.ts` `applicationRepository`): conditions for `status`
   (eq), `search` (ILIKE on fullName/email/position, exact-ish handling
   for referenceCode/id), `ORDER BY created_at DESC`, `LIMIT $limit
   OFFSET $offset`, plus a `count` with the same conditions for
   `pagination.total`. Footprint filtering is the hard part (derived
   aggregates): either (a) compute counts via a lateral/aggregate
   subquery over `footprints` in the same statement, or (b) keep
   footprint as a post-filter on a widened fetch and document that
   `total` is then approximate — prefer (a); do not ship (b) silently.
   Also `parseInt` guard: `Number.isFinite` else 400 for `page`/`limit`
   (fixes the NaN edge at `:2770-2774`), and project only the columns
   the list/modal need instead of `select()` if step (a) is done.
   Contract fixture after contacts-style shape (`index.ts:4686ff`).
5. **Give ShortlistModal a room-link field; fix the labels (frontend).**
   In `Applications.tsx` ShortlistModal: add a `roomLink` input
   prefilled with `application.roomLink ?? application.meetLink ?? ""`,
   extend `onConfirm` opts and the parent call (`:881-885`, already
   forwards arbitrary opts through `handleStatusChange:251-256`) to
   send `roomLink` (backend already URL-validates it). Change the
   pencil title (`:653`) to "Edit shortlist details (room link, wait
   time, email)". This makes `Settings.tsx:300-303` and the `roomLink ||
   meetLink || global` resolution (`index.ts:3328-3333`) true again.
   `meetLink`/`meetingKey`/`interviewInstructions`/`backgroundUrl`
   remain legacy API-only (see §Needs decision) — do not add inputs for
   them until the canonical field model is decided.
6. **Harden the PATCH contract (server, small).** In `index.ts:2948-2990`,
   run `meetLink` through the same `validateNextStepUrl`; require
   `interviewInstructions`/`meetingKey` to be strings ≤ 500 chars when
   present (400 `ValidationError`, same pattern as delay); return 400
   (not silent clamp) for out-of-range `nextStepDelay` to match the
   modal's stated 5-300 rule — or keep the clamp and change the modal
   copy; pick one and note it in the PR. Closes the untyped-write hole
   in §2.2 regardless of #5.
7. **Confirm parity for the detail-modal status select (frontend).**
   Extract the list row's confirm logic (`:668-679`) into a helper
   `confirmStatusChange(app, next): boolean` and call it from
   `ApplicationModal`'s select `onChange` (`:1197`) before invoking
   `onStatusChange`; on cancel, reset via the controlled `value`
   (already `application.status`). Rejected keeps its stronger wording.
   Removes the one-click candidate-email path in §2.1.
8. **Honest edit-mode email control (frontend).** In ShortlistModal
   edit mode (`isEdit`, `:1369`), the backend never emails
   (`applications.ts:150-151`): render the checkbox disabled/unchecked
   with helper text "Email is sent only when the status changes", and
   the submit label becomes "Save Changes" unconditionally. (If a
   resend-on-edit capability is wanted, that is a product decision in
   §Needs decision — do not just flip the label.)
9. **Audit resume downloads + stop discarding errors (server+frontend).**
   Server: after the successful `getObject` in `index.ts:3046-3049`,
   call `logActivity(c, {action:"application.resume_downloaded",
   targetType:"application", targetId: application.id,
   targetEmail: application.email, detail:{filename:
   application.resumeFilename}, status:"ok"})`. Frontend: in
   `handleDownloadResume` (`:962-971`) parse the JSON error body like
   the list fetch does and `alert(data.error || ...)`. Also gate the
   Resume tab on `resumePath` (not `resumeFilename`, `:1134`) with the
   filename falling back to "resume" (§5 mismatch).
10. **Delete: busy state, honest totals, surfaced reasons (frontend;
    one server line).** Add a `deletingId` state disabling both trash
    buttons and the modal Delete while in flight, mirroring
    `updatingStatus`; on success decrement `total` (and let the pager
    recompute), and if the page becomes empty and `page > 1`,
    `setPage(page-1)`; parse and surface server error text instead of
    the generic throw (`:374`). Server: include `targetEmail` in the
    delete `logActivity` (`index.ts:3073-3078`) by reading the
    application before deletion (mirror status PATCH `:3013`).
11. **Status-filter coherence after PATCH (frontend).** In
    `handleStatusChange`'s success merge (`:326-335`), if
    `statusFilter` is set and the returned status differs from it,
    remove the row locally (and decrement `total`); same for the
    detail-modal copy. Prevents moved applications lingering in a
    filtered list (§2.1).
12. **List fetch race guard (frontend).** In the fetch effect
    (`:207-245`) add a sequence ref or `AbortController`: increment a
    `requestId` ref per effect run and ignore responses whose id is no
    longer current, aborting the previous fetch on cleanup. Same
    one-ref pattern for `openTimeline` (`:384-405`). Deletes the
    stale-overwrite class in §4 without restructuring state.
13. **Empty/error recovery (frontend).** (a) On list fetch error, clear
    `applications` and `total` so the banner does not sit over stale
    rows *or* pair with the empty state — render the empty state only
    when `!error`. (b) Add a Retry button in the error banner that
    bumps a `reloadTick` state included in the fetch effect deps.
    (c) In the empty state, when any of search/status/footprint is
    active, show "Clear filters" resetting all three (page already
    resets via `:203-205`); keep distinct copy for a genuinely empty
    table. All inside `Applications.tsx:414-492` plus one state var.
14. **Candidate sees own role answers (server, one field).** Add
    `roleAnswers` to the destructured fields and view object in
    `candidateApplicationView` (`index.ts:2696-2711`). The portal
    already renders it (`CandidateApplications.tsx:1033-1043`) and
    `AGENTS.md` requires saved answers in both views (§7c).
15. **Durable audit writes (server, small).** Change `logActivity`
    (`index.ts:4030-4039`) to register the insert with
    `c.executionCtx.waitUntil(...)` (pattern already used at `:969`),
    keeping the `.catch(console.error)` for failures. Prevents silent
    audit loss on Workers (§8). Low priority relative to #9.
16. **Modal keyboard/ARIA minimum (frontend, optional polish).** Add
    `role="dialog" aria-modal="true" aria-label={...}` to the three
    modal-content divs and an Escape `keydown` listener per modal
    (respecting ShortlistModal's `submitting` guard), plus
    `aria-label`s on the eye/trash/status-select controls. Cosmetic
    relative to #1-#15; include only if touching these files anyway.

## Needs decision (not FIXABLE_NOW)

- **Canonical meeting-field model.** `meetLink` vs `roomLink` (two names,
  one resolution slot), `meetingKey`/`interviewInstructions` (no
  consumer found in candidate flow beyond exposure when Shortlisted),
  and `backgroundUrl` (stored/validated but ignored by
  `resolveApplicationNextStep`). Decide: retire the dead fields from
  schema/API/UI (migration + contract cleanup), or define a consumer
  for each. Until then #5/#6 are deliberately minimal.
- **Resend email on no-op edit.** Backend intentionally never emails a
  same-status save (`applications.ts:147-151`); #8 makes the UI honest.
  A true "resend next-step email" action would be a new, explicit
  affordance + its own activity/timeline event — product call.
- **Server-side footprint pagination design** (#4a vs #4b) and whether
  the footprint aggregates should be computed in SQL at all vs
  materialized; affects `total` correctness under footprint filters.
- **Delete policy.** Typed-name confirmation, soft-delete/retention,
  and orphaned `footprints`/`activities` cleanup are product/legal
  calls; #10 only fixes coherence. Consider a migration adding an FK or
  a cleanup job for footprints regardless.
- **Pagination UX.** Page-size choice and numbered navigation (#4 makes
  them cheap server-side; UI choice remains).
- **Admin tech-spec visibility pre-Shortlist** (§3 caveat): confirm the
  synthesized tech-check detail in the assessment tab is intended
  policy, or gate it on Shortlisted for symmetry with the candidate side.

## Method & limits

Static audit only: every claim above is traced to the cited lines in
the current tree; negative claims (no UI inputs for meeting fields, no
caller of `listSummariesForApplications`, no audit log on the resume
route, no `referenceCode` in `Applications.tsx`) were established by
grep over the relevant trees. No build, typecheck, test run, live API
call, or production data access was performed (per `AGENTS.md`
constraints), so runtime behaviour — including whether the fire-and-
forget audit insert is dropped in practice, and actual table sizes for
the scale finding — is inferred from handler/service code, not
observed. Existing tests relied on: `assessmentAccess.test.ts`,
`application-questions.test.ts`, `email.test.ts` (noted as enshrining
the §1 bug); there are no unit tests for `updateStatus` notification
suppression, list search/pagination, or delete ordering.
