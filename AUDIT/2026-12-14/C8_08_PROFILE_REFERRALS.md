# C8-08 — CandidateProfile + CandidateReferrals + ReferralPage audit

- **Date:** 2026-12-14 · **Mode:** read-only (no source edits; this report is the only file written)
- **Primary files:** `artifacts/swiftjob-systems/src/pages/CandidateProfile.tsx` (35 lines, `:34` is one mega-line),
  `…/CandidateReferrals.tsx` (95), `…/ReferralPage.tsx` (628)
- **Backend traced:** `workers-api/src/index.ts` (profile GET/PATCH `:3362-3570`, candidate referrals `:3572-3632`,
  public referral GET/visit/click/reveal `:3752-4026`), `workers-api/src/repositories.ts:425-595`,
  `workers-api/src/services/referrals.ts:428-464`, `…/services/storage.ts:127-129`, `…/services/applications.ts:19-36`
- **Adjacent consumers checked:** `components/NextStepFlow.tsx` (354), `components/CandidateLayout.tsx`,
  `pages/CandidateReferralLanding.tsx` (`/r/:code`, the actual target of candidate links),
  `pages/JobPage.tsx:499,587` (`?ref=` → apply), `pages/CandidateOverview.tsx:117-127,234-255` (duplicate completeness),
  `pages/CandidateApplications.tsx:453-467` (NextStepFlow with trusted in-payload roomLink — different trust path).
- **Prior-cycle baseline:** CYCLE4_03/CYCLE4_05 flag the profile-CV claim and the absent 425 handling.
  The 425 client is **now implemented** (see §3.3); several residuals remain.

## Verdict summary

| Area | Verdict |
|---|---|
| Profile fields + validation | Works; server caps are the real gate. Completeness is misleading (equal-weight 12, no CV, counts unsaved typing). |
| Saved CV lifecycle | Mostly fixed (profile-owned copy, seed/reseed, apply-time object check) — one live false-claim path remains (orphaned profile-owned object). No upload/replace/remove/download from Profile. |
| Referral link CRUD | Create/list/revoke work, but **revoking the auto-created default link is undone on next load** (new default code silently minted), duplicates unlimited, no edit. |
| Referral stats/rewards | Server math is consistent; labels collide ("Pending rewards" stat ≠ row "pending" payout). Stats count attributed applications only, never link clicks. |
| Sharing | Copy-only. No native share, email/WhatsApp/LinkedIn, or QR; URL is visually truncated and not in a selectable input. |
| ReferralPage + 425 reveal | **425 handling now correct in the common paths** (bounded 3-attempt retry, `retryAfterSeconds`/`Retry-After`, cancellable sleep, no-click re-anchor). Residuals: global per-code anchor, dead server-field branches, shared rate limiter, no abort/timeout anywhere. |
| Empty/error states | Weak across all three pages: no retry affordance anywhere; a failed profile load renders a *blank editable form* that can overwrite saved data. |

## 1. CandidateProfile (`/candidate/profile`)

### 1.1 Fields inventory

12 editable fields (`CandidateProfile.tsx:7-8,32,34`): fullName, phone, country, city, timezone, address,
linkedinUrl, portfolioUrl, headline, skills, experienceSummary, education. Server schema
(`index.ts:2561-2574`) caps: phone ≤40, country/city/timezone ≤100, address ≤240, headline ≤180,
skills ≤2000, experienceSummary ≤5000, education ≤500; LinkedIn/portfolio must be `http(s)` URLs
(`httpUrl`, `index.ts:704`) or `""`. Client enforces only `fullName` (`required`, `:34`) and native
`type=url` — every other limit surfaces only as a server 400 message after submit.

- Application-only fields (`yearsExperience`, `englishProficiency`, `noticePeriod`, `expectedSalary`,
  `earliestStartDate`) exist in `applicationDefaults` (`index.ts:3474-3490`) and are merged by JobPage
  (`JobPage.tsx:323-351`), but are **not editable on Profile** — so "complete profile" ≠ complete application prefill.
- Seeding (`index.ts:3394-3408`) copies latest application into profile fields (incl.
  `relevantExperience → experienceSummary`); `headline` and `address` have no application source and always seed empty.
- Country select: hard-coded 46-entry list (`:10`) with legacy off-list values preserved by prepending (`:30`), but no
  free-text "Other" entry — a candidate in an unlisted country cannot newly pick theirs. Timezone select uses
  `Intl.supportedValuesOf("timeZone")` (`:11-21`); on engines without it the list is just the current value + blank (`:31`).

### 1.2 Completeness

`completenessHint` (`:32`) counts non-empty among the same 12 fields, fullName ≡ address ≡ headline in weight.
Problems:

1. **Saved CV excluded** — the page can announce *"Profile complete"* while the candidate has no CV, though applying
   requires a CV or the saved one (`index.ts:855-857`). Same flaw duplicated in `CandidateOverview.tsx:117-127`.
2. **Counts unsaved typing** — derived from live `form` state, so typing (before Save) inflates the count shown;
   Overview counts server-saved values. The two pages can disagree.
3. **No missing-field list and no progress bar on this page** (Overview has one, `CandidateOverview.tsx:246-253`,
   itself `aria-hidden` with no `progressbar` role/value). The hint (`:32`) tells the user *how many*, never *which*.
4. Profile is seeded from the latest application on first GET (`index.ts:3394-3408`, a mutating GET), so a fresh
   applicant often reads e.g. "9 of 12" with headline/address/linkedin blank through no action of their own.

### 1.3 Saved CV

Lifecycle (server `index.ts:3362-3506`, storage `storage.ts:127-129`):

- Seed/reseed: first application *with* a resume (`:3370-3372`) is copied to a profile-owned `resumes/profile-…`
  object (`duplicateForProfile`) when the profile has none (`:3377-3414`); legacy shared-path profiles are migrated
  to their own copy on read (`:3419-3442`). Copy failure falls back to the carrier path and retries next read (`:3384-3391`).
- Claim suppression: `resumeFilename` is returned only if a carrier application matches by path **or** the path is
  profile-owned (`:3443-3469`), and `savedResume` (consumed by JobPage) mirrors that (`:3491-3506`, nil-UUID placeholder
  when no application survives). Apply-time reuse re-verifies the R2 object and falls back / 404s cleanly
  (`index.ts:872-912`); the new application gets its own copy (`applications.ts:24-31`). This closes the CYCLE1–4 CV items.
- **Residual false claim (MEDIUM):** a profile-owned path is claimed purely by prefix (`:3446-3468`) with no object-existence
  check. If that R2 object is deleted/lost, Profile shows "Saved CV" forever and JobPage offers it, while seeding never
  re-runs (`!profile.resumePath` is false) — only the apply POST discovers it (404 "no longer available"). GET should
  verify existence (as apply does at `:881`) or clear claim+path and re-seed.
- **PATCH returns the raw DB row** (`index.ts:3564-3565`) bypassing the GET suppression logic; the client merges it
  verbatim (`CandidateProfile.tsx:28`). Edge: a just-saved response can display a `resumeFilename` GET would suppress.
  The client also sends `resumeFilename` back in the PATCH body (`:28`); Zod silently strips it (not in schema) — harmless but confusing.
- **No CV management on Profile:** no upload/replace/remove/download — only filename + a generic
  `Link href="/candidate/applications"` labelled "Open application files" (`:34`). For a profile-owned CV whose carrier
  applications were all deleted, that link leads to an empty list; the file itself is downloadable only per-application
  (`CandidateApplications.tsx:1064-1074`). The no-CV empty state copy (`:34`) is otherwise good.

### 1.4 Load / save / error states

- Load failure (`:26`): error alert shows, but `loading` flips false with `form = EMPTY` — the **blank editable form
  renders**, and Save would PATCH blanks over the real profile (only `fullName required` prevents the worst case).
  No retry button; recovery = manual page refresh. Same pattern analysis for Referrals (§2.5).
- Save (`:28`): `await res.json()` unguarded before the `!res.ok` check — a non-JSON 500 throws a raw
  `SyntaxError` message ("Unexpected token…") into the alert. Inputs stay enabled during `saving`
  (only the button is disabled), so keystrokes during the in-flight PATCH are overwritten when the response lands (`setForm`).
  No dirty-state/navigation guard; Save is enabled with zero changes.
- 401 handling (`:26`): clears token and hard-redirects `window.location.href = "/login"` — no "session expired, sign in again"
  message, no return-to-profile. No `cancelled` flag / `AbortController` on the effect (`:26`), so state can set after unmount.
- Logout (`:29`) and the verified-email note ("Your email is verified through your sign-in", `:34`) correctly follow the
  repo rule: profile is seeded only from the *verified* session email (`index.ts:3364`), never from an unverified application email.

## 2. CandidateReferrals (`/candidate/referrals`, account links `/r/:code` → `SJREF-…`)

### 2.1 Link CRUD

- **Create** (`CandidateReferrals.tsx:48-58`, `POST index.ts:3605-3618`): optional job dropdown (public `GET /api/jobs`
  mapped at `:43`); server 400s an unknown slug. `saving` guard prevents double-submit. But there is **no dedupe and no cap**:
  repeated creates for the same role mint unlimited active codes (`repositories.ts:475-491`, codes `SJREF-[A-Z0-9]{8}`).
- **Default-link resurrection (MEDIUM):** every GET calls `ensureDefaultReferralLink` (`index.ts:3575`,
  `repositories.ts:493-500`), which mints a fresh any-position link if none is active.
  Revoking the default link (`:65-79`) removes it locally, but the **next page load silently creates a new default code**.
  Revocation of the general link therefore appears to work yet never sticks — the old code dies, a new one appears unexplained.
- **Revoke** (`:65-79`, `DELETE index.ts:3620-3632`, `repositories.ts:509-520`): `window.confirm`, soft-deactivate scoped to
  owner+code (correct ownership check), 404 if already gone. UI has no per-row pending state (button stays live during the
  request), no success feedback, and a 404 leaves the stale row on screen with only the top alert.
- **No edit/rename** of links exists (only create/revoke) — acceptable if intended, but then duplicate cleanup relies on revoke-all.
- List shows `jobTitle` + reward + truncated URL (`:90`); link rows carry no created-date (server sends none for links, `index.ts:3583-3589`).

### 2.2 Stats and rewards

Server totals (`index.ts:3591-3597`): `total` = attributed referral rows; `hired` = `status==='hired'`;
`paidCents` = Σ reward where `payoutStatus==='paid'`; **`pendingCents` = Σ reward where hired && !paid**.
UI cards (`CandidateReferrals.tsx:88`): Total referrals / Verified hires / Pending rewards / Paid rewards. Issues:

1. **Terminology collision:** an `applied` referral row displays "$40 · pending" (`:92`, raw `payoutStatus`) while the
   "Pending rewards" card shows $0 until hire — the same word means two different money states on one screen.
2. **Stats count applications, not engagement:** rows are created only when a referred candidate *applies*
   (`attachApplication`, `repositories.ts:566-594`; self-referral blocked `:575`, deduped per link+email+job `:577-582`).
   The `/r/:code` landing (`CandidateReferralLanding.tsx:9`) records **no click/visit**, so a heavily-shared link with
   zero applications shows all-zero stats indistinguishable from an unused link.
3. Reward display: per-role `rewardCents` or a "$40–$100 depending on the role" range (`:12-17`, server
   `candidateReferralReward` `index.ts:2583-2591`); on apply the reward is clamped 4000–10000 with a 4000 floor when the
   job has none (`index.ts:960`, `repositories.ts:590`) — so the range's low end is exactly what a no-reward-role referral earns. Honest, but unstated.
4. `money()` rounds cents/100 (`:11`); non-round configured rewards display rounded while the table row uses the same helper — consistent, minor.
5. Admin enforces hired-before-paid (`repositories.ts:554-555`, schema `index.ts:4256-4261` statuses applied/hired/rejected × pending/paid),
   so `paidCents` can never include a non-hired row. The candidate table (`:92`) shows raw `jobSlug` (not title), raw `status`,
   raw `payoutStatus`, and the owner's copy includes each referred candidate's **email**; `createdAt` is in the type (`:9`) but never rendered.
   The public link endpoint correctly leaks nothing about the owner (`index.ts:2595-2613`, comment `:2593-2594`). ✔

### 2.3 Sharing

Copy-only (`:60-63`): `navigator.clipboard.writeText(row.url)`, "Copied" label for 1800 ms. Gaps:

- No `navigator.share`, no mailto/WhatsApp/LinkedIn share links, no QR — despite the page's sole purpose being sharing.
- URL renders in a `<code>` with CSS ellipsis truncation (`index.css:5927` `overflow:hidden; text-overflow:ellipsis`) and is
  not a selectable input; the failure copy "Select the link and copy it manually" (`:62`) is hard because the visible text is cut off.
- Copied-timer bug: each copy sets a new `setTimeout` without clearing the previous (`:61`) — copying link B within 1.8 s of
  link A gets its "Copied" label cleared early by A's timer (state is keyed by code, timer is not).
- Copy failure sets the global top alert (`:62`) which is never cleared by a later successful copy; success clears error only on create/revoke paths.

### 2.4 Empty / error states

- Activity empty state is good ("No one has applied through your links yet", `:92`) but offers no next step.
- **Links empty state is missing:** after revoking the last link the list area renders blank (`:90`) with no explanation —
  compounded by §2.1 resurrection on next load.
- Jobs dropdown: a failed `/api/jobs` fetch degrades silently to `{jobs:[]}` (`:43`) — the select shows only
  "Any open position" with no hint roles failed to load; a network rejection instead trips the whole-dashboard error (`:44`).
- Load failure (`:31-46`): generic alert, no retry; `setTotals(data.totals ?? totals)` (`:36`) falls back to the stale
  initial closure (zeros). Create/revoke parse `res.json()` unguarded (`:53,73`) — same raw-SyntaxError-to-user issue as Profile.
- 401 → hard redirect to `/login` (`:33`), no expiry message (same as Profile). No effect cancellation (`:39-46`).

## 3. ReferralPage (`/referral/:code`, admin-issued `SJ-…` briefings — a *different* namespace from §2's `SJREF-…`)

### 3.1 Load, content, empty/error states

- Code parsed from `window.location.pathname` and upper-cased (`:72-74`), ignoring the wouter `:code` param (App route
  `App.tsx:265`). Works under the current base, but trailing-slash/encoded forms are fragile (single `/\/$/` strip).
- Loading (`:320-338`) and error (`:340-366`) shells are clear; 404 gets its own message (`:249-250`), other failures a
  generic one, and JSON parse failures are mapped (`:306-308`). But a network rejection surfaces the browser's raw
  `err.message` ("Failed to fetch", `:305-309`), there is **no retry button** (only `mailto:` support, `:359-361`), and no home link.
- Content sections render only if title/body non-empty (`renderSection :411-443`); with sparse admin content the page
  degrades to hero + support block + sidebar, with an empty interpolated intro paragraph (`:479-487` renders `""` → empty `<p>`).
- Visit tracking (`:289-300`): two attempts 1.5 s apart, but only network rejections retry — HTTP errors resolve and are ignored.
  Jobs matching for the apply fallback (`:263-285`) is title-based fuzzy matching (exact → substring) against public `/api/jobs`.

### 3.2 Continue / CTA behaviour

- `handleContinue` (`:393-409`): fires `trackEvent("referral_start")` **before** the click POST succeeds (`:395`) — the
  CYCLE1/CYCLE4 analytics overcount residual persists (close-and-reopen the flow re-fires it; only the in-flight `tracking`
  flag guards). `recordClick` is best-effort (`:123-144`, status never inspected) and the handler proceeds via
  `try/finally` (`:398-403`) whether or not the anchor was recorded — which is precisely why the 425 re-anchor (§3.3) matters.
- CTA resolution (`:379-383`): flow if `nextStep.hasRoomLink`; else direct `meetingUrl`; else matched-job apply link; else
  `/candidate/applications`. The last fallback is a login wall for an unauthenticated recipient — the comment at `:380-381`
  acknowledges avoiding it only when a job match exists.
- Server strips `meetingUrl` from the GET payload whenever a room link exists (`index.ts:3781`, rationale `:3762-3769`) and
  strips room/background URLs from content (`:3770-3774`); the page payload carries `hasRoomLink` + empty `roomLink`
  (`:3788-3795`). GET disclosure remains fixed. ✔
- Legacy mismatch: the click endpoint records a "blocked" footprint for mobile clicks not marked apply-fallback
  (`index.ts:3917-3926`) and returns `allowed` (`:3953`), but this page now proceeds on **all devices** (`:396-397` comment)
  and ignores `allowed` — mobile users who entered the flow are still logged as blocked for admin follow-up. Intended-as-signal or stale semantics, it is undocumented at the call site.
- `ReferralData.meetingUrl` (`:40`) is the only GET field consumed exactly as designed; there is no consumer-less
  `hasMeetingUrl` (that C3 item is gone from the payload). ✔

### 3.3 Rewards/reveal — the 425 contract (server `index.ts:3971-4026`, client `:158-238`, `NextStepFlow.tsx`)

Server: if `delaySeconds > 0` (always 5–300 clamp, default 12 — `services/referrals.ts:460-462`) and a referral exists,
reveal requires `now − lastClickedAt ≥ delay`; otherwise **425** with `{success:false, error, retryAfterSeconds}` body and a
`Retry-After` header (`index.ts:3997-4010`). Missing/unparseable anchor ⇒ `retryAfterSeconds = delaySeconds` (full delay).
Success returns `{roomLink}` and records `roomRevealed` (`:4014-4021`).

Client `fireReveal` (`ReferralPage.tsx:158-238`) — **the CYCLE4 dead-end is fixed**:

- Bounded loop: max 3 reveal POSTs (`MAX_REVEAL_ATTEMPTS :26`); only 425 retries, anything else returns `""` → NextStepFlow error UI (`:187`).
- Delay parsing: body `retryAfterSeconds` → `Retry-After` header → configured delay → 1, clamped 1–300 s (`:193-214`); reported
  to NextStepFlow for the "Room opens in Ns" countdown (`:231`, `NextStepFlow.tsx:80-97,331-335`).
- Cancellable sleep: `waitForReveal`/`cancelRevealSleep` + token ref (`:85-121`); flow-close and unmount cancel the wait so no
  stray POST fires after close (`:104-111`, `:613-619`). In-flight POSTs have no `AbortController` (no timeout/abort anywhere in the three pages).
- **No-click re-anchor:** if the server signals no anchor *or* `retryAfterSeconds ≥ configuredDelaySeconds` (the exact
  signature of a missing `lastClickedAt`, `:216-229`), it re-POSTs `/click` once, then waits the full delay and retries.
  Normal path: Continue-click anchors at T0, NextStepFlow counts down D, reveal at T0+D passes first try.
  Failed-anchor path costs ≈2D total (flow D + re-anchor D) but succeeds instead of dead-ending. ✔
- Manual "Try again" (`NextStepFlow.tsx:166-182`) starts a fresh bounded loop with no full recountdown — and can re-anchor on its first 425. ✔

Residuals:

1. **Anchor is global per code, not per visitor** (`lastClickedAt` on the referral row): any holder's Continue click resets
   everyone's wait; a stale click from an earlier holder lets a new visitor reveal instantly *if* their own click POST failed.
   Carried over from CYCLE4; server-side per-visitor/session anchoring is still absent.
2. **Dead contract branches:** the client checks `clickRequired`/`requiresClick`/`reason` fields (`:216-221`) that the server
   never sends (body is only success/error/retryAfterSeconds, `index.ts:4001-4010`). Detection effectively rests solely on the
   `atFullDelay` heuristic. Works today, drifts silently if the server's missing-anchor value ever changes.
3. **Heuristic false-positive:** if an admin lengthens `delaySeconds` between GET and reveal, remaining time can exceed the
   client's stale configured delay, triggering a re-click that *resets* the anchor and burns attempts; with long delays the
   3-attempt budget can exhaust into the error screen (recoverable via Try again). Retry is also clamped to ≤300 s client-side.
4. **Shared rate budget:** visit + click + reveal all share `referralClickLimiter` 20/15 min/IP (`index.ts:409-414`).
   A 429 on reveal is non-retryable in `fireReveal` (returns `""` immediately, `:187`); a 429'd re-anchor click is silently
   ignored and `anchorClickRecorded` is already true, so the loop waits full delays against a missing anchor until exhausted.
   Manual retries burn the same budget. Shared-IP households hit this first.
5. Countdown display: after a 425-driven wait completes inside `fireReveal`, `retryAfterSeconds` in NextStepFlow ticks to 0
   and can show "Room opens in 0s" until the result lands (`NextStepFlow.tsx:87-97`); cleared on success/error (`:138,150,171`). Cosmetic.
6. Direct-curl bypass remains by design: anyone holding the code can POST `/click`, wait D, POST `/reveal` (the code is the
   bearer credential). The server gate enforces pacing, not identity — unchanged from CYCLE3/4, documented here for completeness.

### 3.4 NextStepFlow interplay (shared component)

`NextStepFlow` waits `config.delaySeconds` (min 1, default 12 if falsy — `:75`), then calls `fetchRoomLink` exactly once
(`fetchedRef`, `:133-154`), guards against showing "ready" with an empty link (`:143-146` → error), and surfaces the 425
countdown in both waiting and error phases (`:294-298`, `:331-335`). Good. Note the other consumer,
`CandidateApplications.tsx:453-467`, passes `roomLink` **in config** (authenticated, Shortlisted-gated server-side) with no
`fetchRoomLink` — no 425 path there, and the link ships in the candidate payload by design. Not a ReferralPage defect.

## 4. Cross-cutting

- Token handling is copy-pasted in all three pages (`localStorage.candidate_token`, hard `window.location.href="/login"` on
  missing/401) with no shared hook, no expiry messaging, no return URL. Logout likewise duplicated (`CandidateProfile.tsx:29`, `CandidateReferrals.tsx:81`).
- No fetch timeouts/aborts and (Profile/Referrals) no effect cancellation anywhere in scope; slow networks hang spinners indefinitely.
- Error alerts render server `data.error` strings verbatim on save/create/revoke — fine, but unguarded `res.json()` turns
  infra HTML errors into raw parser messages (Profile `:28`, Referrals `:53,73`).
- No component tests cover these three pages (no `*.test.*`/spec for them in `artifacts/…/src`); behaviour is guarded only by
  manual/runtime smoke scripts (`AUDIT/runtime/referral-regression.mjs` covers API-level referral flows, not this UI/425 loop).
- File hygiene: `CandidateProfile.tsx:34` and `CandidateReferralLanding.tsx:9` are single mega-lines — every finding above
  points at the same line, which makes review/diff expensive.

## FIXABLE_NOW

Exact, scoped edits (not applied — read-only cycle), priority order:

1. **[MEDIUM · S] Verify profile-owned CV object on GET; clear+reseed when missing.**
   `workers-api/src/index.ts:3446-3469,3496-3505`: `getObject(profile.resumePath)` before claiming `resumeFilename`/`savedResume`;
   if null, null the profile path (or fall through) so the seed copy at `:3377-3414` can re-run — mirrors the apply-time check at `:881`.
2. **[MEDIUM · S] Stop the default-link resurrection.** `workers-api/src/index.ts:3575` + `repositories.ts:493-500`:
   only `ensureDefaultReferralLink` when the owner has *never* had a link (e.g. no rows at all incl. inactive), or drop auto-create
   and let the UI's links-empty state (add one at `CandidateReferrals.tsx:90`) offer "Create link". Revoking the default must stick.
3. **[MEDIUM · S] Don't render an editable blank profile after load failure.** `CandidateProfile.tsx:26,34`:
   track a `loadFailed` state; on error show the alert + Retry button (re-run the GET) and keep the form hidden, instead of
   rendering `EMPTY`. Same retry affordance for `CandidateReferrals.tsx:44-45` (reload links) and `ReferralPage.tsx:340-366` (Retry + Home alongside mailto).
4. **[MEDIUM · S] Align 425 contract explicitly.** `workers-api/src/index.ts:4001-4010`: add `requiresClick:true` (or `reason:"no_click"`)
   to the missing-anchor 425 body so the client's primary branch (`ReferralPage.tsx:216-221`) is live and `atFullDelay` becomes a
   fallback, not the mechanism. Optionally stop counting reveal POSTs against the shared 20/15 min `referralClickLimiter` (`:409-414`) or exempt 425 retries.
5. **[LOW · S] Guard JSON parsing + disable inputs while saving.** `CandidateProfile.tsx:28`, `CandidateReferrals.tsx:53,73`:
   `await res.json().catch(()=>({}))` before reading `data.error`; add `disabled={saving}` to profile inputs (`:34` form) so in-flight edits aren't clobbered.
6. **[LOW · S] Honest completeness.** `CandidateProfile.tsx:32` (and `CandidateOverview.tsx:117-127`): count/weight only saved
   values, include saved-CV presence, list the missing field names, and add a real progressbar (`role="progressbar"`, aria-valuenow) on Profile to match Overview.
7. **[LOW · S] Sharing basics.** `CandidateReferrals.tsx:60-63,90`: render the URL in a readOnly `<input>` (selectable, untruncated on focus),
   clear the previous copy timer before setting a new one, clear `error` on successful copy, and add a `navigator.share` button
   (feature-detect) — WhatsApp/email links optional.
8. **[LOW · S] Clarify referral money labels.** `CandidateReferrals.tsx:88,92`: rename the card to "Hired rewards awaiting payment"
   (or also add applied-count), and render the activity table's role via the server-enriched title (add `jobTitle` to the candidate
   GET `index.ts:3598`, as the admin endpoint already does at `:4266-4269`) + a humanised status/payout label. Include `createdAt` date.
9. **[LOW · M] Per-visitor reveal anchor (server).** `index.ts:3985-4012`: key the anchor to a visitor/session token issued at
   visit/click time instead of the shared `lastClickedAt`, so one holder's click can't extend (or satisfy) another's wait.
   Until then, at minimum document the global-anchor semantics at both endpoint and `fireReveal` (`ReferralPage.tsx:148-157`, already partly done).
10. **[LOW · S] Mobile "blocked" footprint semantics.** `index.ts:3917-3926` vs `ReferralPage.tsx:396-397`: either stop recording
    `blocked` when the client proceeded into the flow (new `path` value), or rename/document it as "mobile attempted" so admins don't chase non-blocked candidates.
11. **[LOW · S] Dedupe/cap candidate links (optional).** `repositories.ts:475-491` / `POST index.ts:3605-3618`: return the existing
    active link for the same owner+jobSlug (idempotent create) or enforce a sane cap — prevents list clutter from repeated taps.

*End of C8-08. No source files were modified in this cycle.*
