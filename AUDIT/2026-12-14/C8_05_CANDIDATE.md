# C8.05 — Candidate portal shell/pages (CandidateLayout, Overview, Applications, Profile, Referrals)

**Verdict: PASS_WITH_ISSUES** — the shell, token gating, per-application next-step panel, and
happy-path counts are broadly correct, but Overview's "awaiting action" logic disagrees with the
Applications detail panel on decided and meeting-ready applications, the identity chip/welcome name
is inconsistent or absent on two of four pages, and error states are rendered as genuine zero states.
Findings are by code trace against the current Worker payloads (`candidateWorkflowView`
`workers-api/src/index.ts:2615-2688`, `candidateApplicationView:2691-2718`, statuses
`workers-api/src/schema.ts:17-23`); a logic-table enumeration of status × tech-check × assessment ×
meeting combinations was used to cross-check panel vs timeline vs Overview (backend-impossible
combinations, e.g. assessment `locked` while `available`, excluded). No browser/visual run.

## 1. Welcome name / identity chip

| Page | Name source | Verdict |
|---|---|---|
| Overview | `profile.fullName` → `applications[0].email` localpart → `"there"` (`CandidateOverview.tsx:107-110`); chip gets profile name + `applications[0].email` (`:134-135`) | ⚠️ see below |
| Applications | newest application's snapshot `fullName`/`email` (`CandidateApplications.tsx:313-314,322-324`) | ⚠️ snapshot ≠ profile name |
| Profile | live form state `form.fullName`, **no email prop** (`CandidateProfile.tsx:34`) | ❌ |
| Referrals | **no name/email props at all** (`CandidateReferrals.tsx:84`) | ❌ chip never renders |

- **Referrals never shows identity.** `CandidateLayout` only renders the chip when a name/email
  resolves (`CandidateLayout.tsx:43-46,66-73`), and Referrals passes neither (its API payload has
  no profile/email either, `workers-api/src/index.ts:3598`). This contradicts the layout's stated
  purpose ("recognized on every page", `CandidateLayout.tsx:24-28`).
- **Profile chip is unstable.** It is absent while loading (form starts `EMPTY`,
  `CandidateProfile.tsx:8,34`), disappears if the Full name field is cleared (no email fallback
  prop, although `GET /api/candidate/profile` returns `email`,
  `workers-api/src/index.ts:3472`, which the page ignores), and **changes live as the user types,
  before saving** (`candidateName={form.fullName}`).
- **Applications name can diverge from Overview/Profile.** Applications never fetches the profile;
  after a candidate renames themselves on Profile, Overview/Profile show the new name while
  Applications keeps greeting/chip from the newest application's stored snapshot
  (`applications[0]` is newest-first per `workers-api/src/repositories.ts:112-121`). With zero
  applications there is no name at all: chip hidden and subtitle reads "Welcome."
  (`CandidateApplications.tsx:320-326`), even if a profile name exists.
- **Email-fallback greeting differs from chip.** Overview fallback is the raw localpart
  (`email.split("@")[0]`, `CandidateOverview.tsx:108`), so `john_smith@…` greets "Welcome,
  john_smith" (lowercase, underscore), while `CandidateLayout` sanitizes to "john"
  (`CandidateLayout.tsx:43-46`). Zero-app + blank-profile fallback is "Welcome, there"
  (`CandidateOverview.tsx:108-109,147`) — grammatical but unlike any other page.
- ✅ Passes: skip-link → `#main-content` with `tabIndex={-1}` main (`CandidateLayout.tsx:50-52,96`);
  brand `alt="" aria-hidden` + labelled link (`:55-63`, prior duplication fixed); avatar initials
  handle `. _ -` separators (`:14-22`); no nested `<main>` remains (pages render `<div className="container">`
  inside the layout main).

## 2. Stat counts vs statuses

Overview cards (`CandidateOverview.tsx:111-116,164-181`): total = `applications.length`;
awaiting = `needsAction` filter; in-review = `New|Reviewing`; shortlisted = `Shortlisted`.

- **Cards overlap and cannot be reconciled.** Awaiting is a subset overlapping the other two: one
  `New` application with tech check pending renders 1 / 1 / 1 / 0 (total/awaiting/in-review/
  shortlisted); one `Shortlisted` awaiting assessment renders awaiting 1 **and** shortlisted 1.
  Nothing labels the overlap, so cards appear to sum beyond the total.
- **"In review" conflates two statuses the rest of the portal distinguishes.** `StatusBadge` labels
  `New` as "Received" and `Reviewing` as "In review" (`CandidateApplications.tsx:88-97`), and the
  timeline says New is "Waiting for the team to pick this up" (`:802-807`), yet the stat merges them.
- **Hired/Rejected are invisible on Overview.** No card or footnote exists; an account whose only
  application was rejected shows total 1 with every other statistic 0, explained only by the raw
  status word in Recent applications (`CandidateOverview.tsx:225`).
- **Recent rows use raw status, not portal labels.** `New` appears verbatim (`:216-231`) instead of
  "Received", and no date or next-step hint is shown. Every row links to the applications **list**
  (`:217-220`); the detail is internal state with no URL param (`CandidateApplications.tsx:353-368`),
  so selecting the 2nd/3rd recent application requires re-finding it in the list.
- **Next-step card shows only the newest awaiting application** (`awaitingAction[0]`,
  `CandidateOverview.tsx:116,183-199`), ordered by creation date, not urgency: a newer `New`
  application's tech check hides an older `Shortlisted` assessment. The remaining count appears
  only as the aggregate stat/welcome clause (`:148-153`).
- ✅ Passes: total matches Applications' own count label (`CandidateApplications.tsx:306-308`);
  "Shortlisted" counts exact current status; profile completeness uses the identical 12-field set
  on Overview (`CandidateOverview.tsx:117-127`) and Profile (`CandidateProfile.tsx:32`); stats are
  behind the loading gate (no zero-flash on Overview, `:139-144`).
- Referrals stats (`CandidateReferrals.tsx:88` vs backend `workers-api/src/index.ts:3591-3597`):
  total counts all referral rows (including `clicked`-status rows,
  `workers-api/src/schema.ts:224-227`), hired counts `status="hired"`, pending cents counts only
  hired-but-unpaid, paid counts `payoutStatus="paid"`. Internally consistent with the activity
  table below it; "Total referrals" therefore includes click-only rows. ✅ PASS with that note.
  Hardcoded "$40 to $100" copy (`CandidateReferrals.tsx:85`) currently matches backend constants
  (`workers-api/src/index.ts:2580-2581`).

## 3. Next-step consistency (Overview vs Applications panel)

Applications `NextStepPanel` order is decision → tech check → locked assessment → continue
assessment → meeting → completed → New/Reviewing (`CandidateApplications.tsx:469-546,548-762`),
and the backend makes tech check required for every application (`workers-api/src/index.ts:2660-2665`)
with assessment available only when `Shortlisted && techCheck completed`
(`workers-api/src/services/assessmentAccess.ts:2-7`). Overview `needsAction`
(`CandidateOverview.tsx:39-49`) does not mirror that order:

- ❌ **Decided applications are counted and prompted as actionable.** `needsAction` has no status
  guard: a `Rejected` (or `Hired`) application whose tech check was never completed counts as
  "Awaiting your action", appears in the welcome clause ("and 1 pending action"), and gets the
  next-step card ("Complete your technical check… Continue" → assessment URL,
  `CandidateOverview.tsx:183-199`). The destination then blocks tech-check token issuance for
  Rejected/Hired (`workers-api/src/services/techcheck.ts:53-56,144-164`), stranding the candidate.
  The detail panel correctly shows the decision instead (`CandidateApplications.tsx:473-512`).
- ❌ **Meeting-ready applications are invisible on Overview.** Tech-complete + assessment-complete
  (or not required) + meeting ready is the panel's primary "MEETING" state
  (`CandidateApplications.tsx:619-650`) but `needsAction` is false, so Overview shows no card and
  awaiting = 0. Overview's type doesn't even carry `meetLink`/`nextStep`
  (`CandidateOverview.tsx:8-22`), although the payload includes them for Shortlisted applications
  (`workers-api/src/index.ts:2710-2716`).
- ❌ **Track-`none` roles get a phantom "Continue assessment" panel.** For on-site/manual
  departments the backend returns `required:false, available:true` (when Shortlisted + tech done),
  `status:"not_started"`, `title:null`, 0 questions (`workers-api/src/index.ts:2621-2624,2666-2678`;
  `workers-api/src/services/assessments.ts:19,54-60`). The panel's continue branch checks only
  `assessmentUnlocked && !assessmentCompleted` — **not `assessmentRequired`**
  (`CandidateApplications.tsx:583-617`) — so it renders "Your role assessment… matched to this
  role", a "Continue assessment" CTA, and demotes the meeting to secondary "Also ready" text,
  blocking the meeting panel (`:619-650` unreachable in this state). The CTA destination does
  handle track-none gracefully (`AssessmentPage.tsx:133-134,471`), but the copy is wrong.
  Overview simultaneously reports no action for the same application.
- ✅ Passes: tech-check CTA and Overview CTA both correctly target the combined
  `/assessment` page, which hosts the technical check first
  (`CandidateApplications.tsx:529-534`; `AssessmentPage.tsx:124-125,501-515`); locked-assessment
  copy agrees between panel (`:548-581`) and backend gating; in-progress labels ("Continue your
  check") are consistent.

## 4. Timeline (`ApplicationTimeline`, `CandidateApplications.tsx:765-909`)

Most states agree with the panel (New/Reviewing awaiting, Shortlisted assessment-in-progress,
Hired all-complete). Three mismatches remain:

- ❌ **Meeting-ready note vs panel primary.** When a meeting exists, the "Next step" step is
  `current` with note "Meeting / next step is ready" (`:834-858`) even when the panel's primary —
  and the candidate's actual next action — is the tech check or continuing the assessment
  (meeting shown only as "Also ready", `:535-540,606-611`). Relatedly, "Shortlisted" reads
  **complete** in those states (`shortlistedCurrent` excludes `hasMeeting`, `:788-791,818-832`)
  while its sub-actions are still pending.
- ❌ **Two simultaneous "current" steps after status regression.** If an application with a
  completed assessment regresses to `New`/`Reviewing` (backend deliberately preserves completed
  rows off-Shortlisted, `workers-api/src/index.ts:2625-2638`), the panel correctly shows the
  completed-awaiting panel (`CandidateApplications.tsx:652-680`), but the timeline marks both
  "In review" (`:808-815`) **and** "Next step" (`:846-857`, via `checksComplete`) as current —
  two `aria-current="step"` items (`:879`).
- ⚠️ **Rejected ordering.** "Shortlisted" and "Next step" sit between "In review" and a completed
  "Decision", both as grey `upcoming` pills with lock icons; their labels do say "Not reached"
  (`:825-828,849-852`), but visually they are indistinguishable from genuinely pending future
  steps placed after a terminal outcome. Low severity.
- ✅ Passes: Received always complete with applied date; assessment-unlock note correctly reflects
  both backend gates (Shortlisted + tech complete); `New` with checks complete correctly keeps
  "In review" current.

## 5. Resume download

- ❌ **Profile "Saved CV" is a dead-end claim.** Profile shows the filename with a generic
  "Open application files" link to the applications list (`CandidateProfile.tsx:34`) — no specific
  application, ref, or download. The page ignores the API's `savedResume:{applicationId,filename}`
  (`workers-api/src/index.ts:3491-3506`; frontend reads only `data.profile`, `CandidateProfile.tsx:26`).
  For a profile-owned CV copy with no matching application the backend still claims the filename
  (placeholder carrier id, `workers-api/src/index.ts:3496-3504,3446-3469`) but no application in
  the list carries that file, and the empty-state text ("view the CV attached to each application
  from Applications", `CandidateProfile.tsx:34`) dead-ends for zero-application accounts.
- ⚠️ **PATCH can resurrect a claim GET suppresses.** `PATCH /api/candidate/profile` returns the raw
  profile row including `resumeFilename` (`workers-api/src/index.ts:3565`), and the page merges it
  straight into form state (`CandidateProfile.tsx:28`). In the legacy shared-reference case that
  the GET claim guard (`workers-api/src/index.ts:3465-3468`) would null out, saving any profile
  edit re-displays "Saved CV" until reload.
- ⚠️ **Application detail button edge cases** (`CandidateApplications.tsx:279-300,1062-1084`):
  the button renders on `resumeFilename` (`:1064`) but the handler silently returns when
  `resumePath` is falsy (`:280`) — a dead button in that (legacy) state; the label "Open Resume"
  (`:1072`) actually downloads an attachment (server `Content-Disposition: attachment`,
  `workers-api/src/index.ts:3687-3689`, plus `a.download` `:294`); failure is a generic `alert()`
  (`:298`) with no busy/disabled state during the fetch; the footprint "download" event fires
  before the blob is read (`:289-296`); object URL is revoked synchronously after `click()`
  (`:296`, browser-dependent risk, unverified).
- ✅ Passes: per-application download is owner-checked server-side with 404s for missing
  path/object (`workers-api/src/index.ts:3666-3699`); no-resume empty state in detail is clear
  (`CandidateApplications.tsx:1075-1083`); the payload's exposure of `resumePath` to the candidate's
  own browser (`workers-api/src/index.ts:2700,2707`) is unused by the UI beyond the truthiness gate.

## 6. Empty states (zero applications) and load errors

- ❌ **Applications header asserts zero during loading and error.** The subtitle
  ("Welcome. You have 0 applications. Tap an application…", `CandidateApplications.tsx:318-328`) is
  outside the loading ternary, so it flashes the wrong count/name-less greeting on every load, and
  the "Tap an application" instruction is meaningless at genuine zero. On fetch failure the error
  alert (`:332-337`) **and** the "No applications yet" empty card (`:344-352`) render together —
  contradictory.
- ❌ **Overview load failure is indistinguishable from genuine zero.** Only thrown/network errors
  set the alert (`CandidateOverview.tsx:84-85,158-162`); an HTTP 500 body (`{error}`) yields
  `applications: []` via the fallback (`:78-82`), rendering "0 applications / No applications yet"
  stats with no error. A failed profile fetch silently drops the completeness section (`:79,234`).
- ⚠️ **Genuine zero on Overview is otherwise handled** (stats 0, recent-empty with browse link,
  `CandidateOverview.tsx:208-214`) but duplicates the "Browse open roles" CTA at the bottom
  (`:257-262`) and shows "0 of 12 key details" completeness for the auto-created empty profile
  (`workers-api/src/index.ts:3394-3408`). Applications' genuine-zero card itself is good
  (`CandidateApplications.tsx:345-352`) apart from the subtitle above and the copy divergence
  "Browse jobs" vs "Browse open roles".
- ⚠️ **Referrals links empty state is blank.** The links list has no empty message
  (`CandidateReferrals.tsx:90`); after revoking the last link in-session the panel shows only its
  heading until reload re-creates the default link server-side
  (`workers-api/src/index.ts:3575`; `workers-api/src/repositories.ts:493-500`). Activity empty
  text is present (`CandidateReferrals.tsx:92`). ✅
- ✅ Loading states (spinners) exist on all four pages and Overview/Referrals hide statistics
  until loaded (`CandidateOverview.tsx:139-144`, `CandidateReferrals.tsx:87-88`).

## 7. Sign out

- ❌ **Four divergent implementations.** Applications is correct: it checks `res.ok`, and on
  failure (backend returns 503 when session revocation fails, `workers-api/src/index.ts:2120-2122`)
  keeps the token, shows an error, and allows retry (`CandidateApplications.tsx:261-277`).
  Overview (`CandidateOverview.tsx:95-105`), Profile (`CandidateProfile.tsx:29`), and Referrals
  (`CandidateReferrals.tsx:81`) ignore `!ok`/swallow errors and always clear `candidate_token` and
  redirect — while the server session and the HttpOnly cookie survive (the backend only sets the
  clearing cookie on the success path, `workers-api/src/index.ts:2125-2128`). The UI appears
  signed out (pages gate on localStorage) but the session remains valid; invisible to the candidate.
- ⚠️ **No busy/disabled affordance.** `CandidateLayout`'s button (`CandidateLayout.tsx:74-80`) has
  no disabled/busy prop; Applications guards internally via `signingOut` (`:214,262`) but the
  button still looks enabled, and the other three pages have no double-submit guard.
- ✅ Passes: every path removes `candidate_token` and full-reloads to `/login` (route exists,
  `artifacts/swiftjob-systems/src/App.tsx:236`); button is `type="button"` with visible text and
  `aria-hidden` icon.

## 8. Responsive

- ⚠️ **Sticky header squeeze at ~320–375px (code-evident, unverified visually).** The inner bar is
  fixed-height, no-wrap flex (`index.css:10456`); at ≤760px only `.cand-user-name` is hidden
  (`:10486`) — the "Candidate Access" brand pill (`:10460`), avatar, and Sign out button still
  compete for `100% − 48px`. Hiding the brand label (like the user name) is the obvious fix.
- ❌ **Mobile status-badge hide is dead CSS.** `@media (max-width:760px)` hides
  `.candidate-app-card .status-badge` (`index.css:8211-8213`), but `StatusBadge` renders Tailwind
  classes with no `status-badge` class (`CandidateApplications.tsx:99-105`). The long
  "Shortlisted - assessment unlocked" label therefore stays in the card at small widths instead of
  being hidden as designed.
- ⚠️ **Resume row cannot wrap.** `.resume-info` is a no-wrap flex row with no mobile rule and the
  text block has no `min-width:0` (`index.css:5079-5096`); long filenames squeeze/overflow at 320px.
- ⚠️ **Next-step panel stays a row on mobile** with 26px side margins (`index.css:6110-6122`) inside
  the detail card's padding, leaving ~170px body width at 320px; mitigated by full-width buttons
  (`CandidateApplications.tsx:439,487,529,603`). Low severity.
- ✅ Passes: nav wraps (`index.css:10465`); stat grids reflow (Overview `auto-fit` `:10473`,
  Referrals 2-col `:10060`); profile form and info grids go single-column (`:10067`, `:8217-8219`);
  referral table scrolls horizontally with `min-width:620px` head/rows (`:10065-10066`); link rows
  stack (`:10064`); Overview next-step button goes full-width ≤760px (`:10486`); Sign out inherits
  `.button` `min-height:46px` (`index.css:5246-5251`; the 36px `.button-sm` rule is scoped to
  `.site-shell`, `:7957-7961`, which the candidate shell is not). Nav links themselves are ~33px
  tall (`index.css:10466`) — below 44px guidance, minor.

## 9. FIXABLE_NOW

1. **Overview decision guard (§3).** In `needsAction` (`CandidateOverview.tsx:39-49`) return false
   for `Rejected`/`Hired` first, mirroring `NextStepPanel`'s decision-first order. One-condition fix.
2. **Gate Continue-assessment on required (§3).** `CandidateApplications.tsx:583`: add
   `workflow.assessmentRequired &&` so track-`none` Shortlisted applications fall through to the
   meeting/completed panels. Also gate `assessmentUnlocked` in `getWorkflowState` (`:180`) or the
   branch — either alone restores correct panel order.
3. **Surface meeting-ready on Overview (§3).** Add `meetLink`/`nextStep` to `OverviewApplication`
   (`CandidateOverview.tsx:8-22`; payload already carries them for Shortlisted) and treat
   Shortlisted + meeting-link as actionable (fix 1's guard keeps decided apps out). Show all
   awaiting applications or an "+N more" link instead of only `awaitingAction[0]` (`:116,183`).
4. **Identity parity (§1).** Referrals: fetch `/api/candidate/profile` (or add email/profile to the
   referrals payload) and pass `candidateName`/`email` (`CandidateReferrals.tsx:84`). Profile:
   store `data.email` from the GET and pass it as the `email` prop, and drive the chip from the
   loaded profile name rather than live form state (`CandidateProfile.tsx:26,34`). Applications:
   fetch the profile for the header name instead of `applications[0].fullName` (`:313-314,322-324`),
   or document snapshot naming as intentional. Overview: sanitize the email-localpart fallback the
   same way `CandidateLayout` does (`CandidateOverview.tsx:108`).
5. **Stat labels (§2).** Rename Overview "In review" card to "Received or in review" (or split
   New/Reviewing), add Hired/Rejected visibility (card or footnote), render Recent rows with the
   `StatusBadge` labels, and deep-link rows/detail via an `?app=` param read by
   `CandidateApplications` (removes the re-find hunt; also fixes browser-Back exiting the portal
   from detail view).
6. **Timeline single-current invariant (§4).** When `assessmentCompleted` (or checks complete
   beyond review), mark "In review" complete; make the "Next step" note/state follow the panel's
   primary action (tech/assessment before meeting) instead of meeting-presence alone
   (`CandidateApplications.tsx:788-791,834-858`).
7. **Error vs zero (§6).** Overview: check `appsRes.ok`/`profileRes.ok` and surface the alert
   instead of rendering zero stats (`CandidateOverview.tsx:78-85`). Applications: move the count
   subtitle inside the loaded branch (or suppress it while loading/error) and suppress the empty
   card when `error` is set (`CandidateApplications.tsx:318-352`). Referrals: add a links empty
   message (`CandidateReferrals.tsx:90`).
8. **Resume honesty (§5).** Profile: store `savedResume` from the GET; only claim a linkable CV when
   `applicationId` is a real id (link via fix 5's `?app=`), otherwise drop the "Saved CV" claim/link.
   Detail: gate the button on `resumePath` (show unavailable text if filename-only), relabel
   "Download resume", add busy/disabled + inline error instead of `alert()`, delay
   `revokeObjectURL` (`CandidateApplications.tsx:279-300,1064-1073`).
9. **Unify sign-out (§7).** Extract one logout used by all four pages following the Applications
   pattern (check `ok`, clear token/redirect only on success, surface error + retry) and add a
   `signOutDisabled`/busy prop to `CandidateLayout` (`CandidateLayout.tsx:74-80`).
10. **Responsive CSS (§8).** Hide `.cand-brand-label` at ≤760px (with `.cand-user-name`,
    `index.css:10486`); fix the dead mobile badge selector (add `status-badge` to `StatusBadge` or
    retarget `:8211`); allow `.resume-info` to wrap with `min-width:0` on its text block
    (`index.css:5079-5096`); stack `.next-step-panel` at ≤760px (`index.css:6110-6122`).

## 10. Not fixable now / operator-owned / unverified

- **Profile-owned CV download endpoint.** A CV with no carrier application cannot be downloaded
  through any existing route (only per-application resume exists,
  `workers-api/src/index.ts:3666-3699`); a profile-resume download route is a small backend
  addition, after which fix 8 can offer a real download instead of a link.
- **Awaiting-action priority ordering** (fix 3) is a product decision: newest-first vs
  assessment-before-tech-check vs Shortlisted-first. Needs an owner call, then a one-line sort.
- **Visual responsive confirmation.** Header squeeze, resume-row overflow, and synchronous
  `revokeObjectURL` behaviour (§5, §8) are code-evident risks; confirm at 320/375px in a real
  browser before/after the CSS fixes. No frontend tests exist for these components to extend.
- **Residual cookie session after failed server revoke (§7)** is fixed UI-side by fix 9; the
  underlying cookie-clearing-on-503 behaviour is worker-side (`workers-api/src/index.ts:2120-2128`)
  and out of this frontend pass.
