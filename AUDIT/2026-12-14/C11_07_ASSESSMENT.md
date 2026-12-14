# C11.07 — AssessmentPage fix verification (C10-07 delta)

**Verdict: PASS_WITH_ISSUES** — all eleven claimed fixes are present in code at
HEAD `edc473d` (`AssessmentPage.tsx` is byte-identical to the C10 fix commit
`6386f4a` for this file; the only later `workers-api/src/index.ts` change is the
unrelated `/api/public-activity` route at `:1114-1137`, assessment handlers
unchanged). The C10-07 regressions the fixes targeted are closed: the scroll
guard now resets everywhere except the two submitting transitions, the submit
error is scrolled to *and focused*, a real "Progress saved" state exists with
visibly mutually exclusive Saving/Saved/error surfaces, and the locked heading
no longer asserts "under review". The remaining gaps are the previously
recorded remainders that the C10 delta did not touch: the Retry-save button is
still live while submitting and still inside `role="alert"`, the draft status
is still a conditionally-mounted bottom-of-card element with a stale retry
budget after exhaustion, the `handleStart` timestamp parse is still unguarded
against `NaN`, the draft-retry timer still outlives a submit, and the dead
render-time mobile intro branch still exists behind the gate.

Scope/method: code trace of `AssessmentPage.tsx` (1075 lines) at HEAD
`edc473d`, `deviceGuard.ts`, server payload/submit/draft handlers in
`workers-api/src/index.ts:1196-1549`, and the assessment CSS rules in
`index.css`. Executed checks: frontend typecheck
(`tsc -p tsconfig.json --noEmit`, exit 0, no output) and a truth-table
simulation of the scroll guard and the draft-status render ternary (results
quoted per item). No live authenticated render was performed; the
focus/scroll interaction on submit failure is therefore code-traced, not
browser-verified. No code was edited.

## Scoreboard (eleven items in scope)

| # | Item | Verdict | Evidence |
|---|---|---|---|
| 1 | `prevStepRef` scroll (no reset on submitting / error-return, reset elsewhere) | **PASS** | `:98-105`; transition matrix simulated (below) |
| 2 | Submit-error scroll + focus + alert | **PASS** (residuals: smooth scroll ignores reduced-motion, error contrast unchanged) | effect `:107-115`; render `:990-999`; `tabIndex={-1}` `:993` |
| 3 | Disabled while submitting | **PARTIAL** — options/textarea/Submit pass; Retry-save button still live | `:945`, `:970`, `:1040` vs `:1019-1033` (no `disabled`) |
| 4 | `draftSaving`/`draftSaved` mutual exclusion + manual Retry + honest copy | **PARTIAL** — visible exclusion + Retry + copy pass; stale retry budget, stale "Saved" during debounce/queue, bottom conditionally-mounted placement unchanged | render `:1001-1035`; states `:222-223,:240-243,:259-262`; retry `:1022-1030`; schedule `:268-287` |
| 5 | `savedAt` both session writes + pick-newer merge | **PASS** for the single-tab case built for; C10 residuals carried | writes `:343`, `:978`; merge `:363-387` |
| 6 | Progressbar aria | **PASS** | `:914-926` |
| 7 | 409-completed → done state | **PASS** (submit path; draft-409 and 0-of-0 defaults are low residuals) | client `:429-447`; server `index.ts:1357-1393` |
| 8 | Session clear on done | **PASS** on the three answer-bearing done paths; two secondary done branches do not clear (low) | `:179-185` (load), `:433-439` (409), `:470-474` (submit) vs `:190-191`, `:703-705` |
| 9 | Locked heading/copy neutrality | **PASS** (tab title "Application review" is a minor wording residual) | heading `:607`, lead `:608-612`, meta `:601` |
| 10 | Device gate excludes `submitting`; Recheck in checking *and* blocked | **PASS** for the claimed items; C10 gate residuals carried | `:484-486`; checking Recheck `:516-526`; blocked Recheck `:527-540` |
| 11 | Intro Windows copy | **PASS\*** for the changed instruction strings; reachable desktop blurb still generic | gate `:492`; intro-mobile `:757`; desktop note `:843` vs blurb `:726` |

## Item detail

### 1. `prevStepRef` scroll logic — pass
The C9 allowlist / C10 over-broad guard is replaced by a prev-step check
(`:98-105`): the ref always updates, then the effect returns without scrolling
iff `step === "submitting"` or (`prev === "submitting" && step ===
"questions"`); every other transition calls `window.scrollTo(0, 0)` (the
file's only `window.scrollTo`). Simulated transition matrix (executed):

- `questions→submitting` no-scroll; `submitting→questions` (both error
  returns, `:458` and `:480`) no-scroll — the C9-07-01 jump-to-top is gone.
- `submitting→done` (`:445,:475`) and `submitting→locked` (`:452`) scroll —
  correctly treated as "elsewhere".
- `intro→checks` (`:393`), `checks→questions` (`:707`), `intro→questions`
  (`:391`), `loading→intro/done/error` all scroll — the C10-07-01 regression
  (mid-page entry from the tall intro hero) is closed. Initial mount also
  scrolls (`prev === step === "loading"`), which is the pre-existing
  reset-on-load behaviour, harmless here.

No other scroll inconsistency found: the submit-error effect (item 2) is
declared after this effect and runs after it on the error-return commit, so
the smooth scroll+focus is not fought by a top reset.

### 2. Submit-error scroll + focus + alert — pass
All three parts now land: the effect on `submitError` (`:107-115`) calls
`scrollIntoView({behavior:"smooth", block:"center"})` and then
`focus({preventScroll:true})`; the element carries `ref={submitErrorRef}`,
`tabIndex={-1}`, `role="alert"` (`:990-999`). Repeating the identical error
text still re-triggers the effect, because `handleSubmit` clears the message
at entry (`:400`, batched with `setStep("submitting")`) so the dep changes
`""→msg` on each failure. The focus call also repairs the C10-noted
focus-drop when the clicked Submit button becomes disabled (`:1040`).
Residuals, both pre-existing and unchanged by C10: the smooth scroll ignores
`prefers-reduced-motion` (`:110`, no media check), and the error text remains
`#d64545` on its tint at 13px (`index.css:3242-3250`, ≈3.9:1 computed in
C10 — fails AA for small text; queued as C9-07-14). There is no
browser-verified evidence yet that `focus({preventScroll:true})` never
cancels the smooth scroll in target browsers — worth one live check.

### 3. Disabled while submitting — partial (Retry-save live)
Named controls pass: option buttons `disabled={step === "submitting"}`
(`:945`), scenario textarea (`:970`), Submit (`:1040`, also gated on
`!allAnswered`, spinner-swap `:1043-1051`). These are the file's only three
`disabled=` attributes (grep-verified). The payload therefore cannot diverge
from the visible selection during the flush/fetch: it is captured from the
submit-click render (`:402-425`) after `flushPendingDraftSave` (`:401`), with
controls locked from the `submitting` render onward.
Residual (carried from C10 item 3, still open): the **Retry-save button is
not disabled while submitting** (`:1019-1033`, no `disabled` attr). If a draft
error was showing when Submit was clicked (`handleSubmit` clears only
`submitError`, `:400`, not `draftSaveError`), the button stays live during
the submit POST and clicking it fires a concurrent draft POST with the
pre-submit snapshot. Server-side this is data-safe (completed rows reject
draft writes, `index.ts:1508-1530`), but the screen is not uniformly locked.
(The "Answer all questions" helper at `:1053-1068` also lacks `disabled`, but
it only renders when `!allAnswered`, a state unreachable while submitting
since Submit requires `allAnswered` and locked controls cannot un-answer.)

### 4. Draft indicators — partial
What now passes, beyond C9/C10:

- **Visible mutual exclusion.** Executed truth table over the render at
  `:1001-1035` (`draftSaving ? Saving : draftSaved && !draftSaveError ?
  Saved : null`, plus error banner gated on `draftSaveError && !draftSaving`):
  no reachable combination shows two of Saving / Saved / error at once, and
  the stale-error-during-retry simultaneity flagged in C10 item 4 is now
  suppressed by the `!draftSaving` guard on the banner. State writes back
  this up: enqueue start sets `draftSaving=true, draftSaved=false`
  (`:222-223`); success clears error+saving then sets saved (`:240-243`);
  exhaustion clears saving and sets error (`:259-262`); during the 2s
  backoff `draftSaving` correctly stays true (`:247-258`).
- **Manual Retry** (`:1019-1033`): resets `draftRetryRef` to 0, clears the
  error, and enqueues the current `answers`/`scenario`/`precheckRef`
  snapshot immediately (bypassing the 450ms debounce).
- **Honest copy**: "Your progress could not be saved just now — your answers
  are kept on this device." (`:1017-1018`) — the false "will retry
  automatically" is gone, and the claim holds in the normal path because both
  edit paths write the session copy *before* scheduling the draft POST
  (`:341-348`, `:975-983`). Caveat carried from C10: if `sessionStorage`
  itself throws, the catch is silent (`:345-347`, `:980-982`) and the copy
  over-promises for that edit (in-memory state still preserves it until
  reload).

Remaining C10-07-02/03/04 gaps, unchanged by the delta:

- **Stale error + exhausted budget on the next edit.** `scheduleDraftSave`
  (`:268-287`) still clears neither `draftSaveError` nor `draftRetryRef`. The
  rendering guard hides the banner while the new save runs, but if that save
  fails, `draftRetryRef` is still 3, so the `catch` (`:247-262`) goes
  straight to exhaustion — a post-failure edit gets **one** attempt instead
  of the full retry budget. Only the manual button resets the counter.
- **Stale "Progress saved" during debounce/queue.** `draftSaved` is cleared
  only when a queued save *starts executing* (`:223`), not when an edit is
  made. Between an edit and the 450ms debounce firing (longer if the queue is
  busy behind a slow fetch), the UI still shows "Progress saved" for progress
  that is only in session storage so far.
- **Placement/persistence unchanged.** The status still renders at the bottom
  above the actions (`:1001-1013`, not beside the progress badge at
  `:910-912`), as two *different* conditionally-mounted `role="status"`
  elements that swap Running↔Saved — there is still no persistent live region
  whose text changes in place, so AT announcement on insertion is unreliable.
  The failure banner likewise still never scrolls/focuses (only the submit
  error got that treatment). Colour is fine (`#52675a` on white ≈6.09:1,
  `index.css:10514`).
- **Retry hygiene unchanged** (C10-07-04): the button sits inside the
  `role="alert"` div (`:1016-1034`), and manual retry does not clear a
  pending debounced `pendingDraftSaveRef`/timer, so a just-scheduled edit can
  still produce a duplicate identical draft POST ≤450ms later (idempotent,
  harmless).
- **F1 (carried)**: if the expedited save in `flushPendingDraftSave`
  (`:289-298`) fails, its 2s retry timer (`:253-258`) stays armed while
  `handleSubmit` proceeds to the submit POST, and can fire during/after
  submission — behind the done screen if it succeeds. Server-safe, noisy.
- **No fetch timeout** on the draft POST (`:225-238`): a hung connection pins
  "Saving…" and blocks the serialized queue indefinitely (same class as the
  load-fetch gap; global helper queued as C9-14 P7b).

### 5. `savedAt` both writes + pick-newer merge — pass, residuals carried
Both writes are the only `swiftjob_assessment_<id>` writes in the repo
(grep-verified): MCQ `saveProgress` (`:341-344`) and scenario `onChange`
(`:975-979`) each persist `{mcq, scenario, savedAt: Date.now()}`. The
scenario-revert mechanism from C9-07-02 is closed for current writes.
`handleStart` (`:351-395`) seeds from the server draft (`:357-362`), then
replaces the whole stored object iff there is no server draft or
`sessionAt > serverAt` (`:369-383`) — the C8 pick-newer design, correct for
the single-tab reload case. Carried residuals, all unchanged by C10 and
already queued (C10-07-07 / backend revision item):
`serverAt` is `new Date(payload.draft.updatedAt).getTime()` with no `NaN`
guard (`:371-373`) — an unparseable timestamp makes every comparison false
and the server copy always wins (simulation-verified: `999 > NaN === false`);
the client-vs-server clock comparison can pick the wrong copy when clocks
skew; the merge is whole-object, not per-field; session `mcq` values are
trusted unvalidated.

### 6. Progressbar aria — pass
`:914-926` carries `role="progressbar"`, `aria-label="Assessment progress"`,
`aria-valuemin={0}`, `aria-valuemax={config.questions.length}`,
`aria-valuenow={answered}`, and the fill width derives from the same
`answered` count (`:887-893,:924`), so announced and visual progress cannot
disagree. Minor, carried: no `aria-valuetext` ("2 of 4") and the adjacent
badge (`:910-912`) is not a live region. Radio semantics from the same
C9-07-03 finding remain open (out of this item's scope; interim
`aria-pressed` at `:946`).

### 7. 409-completed → done — pass (submit path)
Client: on `!res.ok` the handler keys on `json.code === "assessment_completed"`
(`:430`, not the literal status — robust to the code being present), sets
`result` from the server fields (`:440-444`), clears the session copy
(`:433-439`), and routes to `done` (`:445`). Server: both submit paths return
HTTP 409 with that code and `{score, maxScore, completedAt}` — the
already-completed pre-check (`index.ts:1357-1370`) and the save race-loser
(`:1380-1393`). Ordering caveats (low, pre-existing): the Shortlisted check
(`index.ts:1272-1281`), tech-check, track and validation checks all run
*before* the completed check, so a race-loser whose application has since
left Shortlisted gets 403 `assessment_locked` → locked screen (`:448-453`)
instead of done. Residuals: the draft POST's own 409 (`index.ts:1515-1530`,
same code) is *not* routed to done by `enqueueDraftSave` — it is treated as a
generic failure and retried into the error banner (only reachable
invisibly during the pre-submit flush, where the subsequent submit POST then
produces the proper 409); and if a malformed 409 body lacked the result
fields, the done screen would render "You answered 0 of 0 …" (`:643-644`,
no `maxScore > 0` guard — C9-07-12 still open).

### 8. Session clear on done — pass on answer-bearing paths
`sessionStorage.removeItem(swiftjob_assessment_<id>)` runs on all three
done paths that carry answers: load-completed (`:179-185`, before
`setResult`/`done`), 409 race-loser (`:433-439`), and normal submit success
(`:470-474`). Locked entries correctly do **not** clear (draft must survive
for a later unlock). Low residual: the two secondary done branches do not
clear — load-time tech-only/no-assessment done (`:190-191`) and
PreChecks-complete with a load-time `payload.result` (`:703-705`) — nor does
`handleStart`'s `!config` done (`:391`). In those branches no answers exist
in this browser (questions were never reached for a none-track, and a stale
key self-heals on the next load, which clears at `:180` before done), so this
is hygiene, not data loss. The separate `swiftjob_precheck_` key is
intentionally retained for typing restore and is out of scope.

### 9. Locked heading/copy neutrality — pass
Heading is now "Assessment not available yet" (`:607`); the "under review"
assertion is gone (grep-verified: no "under review / we'll email / will
unlock" strings remain in the file). Lead (`:608-612`) is conditionally
worded ("If your application advances, the assessment will appear here…")
and the meta description matches (`:601`). This is true for all statuses the
server collapses to `"locked"` (non-Shortlisted incl. Rejected/Hired,
`index.ts:1209-1216`). "Your technical check is saved" (`:609`) remains safe
on all three lock-entry paths (tech completion is a precondition of each).
Minor residual: the browser-tab title still reads "Application review —
SwiftJob" (`:600`) — generic enough not to assert a status, but it is the one
remaining "review" wording on the screen.

### 10. Device gate — pass for claimed items, C10 residuals carried
`computerRequired` is now `checks | intro | questions` only (`:484-485`) —
`submitting` is excluded, so a mid-POST verdict flip can no longer swap the
quiz for the gate while the request runs. Recheck now renders in **both**
branches: checking (`:516-526`, pre-existing) and blocked/mobile
(`:527-540`, new in C10), wired to `recheckDevice` (`:68`, handler at
`deviceGuard.ts:219-223`). Carried residuals (C10-07-06 remainder, unchanged):
the checking branch is still effectively first-paint-only (the hook rechecks
synchronously on mount, `deviceGuard.ts:225-228`), still shows the static
Laptop icon with no spinner, the "COMPUTER REQUIRED" eyebrow (`:509`), and no
`aria-live` region (`:493-545`); recheck cannot clear hard reasons
(`touchSeen` is module-sticky and never reset, `deviceGuard.ts:19,81-84`) —
the button helps only soft/transient verdicts, which the hook's own
pointer/focus/3s auto-rechecks already cover; on submit *failure* the step
returns to `questions` and the gate re-engages, so a verdict that flipped
mid-POST would hide the submit error behind the gate until the device passes
(the exclusion protects the in-flight window only); and the dead render-time
mobile intro branch (`:728-772`, `/login` exit at `:764`) was still not
deleted — it remains reachable whenever a fresh `analyzeDevice()` disagrees
with the hook state between rechecks, still offering a different exit than
the gate (`/candidate/applications`).

### 11. Intro Windows copy — pass for changed strings
The two strings changed in C10 now instruct on the Windows PC specifically:
gate blocked message "Complete this required step on the Windows PC you plan
to use for the role…" (`:492`) and the intro-mobile tech lead "Complete this
check on the Windows PC you plan to use for the role…" (`:757`), consistent
with the server's Windows-only enforcement and the pre-existing desktop note
"On Windows, the checker runs first…" (`:843`) and PreChecks' repeated
Windows-PC instructions. Accuracy note: the *reachable* desktop intro blurb
(`:726`) still says only "confirm that your connection, browser, and computer
are ready" — the Windows requirement on that screen is carried by the note
at `:843`, not the lead. The gate heading/eyebrow/meta still say
"computer"/"laptop or desktop" (`:489,:496,:509`); the Windows specificity
lives in the body instruction, which is where the user acts on it.

## Fresh-hunt findings (beyond the eleven items)

- **F1 (Low) Error-return re-gates on a flipped verdict.** See item 10: the
  `submitting` exclusion ends the moment failure returns to `questions`. If
  `touchSeen` fired during the POST (e.g. a tap on a touchscreen laptop), the
  candidate lands on the gate with `submitError` set but unreachable behind
  it. Narrow (requires a mid-POST flip) but it is the exact trap C10-07-06
  described, deferred by one transition rather than removed.
- **F2 (Info) Positives preserved by the C10 delta.** Scroll entry to
  checks/questions resets again (item 1); submit-error focus also fixes the
  disabled-Submit focus-drop on the failure path; draft status gained the
  Saved state without breaking the serialized queue, pre-submit flush, or
  pagehide keepalive (`:300-336`); option `aria-pressed` (`:946`) and
  `role="alert"` draft banner (`:1016`) retained. No behaviour from C9-07's
  "positives worth keeping" list regressed.

## Fixable now (frontend-only, delta from C10-07 list)

See the **C11.07** section appended to `FIXABLE_NOW.md`. In short: disable
Retry-save while submitting and move it out of the alert (completes
C10-07-04's second half); reset retry-budget/error when a fresh edit
schedules a save and clear "Saved" on edit, then move a persistent live
region beside the progress badge (completes C10-07-03); guard the
`handleStart` `NaN` timestamp and validate session `mcq` (C10-07-07, still
open); cancel the draft-retry timer on submit settle (C10-07-08, still
open); delete the dead intro-mobile branch and finish the checking branch
(C10-07-06 remainder); clear the session key on the secondary done branches
and guard the done screen's 0-of-0 sentence. Items already queued in earlier
sections (load timeout, radio semantics, typing checks, per-status locked
copy, contrast `#d64545`) remain open as previously recorded and are not
repeated.

## Explicitly not fixable now / unchanged decisions

- Pick-newer cross-clock and multi-tab semantics (item 5): correct fix needs
  a server-issued revision/timestamp or per-field merge — backend change.
- Touchscreen-laptop hard-block policy (`deviceGuard.ts:81-84`): unchanged
  product/gate decision; only the missing blocked-state Recheck UI was
  fixable-now, and it now exists.
- Per-status locked/done copy for Rejected/Hired: still needs the load
  payload to expose application status (C9-07-08, backend).
- Live visual verification of the submit-failure focus+scroll (item 2) and
  of intro/checks/questions scroll entry (item 1) with a valid assessment
  link at 1440/390 remains outstanding; no authenticated session was rendered
  in this cycle either.
