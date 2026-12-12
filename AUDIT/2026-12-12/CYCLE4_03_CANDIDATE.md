# Cycle4-C4-03 candidate re-verification (read-only) - 2026-12-12

Scope: re-verify the candidate items left open by
`AUDIT/2026-12-12/CYCLE3_03_CANDIDATE.md` after the Cycle3 H2/H12 +
coordinator fixes. Traced, per the brief:

1. conditional upsert + index 409 race mapping (exactly one 200/409);
2. `saveDraft` completed guard;
3. profile CV standalone (nil-UUID path: profile GET `savedResume` when no
   applications; apply POST profile-first order incl. zod uuid acceptance
   of nil);
4. legacy migration loop-safety;
5. seed fallback;
6. `CandidateApplications` completed panel placement vs meeting priority.

Inspected: `workers-api/src/services/assessments.ts`, `storage.ts`,
`applications.ts`, `workers-api/src/index.ts` (apply endpoint, assessment
submit/draft, candidate profile GET, candidate workflow view),
`workers-api/src/repositories.ts` (`upsertProfile`), and
`JobPage.tsx`, `CandidateApplications.tsx`, `CandidateProfile.tsx`,
`AssessmentPage.tsx`. No code edits.

Verification run (read-only):
- `npm run typecheck` in `workers-api/` — PASS (`tsc --noEmit`, no errors).
- `npm run typecheck` in `artifacts/swiftjob-systems/` — PASS
  (`tsc -p tsconfig.json --noEmit`, no errors).
- Empirically checked the installed zod (3.25.76, `^3.23.0` per
  `workers-api/package.json:19`) in the worker package:
  `z.string().uuid().safeParse("00000000-0000-0000-0000-000000000000")`
  → accepted; `"not-a-uuid"` → rejected.
- No `*.test.*` covers `save`/`saveDraft`/saved-resume paths (searched), so
  the race and standalone-CV verdicts are from code reading plus the zod
  check above, not from an executed concurrency test.

## Summary

| Item | Verdict | One-line reason |
| --- | --- | --- |
| Conditional upsert + 409 race mapping | FIXED | Loser now gets `saved:false` from the service and the handler returns 409 before any footprint write — exactly one 200 / one 409 and one timeline event. |
| `saveDraft` completed guard | FIXED (data); response semantics partial | Same `WHERE status <> 'completed'` now protects drafts, but the draft handler ignores `saved`/`alreadyCompleted` and still returns `200 ok:true`. |
| Profile CV standalone (nil-UUID) | FIXED (happy path) | With no applications, GET returns the profile-owned copy with the nil UUID as carrier token; apply is profile-first so nil is never resolved against the DB, and zod accepts nil. |
| Legacy migration loop-safety | FIXED (loop-safety); coverage conditional | Single `if` guarded by the `resumes/profile-` prefix and stored via `RETURNING`; no in-request retry loop, one attempt per read on failure. |
| Seed fallback | FIXED (graceful) | Copy failure now falls back to the carrier path (still offerable that request), logs a warning, and retries via migration on the next read. |
| Completed panel vs meeting priority | FIXED (meeting priority intentional) | Completed panel now precedes New/Reviewing, but a ready meeting (Shortlisted only) still outranks it — matching the stated workflow order. |

## Per-item evidence

### 1. Conditional upsert + index 409 race mapping — FIXED

- Service contract (`services/assessments.ts:107-119`): `save`/`saveDraft`
  return `AssessmentSaveResult = AssessmentResult & { saved,
  alreadyCompleted }`. `saved:false` with `alreadyCompleted:true` means the
  conditional upsert was blocked and the returned row is the winner's stored
  result, not this call's write.
- `save` (`assessments.ts:252-305`): single
  `INSERT ... ON CONFLICT (application_id) DO UPDATE ... WHERE
  assessments.status <> 'completed' RETURNING ...`. On an empty RETURNING
  (update skipped), it SELECTs the stored row and returns it flagged
  `saved:false, alreadyCompleted: stored.status === "completed"`
  (`:279-299`), throwing only if the row vanished entirely (fail-closed).
  A call that actually wrote returns `saved:true` (`:301-305`).
- Handler mapping (`index.ts:1259-1323`) closes the Cycle3 regression:
  - Sequential double-submit: the `previousAssessment?.status ===
    "completed"` pre-check (`:1262-1275`) returns 409
    `assessment_completed` with the stored score — unchanged.
  - Concurrent double-submit: both pass the pre-check, but the loser now
    receives `saved:false` and the handler returns the same 409 body
    (`:1285-1298`) **before** the footprint block (`:1300-1315`). The
    loser gets the winner's stored score/status/completedAt and records no
    event.
  - Winner: `saved:true`, records exactly one `assessmentCompleted`
    footprint (`previousAssessment` stale snapshot was not completed,
    `:1300`), returns 200 (`:1317-1323`).
- Result: exactly one 200, one 409, one timeline event, winner's row
  retained — the Cycle3 acceptance criterion. Data integrity was already
  guaranteed by the conditional SQL; the response semantics are now fixed
  too. Caveats: (a) no executed concurrency test exists (see method note);
  (b) if the blocked-path SELECT finds the row deleted mid-race, `save`
  throws and the handler returns a fail-closed 500 instead of 409
  (`assessments.ts:291-293` → `index.ts:1324-1327`) — a far narrower window
  than the duplicate-200 bug it replaces; (c) a footprint write failure on
  the winner is logged and swallowed (`:1309-1314`), so the winner can
  still 200 with zero timeline events — pre-existing behaviour, not a
  duplication risk.

### 2. `saveDraft` completed guard — FIXED (data), partial (response)

- `saveDraft` (`assessments.ts:308-360`) now uses the same conditional
  upsert: `... DO UPDATE SET job_slug, track, system_check, responses,
  updated_at = now() WHERE assessments.status <> 'completed'`
  (`:321-329`). When a completed row exists the whole update is skipped —
  no `job_slug`/`track`/`system_check`/`responses`/`updated_at` churn on
  the completed row (the Cycle3 residual). The stored completed row is
  returned flagged `saved:false / alreadyCompleted:true` (`:338-353`).
- Handler gap (`index.ts:1389-1415`): the draft endpoint never checks
  `result.saved`/`alreadyCompleted`. A draft POST against a completed
  assessment discards its payload (correct) but returns
  `200 { ok: true, status: "completed", updatedAt: <stored row's> }`
  (`:1415`), i.e. it reports success for a write that never happened,
  unlike submit's 409 mapping. No footprint is added in that case because
  the `assessmentStarted` guard requires `result.status ===
  "in_progress"` (`:1399`), which a blocked draft does not satisfy.
- User impact today: none visible — the client's draft autosave ignores
  the response entirely (`AssessmentPage.tsx:160-185`: `await fetch(...)`
  with no status/body check; the local session draft remains as the
  fallback). So the completed result is protected and nothing misleading
  reaches the candidate; only the API contract is wrong for future
  clients. This is the remaining code-only item (FIXABLE_NOW #1).
- Pre-existing adjacent edge, not part of the completed guard: two
  concurrent *first* drafts both see `previousAssessment === null`, both
  writes succeed (`in_progress`, `saved:true` for inserter and updater —
  nothing is blocked), so both can record `assessmentStarted`
  (`index.ts:1399-1414`). Duplicate started-events only; no data harm.

### 3. Profile CV standalone (nil-UUID path) — FIXED (happy path)

**Profile GET with no applications** (`index.ts:3285-3424`), traced for a
profile that has a profile-owned copy (`resumes/profile-…`) and
`applications = []`:

- Seed block skipped (`latestForSeed` undefined, `:3295`); no new profile
  created (profile exists); `copiedResume` upsert skipped (`:3327`).
- Legacy migration skipped: `profile.resumePath.startsWith(
  "resumes/profile-")` makes the `!startsWith(...)` guard false
  (`:3337-3341`).
- `matchingResumeApplication` is `undefined` (empty list, `:3361-3363`);
  `isProfileOwnedResume` is true (`:3364-3366`), so `resumeFilename` is
  still claimed in `publicProfile` (`:3383-3386`) — `CandidateProfile`
  therefore keeps showing the saved CV (`CandidateProfile.tsx:34`) even
  with zero applications, instead of the Cycle3 claimed-but-unusable
  state.
- `savedResume` (`:3409-3423`): first branch needs a matching carrier
  (absent); second branch fires on `isProfileOwnedResume && filename` and
  returns `applicationId: latest?.id ??
  "00000000-0000-0000-0000-000000000000"` (`:3420`) with the profile
  filename. Comment at `:3416-3419` now accurately states the apply
  endpoint uses the profile copy directly and the nil UUID is only a
  placeholder carrier token (the false Cycle3 comment is gone; cf.
  apply-endpoint comment `:869-870`).

**Client**: `JobPage` stores `data.savedResume` verbatim
(`JobPage.tsx:315`) and, in saved-CV mode, appends that `applicationId`
plus the Bearer token (`:554-568`). It performs no UUID validation of its
own, so the nil string passes through `FormData` untouched.

**Apply POST** (`index.ts:730`, `:845-925`):

- Zod: `savedResumeApplicationId: z.string().uuid().optional()` (`:730`)
  accepts the nil UUID — verified empirically against the installed zod
  3.25.76 (nil accepted, garbage rejected; see method note). So the
  request is not rejected with 400 at `:788-791`.
- Both-file guard (`:851-853`) still applies first: a file *plus* the nil
  id would 400, as intended; JobPage sends exactly one.
- Session gates run before any resume resolution: 401 without a valid
  token, 403 on email mismatch (`:860-868`).
- **Profile-first order** (`:871-892`): the signed-in candidate's profile
  is loaded and, if `resumePath` starts with `resumes/profile-`, that
  path/filename is selected (`:876-879`) and the carrier lookup is never
  reached. The nil UUID is therefore never sent to `findById` in the
  standalone case. Only the legacy fallback branch calls
  `findById(savedResumeApplicationId)` (`:881`), email-verifies it, and
  404s cleanly when missing (`:882-887`).
- `applicationService.create` then duplicates the selected profile path
  into a fresh application-owned key (`services/applications.ts:24-31`),
  so displayed filename == profile filename == content copied, and
  deleting the new application later deletes only that copy
  (`services/applications.ts:221-223`) — the profile copy survives,
  including the zero-applications state.
- With applications present but none matching the profile path, the
  carrier token sent is `latest.id` (`:3420`) — semantically ignored in
  the profile-first branch, exactly as the corrected comment says.

Residuals:

- (a) Standalone works only for **profile-owned** copies, by design. A
  legacy shared-path profile with no surviving carrier sends nil into the
  fallback branch: `findById(nil)` returns nothing → clean 404, not a
  crash and not a DB uuid-cast error (nil is a syntactically valid UUID).
  Correct fail-closed behaviour, but such a profile has no offerable CV —
  see item 4 coverage note.
- (b) Missing-object path unchanged from Cycle3 item 3(d): neither the
  profile GET claim (`:3383-3386`) nor the apply profile branch
  (`:872-879`) checks R2 existence (the only `getObject` calls in
  `index.ts` are the admin download routes at `:2995` and `:3553`). If
  the profile object was deleted out-of-band, GET still claims/offers it
  and `create` → `duplicate` throws "The saved resume is no longer
  available" (`services/storage.ts:91-92`), surfacing as the generic 500
  at `index.ts:986-990` with no carrier fallback and no 404. Application
  deletion cannot cause this (it deletes only the application's own key),
  so the trigger is manual/stale R2 state; the candidate's workaround is
  to upload a file instead of using the saved CV.

### 4. Legacy migration loop-safety — FIXED (loop-safety), coverage conditional

- Migration block (`index.ts:3337-3360`): runs only when
  `!seedCopyFailed && profile.resumePath &&
  !profile.resumePath.startsWith("resumes/profile-")`. It finds the
  carrier application still holding that exact path (`:3343-3345`),
  copies via `duplicateForProfile` (`services/storage.ts:127-129` →
  `resumes/profile-` prefix), and upserts the copy
  (`:3352-3355`).
- Loop-safety, in-request: there is no loop at all — a single `if` with
  one copy attempt. The `seedCopyFailed` flag additionally suppresses a
  second attempt in the same request after a failed seed (which just
  stored the carrier path as a fallback, `:3307-3309`).
- Loop-safety, across requests: `upsertProfile` overwrites `resumePath`
  on conflict and returns the stored row (`repositories.ts:451-471`,
  resume fields at `:466-467`, `.returning()` at `:470`), so after a
  successful migration the DB path starts with `resumes/profile-` and
  every later GET skips the block. Exactly one copy per legacy profile.
  The same prefix guard makes a same-request seeded profile (copy stored
  at `:3324-3325` or `:3328-3331`) skip migration immediately.
- Failure behaviour: copy/upsert exceptions are caught, warned
  (`:3356-3358`), and the shared reference is kept; the next GET retries
  exactly once — bounded, no tight loop, though a permanently broken
  carrier object means one failed R2 copy attempt per profile read.
  If the copy succeeds but the upsert throws, the orphan
  `resumes/profile-…` object is left behind and the retry next read
  creates another — the Cycle3 orphan note, bounded to one per failed
  read.
- Coverage caveat (inherent, not a loop bug): migration requires a
  surviving carrier (`legacyCarrier` lookup, `:3346`). If the source
  application was deleted before the first post-fix profile GET, its
  object was already deleted with it (`services/applications.ts:221-223`)
  and the CV is unrecoverable; the dangling DB path is at least never
  claimed (`matchingResumeApplication` undefined and not profile-owned →
  `resumeFilename: null`, `savedResume: null`, `:3383-3386`,
  `:3409-3423`). Profiles whose carrier survives until a GET migrate
  cleanly and are then deletion-proof (item 3).

### 5. Seed fallback — FIXED (graceful)

- Seed condition (`index.ts:3295`): `latestForSeed?.resumePath &&
  (!profile || !profile.resumePath)` — covers both brand-new profiles and
  PATCH-created profiles that never had a resume. The two mechanisms are
  complementary and non-overlapping: seed handles "no resumePath yet",
  migration (item 4) handles "resumePath is a legacy shared path".
- Success: `duplicateForProfile` copy stored instead of the source path
  (`:3297-3301`, upserted at `:3324-3325` for new profiles or
  `:3328-3331` for reseeds), so deleting the source application cannot
  break the saved CV.
- Failure (the Cycle3 silent-drop case, now fixed): the catch sets
  `seedCopyFailed = true`, logs
  `console.warn("Profile resume copy failed; falling back to the carrier
  resume.")` (`:3302-3306`), and sets `copiedResume` to the carrier's own
  path/filename (`:3307-3309`). That fallback path is upserted as before
  (`:3313-3331`), migration is skipped for this request
  (`seedCopyFailed`, `:3338`), and the same GET still offers the CV:
  `matchingResumeApplication` matches the carrier by the shared path, so
  `savedResume` returns the carrier id (`:3409-3413`). The next GET
  retries the copy through the migration block. Net effect: a transient
  R2 failure degrades to the pre-fix shared claim for one read instead of
  dropping the saved CV, and self-heals.
- Residuals (minor):
  - The catch binds no error (`catch {`, `:3302`), so logs show *that*
    the copy failed but not why (missing object vs validation vs R2
    outage are indistinguishable in logs).
  - Seed source is still only the latest application
    (`applications[0]`, `:3290`); if `latest.resumePath` is null, no seed
    is attempted even if an older application has a CV. Edge only, since
    apply requires a CV.
  - The fallback stores a shared path, so a source-application deletion
    landing between the fallback GET and the next (migrating) GET still
    loses the CV — the same pre-migration window as item 4, now only
    entered when a copy just failed.

### 6. Completed panel placement vs meeting priority — FIXED (meeting priority intentional)

Panel order in `NextStepPanel` is now (`CandidateApplications.tsx`):

1. Rejected decision (`:495`) / Hired decision (`:517`);
2. technical check incomplete (`:536`) — includes "Also ready" meeting
   link + `meetingFlow` (`:557-566`);
3. assessment locked — `required && !unlocked && !completed` (`:570-574`),
   also with meeting appendage (`:592-601`);
4. assessment unlocked & not completed (`:605`), also with meeting
   appendage (`:628-637`);
5. **meeting** — `hasMeeting` (`:641-672`);
6. **assessment completed** (`:677-702`);
7. New (`:705`) / Reviewing (`:724`) generic panels; fallback (`:743+`).

Placement vs meeting priority, explicitly:

- `hasMeeting` requires `status === "Shortlisted"` plus a meet/room link
  (`:181-183`), and the meeting branch (`:641`) precedes the completed
  branch (`:677`). So Shortlisted + completed + meeting ready shows the
  **meeting** panel as primary — the actionable next step — rather than
  "completed - awaiting review". Completion is not hidden: the timeline
  shortlisted note checks `assessmentCompleted` before
  `assessmentUnlocked` and reads "Assessment completed" (`:796-799`, the
  Cycle3 timeline-wording fix), and earlier panels keep the meeting
  reachable via "Also ready" + flow even before completion. The completed
  panel itself has no meeting appendage, but it is unreachable whenever
  `hasMeeting` is true, so nothing is lost. This matches the stated
  workflow order in the code comment (`:491-494`: decision → tech →
  locked → continue → meeting/next step → awaiting review).
- Regressed off Shortlisted (New/Reviewing) + completed + tech complete:
  `hasMeeting` is false (Shortlisted requirement), the locked branch
  excludes completed (`:573`), the unlocked branch requires
  `!assessmentCompleted` (`:605`), so the completed panel (`:677`) now
  renders instead of the generic awaiting/in-review panels — the Cycle3
  residual is fixed. The server payload supports this: a completed row is
  returned as `status: "completed"` even when no longer available
  (`workers-api/src/index.ts:2591-2644`, esp. `:2633-2634`).
- Shortlisted + completed + no meeting: falls through `hasMeeting` to the
  completed panel — same visible copy as the old Shortlisted-only panel.
- Decision panels still outrank completion (Rejected/Hired at
  `:495`/`:517` before everything) — correct terminal-state priority.
- Theoretical edge: completed + tech-incomplete would show the tech panel
  (`:536`) and mask completion, but assessment submit requires a completed
  tech check server-side (`index.ts:1222-1230`), so that state is not
  reachable through the normal flow.
- The old Shortlisted-completed copy in the final fallback
  (`:758-769`) is now largely unreachable (completed panel at `:677`
  fires first whenever tech is complete and no meeting outranks it);
  harmless duplication, not a defect.

## FIXABLE_NOW (remaining, code-only)

1. Draft-endpoint response semantics (item 2): map `!result.saved` in the
   draft handler to the same 409 `assessment_completed` body submit uses
   (`workers-api/src/index.ts:1392-1415`, mirroring `:1285-1298`).
   Acceptance: draft POST against a completed assessment returns 409 with
   the stored status and writes nothing; current frontend ignores the
   response, so this is contract correctness, not a user-visible fix.
   Optionally also dedupe concurrent first-draft `assessmentStarted`
   events (item 2 edge) by recording the event only for the inserting
   write.
2. Apply-endpoint missing-object handling (item 3b): before selecting the
   profile branch, verify the object exists (`storageService.getObject`,
   `index.ts:871-879`) — fall back to the verified carrier, else return
   the existing 404 "saved CV is no longer available" wording instead of
   the generic 500 from `duplicate` (`index.ts:986-990`). Optionally
   suppress the GET claim the same way. Acceptance: a profile whose R2
   object is missing either falls back or 404s with upload guidance;
   never a 500.
3. Seed diagnostics and source selection (item 5): log the caught error
   (`catch (error)` + warn with the error, `index.ts:3302-3306`) and seed
   from the first application that has a `resumePath` rather than only
   `applications[0]` (`index.ts:3290`). Optionally delete the orphaned
   profile copy when the post-copy upsert fails (items 4–5).
4. Regression coverage (items 1–3): there is still no automated test for
   concurrent-submit 200/409 mapping, the draft completed guard, or the
   no-applications nil-UUID apply path; add focused tests (or a scripted
   double-submit harness) so the next re-verification is executable
   rather than code-read.

## Not fixable now (needs decision or unrecoverable state)

- Legacy profiles whose carrier application was already deleted before
  any post-fix profile GET (items 3a/4): the object was deleted with the
  application, so no copy is possible; the DB path is safely suppressed
  but the CV itself is gone. Only a migration run *before* further
  deletions could have saved those.
- Meeting-vs-completed priority (item 6) is a product choice, currently
  implemented as meeting-first for Shortlisted candidates, consistent
  with the workflow-order comment (`CandidateApplications.tsx:491-494`).
  Swapping `:641` and `:677` would show "completed - awaiting review"
  instead of the actionable meeting; recommend keeping the current order
  unless the product decides otherwise.
- Out of scope / not re-verified this cycle: the email+referenceCode
  bearer pair for assessment/tech-check access and cookie-only candidate
  sessions (Cycle3 "Not fixable now" items). The saved-CV path still keys
  off the localStorage Bearer token on the client
  (`JobPage.tsx:288`, `:566-569`) although the server also accepts the
  session cookie.
