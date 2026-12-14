# C8.07 — Role assessment (`AssessmentPage.tsx`, assessments service/API)

**Verdict: PASS_WITH_ISSUES** — the load-bearing integrity gates are correct by code: shortlist +
completed-tech-check is enforced server-side on every read/write (not just UI hiding), the score is
graded server-side from a client-ignored answer key, and completed rows win races via conditional
upserts in both `save` and `saveDraft`. Two headline promises fail in realistic flows, however:
(1) **typing inclusion is effectively decorative** — for a role whose text triggers `typingRequired`,
the typing result is collected in the browser but is rejected by the draft gate in the normal
pre-shortlist flow, is permanently skipped if the tab refreshes during the 60s test, is not
validated at all by submit, and is never rendered in the admin UI even when stored; (2) **draft
resume can silently revert the candidate's latest answers** — once any server draft exists, the
synchronous `sessionStorage` backup is ignored on resume, so anything typed/clicked inside the
450 ms debounce window (or an in-flight save) at refresh/abandon is lost to the older server draft.
No production DB was contacted and no build was run; the existing `assessmentAccess.test.ts` was
executed read-only and passes (1/1).

Scope inspected: `artifacts/swiftjob-systems/src/pages/AssessmentPage.tsx` (838 lines),
`workers-api/src/services/assessments.ts`, `assessmentAccess.ts`, `assessmentAnswerKey.ts`,
the three assessment routes + candidate-workflow/admin views in `workers-api/src/index.ts`,
`artifacts/swiftjob-systems/src/lib/assessmentTracks.ts`, `components/PreChecks.tsx` (typing stage),
`workers-api/migrations/009_assessments.sql`, and the candidate/admin consumers.

## 1. Shortlisted-only access — PASS (server-enforced on all three routes)

| Route | Gate | Evidence |
|---|---|---|
| `GET /api/assessments/:id` | Ownership (email+ref) → `canAccessRoleAssessment(status, techCheck.status)` = `Shortlisted && completed` (`assessmentAccess.ts:2-7`). Draft detail only when `available && in_progress` (`index.ts:1123-1125`); `result` only when `available \|\| completed` (`:1179-1187`); status collapses to `locked` when unavailable (completed preserved, `:1157-1164`). | `index.ts:1117-1120` |
| `POST /api/assessments/:id` (submit) | Ownership → `status !== "Shortlisted"` → 403 `assessment_locked` (`:1218-1227`) → job-slug match (`:1229-1232`) → tech `completed` + usable report (`:1241-1250`) → track `none` → 400 (`:1268-1273`). | |
| `POST /api/assessments/:id/draft` | Ownership → Shortlisted 403 (`:1371-1380`) → tech completed+usable 403 `tech_check_required` (`:1382-1395`) → job-slug (`:1397-1400`) → track `none` 400 (`:1405-1407`). | |

- Ownership on all three is the email+referenceCode knowledge pair with a uniform 404 that does not
  oracle which factor failed (`:1098-1112`, `:1204-1216`, `:1359-1369`); buffered by the global
  `/api/*` limiter (`:428-443`) and the 64 KB `parseJson` body cap (`:252-266`). Consistent with
  prior cycles' residual note (URL-borne ref; global limiter only) — not re-litigated here.
- The submit handler does not call `canAccessRoleAssessment` directly; it re-derives the same two
  conditions inline plus `isUsableTechCheckReport`. Because `getApplicationStatus` only returns
  `completed` for a row that already passes `isUsableTechCheckReport` (`techcheck.ts:119-131`), the
  extra check is redundant-but-harmless defense in depth, not a discrepancy in practice.
- Ordering inconsistency (minor): submit checks Shortlisted → slug → tech → track-none, draft checks
  Shortlisted → tech → slug → track-none, so a no-assessment role without a tech check gets
  `tech_check_required` from draft but a tech error from submit before the `none` 400.
- UI mirrors the gate: load routing sends tech-completed + required + unavailable to `locked`
  (`AssessmentPage.tsx:131-132`), the locked screen explains the shortlist unlock (`:421-445`), and
  the candidate portal only links to `/assessment` when `available` (CandidateApplications,
  CandidateOverview). A mid-questions status change is handled: submit 403 `assessment_locked`
  routes to the locked screen (`AssessmentPage.tsx:302-308`) — though see F2 for the draft flush
  that precedes it.

## 2. Draft save / resume — FAIL (freshness), mechanism otherwise sound

Mechanism: MCQ clicks (`:755`) and scenario keystrokes (`:778-790`) write `sessionStorage`
synchronously, then `scheduleDraftSave` debounces 450 ms into a serialized per-page queue
(`:160-217`) POSTing `{mcq, scenario, systemCheck}`; submit awaits `flushPendingDraftSave()` first
(`:273`). Resume in `handleStart` prefers `payload.draft.responses`, falling back to
`sessionStorage` **only when `!payload.draft`** (`:238-256`).

- **F2a (High) — session backup is single-use.** `payload.draft` is non-null for every
  `in_progress` row (even an empty one created by the PreChecks-completion save, §6), so after the
  first successful server save the session copy is permanently ignored. A refresh/abandon inside
  the debounce window — which resets on *every* scenario keystroke (`:197-205`), so continuous
  typing keeps pushing the save out — reverts to the last flushed server draft. No
  `pagehide`/`beforeunload`/`visibilitychange` flush exists anywhere in the page (grep: no
  matches), and there is no exit/save control on the questions step (only Submit and a
  scroll-to-first-unanswered button, `:800-833`).
- **F2b (Medium) — HTTP failures are silently treated as saved.** `enqueueDraftSave` awaits the
  fetch with no `res.ok` check (`:166-182`); 403 locked / 400 slug / 409 completed all resolve as
  "saved". Combined with F2a, a candidate whose status moved off Shortlisted mid-draft believes
  progress is saved server-side while only the (soon-ignored) session copy holds it.
- **F2c (Low) — premature `in_progress` + timeline event.** PreChecks completion enqueues a draft
  with empty answers (`:510`) before any question is shown; when Shortlisted, that creates the row
  and fires `assessmentStarted` (`index.ts:1435-1450`) at tech-check completion, not first answer.
  Two concurrent first-drafts can also both pass the `!previousAssessment` guard and double-record
  `assessmentStarted` (known narrow race from prior cycles).
- Cross-tab: whole-object last-writer-wins with no version/`updatedAt` check — a stale tab's queued
  save overwrites a newer tab's answers (server `saveDraft` unconditionally sets responses,
  `assessments.ts:321-336`). `sessionStorage` is also never cleared after successful submit
  (only three occurrences in the file: two writes, one read), leaving scenario text in the tab
  session until it ends.

Positives: serialized queue prevents out-of-order same-tab saves; submit flushes before grading;
GET withholds draft detail unless available+in_progress, and the candidate portal exposes only an
answered *count*, never responses (`index.ts:2634-2641`).

## 3. Grading — PASS with validation gaps

- Server grades, client score ignored: submit sends its locally computed `score/maxScore`
  (`AssessmentPage.tsx:274,295-296`) but the handler never reads `body.score`; it calls
  `gradeAssessment(track, body.responses)` (`index.ts:1277`) using strict `===` per question id
  (`assessmentAnswerKey.ts:62-65`), so string/undefined answers score 0 for that item.
- Mirror parity verified by inspection: all 16 key entries match the frontend `correctIndex`
  values in order (office 0,2,2,1; technical 1,2,3,2; analytical 1,1,1,1; creative 2,0,3,1 —
  `assessmentTracks.ts` vs `assessmentAnswerKey.ts:8-33`). **No test pins this** — the key file's
  own comment (`:6`) relies on a human remembering to update both sides; there is no
  `gradeAssessment` unit test at all (only the access-gate test exists and passes).
- **F4 (Medium) — submit completeness/shape are UI-only.** The server accepts any
  `responses` object: POSTing `{}` (or a scripted partial set) grades 0/4 and saves a *completed*
  row that completed-wins then makes irreversible. The honest UI cannot do this (Submit disabled
  until `allAnswered`, `:803`), but the API can. Likewise draft/submit store `mcq` verbatim
  (`index.ts:1301,1417`): unknown ids, out-of-range indices and non-number values persist (grading
  ignores them, but the admin view renders a picked-but-out-of-range value as neither correct nor
  "unanswered", and the portal's answered count is raw `Object.keys(mcq).length` — inflatable to
  e.g. "100 of 4", CandidateApplications `:596`). Bounded by the 64 KB body cap; scenario is
  coerced to string only on read (`assessments.ts:145`).
- Scenario is never scored (MCQ-only, maxScore 4) and is displayed to admins for human review —
  by design. But intro copy counts it as a question (`${questions.length + 1} questions`, `:645`)
  while progress/submit exclude it (`:707-709`), an inconsistency candidates can feel as
  "5 questions, submit unlocked at 4/4 with a blank scenario".
- **F3 (Medium) — track is recomputed live, never snapshotted.** GET, submit, draft and the portal
  all derive track from the *current* job department (`index.ts:1131,1238-1240,1404,2619`), and GET
  ignores the stored row's `track`. If an admin edits a job's department between load and submit,
  the candidate's answers (old-track ids) grade 0/4 against the new key and are stored under the
  new track (admin then shows them as unanswered); if edited mid-draft, reload renders the new
  track's questions with the old draft's foreign ids silently loaded as "answers". The same live
  recomputation applies to `typingRequired` (job text edit flips the requirement mid-flow). There
  is no admin override field for either in the schema — both are derived from free text/department
  strings (`assessments.ts:34-52,58-87`; the duplicated frontend `trackForDepartment` is dead code).

## 4. Completed-wins — PASS

- Both writes are single conditional upserts: `INSERT … ON CONFLICT (application_id) DO UPDATE …
  WHERE assessments.status <> 'completed'` (`assessments.ts:252-268`, `:317-329`), backed by the
  unique index (`migrations/009_assessments.sql:23-24`). A blocked write returns no row; the
  repository re-selects the stored winner and flags `saved:false, alreadyCompleted:true`
  (`:279-305`, `:338-359`).
- Handlers translate that faithfully: pre-check 409 (`index.ts:1282-1295`), post-save `!saved` 409
  with the stored score (`:1305-1318`), draft `!saved` 409 mirroring submit (`:1419-1434`). The
  `assessmentCompleted` timeline event fires only on the winner path (`:1320-1335`); losers write
  nothing (the conditional update churns no `job_slug`/`track`/`updated_at` on a completed row).
- **F5 (Medium-Low) — the race loser is stranded in the UI.** `handleSubmit` special-cases only
  `assessment_locked` (`AssessmentPage.tsx:302-308`); a 409 `assessment_completed` falls through to
  the generic error + back to `questions` (`:309-313`). In a double-tab/double-submit race the loser
  stays on an editable quiz whose draft saves 409 into the void (F2b), with no done screen or score
  until a manual refresh (which then loads completed→done correctly, `:126-130`).

## 5. Score visibility — PASS (by-design completion disclosure), one conflation

- Pre-completion there is no leak: in-progress rows carry `score/max_score = NULL`
  (`assessments.ts:320`), GET returns a nulls-result only when available, and the portal workflow
  returns `score: existing?.score ?? null` which is null until completion (`index.ts:2681-2683`).
- Post-completion the candidate sees their numeric result on the done screen ("You answered X of Y
  correctly", `AssessmentPage.tsx:468`) and via GET even after the application later leaves
  Shortlisted — the explicit `available || status === "completed"` exception (`index.ts:1155-1156,
  1180-1181`, mirrored in the portal at `:2630-2638`). This appears intentional and consistent;
  whether candidates *should* see a numeric score (vs "submitted — awaiting review", the portal's
  own phrasing) is a product decision, listed in §10. The 409 bodies also return the stored score,
  but only after the Shortlisted gate (`:1218` precedes `:1283`), so no off-shortlist extraction.
- **F6 (Low) — admin conflation.** `GET /api/admin/applications/:id/assessment` synthesizes a fake
  completed row (`track:"none", status:"completed", completedAt: techCheckedAt`) when only the tech
  check exists (`index.ts:2865-2882`). The admin assessment tab then presents a tech-check-only
  application as a completed "Role Assessment" with `–/–` score — muddying the status distinction
  AGENTS.md requires keeping separate. (The scores/answers the admin view does show —
  `Applications.tsx:1230-1355` — come from the real stored row and are adminAuth-gated: fine.)

## 6. Typing inclusion — FAIL (collected, then lost / bypassable / invisible)

Typing is part of the *technical check*, not the role assessment questions: `typingRequired` is
derived server-side by regex over job title/responsibilities/qualifications/skills
(`assessments.ts:49`: typing|wpm|transcrib|caption|subtit|data entry|keyboard|chat support|email
support|call center|telemark|reception|proofread), returned by GET (`index.ts:1133-1142,1170`) and
the portal workflow (`:2643-2652`), and consumed only by `PreChecks` (stage list `:469-471`,
auto-advance after the native checker `:422-423`). Four independent breaks:

- **F1a (High) — normal flow discards the result.** The typing stats exist only in the browser
  `PreCheckResult` (`PreChecks.tsx:30,389-390`). Persistence is attempted via the assessment
  *draft* save on completion (`AssessmentPage.tsx:508-510`), which the server rejects 403
  `assessment_locked` whenever the candidate is not yet Shortlisted (`index.ts:1371-1380`) — exactly
  the normal order (tech check at application stage, shortlist later; see ApplicationSuccess CTA).
  The rejection is swallowed (F2b), the in-memory `precheckRef` dies with the tab, and on a later
  post-shortlist return `precheckRef` is restored only from a draft that was never saved
  (`:121-123`). Submit then stores `systemCheck` without `typing` (`:289-293`).
- **F1b (High) — refresh during typing permanently skips it.** Once the native checker report lands,
  server tech status is `completed` (`techcheck.ts:119-131`); a reload routes straight to
  intro→questions (`AssessmentPage.tsx:262-266`) and `PreChecks` (the only typing UI) is never shown
  again. Abandoning the tab at any point in the 60 s test produces the same silent skip.
- **F1c (Medium) — no server enforcement or validation.** Submit/draft gates check only tech
  `completed` + usable native report; `systemCheck` is spread from the client with only `tool`
  overwritten by verified specs (`index.ts:1252-1267`), so a direct API submit stores
  `typing: null`/absent/garbage accepted. Even in the honest UI there is no pass threshold —
  `finishTyping` completes the stage at any WPM/accuracy including ~0 (`PreChecks.tsx:375-440`),
  with paste permitted and a purely client-side clock. As evidence it is advisory at best.
- **F1d (High) — even when stored, nobody can see it.** If a Shortlisted candidate's draft/submit
  does carry `systemCheck.typing`, the admin endpoint returns it, but `AssessmentDetailView` renders
  only tool specs + MCQ + scenario — no `typing`/`wpm` reference exists in the admin UI (grep: no
  matches). The feature's output is collected from the candidate and then thrown away.
- Related contract bug (Low): `ApplicationSuccess` expects `techCheck.required` in the GET payload
  (`ApplicationSuccess.tsx:32,105`) but the assessments GET omits `required` (`index.ts:1167-1171`),
  so its "Complete your technical check" CTA can never render. The portal CTA masks this.

## 7. Refresh / abandon matrix (by code inspection)

| Moment | Behaviour | Verdict |
|---|---|---|
| Refresh on intro / during speed+system stages | Reloads payload; `PreChecks` restarts at speed, resumes polling via application-status when a token is live (`PreChecks.tsx:246-322`); expired token → `not_started` → fresh download. Speed re-measure + extra click required. | Acceptable |
| Refresh during typing (native report already in) | Tech `completed` → checks skipped entirely; typing result lost, never re-offered (F1b). | **Fail** |
| Refresh during questions, no server draft yet | Session rescue applies (`!payload.draft`) → answers restored after intro→Continue. | Pass |
| Refresh during questions, server draft exists | Server draft wins wholesale; sub-450 ms / in-flight edits lost (F2a); routes via intro, not straight back to questions. | **Fail (partial loss)** |
| Abandon (close/back) mid-questions | No flush, no save-and-exit control; debounce may still fire on SPA unmount, but tab close loses the pending window (F2a). | **Fail (partial loss)** |
| Refresh during submitting | Pending draft was flushed before POST (`:273`); landed POST → done screen; unlanded → draft resume + resubmit. | Pass |
| Status moved off Shortlisted mid-draft | Drafts withheld on GET (`locked`), writes 403-swallowed client-side; row survives in DB and resumes if re-shortlisted, but session-only edits strand (F2b). | Partial |
| Double-tab submit race | Loser gets 409 → generic error, stays editable, no done/score until refresh (F5). | Partial |

## 8. FIXABLE_NOW

1. **Typing persistence (F1a/F1d) — code-only:** persist the `PreChecks` result client-side on
   completion (`sessionStorage` key `swiftjob_precheck_<applicationId>`, mirroring the existing
   draft key at `AssessmentPage.tsx:222-225`), restore it into `precheckRef` on load when
   `draft.systemCheck.typing` is absent, include it in the submit `systemCheck` as today, and render
   it in `AssessmentDetailView` (`Applications.tsx:1239-1291` area) when `detail.systemCheck.typing`
   is a valid `{wpm, accuracyPct, seconds}` object. Server side, normalize-or-drop `typing` in
   submit/draft (numeric, bounded) instead of storing verbatim. (A durable server-side typing record
   independent of the Shortlisted draft gate is the robust version — see §10.)
2. **Typing re-offer (F1b):** expose `techCheck.typingRecorded` (and keep `typingRequired`) in the
   assessments GET + portal workflow — true iff a stored `systemCheck.typing` validates — and when
   `typingRequired && tech completed && !typingRecorded`, route AssessmentPage to a typing-only
   pass through `PreChecks` before questions/done. Without a server record this needs the §10 design;
   the client-side half (sessionStorage restore, item 1) covers same-browser returns meanwhile.
3. **Draft freshness (F2a/F2b):** (a) flush on `pagehide` + `visibilitychange→hidden` using
   `fetch(..., {keepalive:true})` to the existing draft endpoint; (b) check `res.ok` in
   `enqueueDraftSave` and surface a "progress could not be saved — retrying" state / keep the pending
   item queued instead of dropping it; (c) timestamp the session draft and merge on resume — use the
   session copy when it is newer than `payload.draft.updatedAt`, else the server copy (both are
   whole-object, so pick-newer per application, not per-field); (d) clear the session key on submit
   success and when load lands on `done`.
4. **Race-loser UX (F5):** in `handleSubmit`, treat `code === "assessment_completed"` like the
   locked branch: `setResult({score, maxScore, completedAt} from the 409 body)`, `setStep("done")`.
5. **Submit validation (F4):** in `POST /api/assessments/:id`, normalize before grading — require
   `responses.mcq` to contain exactly the track's question ids with integer values in range, and a
   string `scenario` within a bound (e.g. ≤4000 chars) — else 400. Apply the same shape
   normalization (without the completeness requirement) in the draft route so stored drafts and the
   portal answered-count cannot carry foreign keys.
6. **Track snapshot (F3):** make GET/submit/draft prefer the stored row's `track` once a draft row
   exists (GET: `track = existing?.track ?? liveTrack`; submit/draft: if an in_progress row exists
   with a different computed track, grade/save against the stored track). This keeps a mid-flight job
   edit from silently re-keying grading; the job-edit-mid-draft case then needs a reload prompt,
   which the existing payload already supports.
7. **Copy/contract one-liners:** intro question count to `${config.questions.length} multiple-choice
   questions` (scenario described as optional written answer, `AssessmentPage.tsx:645`); add
   `required: true` to the GET `techCheck` object (`index.ts:1167-1171`) to match
   `ApplicationSuccess.tsx:32`; label the admin synthetic row distinctly (special-case the
   `tech-check-` id in `AssessmentDetailView`, or return `status:"tech_check_completed"` from
   `index.ts:2867-2882` and render "Technical check completed — no role assessment").
8. **Tests:** add `gradeAssessment` unit tests (exact-match count, wrong/string/missing answers,
   unknown track) and a frontend↔server answer-key parity test (import both modules — the frontend
   file is dependency-light — and assert identical id→correctIndex maps), registered alongside
   `assessmentAccess.test.ts` in CI (`.github/workflows/ci-cd.yml:57`). Endpoint gate tests
   (403 pre-shortlist on draft/submit, 409 completed-wins) need a repo-mock harness — larger, but
   the pure-function tests above are now-sized.

## 9. Positives worth keeping

Server-side grading with strict equality and an exactly-mirrored key; conditional-upsert
completed-wins in both write paths with winner-only timeline events; ownership-uniform 404s;
draft detail and scores withheld pre-shortlist (completed-score retention is explicit and
consistent across GET and portal); serialized debounced draft queue with pre-submit flush; global
rate limiter + 64 KB body cap bounding the unvalidated payloads noted above.

## 10. Not fixable now / product or schema decisions / unverified

- **Durable typing record (F1a/F1b robust fix):** typing needs a server-side home that is not gated
  on Shortlisted (e.g. on the tech-check token/report record or a new endpoint writable with the
  email+ref pair once the native report is recorded), plus decisions on pass thresholds and
  paste/keystroke integrity. Client-side persistence (FIXABLE_NOW 1–2) is a bridge, not evidence.
- **Track/typing derivation policy:** both are inferred from job free-text/department with no admin
  override column; snapshot behaviour (FIXABLE_NOW 6) mitigates mid-flight edits but the
  false-positive/negative surface of the regex/department mapping is an editorial/product choice.
- **Cross-tab draft concurrency:** whole-object last-writer-wins needs a version/ETag design if
  multi-tab editing must be supported; single-tab freshness is FIXABLE_NOW 3.
- **Candidate numeric-score visibility** after completion and after leaving Shortlisted (§5) is
  currently deliberate in code comments; changing it is a product decision, not a defect fix.
- **Unverified from code:** whether the production `assessments` table/indexes match migration 009,
  and live behaviour of the gates against the deployed Worker — no DB or live API was contacted for
  this audit.
