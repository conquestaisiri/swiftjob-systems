# Cycle3-C3-03 candidate re-verification (read-only) - 2026-12-12

Scope: re-verify the Cycle2-C2-03 items after the G3 + coordinator fixes, per
`AUDIT/2026-12-12/CYCLE2_03_CANDIDATE.md`. Inspected:
`workers-api/src/services/assessments.ts`, `techcheck.ts`, `storage.ts`,
`applications.ts`, `workers-api/src/repositories.ts` (`publicStats`,
`upsertProfile`, application reads), `workers-api/src/index.ts` (apply
endpoint, assessment submit/draft, tech-check token endpoints, candidate
profile GET/PATCH), and `JobPage.tsx`, `CandidateApplications.tsx`,
`ApplicationSuccess.tsx`, `CandidateProfile.tsx`, `PreChecks.tsx`,
`lib/tracking.ts`. No code edits, no builds/tests run (read-only mandate).
No `*.test.ts` covers any of these paths (searched), so every verdict below
is from code reading only.

## Summary

| Item | Verdict | One-line reason |
| --- | --- | --- |
| assessments.ts conditional upsert (C-V3-02 race) | FIXED (data); race-loser response regressed | `WHERE status <> 'completed'` + empty-RETURNING fallback is correct SQL, but the losing concurrent submit now gets `200 ok` with the winner's score and a duplicate footprint event instead of 409. |
| repositories `publicStats` expiry | FIXED | Same active + unexpired predicate as the public job reads (`findAll`/`findBySlug`). |
| storage `duplicateForProfile` + profile seed/reseed/matching + apply profile-first saved CV (C-V3-05) | MOSTLY FIXED (partial residuals) | Copy-on-seed, reseed-when-null, and profile-first preference order are all in code and coherent end-to-end; legacy shared profiles are never migrated, profile-owned CVs are only offered while some application survives, and a missing profile object 500s instead of falling back. |
| CandidateApplications `:570` guard (C-V3-04 residual) | FIXED | Locked panel now excludes `assessmentCompleted`; only a generic-panel presentation edge remains on status regression to New/Reviewing. |
| ApplicationSuccess analytics (C-V3-03 incremental) | FIXED (incremental) | `apply_submit` properties are position+campaign only; tracking path is pathname-only, so no `ref` is persisted. The email+reference bearer pair itself is unchanged (not in this fix's scope). |
| Tech-check token gate + 403 mapping (C-V3-08) | FIXED (issuance) | `issueToken` fails closed on Rejected/Hired/missing with a dedicated error mapped to 403; pre-issued tokens are not rechecked (low impact). |

Explicit regression hunt requested ("profile-owned copy claimed but apply
copies carrier"): **not present in current code.** Preference order is
profile-first at `index.ts:775-783`, before any carrier lookup
(`index.ts:785-795`), and `applicationService.create` duplicates
`savedResume.path` (`services/applications.ts:24-31`), so the content copied
is the profile copy, matching the profile filename displayed to the
candidate. The carrier `applicationId` sent by the client is semantically a
lie in the profile-owned case (see residual (c) under C-V3-05) and the
comment justifying it is false, but the observable outcome is correct
because the server ignores carrier content whenever a profile copy exists.

## Per-item evidence

### 1. assessments conditional upsert - FIXED (data integrity); race-loser semantics regressed

- SQL (`services/assessments.ts:238-264`): single
  `INSERT ... ON CONFLICT (application_id) DO UPDATE ... WHERE
  assessments.status <> 'completed' RETURNING ...`. The conflict target is
  backed by the unique index `idx_assessments_application`
  (`migrations/009_assessments.sql:23-24`, `schema.ts:585`), so the
  `ON CONFLICT (application_id)` inference is valid. Referencing the target
  table (`assessments.status`) in the DO UPDATE `WHERE` is correct Postgres.
- Blocked-update handling (`assessments.ts:265-278`): when the `WHERE` skips
  the update, Postgres returns no row; the code then SELECTs and returns the
  stored completed row untouched (`completed_at`/`score`/`responses`
  preserved), and throws only if the row vanished entirely (fail-closed
  500). Correct.
- First-write and transition paths are right: plain INSERT for a new row,
  and `completed_at = now()` only executes when the update actually runs
  (in_progress -> completed).
- Regression (response semantics, due to the coordinator's handler at
  `index.ts:1190-1213`): two concurrent submits both pass the
  `previousAssessment` check (`index.ts:1163-1179`, read before either
  writes). The loser now reaches `save`, gets the winner's stored row back
  with `status === "completed"`, and because its stale snapshot was not
  completed it (a) records a duplicate `assessmentCompleted` footprint event
  (`index.ts:1190-1205`) and (b) returns `200 { ok: true, score:
  <winner's score>, ... }` (`index.ts:1207-1213`) for a submission whose own
  responses were discarded. Sequential double-submit still returns 409
  `assessment_completed` as in Cycle2. Data is never overwritten — the
  Cycle2 acceptance criterion holds — but the race loser should still get
  the 409/stored-result response, and exactly one footprint event.
- Residual (pre-existing, unchanged): `saveDraft` (`assessments.ts:283-310`)
  still has no `WHERE` guard; its CASE preserves completed
  `system_check`/`responses`, but a draft POST can still bump
  `job_slug`/`track`/`updated_at` on a completed row.

### 2. repositories publicStats expiry - FIXED

- `publicStats` (`repositories.ts:1743-1752`) now counts open jobs with
  `isActive = true AND (expiresAt IS NULL OR expiresAt > now)`, identical to
  the public reads in `findBySlug` (`repositories.ts:250-256`) and
  `findAll` (`repositories.ts:274-278`), introduced with the same comment
  ("Match the public job reads"). Boundary behaviour matches: a job expiring
  exactly at `now` is excluded everywhere. Served at `GET
  /api/public-stats` (`index.ts:953-969`). No other predicate drift found in
  the method.

### 3. Profile saved CV: duplicateForProfile, seed/reseed/matching, apply endpoint, JobPage flow - MOSTLY FIXED

What is now correct:

- `storageService.duplicateForProfile` (`services/storage.ts:127-129`)
  delegates to `duplicate` with the `resumes/profile-` prefix, producing a
  distinct, validated (mime/signature via `duplicate`/`validateFile`,
  `storage.ts:87-118`) profile-owned key. Generated keys
  (`resumes/profile-<ts>-<rand>.pdf`) pass `duplicate`'s own key regex
  (`storage.ts:88`), so re-duplicating a profile copy in `create` works.
- Seed/reseed (`index.ts:3179-3210`): condition is now
  `latestForSeed?.resumePath && (!profile || !profile.resumePath)`, so a
  profile created first via PATCH (PATCH schema has no resume fields,
  `index.ts:2407-2420`; upsert preserves existing resume fields because
  undefined is omitted, `repositories.ts:466-467`) reseeds on the next GET.
  The copy (not the source path) is stored: `copiedResume.path/filename` at
  `index.ts:3202-3203` (new profile) and `:3205-3209` (reseed upserts only
  the resume fields). Deleting the source application deletes only its own
  key (`services/applications.ts:221-223`), so the profile copy survives —
  the Cycle2 acceptance criterion, for profiles seeded from now on.
- Matching/suppression (`index.ts:3211-3236`): `resumeFilename` is claimed
  only when a legacy application still matches by path OR the path is
  profile-owned; `savedResume` (`index.ts:3259-3271`) returns the matching
  carrier for legacy profiles or, for profile-owned copies, `latest.id` as
  the carrier token. `CandidateProfile.tsx` renders the saved-CV block only
  from `resumeFilename`, and JobPage only from `savedResume`.
- Apply endpoint (`index.ts:749-829`): both-file guard (400, `:755-757`),
  session required (401, `:765-769`), session email must equal the applicant
  email (403, `:770-772`), then **profile-first** (`:775-783`): if the
  signed-in candidate's profile has a `resumes/profile-` path, that path is
  used and the supplied carrier id is never consulted; otherwise the carrier
  application is loaded and email-verified (404, `:785-795`).
  `applicationService.create` then duplicates that path into a fresh
  application-owned key (`services/applications.ts:24-36`; the index handler
  passes at most one of file/savedResume, guarded at `:755`).
- JobPage flow end-to-end: token-gated profile fetch
  (`JobPage.tsx:288-315`) sets `savedResume {applicationId, filename}`;
  checkbox renders that filename (`:1326-1345`) and clears any file;
  validation accepts saved-CV mode (`:510-512`); submit appends exactly one
  of `savedResumeApplicationId` / `resume` (`:554-558`) and the Bearer token
  only in saved mode (`:566-569`). Displayed filename == profile filename ==
  content actually copied. Coherent.

Residuals (why partial, not full):

- (a) Legacy profiles never migrate: a pre-fix profile whose `resumePath`
  is a shared application path (non-null, non-`resumes/profile-`) never
  satisfies `!profile.resumePath`, so it stays shared forever. Deleting the
  source application still destroys its CV; suppression (`index.ts:3233-3236`,
  `:3259`) at least stops claiming it. New seeds are unaffected.
- (b) Profile-owned CV is only *offerable* while an application exists:
  `savedResume` requires `latest` (`index.ts:3264`). If every application is
  deleted, the profile copy survives (the point of the copy) and
  `resumeFilename` is still claimed in CandidateProfile, but `savedResume`
  is null, so JobPage cannot offer it — claimed-but-unusable, and the
  independence the copy was built for is defeated in exactly that case.
- (c) False justification / fragile carrier semantics: the comment at
  `index.ts:3266-3267` ("content is identical to the copy") is wrong —
  `latest` may carry a different CV (e.g. uploaded for a later application
  after seeding; the profile keeps the older copy and is never reseeded
  because `resumePath` is non-null). The outcome is currently saved only by
  the profile-first preference order. If that order ever flipped, the wrong
  CV would be silently attached under the profile's filename.
- (d) Missing-object failure is a 500 with no fallback: the profile branch
  never checks the R2 object exists (no `getObject` call); if the profile
  object is gone, `duplicate` throws inside `create` and the handler returns
  generic 500 (`index.ts:890-894`) instead of falling back to the carrier or
  returning the 404 used for a missing carrier path (`:789-791`). Same 500
  shape exists pre-fix for a missing carrier object.
- (e) Seed copy failures are swallowed silently (`index.ts:3186-3188`, no
  log); retry happens on the next GET and the profile degrades to "no saved
  CV", which is graceful but invisible in logs. A copy that succeeds but
  whose upsert then fails leaves an orphan `resumes/profile-` object.
- (f) Reseed source is only the latest application (`applications[0]`,
  newest first per `repositories.ts:111-119`); if `latest.resumePath` is
  null, no seed is attempted even if older applications have CVs. Edge
  only, since apply requires a CV.

### 4. CandidateApplications :570 guard - FIXED

- Locked panel condition is now `assessment?.required &&
  !workflow.assessmentUnlocked && !workflow.assessmentCompleted`
  (`CandidateApplications.tsx:570-574`), with `assessmentCompleted` derived
  from `application.assessment?.status === "completed"`
  (`CandidateApplications.tsx:179`). A completed assessment regressed to
  New/Reviewing no longer renders "Role assessment is locked for now".
  Decision panels (Rejected `:495`, Hired `:517`) still precede it, and the
  Shortlisted completed panel (`:726-734`) is unchanged.
- Minor residual presentation edge: on regression to New/Reviewing a
  completed assessment now falls through to the generic "awaiting review" /
  "in review" panels (`:675-711`) rather than a completed panel, and the
  timeline note can still read "Shortlisted - assessment unlocked"
  (`:766-776`) when `assessment.available` is false. Misleading wording,
  not a lock mask.

### 5. ApplicationSuccess analytics - FIXED (incremental)

- `apply_submit` properties are now only `position` and optional `campaign`
  (`ApplicationSuccess.tsx:63-70`); the `reference` property from Cycle2 is
  gone. The event is sent via `trackClientEvent`, whose payload `path` is
  `window.location.pathname` only (`lib/tracking.ts:236-264`), so the `ref`
  query parameter is not persisted through the path either. The dedupe key
  (`sj_apply_submit_<applicationId>`, `ApplicationSuccess.tsx:55`) stays in
  sessionStorage only and is never sent.
- Out of scope for this increment, unchanged: `ref` remains in the success
  redirect (`JobPage.tsx:590`), the assessment link/fetch
  (`ApplicationSuccess.tsx:80`, `:102`), and email+referenceCode remains the
  assessment/tech-check credential (e.g. assessment GET `index.ts:977-978`,
  ownership check `index.ts:1319-1332`). That is C-V3-03 proper, below.

### 6. Tech-check token gate + 403 mapping - FIXED (issuance)

- Gate moved into the service (`services/techcheck.ts:51-56`, `:149-164`):
  `issueToken` SELECTs the application status and throws
  `TechCheckNotAvailableError` (fail-closed) when the row is missing or the
  status is `Rejected`/`Hired`, before retiring/inserting tokens.
- Mapping (`index.ts:1367-1373`): `TechCheckNotAvailableError` -> `403` with
  a clear message, distinct from ownership failure `404`
  (`index.ts:1346-1351`), already-running `409`
  (`index.ts:1360-1365`), and `500`. Frontend surfaces `data.error` for any
  non-409 failure (`PreChecks.tsx:204-212`), so the 403 message reaches the
  candidate; the 409 `inProgress` branch is unaffected.
- Residuals (low impact): the gate is issuance-only — `start`
  (`index.ts:1381-1400`) and `report`/`consumeWithReport`
  (`index.ts:1542-1612`, `techcheck.ts:258-283`) do not recheck terminal
  status, so a token minted while New/Reviewing can still be run and
  consumed after a rejection (assessment submit remains Shortlisted-gated
  at `index.ts:1102-1111`). The issuance check-then-insert is also
  non-atomic (`techcheck.ts:152-188`): a rejection landing between the
  SELECT and the INSERT still mints a token. Both need credential possession
  plus precise timing; neither overwrites anything.

## FIXABLE_NOW (remaining, code-only)

1. Race-loser semantics (item 1): have `assessments.save` report whether its
   update was blocked (e.g. a `blocked` flag alongside the row,
   `services/assessments.ts:265-278`); the submit handler then returns 409
   `assessment_completed` with the stored score and skips the footprint
   event for the loser (`workers-api/src/index.ts:1190-1213`). Acceptance:
   concurrent double-submit yields exactly one 200, one 409, one timeline
   event, and the winner's row.
2. Profile-owned CV without a surviving application (item 3b): offer the
   profile copy independently of any carrier application (e.g. a
   profile-CV mode on the apply endpoint instead of a carrier
   `applicationId`), or suppress the `resumeFilename` claim whenever
   `savedResume` is null (`index.ts:3264`, `:3233-3236`). Also correct the
   false comment at `index.ts:3266-3267`.
3. Legacy profile migration (item 3a): when a profile's `resumePath` is
   non-null but not `resumes/profile-`, duplicate the matching application's
   object via `duplicateForProfile` and upsert the copy, instead of only
   reseeding on `!profile.resumePath` (`index.ts:3179`). Acceptance: deleting
   the source application does not break any profile's saved CV, including
   pre-fix profiles.
4. Apply-endpoint missing-object handling (items 3d/3e): verify the chosen
   resume object exists (`storageService.getObject`) before selecting the
   profile branch — fall back to the verified carrier, else return the
   existing 404 wording instead of a generic 500 (`index.ts:776-796`); log
   seed-copy failures instead of swallowing them (`index.ts:3186-3188`).
5. Regressed-completed presentation (item 4): render the completed panel
   before the New/Reviewing branches when `assessmentCompleted`
   (`CandidateApplications.tsx:675-711`), and check `assessmentCompleted`
   before the "assessment unlocked" timeline wording
   (`CandidateApplications.tsx:766-776`).
6. Optional hardening (items 1/6 residuals): recheck terminal status in
   tech-check `start`/`consumeWithReport` (or record issuance-only as an
   accepted limitation); add the same blocked-update handling to `saveDraft`
   so completed rows stop accumulating `job_slug`/`track` churn
   (`assessments.ts:291-298`).

## Not fixable now (needs decision or larger change)

- C-V3-03 proper: replacing the email+referenceCode bearer pair for
  assessment/tech-check access with a dedicated short-lived token or portal
  session, and removing `ref` from success/assessment URLs. The analytics
  increment (item 5) is done; the credential architecture is unchanged and
  needs the product decision on pre-verification tech-check completion.
- Cookie-only candidate sessions (C-V3-06): not re-verified this cycle; the
  saved-CV path still keys off the localStorage Bearer token on the client
  (`JobPage.tsx:288`, `:566-568`) although the server accepts the
  `swiftjob_session` cookie (`index.ts:2104-2111`).
