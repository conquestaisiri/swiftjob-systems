# C10.07 — AssessmentPage regression audit (C9-07 fixes)

**Verdict: PASS_WITH_ISSUES** — of the ten C9-07 items in scope, four pass
outright, four are partial, and the device-gate Recheck item is a functional
fail. No previously-fixed behaviour fully regressed: submitting no longer
top-scrolls, both session writes carry `savedAt`, the progressbar is real,
and the error screen regained Retry + `?email=` prefill. The gaps are in
how *far* each fix went: the scroll guard is broader than specified (new
screens no longer reset scroll), the submit-error element is given
`tabIndex={-1}` and `role="alert"` but is never focused, the draft-saving
indicator sits at the bottom of the card with no "Saved" state, the locked
heading still asserts "under review" for every non-Shortlisted status, and
the Recheck button is rendered only in the transient `checking` branch —
never in the `mobile` (blocked) branch where it would matter.

Scope/method: `AssessmentPage.tsx` (1065 lines) at HEAD `c58140f`, which is
byte-identical to the C9 fix commit `1422a54` for this file
(`git diff 1422a54 HEAD` empty for the file). `deviceGuard.ts`,
`index.css` assessment/draft rules, server payload/draft handlers in
`workers-api/src/index.ts:1167-1523` and `services/assessments.ts`.
Frontend typecheck passes (`tsc -p tsconfig.json --noEmit`, exit 0).
No live authenticated render was performed; flow claims are code-traced.
No code was edited.

## Scoreboard (ten items in scope)

| # | Item | Verdict | Evidence |
|---|---|---|---|
| 1 | Step scroll guard (no top-scroll on submitting) | **PARTIAL** — submitting/questions↔submitting fixed, but `checks`/`questions` entry lost its top reset | `:97-106` allowlist (intro/done/locked/error only) |
| 2 | Submit-error scroll / focus / `role="alert"` | **PARTIAL** — scroll + alert yes, focus no | effect `:108-115`; render `:984-993` (`tabIndex={-1}`, no `.focus()` anywhere in file) |
| 3 | Options + textarea disabled while submitting | **PASS** (named controls) | `:939`, `:964` |
| 4 | `draftSaving` indicator + manual Retry + honest copy | **PARTIAL** — Retry + copy pass; indicator is bottom-placed, Saving-only, conditionally mounted | `:995-1025`, retry logic `:217-264` |
| 5 | `savedAt` on both session writes | **PASS** | answers `:339-342`; scenario `:970-973` (the only two `swiftjob_assessment_` writes in the file) |
| 6 | Pick-newer merge in `handleStart` | **PASS** for the single-tab case it was built for; residuals below | `:361-381` |
| 7 | Progressbar semantics | **PASS** | `:908-920` (`role/aria-label/valuemin/valuemax/valuenow`) |
| 8 | Error Retry + `?email=` prefill | **PASS** (with low-severity residuals) | `:555-567` |
| 9 | Locked copy neutrality | **PARTIAL** — lead neutralised, heading not | `:601` heading vs `:602-606` lead |
| 10 | Device-gate Recheck | **FAIL (functional)** — button wired but only in `checking`, absent when blocked as `mobile` | `:517-527` vs `:528-534`; `deviceGuard.ts:216-223` |

## Item detail

### 1. Step scroll guard — partial, over-broad (regression)
The effect now scrolls to top only for `intro|done|locked|error`
(`:97-106`, scroll `:104` is the file's only `window.scrollTo`). Entering
`submitting` (`handleSubmit:397`) and returning to `questions` on failure
(`:456,:478`) correctly do not scroll — the original C9-07-01 jump-to-top
is gone. But the allowlist also drops the reset for `checks` and
`questions` *entry*, which the C9-07-01 spec did not ask for (it asked to
skip only `questions↔submitting`). Consequences, code-traced:

- Intro → Continue (`:844`) → `checks` (`handleStart:391`): intro is the
  tall desktop hero (`:767-877`); the preserved `scrollY` lands the user
  part-way down the PreChecks card instead of at its heading.
- Intro/checks → `questions` (`:389,:701`): same — a candidate who
  scrolled through the typing/system stages enters the quiz mid-page.

Nothing else in `AssessmentPage.tsx` or `PreChecks.tsx` resets scroll on
these transitions (PreChecks' only scroll write is the typing passage
box, `PreChecks.tsx:414`). Fix shape: scroll on every step *except*
`questions→submitting` and `submitting→questions`.

### 2. Submit-error scroll/focus/alert — partial (focus missing)
Scroll-in and alert are correctly implemented: `submitErrorRef` +
`scrollIntoView({behavior:"smooth", block:"center"})` in an effect on
`submitError` (`:87,:108-115`), element rendered with `ref`,
`tabIndex={-1}`, `role="alert"` (`:984-993`). Repeating the same error
text still re-scrolls, because `handleSubmit` clears the message first
(`:398`) so the effect dep changes twice. **Focus is never moved**: there
is no `.focus()` call in the file, so the `tabIndex={-1}` is dead
preparation and keyboard focus stays on the re-enabled Submit button.
`role="alert"` should still announce to AT, but the C9-07-01 spec
("scroll … and focus it") is only two-thirds done. Residuals: smooth
scroll ignores `prefers-reduced-motion` (C9-07-13, still open); the
error text itself is unchanged at `#d64545` on its tint
(`index.css:3242-3250`), computed ≈3.9:1 at 13px — fails AA for small
text (C9-07-14, still open).

### 3. Options + textarea disabled while submitting — pass
Option buttons carry `disabled={step === "submitting"}` (`:939`, plus a
new `aria-pressed={selected}` at `:940` — a partial C9-07-03/C9-13-07
improvement, still not radio semantics) and the scenario textarea
carries the same disable (`:964`). The payload is captured from the
submit-click render's `answers`/`scenario` after the pending-draft flush
(`:399-404`), and edits during the flush/fetch now cannot diverge the
visible selection from that payload. Caveats (fresh hunt):

- The **Retry-save button is not disabled while submitting**
  (`:1009-1024`). If a draft error was already showing when Submit was
  clicked (`handleSubmit` clears only `submitError`, `:398`, not
  `draftSaveError`), the button stays live during the submit POST and
  clicking it fires a concurrent draft POST with the pre-submit snapshot.
  Server-side this is benign (same responses; completed rows are
  conditionally protected, `assessments.ts:317-354`), but the screen is
  not uniformly locked.
- Clicking Submit disables the focused Submit button itself
  (`:1030`), dropping focus to `<body>`; nothing refocuses on the
  done/locked transition either (scroll only). Pre-existing C9-07-10
  focus-management gap, unchanged by these fixes.

### 4. Draft-saving indicator + manual Retry + honest copy — partial
What landed: `draftSaving` state set at queue entry, cleared on success
or exhaustion (`:222,:241,:258`); "Saving your progress…" status at
`:995-1003` (class exists, `index.css:10514`, `#52675a` = 6.09:1 on
white, computed — passes AA); manual **Retry save** button that resets
the retry counter, clears the error and re-enqueues the current
answers/scenario (`:1012-1020`); false "will retry automatically" copy
removed — failure copy now reads "could not be saved just now — your
answers are kept on this device" (`:1007-1008`), which is honest (the
session copy at `:339-342/:970-973` is the second net, modulo storage
failure being silently swallowed at `:343-345/:974-976`).

What did not land, per the C9-07-02 spec ("status beside the progress
badge (`:854-871`)", Saving/**Saved**/Couldn't-save):

- **Placement.** The indicator renders in the bottom stack above the
  actions (`:995-1003`), next to the failure banner — a candidate
  answering Q1 at the top sees neither Saving nor failure feedback.
  The failure banner likewise never scrolls/focuses (only the *submit*
  error got that treatment, item 2), so a draft failure while typing
  at either end of the card is sighted-invisible until the user
  reaches the bottom.
- **No "Saved" state.** The indicator mounts while saving and unmounts
  on success; disappearance is the only confirmation. The element is
  also conditionally mounted (`{draftSaving && …}`), so the
  `role="status"` live region is created fresh each save — announcement
  on insertion is unreliable in some AT compared with a persistent
  empty live region whose text changes.
- **Stale error during re-attempts.** `scheduleDraftSave` (`:266-285`)
  clears neither `draftSaveError` nor `draftRetryRef` on a new edit.
  After exhaustion, the next edit's save runs with the error banner
  still visible *and* "Saving…" showing simultaneously (`:995-1025`
  both render), and if the network is still down that edit gets one
  attempt before the counter (already 3) re-asserts the error. Only
  success or the manual button clears the banner.
- **Manual Retry hygiene.** The button sits *inside* the
  `role="alert"` div (`:1006-1024`) — interactive content inside an
  alert — and enqueueing directly does not clear a pending debounced
  `pendingDraftSaveRef`/timer, so a just-scheduled edit can produce a
  duplicate identical draft POST ≤450ms later (harmless, idempotent
  overwrite). The button is also not disabled while `submitting`
  (item 3 caveat).
- During the 2s backoff between auto-retries `draftSaving` correctly
  stays true (`:245-256` never clears it), which is honest; but the
  draft fetch has no timeout, so a hung connection pins "Saving…"
  and blocks the serialized queue (`:219-263`) indefinitely.

### 5. `savedAt` on both session writes — pass
MCQ path (`saveProgress:339-342`) and scenario path (`:970-973`) both
write `{mcq, scenario, savedAt: Date.now()}` to
`swiftjob_assessment_<id>`. These are the only two writes of that key in
the file. The C9-07-02 scenario-revert mechanism (scenario writes
losing to the server draft because they lacked `savedAt`) is closed for
current writes.

### 6. Pick-newer in `handleStart` — pass, with residuals
Restore logic (`:361-381`): server draft is the default seed
(`:355-360`); a session copy replaces it iff `!payload.draft` or
`sessionAt > serverAt`, where `serverAt` parses
`payload.draft.updatedAt` (`:369-371`). This matches the C8.07 whole-
object pick-newer design and, combined with item 5, fixes the
single-tab reload-revert. Residuals (none are regressions from C9-07):

- **Cross-clock comparison.** `sessionAt` is the *client* clock;
  `serverAt` is the *server* clock (`updated_at = now()`,
  `assessments.ts:326`). A client clock skewed ahead makes a stale
  session copy beat a genuinely newer server draft from another
  device/tab; skewed behind makes unsaved session edits lose to an
  older server row. Strict `>` also gives ties to the server copy —
  normally identical content, so benign.
- **Unparseable `updatedAt`.** If the server timestamp string does not
  parse in a given browser, `serverAt` is `NaN`, every comparison is
  false, and the server draft always wins when one exists — silently
  re-opening the scenario-revert for that browser. No `Number.isNaN`
  guard/fallback.
- **Whole-object, not per-field.** A newer server MCQ save discards an
  older-but-unsaved session scenario wholesale (and vice versa). That
  is the documented C8 design ("both are whole-object"), noted here
  only because "merge" overstates it.
- Session `mcq` values are trusted as-is (`:375-380`); a tampered
  out-of-range value would make every later draft save 400
  (`assessmentAnswerKey.ts:98-105`) and surface as an unfixable
  "couldn't save" banner. Self-inflicted only; low.

### 7. Progressbar semantics — pass
Track now carries `role="progressbar"`, `aria-label="Assessment
progress"`, `aria-valuemin={0}`, `aria-valuemax={questions.length}`,
`aria-valuenow={answered}` (`:908-920`), and the fill width derives
from the same `answered` count (`:887,:918`), so announced and visual
progress cannot disagree. Minor: no `aria-valuetext` ("2 of 4"), and
the adjacent badge (`:904-906`) is still not a live region, but the
C9-07-03 progressbar sub-item as specified is satisfied. (Radio
semantics/labels from the same finding remain open, out of this
item's scope; `aria-pressed` at `:940` is the only interim gain.)

### 8. Error Retry + `?email=` prefill — pass, low residuals
Error screen (`:541-576`) now leads with a primary **Try again** button
doing `window.location.reload()` (`:555-561`), sign-in is demoted to
`button-outline` with the prefill preserved
(`/login?email=${encodeURIComponent(email)}`, `:562-567`; `CandidateLogin`
reads `?email=` at `CandidateLogin.tsx:22`), and Back-to-positions is
also outline (`:568-570`). Twin primaries resolved. Residuals:

- Retry is a blind reload: for the missing-params error (`:119-124`)
  and for deterministic server rejections it can only reproduce the
  same screen. Harmless but misleading where the lead copy promises
  "try again" fixes it.
- When `email` is absent the sign-in href is `/login?email=` (empty
  prefill — benign, verified against `CandidateLogin.tsx:22-24`).
- Still open from C9-07-06 (not in this item's ten, listed for
  completeness): heading still asserts "We could not verify this
  link" with a Lock icon for transient network/500 failures
  (`:546-552`), no support contact, and the load fetch (`:129-204`)
  still has no timeout/abort — a hung API never reaches this screen,
  so the new Retry is unreachable in exactly that failure mode. The
  loading screen (`:578-589`) is likewise unchanged (no
  `role="status"`/heading, "Loading your assessment…" noun).

### 9. Locked copy neutrality — partial
The lead is genuinely neutral now: "The role-specific assessment is
not available right now. If your application advances, the assessment
will appear here…" (`:602-606`) — the "we'll email you / will unlock"
assertions are gone, and the meta description matches (`:595`). But
the heading still reads **"Your application is under review"**
(`:601`). The server collapses every non-Shortlisted status —
including Rejected and Hired — to assessment status `"locked"`
(`index.ts:1180-1187`), and the client still cannot distinguish them
(`payload.status` is the assessment status, `:37`). A rejected
candidate therefore still sees an under-review assertion directly
above the neutralised lead. The C9-07-08 interim spec ("reword to not
assert review/unlock/email") is half-applied. ("Your technical check
is saved" at `:603` is safe on all three lock-entry paths — tech
completion is a precondition of each: `:188-189`, `:702-703`,
submit-403 `:446-452`.)

### 10. Device-gate Recheck — functional fail
The wiring exists: `recheck` destructured (`:68`) and a "Recheck this
device" button calling it (`:517-527`). But it is rendered **only when
`deviceStatus === "checking"`**. In `useDeviceGuard`, `checking` is
just the initial `useState` (`deviceGuard.ts:216`); the mount effect
calls `recheck()` synchronously (`:227`), so the checking branch —
button included — exists for at most the first paint. The state where
a recheck actually matters, `"mobile"` (blocked), renders only
"Return to candidate portal" (`:528-534`) with no recheck control: a
touchscreen-laptop user blocked by the hard `touchSeen` signal
(`deviceGuard.ts:81-84`) still has no escape except the hook's
automatic rechecks (pointermove/focus/3s interval, `:231-236`), which
cannot clear hard reasons. Related C9-07-05 spec items also remain
unimplemented:

- `submitting` is still gate-eligible (`:482-486`). A verdict flip to
  `mobile` mid-POST (e.g. a tap fires `touchSeen`) swaps the quiz for
  the gate while the request continues; on failure the candidate is
  trapped on the gate with the submit error unreachable behind it.
- Checking branch still shows the static Laptop icon (no spinner),
  the non-neutral eyebrow "COMPUTER REQUIRED" (`:510`), and no
  `aria-live` region (`:494-539`) — the flash-to-intro UX is
  unchanged apart from the neutral title/message (`:488-493`).
- The dead render-time mobile intro branch (`:722-766`, `/login`
  exit at `:758`) was not deleted; it remains reachable whenever the
  render-time `analyzeDevice()` (`:722`) disagrees with the guard
  between rechecks, still offering a different exit than the gate.

## Fresh-hunt findings (beyond the ten items)

- **F1 (Low–Med) Draft-retry timer outlives a submit attempt.**
  `flushPendingDraftSave` (`:287-296`) expedites a pending draft, but
  if that expedited save fails, the queue schedules a 2s retry
  (`:251-256`) and resolves; `handleSubmit` then proceeds to the
  submit POST (`:406-425`) while the retry timer is still armed. The
  retry fires during/after submission. Server-side outcome is safe
  (completed rows reject draft writes, `assessments.ts:312-354`, and
  the client 409 is swallowed into retries), but a doomed draft POST
  + retry loop can run invisibly behind the done screen. Cancel/await
  the retry timer on submit completion.
- **F2 (Low) Draft fetch has no timeout.** The serialized queue
  (`:219-263`) awaits an unbounded `fetch`; a hung draft connection
  blocks all later saves and pins "Saving…" with no failure path
  (same class as the load-fetch gap in item 8; global fix queued as
  C9-14 P7b).
- **F3 (Low) Error-screen Retry semantics.** See item 8: reload-only
  recovery offered identically for missing-param, deterministic-403/
  404 and transient failures.
- **F4 (Info) Positives preserved by the fix commit.** Option buttons
  gained `aria-pressed` (`:940`); draft-failure banner upgraded
  `role="status"` → `role="alert"` (`:1006`); error actions hierarchy
  corrected (item 8); server conditional-write protections make the
  F1/item-3 races data-safe. No behaviour from C9-07's "positives
  worth keeping" list (first-unanswered scroll target `:1048-1054`,
  progress math `:887`, pagehide flush `:300-334`) regressed.

## Fixable now (frontend-only, delta from C9-07 list)

See the **C10.07** section appended to `FIXABLE_NOW.md`. In short:
narrow the scroll guard to the submitting transitions; actually
focus the submit error (and move/persist the draft status beside the
progress badge with a Saved state); clear/reset draft-error state on
new edits and disable/move the Retry-save button; neutralise the
locked heading; render Recheck in the blocked branch, un-gate
`submitting`, and delete the dead mobile intro branch; guard the
`handleStart` timestamp parse. Items already queued in the C9-07
section of `FIXABLE_NOW.md` (load timeout/loading live region,
locked per-status copy needing a backend field, radio semantics,
typing checks) remain open as previously recorded.

## Explicitly not fixable now / unchanged decisions

- Pick-newer cross-clock and multi-tab semantics (item 6): a correct
  fix needs a server-issued revision/timestamp in the draft payload
  or per-field merge — backend change, not a frontend guard.
- Touchscreen-laptop hard block policy (`deviceGuard.ts:81-84`):
  unchanged product/gate decision from C9-07; only the missing
  blocked-state Recheck UI is fixable-now.
- Per-status locked/done copy for Rejected/Hired: still needs the
  load payload to expose application status (C9-07-08, backend).
- Live visual verification of intro/questions at 1440/390 with a
  valid assessment link remains outstanding; the scroll-entry issue
  in item 1 should be re-shot after the guard is narrowed.
