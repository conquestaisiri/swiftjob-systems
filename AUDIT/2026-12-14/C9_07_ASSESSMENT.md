# C9.07 — AssessmentPage visual + flow audit (intro / checks / questions / typing / done / locked / error)

**Verdict: PASS_WITH_ISSUES** — every screen is reachable and the happy-path flow
intro → checks → questions → done renders coherently on desktop, and several
C8.07 client fixes are now present (pagehide flush, `res.ok` draft retry,
newer-wins session restore for MCQ, race-loser `assessment_completed` handling,
session pre-check restore). The failures below are concentrated where a flow
*changes state without telling the user where they are*: a failed submit scrolls
to the top while its error sits at the bottom; "Saving/Saved" is never shown
(only a late failure banner whose copy over-promises retry); the checking-state
device gate flashes before the intro; and the typing stage forces a full 60 s
with the current character able to scroll out of its own passage box.

No code was edited and no authenticated live session was rendered. Evidence:
`AssessmentPage.tsx` (981 lines, current), `components/PreChecks.tsx` (873),
`index.css` assessment block `:2913-3362` + button/focus rules, `deviceGuard.ts`,
`assessmentTracks.ts`, server payload in `workers-api/src/index.ts:1167-1213`,
and the four baseline `/assessment` screenshots (all show only the bare loading
state — no payload — at 1440/1280/768/390, so intro/questions/done visuals below
are code+CSS inspection, not screenshot-verified).

## Screen inventory (branch order in render)

| Screen | Lines | Entered when | Exits in body |
|---|---|---|---|
| Device gate (checking/mobile) | `:461-507` | `step ∈ {intro,checks,questions,submitting}` and `deviceStatus !== "desktop"` | mobile only: Return to portal `:498-500`; **checking: none** |
| Error | `:509-534` | missing params `:101-106`, HTTP/network load failure `:117-185` | Sign-in, Back to positions (both blue) |
| Loading | `:536-547` | initial / `!payload` | none |
| Locked | `:549-573` | tech completed + required + unavailable `:170-171`; submit 403 `:425-431`; checks complete `:660-661` | View applications, View positions |
| Done (3 variants) | `:575-620` | server completed `:158-169`; track-none/`!needsAssessment` `:172-173`; race-loser `:407-424`; checks complete `:655-663` | View positions, Return to portal |
| Checks (`PreChecks`) | `:622-670` → `PreChecks.tsx` | `handleStart` when tech not completed `:367-371` | **none in body** (speed/system/typing internal) |
| Intro (mobile variant) | `:680-724` | render-time `analyzeDevice()` mobile | `/login` (dead/conflicting — see C9-07-05) |
| Intro (desktop hero) | `:725-834` | load `:156-157,:174-176` | Continue, Return to portal |
| Questions = also Submitting | `:847-980` (fallthrough) | `handleStart` `:368`; checks complete `:659` | Submit, scroll-to-first-unanswered; **no portal exit** |

## Findings

### C9-07-01 (High) — Failed submit is invisible; "Submitting…" scrolls away from the button
`handleSubmit` sets `step="submitting"` (`:376`), and the step effect scrolls to
top on *every* step change (`:95-97`). Submitting renders the same questions
page, so clicking Submit at the bottom jumps the user to the quiz head with the
spinner button off-screen. On failure the code returns to `questions`
(`:435,457`) — again scrolling top — while the error banner is rendered at the
**bottom** above the actions (`:932-934`), off-screen, and without
`role="alert"`/`role="status"` (contrast `:937`, the draft banner, which has
`role="status"`). The user lands at the top with no visible explanation.
Compounding: option buttons (`:887-899`) and the scenario textarea (`:911-929`)
are **not disabled while submitting** (only Submit is, `:946`), so edits made
during the flush/fetch change the visible selection but not the payload built at
`:379-383`.

### C9-07-02 (High) — Draft-save state is invisible; failure copy over-promises; scenario restore can revert
There is no Saving/Saved indicator anywhere on the questions screen — the head
shows only the answered-count badge (`:862-864`). Feedback exists only after
retries are exhausted (`draftSaveError`, `:88,:238`), rendered at the bottom
(`:936-941`). At that point the copy "will retry automatically" is false: the
retry loop stops at 3 attempts (`:225-239`) and nothing re-triggers it except a
new edit or pagehide. The scenario keystroke handler writes the session copy
**without `savedAt`** (`:918-921`) whereas MCQ writes include it (`:319-321`);
the newer-wins restore (`:353`) therefore prefers the server draft over a
scenario-only session copy, so scenario text typed after the last successful
server save (e.g. during a failing-save stretch) silently reverts on reload.
The one place promising "your progress is saved as you go" is the unreachable
mobile intro branch (`:710`). Refresh mid-questions returns to intro, not the
question position, and intro carries no "draft restored" cue (`:799-822`).

### C9-07-03 (High) — Questions are buttons, progress is a div: no radio semantics, no progressbar, unlabelled textarea
Each option is a `<button>` with a visual `is-selected` class only (`:887-897`,
`index.css:3202-3224`) — no `radiogroup`/`radio`, `aria-checked` or
`aria-pressed`, no `fieldset/legend` per question, so AT users hear 16 unrelated
buttons and get no selected state; keyboard users tab through every option
instead of arrow-keying a group. The progress track is a bare div with a width
style (`:866-871`) — no `role="progressbar"`/`aria-valuenow`, and the badge
(`:862-864`) is not a live region, so progress is never announced. The scenario
`<textarea>` (`:911-929`) has no `<label>`/`id`/`htmlFor` — only the preceding
`<p>` prompt and placeholder text that vanishes while typing. The same
label-less pattern recurs in PreChecks (typing textarea `:808-826`).

### C9-07-04 (High) — Typing/checks stage: forced 60 s, current character can scroll away, 1.4 s to read results, stage dots are silent spans
- **No early finish.** Typing completes only when the 60 s timer expires
  (`PreChecks.tsx:348-357`); finishing the passage early leaves the user idle
  until the timer ends. Copy says only "One attempt — it submits automatically
  when the timer ends" (`:827-829`) — in 11.5 px `#8a948c` (≈3.0:1 on the card,
  fails AA for small text).
- **Passage viewport.** The passage box is `maxHeight:120; overflow:auto`
  (`:765-777`) and the current-character highlight (`:793-794`) is never scrolled
  into view; on narrow cards the character being typed leaves the visible box.
  Untyped text is `#98a29a` (`:799`, ≈2.6:1 on white) — the very text the user
  must read is the lowest-contrast text on the page.
- **Results dwell.** WPM/accuracy show for 1.4 s then auto-advance
  (`:428-440`); the system stage similarly auto-advances after 3.5 s (`:418-426`).
- **Completion copy (two branches wrong).** "Recorded securely with your
  application / Bringing up your role assessment…" (`:861-866`) fires while the
  completion draft save is fire-and-forget `void` (`AssessmentPage.tsx:646`, may
  403 pre-shortlist) and regardless of whether the next screen is questions,
  locked, or done (routing `:655-664`).
- **Stage indicator.** Dots are `<span aria-label="Step n">` (`:491-520`) —
  `aria-label` on a generic span is ignored; there are no visible step names
  (Speed/System/Typing) and no `aria-current`. The speed dot turns "done" when
  `downMbps !== null` (`:501-504`) including the failure sentinel `-1` (`:132`).
- **Speed stage copy.** Continue is offered after a failed measure (`:558-573`),
  yet the system stage unconditionally asserts "Internet speed test passed"
  (`:588`). While measuring there is no timeout, cancel, or elapsed indication
  (3 pings + 40 downloads + 2 uploads, `:79-141`), and the buttons are hidden
  until it finishes.
- Stats panel is `inline-flex` left-aligned (`:833-841`) inside a left-aligned
  card while its caption below is centred flex (`:851-860`) — visibly off-centre.

### C9-07-05 (Medium) — Device gate: "checking" flash, no recheck/escape, can interrupt submitting; dead duplicate mobile intro
The gate (`:461-507`) returns for `deviceStatus === "checking"` with eyebrow
"COMPUTER REQUIRED", a static Laptop icon (no spinner), no `aria-live`, and no
exit — every fast load flashes this card before the intro. Only `status` is
destructured (`:68`); the hook's `recheck` (`deviceGuard.ts:211-223`) is unused,
so a touchscreen-laptop user blocked by the hard `touchSeen` reason
(`deviceGuard.ts:81-84`) gets no "I am on a computer — recheck" control and no
hint which signal fired. `submitting` is gate-eligible (`:465`): a verdict flip
mid-POST swaps the screen while the request continues. Separately, the intro's
own render-time mobile branch (`:680-724`) is effectively dead behind the gate
and, when it does fire (verdict flips between guard recheck and render), offers
a *different* exit (`/login`, "Back to candidate sign-in", `:716-718`) than the
gate (`/candidate/applications`, `:498-500`).

### C9-07-06 (Medium) — Error screen: no Retry, wrong-cause heading, email discarded, twin primaries
The network-failure copy says "check your connection and try again" (`:182`)
but the error screen (`:509-534`) has no Retry/reload control — sign-in or
browse only. The heading "We could not verify this link" (`:519`) and Lock icon
(`:515`) assert a verification failure even for transient network/500 errors
(server 500 body is generic, `index.ts:1216`). Sign-in goes to bare `/login`
(`:523`) discarding the known `email` param, although `CandidateLogin.tsx:22`
accepts `?email=` prefill and `ApplicationSuccess.tsx:183` already uses it.
Both actions are `button-blue` primaries with no hierarchy. No support contact
is offered. The load fetch also has no timeout/abort (`:111-186`) — a hung API
leaves the loading spinner forever (see C9-07-07).

### C9-07-07 (Medium) — Loading screen: no heading, no live region, wrong-noun copy, top-anchored empty card
`:536-547` renders a spinner + "Loading your assessment…" with no `<h1>`, no
`role="status"`, and copy that names the wrong step when the outcome will be
the technical check, locked, or error. In all four baseline screenshots
(1440/1280/768/390) this card sits at the top of a `min-height: calc(100vh -
64px)` shell (`index.css:2916-2922`, `align-items:flex-start`) above its
SiteLayout `paddingTop:64` (`SiteLayout.tsx:269`), leaving most of the viewport
blank — the same top-anchored emptiness applies to the short error/locked/done
cards on tall screens.

### C9-07-08 (Medium) — Locked copy asserts "under review / will unlock / we'll email" for every non-Shortlisted status
"We'll email you when there is an update… will unlock here if the recruitment
team advances your application" (`:559-564`) is shown for any tech-completed,
track-required, not-available candidate. The server collapses *all*
non-Shortlisted statuses (New, Reviewing, **Rejected**, Hired —
`index.ts:1180-1187,3049`) to assessment status `"locked"`, and the client's
`payload.status` is that assessment status, not the application status
(`:37`), so the UI cannot distinguish Rejected from Reviewing — yet the copy
promises review and a future unlock in both cases.

### C9-07-09 (Medium) — Question-count contradictions: 5 numbered prompts, "4 of 4", intro "5 questions", scenario silently optional
The scenario is numbered as question `length+1` (`:906-908`), the intro chip
counts it ("`${questions.length + 1} questions`", `:781`), but progress/submit
exclude it by design (`:843-845` comment) and the badge reads "4 of 4 questions
answered" (`:863`). Nothing on the questions screen labels the scenario
"(optional)" or unscored, so users either stall thinking Q5 blocks submit or
submit it blank unknowingly; the done screen then says "answered X of 4
multiple-choice questions" (`:596`) — a third framing.

### C9-07-10 (Medium) — No sticky progress/submit, no in-page exit on checks/questions, focus never moves
All questions + scenario render on one long page (`:873-930`); progress and
Submit exist only at the very bottom (`:943-976`) with no sticky bar — on a
short viewport the submit control requires a full scroll with no persistent
progress cue. Neither checks (`:622-670`) nor questions offers a
"save & return to portal" exit (draft autosave exists, but undiscoverable;
typing progress is not saved at all). Step changes scroll to top (`:95-97`) but
never move focus to the new heading, so keyboard/AT users are left on a
removed button/body. The disabled-Submit companion (`:959-975`) is an
instruction-styled dark button ("Answer all questions to submit") that
disappears once complete — an actions-row layout shift — and correctly targets
the first *unanswered* question (`:964-970`), but only scrolls; it does not
focus it. Disabled Submit uses `cursor: wait` (`.button:disabled`,
`index.css:732-737,10361-10370`) even when merely incomplete.

### C9-07-11 (Medium) — Intro copy understates the checks journey and never mentions typing
Tech-pending intro promises "usually takes 2–3 minutes" (`:678`) and chip
"About 2–3 minutes" (`:770`), but the actual checks include the speed battery,
a ZIP download + EXE review + Windows Installer within a 10-minute window
(`PreChecks.tsx:614-615`), and — when `typingRequired` — a further mandatory
60 s typing test. `payload.techCheck.typingRequired` is in hand (`:41`) and
passed to PreChecks (`:634`) but the intro (`:672-822`) never mentions typing,
so it arrives as a surprise after the installer. The non-tech note "no pass
mark and no time limit" (`:796`) sits oddly against that mandatory, timed
preceding stage. The tech blurb (`:677-679`) is then repeated near-verbatim as
the PreChecks lead (`PreChecks.tsx:485-488`) on the next screen.

### C9-07-12 (Medium) — Done screen: possible "0 of 0", hidden completion date, note shown when there are no answers, inverted CTA hierarchy
The race-loser path defaults missing fields to 0 (`:417-421`), rendering "You
answered 0 of 0 multiple-choice questions correctly" (`:596`); guard on
`maxScore > 0`. `completedAt` is collected (`:442-446`) but never displayed.
The "Your answers are stored securely…" note (`:601-607`) also renders on the
tech-only and no-assessment variants, where no assessment answers exist. CTA
order puts "View more positions" primary over "Return to candidate portal"
(`:608-615`) — the reverse of the locked screen (`:565-568`). The third variant
("You're all set", `:589-599`) appears near-unreachable given load routing
(`:170-176`) but is the fallback if reached with no result and
`assessmentRequired` true.

### C9-07-13 (Low) — Mobile/responsive and CSS-drift issues
- Intro hero double gutter on small screens: inline wrapper `padding: 0 24px`
  (`:732`) + hero-content `24px` at ≤860 (`index.css:3002-3004`) ≈ 48 px per
  side at 390 px before card padding.
- `.assessment-page-full` is defined twice with conflicting values
  (`index.css:2937-2954`) and the element also carries inline styles (`:732`) —
  three competing sources; the mint CTA likewise duplicates its class tokens
  inline (`:800-808` vs `.button-mint` `index.css:5259-5262`).
- Hero `<img>` is `loading="eager"` with descriptive `alt` (`:824-830`, 102 KB
  file) though purely decorative, and at ≤860 it is `display:none` yet still in
  the DOM/fetch path (`index.css:2999-3001`).
- Shell horizontal padding 24 px + card padding 32/24 px at 390 px leaves a
  ~294 px content column (`index.css:2922,3341-3346`); options remain full-width
  (good), and `.assessment-actions .button` correctly goes full-width at ≤900
  (`:3350-3353`) — used by error/done/locked too.
- Scenario textarea is 14 px (`index.css:3225-3237`) — below the 16 px iOS
  focus-zoom threshold (mostly moot behind the desktop gate, relevant to
  mis-gated tablets).
- Checks page `<title>` uses the track title when config exists (`:625`), so
  the technical-check screen is titled e.g. "Office & Support Assessment —
  SwiftJob" under a "Complete your technical check" heading; error/loading
  titles are generic (`:511,538`) and done is "Assessment" even for tech-only
  (`:580`).
- Latent blank wall: `if (!config) return null` (`:837`) renders header/footer
  only if questions/submitting is reached with a `none` track.
- Reduced motion: `.spin` infinite rotation (`index.css:2758-2760`) is not
  stilled by any `prefers-reduced-motion` block, and the JS
  `scrollIntoView({behavior:"smooth"})` (`:970`) ignores the preference.

### C9-07-14 (Low) — Contrast spot-checks (computed, WCAG AA)
Passing: eyebrow `--blue #087568` on white ≈5.6:1; hero lime `#d4e94e` on
`#10251d` ≈11.9:1; lead `#3a4356` ≈9.9:1; amber warnings `#8a4a25` ≈6.8:1.
Failing/borderline: typing untyped text `#98a29a` ≈2.6:1 (`PreChecks.tsx:799`);
11.5 px hints `#8a948c` ≈3.0:1 (`:657,827`); submit-error text `#d64545` on its
tint ≈4.1–4.4:1 at 13 px (`index.css:3242-3250`). Option selected state is not
colour-alone (border + filled letter key, `index.css:3202-3224`) — positive.

### C9-07-15 (Info) — Residual from C8.07 typing work
Server now returns `techCheck.typingRecorded` (`index.ts:1195`) and sanitizes
typing on write, and the client restores a same-browser session pre-check
(`:129-155,:638-642`). But `LoadPayload.techCheck` (`:38-42`) omits
`typingRecorded` and nothing consumes it: a candidate whose tab refreshes
during typing (native report already in) still routes intro → questions
(`:367-368`) with typing silently skipped and no visual cue. The session restore
mitigates same-browser returns only.

## Positives worth keeping
Fresh-answer scroll target is the first *unanswered* question, not Q1
(`:964-970`); progress math reaches 100 % exactly when submit unlocks
(`:843-845`); buttons meet 46–49 px height and go full-width ≤900 px
(`index.css:701-707,5246-5251,3350-3353`); global `:focus-visible` + button
focus rules are strong (`index.css:427-430,728-731,10346-10351`); done/locked/
error are not device-gated, so mobile users can read outcomes; the draft-failure
banner is a proper `role="status"` (`:937`) and PreChecks poll/platform messages
use live roles (`PreChecks.tsx:648,670`); serialized draft queue + pre-submit
flush + pagehide keepalive (C8 fixes) are sound mechanics under C9-07-02's
missing *indicators*.

## FIXABLE_NOW (frontend-only; no backend or product decision needed)

- [ ] **C9-07-01 — Submit scroll/error visibility.** Don't scroll-to-top on the
      `submitting` transition (skip the step effect for `questions↔submitting`);
      on submit failure, scroll the error into view, give it `role="alert"`, and
      focus it. Disable option buttons + textarea while `step==="submitting"`
      (`AssessmentPage.tsx:887-929`).
- [ ] **C9-07-02 — Draft-save indicator.** Add Saving/Saved/Couldn't-save status
      beside the progress badge (`:854-871`), `aria-live="polite"`, driven from
      `enqueueDraftSave` (`:199-243`); after retries exhaust, say "answers are
      kept on this device" with a manual Retry button calling
      `flushPendingDraftSave` — drop "will retry automatically". Add `savedAt`
      to the scenario session write (`:918-921`) to match `:319-321`.
- [ ] **C9-07-03 — Radio semantics + labelled controls.** Real radio inputs
      (visually-hidden input + styled label) or `role="radiogroup"/"radio"` with
      `aria-checked` + arrow-key handling and roving tabindex; `fieldset/legend`
      per question; `<label htmlFor>` for scenario and typing textareas;
      `role="progressbar"` with `aria-valuenow/min/max` on the track (`:866-871`).
- [ ] **C9-07-04 — Typing/checks honesty + visibility.** Add a "Finish now"
      button enabled once the passage is fully typed; scroll the current
      character into view (`scrollIntoView({block:"nearest"})` on the current
      span); darken untyped text to ≥4.5:1 and hint text from `#8a948c`;
      replace the 1.4 s auto-advance with an explicit Continue (keep auto for
      system stage); make typing-complete copy conditional on the actual next
      step (pass `nextStep` into `PreChecks`); speed "passed" row only when
      `downMbps > 0`; visible step names + `aria-current` on stage dots; centre
      the stats panel.
- [ ] **C9-07-05 — Single device gate.** Delete the dead intro-mobile branch
      (`:680-724`); in the gate (`:461-507`) show a spinner + neutral eyebrow
      while `checking`, destructure/use `recheck` for a "Recheck this device"
      button, add `aria-live="polite"`; exclude `submitting` from the gate list.
- [ ] **C9-07-06 — Error screen recovery.** Add a Retry button re-running the
      load (or `location.reload()`), prefill sign-in with
      `/login?email=${encodeURIComponent(email)}` when present, demote "Back to
      positions" to secondary styling, add support mailto. Add a load timeout
      (`AbortSignal.timeout`) routing to this screen.
- [ ] **C9-07-07 — Loading screen.** Add `role="status"`/`aria-live` to the
      loading text, `aria-hidden` on the spinner, an `<h1 className="sr-only">`
      (or visible) heading, and neutral copy ("Loading…").
- [ ] **C9-07-08 — Locked copy (copy-only interim).** Reword to not assert
      review/unlock/email: e.g. "Your role assessment isn't available yet. If
      your application advances, it will unlock here." (True per-status copy
      needs the server to expose application status — not fixable-now.)
- [ ] **C9-07-09 — Count consistency.** Scenario prompt suffix "(Optional — not
      scored)"; badge "X of 4 multiple-choice answered"; intro chip
      "4 questions + 1 written (optional)" derived from config (`:781,863,906`).
- [ ] **C9-07-10 — Sticky bar + exits + focus.** Sticky bottom mini-bar on
      questions (progress + Submit) within the card; "Save and return to
      candidate portal" links on checks and questions steps; on step change,
      focus the new `h1` (`tabIndex={-1}`) in addition to scrolling; disable
      the "Answer all questions" helper's layout shift by reserving its space
      or rendering it as a status span; use `aria-describedby` on Submit.
- [ ] **C9-07-11 — Intro accuracy.** When `typingRequired`, add chip/note
      "Includes a 60-second typing test"; replace "2–3 minutes" with an honest
      range acknowledging download/install time variance; de-duplicate the blurb
      repeated in PreChecks lead.
- [ ] **C9-07-12 — Done screen guards.** Show the score sentence only when
      `maxScore > 0` (else generic submitted copy); render formatted
      `completedAt`; hide/reword the answers note on tech-only/no-assessment
      variants; make Return-to-portal the primary button.
- [ ] **C9-07-13 — CSS/responsive cleanup.** Merge the duplicate
      `.assessment-page-full` rules and drop inline wrapper/CTA styles
      (`:732,800-808`); hero image `alt="" aria-hidden` (decorative);
      `if (!config)` blank return (`:837`) → render the done branch; checks
      `SiteLayout` title always "Required technical check"; still `.spin` and
      honour reduced-motion in the smooth scroll (`:970`).
- [ ] **C9-07-14 — Contrast.** Darken typing todo text (`PreChecks.tsx:799`) and
      11.5 px hints (`:657,827`) to ≥4.5:1; darken submit-error text
      (`index.css:3244`) or lighten its tint.

## Not fixable now / needs a product or backend decision
- Touchscreen-laptop hard block (`deviceGuard.ts:81-84` `touchSeen`): whether a
  fine-pointer + hover device that merely taps once should pass is a gate-policy
  decision (see C8.06 TC-06); the missing recheck UI is fixable-now above.
- Per-status locked/done copy (C9-07-08/12) for Rejected/Hired: needs the load
  payload to expose application status separately from assessment status.
- Typing re-offer after refresh (C9-07-15): the server field exists; routing a
  typing-only pass through PreChecks when `typingRequired && !typingRecorded`
  is a flow decision (who may re-enter checks post-completion).
- Numeric score visibility on the done screen: deliberate in code; product call.
- Live visual verification of intro/questions/done at 1440/390 remains
  unverified — baseline screenshots capture only the loading state; re-shoot
  with a valid assessment link after fixes.
