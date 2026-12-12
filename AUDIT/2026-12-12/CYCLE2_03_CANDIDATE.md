# Cycle2-C2-03 candidate verification (read-only) - 2026-12-12

Scope: verify Cycle1 items C-V3-01..08 from `AUDIT/2026-12-12/CYCLE1_V3_CANDIDATE.md`
against current code. Method: read-only inspection of `workers-api/src/index.ts`,
`workers-api/src/services/assessments.ts`, `assessmentAccess.ts`, `techcheck.ts`,
`storage.ts`, `applications.ts`, `repositories.ts`, and
`AssessmentPage.tsx`, `CandidateApplications.tsx`, `CandidateProfile.tsx`,
`CandidateLogin.tsx`, `CandidateVerify.tsx`, `ApplicationSuccess.tsx`, `JobPage.tsx`.
No code edits, no builds/tests run (read-only mandate).

## Summary

| Item | Verdict | One-line reason |
| --- | --- | --- |
| C-V3-01 duplicate 409 leak | FIXED | Duplicate body has no identifiers; both replay paths gated on email+position match. |
| C-V3-02 assessment overwrite | FIXED (sequential) | Submit returns 409 `assessment_completed` before save; concurrent-submit race remains in repo upsert. |
| C-V3-03 ref code as bearer credential | STILL-BROKEN | Ref still in analytics property, success/assessment URLs, and still the public-endpoint credential. |
| C-V3-04 completed masked after status move | FIXED (API/page); residual portal edge | GET + workflow + AssessmentPage let completed win over locked; portal panel 570 can still mask on status regression to Reviewing/New. |
| C-V3-05 profile saved CV | STILL-BROKEN (partial) | Filename suppression done; seed-once condition and shared storage object unchanged. |
| C-V3-06 localStorage session token | STILL-BROKEN | Server accepts cookie, but every candidate page still gates on and stores the localStorage JWT; no session probe. |
| C-V3-07 mislabelled/bouncing links | STILL-BROKEN (partial) | Intro portal link fixed; login bounce, Back behaviour, success-page silent fetch failure, and duplicate-link prefill unchanged. |
| C-V3-08 tech-check token status gate | STILL-BROKEN | Token issuance still checks ownership only, never application status. |

## Per-item evidence

### C-V3-01 - Duplicate-application 409 leak - FIXED

- Duplicate pre-check (`workers-api/src/index.ts:661-674`) now returns only
  `{ error, duplicate: true }` with 409. `applicationId` and `referenceCode` are gone
  from the stranger-facing body, satisfying the Cycle1 acceptance criterion.
- Submission-key pre-check (`:642-658`): identifiers (`previous.id`,
  `previous.referenceCode`, 200 `replayed: true`) are served only when the stored
  email (case-insensitive) and position match the submitted email and resolved job
  title; mismatch returns generic 409 "This submission key is already in use."
  with no identifiers. This is the "matching submitter still served" behaviour.
- 23505 catch path (`:798-815`): copies the same guard. `submittedEmail` /
  `submittedPosition` are captured at `:639-640` (after schema parse and job
  lookup, so they are null if parsing failed earlier, which fails closed). The
  catch returns 409 generic when email/position are missing or mismatched, and
  the replayed 200 with identifiers only on a full match (`:803-813`, with an
  explanatory comment).
- Residual note (by design, not counted as still-broken): "matching" means the
  caller supplies the victim's email + job title + Idempotency-Key; email/title
  are not secrets, so knowledge of the key remains sufficient. The Cycle1 fix
  asked only for identifiers to be removed for strangers and the match guard on
  23505; both are present.

### C-V3-02 - Completed assessment overwrite - FIXED (sequential; race residual)

- Submit handler now reads the previous assessment (`:1090-1092`) and, before
  calling `save`, returns 409 `assessment_completed` with the stored score,
  maxScore, and completedAt when `previousAssessment?.status === "completed"`
  (`:1093-1106`). A sequential second POST cannot change score, responses, or
  `completed_at`.
- Gate placement: the guard sits after the existing Shortlisted check
  (`:1029-1038`), job-slug check (`:1040-1043`), completed+usable tech-check
  check (`:1052-1061`), and `track === "none"` check (`:1079-1084`). So in every
  path a re-POST is stopped (403/400 earlier, 409 at the guard) and nothing is
  written; the specific 409 response requires Shortlisted + completed tech check.
- Draft gates intact: draft POST requires Shortlisted (`:1168-1177`) and a
  completed usable tech check (`:1179-1192`), and the repository `saveDraft`
  preserves completed `system_check`/`responses` via CASE (`assessments.ts:274-277`).
  The draft handler has no explicit completed check, but the repo CASE means a
  draft POST against a completed row does not overwrite responses (it does bump
  `job_slug`/`track`/`updated_at`).
- Residual: the repository `save` upsert is still unconditional
  (`assessments.ts:234-249`, no `WHERE status != 'completed'` clause - the
  optional mirror suggested in Cycle1 was not added). Two truly concurrent
  submits can both pass the `:1093` check before either writes, so the race
  window is narrowed, not closed. See FIXABLE_NOW 1.

### C-V3-03 - Reference code as public receipt + bearer credential - STILL-BROKEN

- Analytics leak unchanged: `ApplicationSuccess.tsx:69` still sends
  `...(referenceCode ? { reference: referenceCode } : {})` in the `apply_submit`
  event properties. This was the one-line incremental fix in Cycle1 FIXABLE_NOW
  item 3; it was not applied.
- URL exposure unchanged: success redirect puts `ref` in the query string
  (`JobPage.tsx:542-552`), the success page builds assessment links with
  `ref` (`ApplicationSuccess.tsx:103`), the portal builds the same
  (`CandidateApplications.tsx:438`), and `AssessmentPage.tsx:106-110` sends
  email+ref as GET query parameters.
- Credential role unchanged: assessment GET (`index.ts:901-923`), submit
  (`:1006-1027`), draft (`:1147-1166`), and tech-check ownership
  (`:1246-1270`) still authenticate with applicationId + email + referenceCode
  alone; no separate short-lived token or portal-session binding was added.
- One related Cycle1 FIXABLE_NOW item was done: the assessment GET no longer
  spreads the full tech-check record. It now returns only
  `{ status, checkedAt, typingRequired }` (`:978-982`, comment at `:976-977`),
  so hardware `specs` no longer ride along on that payload. That reduces the
  C-V3-01 blast radius but does not fix C-V3-03 itself.

### C-V3-04 - Completed assessment masked after leaving Shortlisted - FIXED, one residual portal edge

- Assessment GET: the row is loaded independently of availability
  (`:932-933`); `status` returns `"completed"` before the `locked` branch
  (`:968-975`, comment at `:966-967`); `result` is included when
  `assessmentAvailable || existing.status === "completed"` (`:990-998`);
  `needsAssessment` is false for completed rows (`:943`). A Hired/Rejected
  move therefore still returns status `completed` with the stored result, per
  the Cycle1 acceptance criterion. Draft detail remains availability-gated
  (`:934-936`), so no draft leaks when locked.
- `candidateWorkflowView` (`:2342-2416`): loads the assessment unconditionally
  (`:2354-2356`); loads detailed row for completed even when unavailable
  (`:2361-2365`, longer comment at `:2357-2360`); status completed wins over
  locked (`:2399-2405`); score/maxScore/completedAt come from the stored row
  (`:2408-2410`); `totalChecks` counts the assessment when completed
  (`:2380-2385`). No responses are exposed, only the mcq answered count
  (`:2366-2367`).
- AssessmentPage branch order (`AssessmentPage.tsx:124-137`): completed+result
  is now checked (`:126-130`) before locked (`:131-132`), so the done step wins
  over locked. One ordering caveat: the `techCheck.status !== "completed"`
  intro branch (`:124-125`) still precedes the completed branch. In practice a
  completed assessment required a completed tech check at submit time and that
  status does not regress, so the done step is reached; the ordering is only a
  theoretical mask if tech-check status were ever reset.
- CandidateApplications masking: decision panels (Rejected `:495`, Hired
  `:517`) correctly precede everything, and `getWorkflowState` treats
  completed as reached-shortlisted (`:197-202`), so the Cycle1 Hired/Rejected
  scenario renders correctly. Residual edge: the locked panel condition at
  `:570` is `assessment?.required && !workflow.assessmentUnlocked` with no
  `!workflow.assessmentCompleted` exclusion. If an admin moves a completed
  application back to Reviewing/New (non-terminal, not Shortlisted), the portal
  shows "Role assessment is locked for now" instead of the completed state,
  even though the API returns `completed`. The Shortlisted-state completed
  panel (`:726-734`) is unaffected. See FIXABLE_NOW 3.

### C-V3-05 - Profile saved CV sharing / seed-once - STILL-BROKEN (partial)

- Fixed part (suppression): profile GET computes `matchingResumeApplication`
  by resume-path equality (`:3073-3075`) and returns `resumeFilename: null`
  when nothing matches (`:3089-3092`, comment "Never claim a saved CV the apply
  endpoint cannot actually offer"), and `savedResume: null` unless a match with
  a filename exists (`:3115-3120`). `CandidateProfile.tsx:34` renders the saved
  CV block only when `form.resumeFilename` is truthy, and JobPage offers the
  saved CV only from `data.savedResume` (`JobPage.tsx:315`, `:1284`), so the UI
  no longer claims a CV that the apply endpoint cannot offer.
- Not fixed: seeding still runs only under `if (!profile)` (`:3056`). A profile
  created first via PATCH (schema has no resumePath field, `:2288-2301`;
  upsert writes null, `repositories.ts:449-450`) blocks seeding forever - there
  is no reseed-when-`resumePath`-is-null branch.
- Not fixed: seeding still copies `latest.resumePath`/`resumeFilename` by
  reference (`:3069-3070`); no call to the existing storage `duplicate`
  (`services/storage.ts:87`). Deleting the source application still deletes the
  shared object (`services/applications.ts:221-230`), after which suppression
  hides the claim but the saved CV itself is gone - the Cycle1 acceptance
  criterion "deleting the source application does not break a profile saved CV"
  still fails.

### C-V3-06 - Session token in localStorage - STILL-BROKEN

- Server side can accept the cookie: `getCandidateToken` falls back to the
  `swiftjob_session` cookie (`:2018-2025`), `candidateAuth` uses it
  (`:2027-2048`), and `setCandidateCookie` issues it HttpOnly
  (`:2014-2015`).
- Client side unchanged: verify (`CandidateVerify.tsx:44`), password login
  (`CandidateLogin.tsx:95`), and password setup
  (`CandidatePasswordForm.tsx:29`) still write `candidate_token` to
  localStorage; portal pages still gate purely on that token and redirect to
  `/login` when absent (`CandidateApplications.tsx:207-218`,
  `CandidateProfile.tsx:24-26`, `CandidateReferrals.tsx:20-40`); JobPage reads
  the Bearer token from localStorage (`JobPage.tsx:288`, `:525`). No
  `/api/auth/me`-style probe and no `credentials:` usage exist in the API or
  pages (searched). Clearing localStorage still forces re-verification despite
  a valid cookie; the Cycle1 acceptance criterion still fails.

### C-V3-07 - Mislabelled / bouncing links - STILL-BROKEN (partial)

- Fixed subparts: the AssessmentPage intro secondary button now links to
  `/candidate/applications` with the matching "Return to candidate portal"
  label (`AssessmentPage.tsx:675-685`; was `/careers`). The done step links
  "Return to candidate portal" to `/candidate/applications` (`:484-486`). The
  error step label now accurately says "Sign in to your candidate portal"
  (`:395-397`) instead of implying the portal itself.
- Still broken: the error-step link is still bare `/login` with no email
  prefill (`:395`), the locked step links to `/candidate/applications` which
  bounces unauthenticated visitors to bare `/login` with no email or return-to
  (`:438`; `CandidateApplications.tsx:217-218`), and `CandidateLogin.tsx:18-31`
  has no existing-session redirect, so signed-in users still land on a fresh
  sign-in form.
- Still broken: `CandidateLogin.tsx:111-120` Back still calls
  `window.history.back()` with no in-app fallback.
- Still broken: `ApplicationSuccess.tsx` `assessmentLoading` is declared
  (`:47`) and settled (`:92-97`) but never rendered; on fetch failure the
  tech-check/assessment CTAs (`:174`, `:192`, `:209`) simply do not appear,
  with no unavailable message. The portal card (`:152-171`) survives, so this
  remains friction rather than a dead end.
- Still broken: JobPage duplicate-error portal link is still bare `/login`
  without the applicant's email (`JobPage.tsx:1380-1384`), unlike the success
  page's prefilled link (`ApplicationSuccess.tsx:164-165`).

### C-V3-08 - Tech-check token issuance status gate - STILL-BROKEN

- `verifyTechCheckOwnership` (`:1246-1259`) checks only application existence,
  email, and reference code. The token endpoint (`:1261-1282`) issues a token
  immediately after that check, with no application-status load or gate.
  The techcheck service adds no status check either (its only `status` fields
  are tech-check record statuses, `techcheck.ts:79-121`).
- A holder of a Rejected/Hired application's email+ref pair can therefore
  still mint tokens exactly as in Cycle1. Impact remains low (the assessment
  gate still requires Shortlisted), but the acceptance criterion is unmet.

## FIXABLE_NOW (remaining, code-only)

1. C-V3-02 race mirror: make `assessments.save` conditional
   (`ON CONFLICT ... DO UPDATE ... WHERE assessments.status <> 'completed'`,
   `assessments.ts:234-249`) or re-check inside the upsert, closing the
   concurrent double-submit window the handler guard cannot.
2. C-V3-03 incremental: drop the `reference` property from the `apply_submit`
   analytics event (`ApplicationSuccess.tsx:69`). One line; acceptance: no
   analytics payload contains an assessment/tech-check credential.
3. C-V3-04 residual portal edge: add `&& !workflow.assessmentCompleted` to the
   locked-panel condition (`CandidateApplications.tsx:570`) so a completed
   assessment never renders as locked on status regression.
4. C-V3-05 completion: reseed when a profile exists but `resumePath` is null
   and applications exist (`index.ts:3056` condition), and duplicate the object
   at seed time via the existing `storageService.duplicate` (`storage.ts:87`)
   instead of copying the path by reference (`index.ts:3069`).
5. C-V3-07 remainders: prefill email on the AssessmentPage error/locked login
   paths (`AssessmentPage.tsx:395`, `:438`) and the JobPage duplicate link
   (`JobPage.tsx:1381`); redirect already-signed-in users away from
   `CandidateLogin`; give Back a `/careers` fallback (`CandidateLogin.tsx:116`);
   render the loading/unavailable state on `ApplicationSuccess` instead of
   silently hiding CTAs (`ApplicationSuccess.tsx:47`).
6. C-V3-08: load application status in the token endpoint (or extend
   `verifyTechCheckOwnership`) and reject issuance for terminal statuses, once
   product confirms terminal applications should not run tech checks
   (`index.ts:1246-1282`).

## Not fixable now (needs decision or larger change)

- C-V3-03 proper: replacing the email+referenceCode bearer pair with a
  dedicated short-lived assessment/tech-check token delivered via verified
  email or portal session, and removing `ref` from success/assessment URLs.
  Needs the product decision on pre-verification tech-check completion.
- C-V3-06 proper: cookie-only sessions (session probe endpoint + migration of
  every candidate page off localStorage). The server already accepts the
  cookie, so this is now purely client-side work plus a probe endpoint.
- Answer key in the client bundle (`assessmentTracks.ts:13`, correctIndex
  fields, `:301`): unchanged; server-rendering questions or accepting the
  open-book trade-off remains a product call, now partially mitigated by the
  C-V3-02 resubmit guard.
