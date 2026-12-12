# Candidate journey audit (Cycle1-V3, read-only) - 2026-12-12

## Verdict

**FAIL - do not ship the candidate journey as-is.** The verified-session portal paths mostly
enforce the AGENTS.md invariants correctly, but one unauthenticated response leaks an existing
application's ID and reference code to anyone who knows (or guesses) the applicant's email and
the role slug. That reference code is accepted as a bearer credential by the public
assessment and technical-check endpoints, so the leak defeats the "portal access only after
email verification" binding for those actions. Everything else below is secondary to fixing
that first.

Blunt summary:

- P0: duplicate-application 409 response returns another application's `applicationId` +
  `referenceCode` to an unverified caller (C-V3-01). This is a live credential leak, not a
  theoretical IDOR.
- P1: a completed role assessment can be overwritten by re-POSTing, because the submit handler
  has no "already completed" guard even though draft-saving does protect completed rows
  (C-V3-02).
- P1: the reference code doubles as (a) a public submission receipt printed in URLs/analytics
  and (b) the credential for assessment + technical-check issuance. Those two roles conflict
  (C-V3-03).
- The session-bound portal itself is sound: list/detail/resume/footprint/profile are all
  scoped to the verified session email, and saved-CV reuse copies only the owner's own
  application resume after a session check.
- Assessment gating is genuinely server-enforced (Shortlisted + completed tech check) on
  read, draft, and submit - hiding a button is not the only defence. Verified below.
- Smaller state/link defects remain: completed assessments are masked after the status moves
  off Shortlisted, the profile "saved CV" can point at a deleted/shared object or go stale,
  session tokens live in localStorage while the HttpOnly cookie is ignored by the UI, and two
  links are mislabelled or bounce through /login without context.

## Scope and method

Read-only code inspection only. No edits, deploys, installs, email sends, or checker runs.

Files inspected in full or in relevant slices:

- `AGENTS.md` (invariants, lines 5-9 especially)
- `artifacts/swiftjob-systems/src/pages/JobPage.tsx` (apply submit, saved-CV and prefill flow)
- `artifacts/swiftjob-systems/src/pages/CandidateApplications.tsx`
- `artifacts/swiftjob-systems/src/pages/CandidateProfile.tsx`
- `artifacts/swiftjob-systems/src/pages/CandidateLogin.tsx`
- `artifacts/swiftjob-systems/src/pages/CandidateVerify.tsx`
- `artifacts/swiftjob-systems/src/pages/ApplicationSuccess.tsx`
- `artifacts/swiftjob-systems/src/pages/AssessmentPage.tsx`
- `artifacts/swiftjob-systems/src/components/PreChecks.tsx` (tech-check token/poll flow)
- `artifacts/swiftjob-systems/src/components/CandidatePasswordForm.tsx`
- `artifacts/swiftjob-systems/src/App.tsx` (route table, lines 183-196)
- `workers-api/src/index.ts` (applications POST 541-782, assessments GET/POST/draft
  858-1171, tech-check token/report 1174-1565, candidate auth 1617-1960, candidate routes
  2181-2329 and 2881-3196)
- `workers-api/src/services/applications.ts`, `auth.ts`, `assessmentAccess.ts`,
  `assessmentAccess.test.ts`, `assessments.ts`, `assessmentAnswerKey.ts`, `storage.ts`,
  `techcheck.ts`, `jobs.ts`, `email.ts` (relevant templates)
- `workers-api/src/repositories.ts` (application lookup/ordering, reference-code generation,
  profile upsert)
- `shared/application-questions.ts` (server-side answer validation and prompt persistence)

## Invariant checks that PASS (verified in code)

### Apply before account; no profile from unverified email

- The public apply form submits without any token unless the saved-CV path is used:
  `JobPage.tsx:488-502` only adds `Authorization` when `useSavedResume` is true.
- The server handler creates the application and explicitly does not create/overwrite a
  candidate profile: `workers-api/src/index.ts:721-732`.
- Profile seeding happens only inside the authenticated profile endpoint, from the
  session-verified email's own latest application: `workers-api/src/index.ts:2935-2955`.
- Password registration requires a valid candidate session; the code comment states
  application references are not proof of email ownership:
  `workers-api/src/index.ts:1731-1757` (email-mismatch rejected at 1750-1752).

### Verification binding for the portal (session paths)

- Magic tokens are hashed at rest, expire in 15 minutes, and are consumed by a single atomic
  claim so replays cannot mint two sessions: `workers-api/src/services/auth.ts:47-75`.
- Sessions are random tokens hashed in the DB plus an HS256 JWT; validation re-checks the DB
  row and revocation state: `workers-api/src/services/auth.ts:77-144`.
- `candidateAuth` rejects missing/invalid/revoked tokens and derives identity server-side:
  `workers-api/src/index.ts:1939-1960`.
- Application list is fetched by session email only: `workers-api/src/index.ts:2913-2916`.
- Application detail, resume download, and footprint creation each compare the stored
  application email to the session email and return 403 on mismatch:
  `workers-api/src/index.ts:3083-3095`, `:3115-3127`, `:3169-3178`.
- Profile GET/PATCH use only `c.get("user").email`; the PATCH schema has no `email` or
  `resumePath` field, so neither can be set from the client:
  `workers-api/src/index.ts:2181-2194`, `:3009-3014`.
- Application lookup by email is case-insensitive and newest-first, so `applications[0]` is
  the latest application as the seeding code assumes:
  `workers-api/src/repositories.ts:111-120`.

### Applications are self-contained; saved CV copies the owner's own application only

- Saved-CV reuse requires a valid session, session email equal to the submitted email, and a
  source application whose email equals the session email:
  `workers-api/src/index.ts:673-692`.
- Reuse duplicates the object under a new key rather than sharing the source path:
  `workers-api/src/services/applications.ts:24-31` calling
  `workers-api/src/services/storage.ts:87-117` (path allow-list, re-validation, fresh upload).
- Fresh uploads get a new key per application: `workers-api/src/services/storage.ts:59-85`;
  server validates MIME, extension, size (10 MB), and file signature:
  `workers-api/src/services/storage.ts:45-57`, enforced at `workers-api/src/index.ts:703-713`.
- Role answers are validated server-side against the job's current questions and persisted
  with the prompt text, so later job edits cannot rewrite what was submitted:
  `workers-api/src/index.ts:645-656`, `shared/application-questions.ts:249-257`.
- The candidate detail view renders those saved prompts/answers for the owner's own
  application: `CandidateApplications.tsx:1019-1029`.

### Assessment only after Shortlisted, server-enforced on every candidate surface

- Single gate function: Shortlisted AND tech-check completed:
  `workers-api/src/services/assessmentAccess.ts:1-7`, covered by
  `workers-api/src/services/assessmentAccess.test.ts:5-13`.
- Public GET returns `locked`, no draft, and no result unless the gate passes:
  `workers-api/src/index.ts:884-895`, `:925-946`.
- Submit returns 403 `assessment_locked` unless status is Shortlisted, then requires a
  completed usable tech-check report, and grades server-side (client score ignored):
  `workers-api/src/index.ts:977-1009`, `:1034-1036`.
- Draft save returns 403 unless Shortlisted, and 403 `tech_check_required` unless the tech
  check is completed with a usable report:
  `workers-api/src/index.ts:1102-1126`.
- Portal workflow view only loads the assessment row when the gate passes:
  `workers-api/src/index.ts:2241-2247`, `:2265-2299`.
- The only other assessment read is the admin endpoint behind `adminAuth`:
  `workers-api/src/index.ts:2448-2504` (authorised-admin exception, intended).

### Technical check is separate, one-use, and bound to the application

- Token issuance hashes the token, retires other live tokens for that application, and
  refuses while a check is already running: `workers-api/src/services/techcheck.ts:130-160`.
- Start is idempotent within the install window: `techcheck.ts:162-196`.
- Report consumption is single-use and derives the application ID from the token row, never
  from the payload; the handler comment and code confirm no client application ID is trusted:
  `techcheck.ts:226-253`, `workers-api/src/index.ts:1390-1465`.
- The HR completion email carries only ID/reference/name/position - no hardware details:
  `workers-api/src/index.ts:1491-1498`, `workers-api/src/services/email.ts:963-976`.
- UI keeps the steps distinct: tech-check panel, locked-assessment panel, and assessment
  panel are separate branches with separate copy:
  `CandidateApplications.tsx:491-494`, `:536-635`; `AssessmentPage.tsx:534-541`,
  `:598-600`.
- Status-change email is sent only on a real change and never for "New":
  `workers-api/src/services/applications.ts:147-178`.

## Findings

### P0

#### C-V3-01 - Duplicate-application response leaks another application's ID and reference code to an unverified caller

- Evidence: `workers-api/src/index.ts:628-643`. When any submission (no auth required)
  arrives with an email + jobSlug that already has an application, the handler returns 409
  with `applicationId: existingForRole.id` and `referenceCode: existingForRole.referenceCode`.
  The check runs before resume validation (`:658-669`) and before saved-CV auth, so a caller
  needs only a schema-valid form body naming the victim's email and a public role slug - no
  file, no inbox access, no session.
- Why it violates invariants: AGENTS.md requires portal access to be bound only after the
  candidate verifies the address, and forbids exposing another candidate's data. The
  reference code is not a harmless receipt: `verifyTechCheckOwnership`
  (`workers-api/src/index.ts:1180-1193`) plus the token endpoint (`:1195-1212`) accept
  email + reference code to issue a tech-check token for that application, and the assessment
  GET/POST/draft surfaces accept the same pair (`:860-882`, `:954-975`, `:1081-1100`). The
  assessment GET also returns the tech-check record including `specs` (`:932`). So one
  unauthenticated probe discloses the victim application's credentials, its hardware report
  (once completed), and the ability to mint tech-check tokens / submit a fabricated report
  (report needs only `os` plus `cpu` or `ramGB` to count as usable:
  `workers-api/src/services/techcheck.ts:60-75`) against the victim's real application.
- Rate limits bound bulk probing (apply limiter 10/hour at
  `workers-api/src/index.ts:278-283`, `:339`) but a targeted single probe is enough; the
  email + role combination is plausibly known.
- Related smaller leak of the same pattern: the unique-violation catch in the same handler
  returns `applicationId` + `referenceCode` on a submission-key match without re-checking
  email/position, unlike the pre-check at `:609-625`: `workers-api/src/index.ts:767-773`.
  Exploiting that path additionally requires the victim's idempotency key, so it is secondary
  to the duplicate path above.
- Recommended fix: remove `applicationId` and `referenceCode` from the 409 duplicate body;
  keep `duplicate: true` and the generic "sign in to your portal" message. Add the
  email/position match guard to the 23505 catch path before returning identifiers.
- Acceptance criterion: an unauthenticated POST repeating an existing email+role returns no
  application ID and no reference code; the signed-in owner can still find the application in
  the portal after magic-link verification.
- Effort: S. Dependencies: none. This is the first fix to ship.

### P1

#### C-V3-02 - Completed assessment can be overwritten by repeated submit POSTs

- Evidence: the submit handler checks status and tech-check gates but never checks whether
  an assessment is already completed before saving:
  `workers-api/src/index.ts:954-1049` (previous assessment is read at `:1038-1040` only to
  decide whether to record the timeline event at `:1051`).
- The repository `save` is an upsert that overwrites track, responses, score, and
  `completed_at` on conflict: `workers-api/src/services/assessments.ts:234-249`. Contrast
  draft-saving, which explicitly preserves completed responses:
  `assessments.ts:271-277`.
- The UI hides questions after completion (`AssessmentPage.tsx:128-130`), but that is not
  enforcement. The legitimate link holder (or anyone holding the leaked pair from C-V3-01)
  can re-POST changed answers while the application stays Shortlisted; the timeline records
  completion only once, so the overwrite is not obvious to reviewers. The answer key is also
  present in the client bundle (`artifacts/swiftjob-systems/src/lib/assessmentTracks.ts:13`,
  `:294-301`), so retakes can converge on a perfect score. Server-side grading itself is
  correct (`workers-api/src/services/assessmentAnswerKey.ts:36-67`); the defect is
  repeatability.
- Recommended fix: in the submit handler, return 409 (already completed) when the previous
  assessment status is `completed`, unless an explicit admin-approved retake flag exists.
  Optionally mirror the guard in `save` with a `WHERE status != 'completed'` upsert clause.
- Acceptance criterion: a second submit POST for a completed application leaves score,
  responses, and `completed_at` unchanged and returns an already-completed response.
- Effort: S. Dependencies: product decision only if retakes are ever intended (not stated in
  AGENTS.md).

#### C-V3-03 - Reference code is both a public receipt and a bearer credential (URLs, analytics, public endpoints)

- Evidence: on success the browser is sent to a URL containing the application ID, email,
  and reference code: `JobPage.tsx:512-522`. The portal builds assessment links the same way:
  `CandidateApplications.tsx:438`. The assessment page sends email + ref as GET query
  parameters: `AssessmentPage.tsx:106-110`. The success page also reports the reference code
  as an analytics property: `ApplicationSuccess.tsx:54-62`.
- The public assessment/tech-check surfaces authenticate with email + reference code alone
  and ignore the verified session entirely: `workers-api/src/index.ts:860-882`,
  `:954-975`, `:1081-1100`, `:1180-1212`, `:1253-1268`.
- Reference codes are 12 characters from a 32-character alphabet
  (`workers-api/src/repositories.ts:65`, `:76-86`, roughly 60 bits) and the global API
  limiter is 100 requests / 15 minutes per IP (`workers-api/src/index.ts:247-252`), so blind
  guessing is impractical. The risk is disclosure channels, not entropy: browser history,
  copied/shared success URLs, analytics storage of the `reference` property above, and
  query-string logging all carry a working credential. Combined with C-V3-01, an attacker
  does not need the victim's inbox or session to act on the victim's application.
- This is also the reason "apply before account" works at all today: the submitter receives
  the credential pair in the 201 response (`workers-api/src/index.ts:756-765`) before proving
  email ownership. That is acceptable for a deliberately pre-account tech check only if the
  pair is treated as a secret and never issued to unverified third parties - which C-V3-01
  breaks.
- Recommended fix (incremental, see FIXABLE_NOW): stop sending the reference code to
  analytics; keep it out of any non-essential URL parameter once the portal-link flow is the
  primary path. Longer term, issue a separate short-lived assessment/tech-check token bound
  to the application (delivered by email or after portal verification) and demote the
  reference code to a display-only receipt.
- Acceptance criterion: no analytics event, log line, or shareable success URL contains a
  value that the assessment/tech-check endpoints accept as authentication.
- Effort: M (incremental items S; token redesign L). Dependencies: product decision on whether
  pre-verification tech-check completion must remain possible from the success page.

#### C-V3-04 - A completed assessment disappears from candidate views once status leaves Shortlisted

- Evidence: availability is recomputed from the *current* status everywhere:
  `workers-api/src/index.ts:887-895` and `:925-946` (GET returns `locked` and `result: null`
  when unavailable), and `workers-api/src/index.ts:2241-2247`, `:2265`, `:2283-2289`
  (workflow view does not even load the row unless available). On the client, the locked
  branch is evaluated before the completed branch:
  `AssessmentPage.tsx:124-135`.
- Effect: a candidate who completes the assessment and is then moved to Hired or Rejected
  sees "locked / under review" instead of their completed result via the public link, and the
  portal workflow reports the assessment as locked with no score. The portal decision panels
  still render correctly for Hired/Rejected (`CandidateApplications.tsx:495-534`), so this is
  a correctness/consistency defect in the assessment surfaces rather than a hard dead end -
  but it contradicts the page copy that promises saved progress and attached results
  (`CandidateApplications.tsx:727-746`).
- Recommended fix: load the existing assessment independently of availability; let a stored
  `completed` status win over `locked` in both API views and in the client's branch order.
- Acceptance criterion: after completion, moving the application to Hired/Rejected still
  returns status `completed` with the stored result from the candidate GET and workflow view;
  an unstarted assessment remains `locked`.
- Effort: S. Dependencies: none.

### P2

#### C-V3-05 - Profile "saved CV" shares the source application's storage object and is seeded only once

- Evidence: first profile seeding copies the latest application's `resumePath` by reference
  (same storage key), not by duplication: `workers-api/src/index.ts:2940-2955`. The saved-CV
  offer is derived by matching that path back to an application:
  `workers-api/src/index.ts:2957-3001`. Seeding runs only when no profile row exists
  (`if (!profile)`), so later uploads never refresh the saved CV, and a profile created
  first via PATCH (resume path null, `workers-api/src/repositories.ts:420-460`) blocks
  seeding forever.
- Deleting the source application deletes the shared object:
  `workers-api/src/services/applications.ts:217-231`. The profile then still displays a
  saved-CV filename (`CandidateProfile.tsx:34`) while the API correctly returns
  `savedResume: null` and the apply form offers no saved CV - an inconsistent claim that a
  CV is saved when the object is gone.
- Note the normal reuse path does not have this problem: it duplicates to a fresh key
  (see PASS section). Only the profile seed shares.
- Recommended fix: on seed, store a duplicated copy (reuse the storage duplicate used by the
  apply path); reseed when `resumePath` is null but applications exist; suppress the
  profile's `resumeFilename` claim when no matching application/object exists.
- Acceptance criterion: deleting the source application does not break a profile saved CV;
  a candidate whose latest application uploaded a CV is offered that CV on the next apply.
- Effort: S-M. Dependencies: none for the suppress/reseed parts.

#### C-V3-06 - Session token lives in localStorage; the HttpOnly cookie is issued but ignored by the UI

- Evidence: verify/login store the JWT in localStorage:
  `CandidateVerify.tsx:43-44`, `CandidateLogin.tsx:95`. Portal pages read only localStorage
  and redirect to /login when absent, even though the server also sets an HttpOnly cookie:
  `CandidateApplications.tsx:207-219`, `CandidateProfile.tsx:24-26`,
  `workers-api/src/index.ts:1926-1937`. There is no `/api/auth/me`-style endpoint for a
  cookie-only session check, so the cookie cannot actually authenticate the UI by itself.
- Effect: any XSS-adjacent script access can read the bearer token; clearing localStorage
  also forces re-verification despite a valid cookie. This matches the current design's
  trade-offs but should be a conscious decision.
- Recommended fix (larger): add a session probe endpoint and migrate portal pages to
  cookie-based auth, then stop persisting the JWT in localStorage.
- Acceptance criterion: reloading a portal page with localStorage cleared still loads the
  owner's applications via the HttpOnly cookie, and no bearer token is readable from JS
  storage.
- Effort: M. Dependencies: touch every candidate page's token handling; not a quick patch.

#### C-V3-07 - Broken, mislabelled, or context-losing links

- `AssessmentPage.tsx:673-683`: the intro's secondary button is labelled "Return to
  candidate portal" but links to `/careers`.
- `AssessmentPage.tsx:482-484` (done step) and `:393-395` (error step) link to `/login`
  labelled as the candidate portal; signed-in users land on a fresh sign-in form because
  `CandidateLogin.tsx` never checks for an existing session (no redirect logic at
  `CandidateLogin.tsx:18-31`).
- `AssessmentPage.tsx:436` (locked step) links to `/candidate/applications`, which bounces
  unauthenticated visitors to `/login` with no email prefill and no return-to context:
  `CandidateApplications.tsx:217-219`. The same no-return-URL pattern applies after login:
  password login always goes to `/candidate/applications` (`CandidateLogin.tsx:99`) and magic
  verify always redirects there (`CandidateVerify.tsx:53-55`). Recovery is possible via the
  portal's next-step panel (`CandidateApplications.tsx:536-556`), so this is friction, not a
  terminal dead end.
- `CandidateLogin.tsx:111-120`: the header Back link calls `history.back()`; arriving
  directly from the confirmation email (`workers-api/src/services/email.ts:668` links to
  `/login`) can navigate away from the site entirely. The footer careers link
  (`CandidateLogin.tsx:355-359`) mitigates.
- `ApplicationSuccess.tsx:47`, `:65-92`: `assessmentLoading` is set but never rendered; if
  the assessment fetch fails, the tech-check/assessment CTAs simply vanish with no
  explanation. The portal card above them (`:143-162`) remains, so the journey survives.
- `JobPage.tsx:1295-1299`: the duplicate-error portal link goes to bare `/login` without the
  applicant's email, unlike the success page's prefilled link
  (`ApplicationSuccess.tsx:155-160`).
- Recommended fix: correct the mislabelled href/label pairs; link the apply-error and
  locked states to `/login?email=...&from=application` (or the portal when a token exists);
  render an explicit unavailable message on the success page when the assessment fetch
  fails; make Back fall back to `/careers` when there is no in-app history.
- Acceptance criterion: every labelled link lands where its label promises, signed-in users
  are not bounced through a redundant login form, and a failed success-page fetch shows a
  visible fallback.
- Effort: S. Dependencies: none.

#### C-V3-08 - Tech-check token issuance has no application-status gate

- Evidence: token issuance checks only email + reference ownership, never application
  status: `workers-api/src/index.ts:1180-1212`. A Rejected (or Hired) application's holder
  can still mint tokens and complete reports via the API even though the portal hides the
  CTA (`CandidateApplications.tsx:495-534`).
- Impact is low: the assessment gate still requires Shortlisted, so no assessment access is
  gained. It does allow state pollution (tech-check completions recorded against closed
  applications) and inconsistent timeline entries.
- Recommended fix: confirm product intent, then reject token issuance for terminal statuses
  if tech checks are not meant to run after a decision.
- Acceptance criterion: token issuance for a Rejected application returns an explanatory
  error; New/Reviewing/Shortlisted flows are unchanged.
- Effort: S. Dependencies: product decision.

## FIXABLE_NOW

Code-only fixes, no migration, no product redesign required:

1. Remove `applicationId` and `referenceCode` from the duplicate-application 409 response
   (`workers-api/src/index.ts:632-643`); keep `duplicate: true` + generic sign-in message.
   Also add the email/position match guard to the 23505 replay path (`:767-773`).
   Acceptance: unauthenticated duplicate probe receives no identifiers.
2. Reject assessment resubmission when a completed assessment already exists
   (`workers-api/src/index.ts:1038-1049` handler guard; optionally mirror in
   `workers-api/src/services/assessments.ts:234-249` upsert).
   Acceptance: second POST cannot change score/responses/`completed_at`.
3. Stop sending the reference code as an analytics property
   (`ApplicationSuccess.tsx:54-62`: drop the `reference` property).
   Acceptance: analytics payloads contain no assessment/tech-check credential.
4. Let stored `completed` win over `locked` in the assessment GET and workflow view
   (`workers-api/src/index.ts:887-895`, `:925-946`, `:2241-2247`, `:2265-2289`) and reorder
   the client branches to match (`AssessmentPage.tsx:124-135`).
   Acceptance: completed result stays visible after Hired/Rejected moves.
5. Trim the public assessment GET tech-check payload to fields the page uses (status,
   checkedAt, typingRequired) instead of spreading the full record including `specs`
   (`workers-api/src/index.ts:932`); PreChecks already obtains specs from the dedicated
   status endpoints (`PreChecks.tsx:257-281`).
   Acceptance: assessment GET response contains no hardware specs.
6. Fix profile saved-CV claims: suppress `resumeFilename` when nothing matches
   (`workers-api/src/index.ts:2960-3001`, `CandidateProfile.tsx:34`) and reseed when
   `resumePath` is null but applications exist (`:2940-2955` condition).
   Acceptance: UI never claims a saved CV that the apply endpoint cannot offer.
7. Correct the mislabelled/bouncing links (C-V3-07): `AssessmentPage.tsx:673-683` href or
   label; portal links from locked/done states to the portal-or-prefilled-login path
   (`AssessmentPage.tsx:436`, `:482`); prefill email on the JobPage duplicate link
   (`JobPage.tsx:1296`); visible fallback when the success-page fetch fails
   (`ApplicationSuccess.tsx:47`, `:65-92`) - render the existing loading state or an
   unavailable notice instead of silently hiding CTAs.
   Acceptance: labels match destinations; failed fetch explains itself.
8. Gate tech-check token issuance by application status once product confirms terminal
   statuses should be excluded (`workers-api/src/index.ts:1195-1212`, needs the status
   loaded alongside the ownership check at `:1180-1193`).
   Acceptance: Rejected applications cannot mint new tech-check tokens (if that is the
   confirmed intent).

## Not fixable now (needs a decision or a larger change)

- Replacing the email+reference-code bearer pair with a dedicated short-lived
  assessment/tech-check token delivered via verified email or portal session (C-V3-03).
  Decision needed: must pre-verification tech-check completion from the success page remain
  a supported flow?
- Cookie-only sessions: stop storing the JWT in localStorage (C-V3-06). Needs a session
  probe endpoint plus changes on every candidate page.
- Keeping the assessment answer key out of the client bundle
  (`assessmentTracks.ts:13`, `:294-301`). Server-rendered questions (or accepting that this
  low-stakes check is effectively open-book) is a product call; at minimum it should be a
  conscious decision recorded with C-V3-02's fix.
- Duplicating the profile saved CV into its own storage object at seed time (C-V3-05 proper
  fix) rather than the interim suppress/reseed guards in FIXABLE_NOW item 6.

## Encoding check

- Ran `node scripts/check-encoding.mjs` from the repo root during this audit:
  output `Encoding check passed: no mojibake found.`
- Note the script scans `artifacts/swiftjob-systems/src`, its `index.html`,
  `workers-api/src`, and `shared` - it does not scan `AUDIT/`. This report was written in
  plain UTF-8 ASCII to avoid mojibake sequences regardless.

## Evidence log (short)

- Route table: `artifacts/swiftjob-systems/src/App.tsx:183-196` (login, login/confirm,
  candidate pages, success, assessment all routed).
- Apply submit and success redirect: `JobPage.tsx:451-529`.
- Duplicate leak ordering (before resume checks): `workers-api/src/index.ts:628-643` vs
  `:658-669`.
- Credential acceptance points: `workers-api/src/index.ts:860-882`, `:954-975`,
  `:1081-1100`, `:1180-1212`, `:1253-1268`.
- Assessment overwrite path: `workers-api/src/index.ts:1036-1049`,
  `workers-api/src/services/assessments.ts:234-249`.
- Completed-masked path: `workers-api/src/index.ts:887-895`, `:2241-2247`.
- Profile seed/sharing: `workers-api/src/index.ts:2940-3001`,
  `workers-api/src/services/applications.ts:217-231`.
- Commands run: file reads/greps listed in Scope; `node scripts/check-encoding.mjs` (passed).
  No builds, tests, deploys, or network writes were performed (read-only mandate).
