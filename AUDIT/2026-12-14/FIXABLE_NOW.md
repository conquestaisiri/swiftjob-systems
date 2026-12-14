# C8_13 — Fixable now (frontend-only, no backend/product decision needed)

Companion to `C8_13_DEAD_ENDS.md`. Each item maps to a finding ID there.
"Fixable now" = single-purpose frontend change using existing routes/APIs.
Not listed: F7 translation coverage (needs translated copy per language — do not
machine-fill dictionaries), F5 *enabling* Turnstile in prod (ops decision; only the
failure-degradation fix below is listed).

## Checklist

- [ ] **F1 — Hash-scroll restoration.** Add a mount/location effect (LandingPage +
      JobPage or SiteLayout) that, after render, scrolls to `location.hash` target
      when present (`#process`, `#contact`, `#apply`); skip the scroll-to-top in
      `SiteLayout.tsx:114-117` when a hash is present. Optionally convert footer/nav
      `/#process`/`/#contact` anchors to wouter `Link href="/#process"` once the
      effect exists. Re-test: `/for-employers` → Talk to us lands on the contact
      form; shared `/careers/<slug>#apply` lands on the form.
- [ ] **F2 — Link category pages in-app.** Render the existing dead LandingPage
      category cards (`LandingPage.tsx:47-72` + `departmentCounts:142`), and/or link
      the department name on JobPage (`JobPage.tsx:704,924`) and the CareersPage
      department filter to `/careers/category/<slugified>` when ≥3 roles (same
      threshold logic CategoryLanding already uses). Delete the code if cards stay
      unshipped.
- [ ] **F3 — Referral fallback target.** In `ReferralPage.tsx:383`, fall back to
      `/careers` (public) instead of `/candidate/applications` when no job match,
      and disable/hold Continue until the jobs match resolves (or label it
      "Browse open roles" in that state).
- [ ] **F4 — Success-page guard.** In `ApplicationSuccess.tsx`, when `id`/`email`
      params are absent, render a "no application referenced" notice with
      `/careers` + `/login` exits instead of the received-confirmation hero.
- [ ] **F5 — Turnstile degradation.** `lib/turnstile.tsx:30-53`: add `script.onerror`
      + a timeout that resolves the loader; on failure, surface a visible
      "security check could not load — use password sign-in / try again" state and
      stop hard-disabling the CandidateLogin submit (or auto-switch hint to the
      Password tab, which needs no widget).
- [ ] **F6a — Retry buttons.** CareersPage load-error (`CareersPage.tsx:476-481`),
      CategoryLanding load-error (`CategoryLanding.tsx:399-407`), CandidateOverview
      error (`CandidateOverview.tsx:158-162`), CandidateReferrals error
      (`CandidateReferrals.tsx:86`): add a Retry button re-running the existing fetch.
- [ ] **F6b — False-empty states.** CandidateApplications: suppress the
      "No applications yet" empty state while `error` is set
      (`CandidateApplications.tsx:332-352`). CandidateOverview: treat non-ok
      responses as errors instead of zeroed stats (`CandidateOverview.tsx:78-85`).
- [ ] **F6c — Profile overwrite guard.** CandidateProfile: on load failure, do not
      render the editable form (render error + Retry) — `CandidateProfile.tsx:26,34`.
- [ ] **F8 — Real href for room trigger.** `CandidateApplications.tsx:435`:
      replace `href="#"` with a button (modal already opens via click handler) or a
      non-navigating `href` to the applications route with the same handler.
- [ ] **F9a — Footer LinkedIn.** Point `SiteFooter.tsx:86` at the real LinkedIn URL
      or remove the span.
- [ ] **F9b — Privacy-policy anchors.** Link "privacy policy" text in
      `CareersPage.tsx:600` and `JobPage.tsx:1486` to `/privacy`; add a mailto in
      NextStepFlow error copy (`NextStepFlow.tsx:290-293`) reusing the existing
      support/href passed via copy props.
- [ ] **F10 — Signed-in login redirects.** CandidateLogin: if `candidate_token`
      exists, redirect to `/candidate` (mirror AdminLogin → `/admin`, `AdminLogin.tsx:68`).
      LandingPage: make Sign-in links token-aware like SiteLayout
      (`LandingPage.tsx:230,261,579` vs `SiteLayout.tsx:184`).
- [ ] **F11 — Verify race + token scrub.** CandidateVerify: `clearTimeout` the
      redirect when the applications button is clicked (or drop the timer and rely
      on the button); `history.replaceState` to strip `?token=` from the URL after
      redemption (`CandidateVerify.tsx:44-55`).
- [ ] **F12a — No blank gates.** CandidateProfile/Referrals/Applications: render a
      loading shell instead of `null` while the token-redirect effect runs
      (`CandidateProfile.tsx:33`, `CandidateReferrals.tsx:83`,
      `CandidateApplications.tsx:302-304`).
- [ ] **F12b — JobsAdmin 401 bounce.** Reuse `isUnauthorized` +
      `handleAdminUnauthorized()` in `saveJob`/`deleteJob`/`toggleActive`
      (`JobsAdmin.tsx:661-739`), matching `loadJobs:642-645`.
- [ ] **F13 — Referral error exits.** `/r/:code` error: add Browse-roles button
      (`CandidateReferralLanding.tsx:10`). `/referral/:code` error: add `/careers`
      link beside mailto (`ReferralPage.tsx:340-366`).
- [ ] **F14 — Noscript fallback.** Add `<noscript>` block in `index.html:76-79`
      with plain contact/careers links and a JS-required note.
- [ ] **F15 — Error-boundary exit.** Add a home link beside Reload in
      `App.tsx:159-171`; route the boundary copy through existing strings if desired.
- [ ] **F16 — Assessment exit controls.** Add a "Save and return to portal" link on
      checks/questions steps (`AssessmentPage.tsx:494-534,711-837`) pointing at
      `/candidate/applications` (draft autosave already runs); replace the latent
      `return null` at `:701` with the `done` branch.
- [ ] **F17 — Deterministic Back.** CandidateLogin/CandidateVerify Back buttons:
      link to `/` (or the known funnel predecessor) instead of the
      `history.length > 1` heuristic (`CandidateLogin.tsx:342-348`,
      `CandidateVerify.tsx:147-153`).

## C9.07 — AssessmentPage visual/flow (appended 2026-12-14; detail in `C9_07_ASSESSMENT.md`)

- [ ] **C9-07-01 Submit visibility.** Don't scroll-to-top on `submitting`;
      on submit failure scroll the error banner into view + `role="alert"` +
      focus it; disable options/textarea while submitting
      (`AssessmentPage.tsx:95-97,376,435,887-934`).
- [ ] **C9-07-02 Draft-save indicator.** Saving/Saved/failed status beside the
      progress badge (`aria-live`); retry copy must not promise auto-retry after
      exhaustion — add manual Retry; add `savedAt` to scenario session write
      (`:199-243,854-871,918-921`).
- [ ] **C9-07-03 Radio semantics.** Radiogroup/radio with `aria-checked` or real
      radio inputs, `fieldset/legend`, labelled scenario/typing textareas,
      `role="progressbar"` (`:866-929`).
- [ ] **C9-07-04 Typing/checks.** Early-finish button; scroll current char into
      view; ≥4.5:1 passage/hint colours; explicit Continue after stats instead
      of 1.4 s auto-advance; next-step-conditional completion copy; speed
      "passed" only when measured; named stage dots (`PreChecks.tsx:491-866`).
- [ ] **C9-07-05 Device gate.** Delete dead intro-mobile branch (`:680-724`);
      checking-state spinner/live region, working Recheck button, exclude
      `submitting` from the gate (`:461-507`).
- [ ] **C9-07-06/07 Error + loading.** Retry button on error screen, `?email=`
      prefill on sign-in, secondary styling for Back-to-positions, load-fetch
      timeout, live-region loading state (`:509-547`).
- [ ] **C9-07-08 Locked copy (interim).** Copy-only reword that does not assert
      "under review / will unlock / we'll email" for Rejected statuses.
- [ ] **C9-07-09/11 Count + duration copy.** Scenario "(Optional — not scored)",
      badge/intro chip count agreement, mention 60 s typing in intro when
      required, honest checks duration (`:678,770,781,863,906`).
- [ ] **C9-07-10 Sticky bar/exits/focus.** Sticky progress+Submit on questions,
      save-and-return links on checks/questions, focus new heading on step
      change.
- [ ] **C9-07-12 Done guards.** No "0 of 0" score sentence, show `completedAt`,
      hide answers-note on tech-only variant, portal CTA primary.
- [ ] **C9-07-13/14 CSS + contrast.** De-duplicate `.assessment-page-full`,
      decorative hero `alt=""`, fix `!config` blank return (`:837`), checks
      page title, reduced-motion for `.spin`/smooth scroll, darken failing
      text colours (typing `#98a29a`, hints `#8a948c`, submit-error `#d64545`).

## Explicitly not fixable-now

- F7 full translation coverage — requires supplied/reviewed translations for the
  50-key dictionary per language and new keys for currently-raw pages; per repo
  guidance do not invent copy. Interim cheap half-fix if wanted: trim the
  LocaleSwitcher to languages/locales actually translated (product decision).
- F5 prod Turnstile enablement — build/env decision outside the frontend code.

---

# C9_08 — Fixable now (visual only, frontend/CSS — from `C9_08_PROFILE_REFERRALS.md`)

Cascade-broken styles first: several controls on the candidate pages render unstyled
today because their rules live under the wrong shell or lose specificity. All items
below use existing classes/utilities; none needs a backend or copy decision.

- [ ] **V1 — Candidate button variants.** `button-outline`/`button-sm`/`button-ghost`
      are defined only under `.site-shell` (`index.css:7957-7978`), so on
      `.cand-shell` pages (Profile, Referrals, Sign out) they render borderless at full
      49px height. Add `.cand-shell` equivalents of the three rules.
- [ ] **V2 — Header-bar flex.** `.candidate-header-bar` (`index.css:5951-5953`) never
      gets `display:flex`, so the ≤720px column rule (`:6295`) is dead and the
      Applications button drops under the subtitle on Profile/Referrals. Add
      `display:flex; justify-content:space-between; align-items:flex-start; gap:16px`.
- [ ] **V3 — Link-row actions stack.** `.candidate-link-row > div{display:grid}`
      (`index.css:5924`, 0-1-1) beats `.candidate-link-actions{display:flex}` (`:7324`,
      0-1-0): Copy/Revoke render stacked, 3px apart. Scope the grid rule to the first
      child or add a higher-specificity flex override.
- [ ] **V4 — Missing badge styles (ReferralPage).** `.referral-private-badge` has no CSS
      anywhere (plain text line under the intro), and "Referred by" renders as a bare
      inline fragment (`ReferralPage.tsx:558-563`) while the ready-made pill class
      `.referral-referred-by` (`index.css:6309`) sits unused. Define the badge pill;
      wrap referred-by in the existing class.
- [ ] **V5 — Referrals false-empty on load failure.** Failed fetch → all-zero stats +
      empty-state sentences under the error banner, no Retry (`CandidateReferrals.tsx:
      45-46,88-94`). Mirror Profile's `loadFailed` gate + Retry (re-run `load()`).
- [ ] **V6 — ReferralPage mobile sticky CTA.** On ≤900px the only CTA sits below the
      whole briefing (sidebar is last in DOM, `position:static`). Add `.sj-sticky-
      mobile-cta` bar (`index.css:10391`, pattern at `JobPage.tsx:1538`) wired to
      `handleContinue`, with the bottom clearance the utility's comment requires.
- [ ] **V7 — Profile input size/uniformity.** Inputs inherit the 12px label font
      (`index.css:5920,5935`) → iOS focus zoom; selects use a different rule
      (`.filter-select`, 13px) so rows mismatch; no mouse-focus ring. Set 16px (or
      16px ≤760px), include `select` in the profile-form rule, add `.app-field`-style
      `:focus` ring.
- [ ] **V8 — Completeness visuals.** Reuse Overview's `.overview-progress-track/bar`
      (`index.css:8496`, `CandidateOverview.tsx:255`) on Profile + list missing field
      names; darken `.candidate-profile-muted` `#7a8796` (3.66:1, fails AA) → `#5f6e82`
      (5.20:1). Saved-vs-typed counting is a separate logic fix.
- [ ] **V9 — Saved-CV row containment.** `.candidate-profile-resume` (`index.css:7333`)
      has no wrap/truncation/mobile stacking: filename `span` needs `min-width:0` +
      ellipsis, container `flex-wrap` + column ≤760px; add `FileText` icon.
- [ ] **V10 — Save feedback placement.** "Profile saved."/errors render at page top
      (`CandidateProfile.tsx:35`) while Save is at the bottom of a long form — off-screen
      on mobile. Render alerts by the actions row or scroll them into view on save.
- [ ] **V11 — Referral money legibility.** Distinct icons for Pending vs Paid stat cards
      (both `WalletCards` today, `CandidateReferrals.tsx:89`); status pill by value
      (applied→amber `.status-pending`, hired→green, rejected→muted) instead of
      always-green `status-live` (`:93`); prettify raw `jobSlug` client-side; relabel
      row payout "pending" → "awaiting hire" (it collides with the $0 Pending-rewards
      card); render the already-fetched `createdAt`.
- [ ] **V12 — Referral URL + Copied state.** `<code>` ellipsis (`index.css:5927`) hides
      the `SJREF-` code at the URL's end and isn't selectable: use a read-only mono
      input (or `break-all` ≤760px); swap Copy→Check icon + tint on "Copied"
      (`CandidateReferrals.tsx:91`) so feedback is visible, not just reworded.
- [ ] **V13 — Small shared fixes.** Define `--forest:#14532d` (used at `index.css:5926,
      5843`, defined nowhere); hide `.cand-brand-label` ≤520px + 44px nav-link targets
      in `.cand-*` header (`:10456-10466`); add shadow to `.candidate-stat-card` to
      match panels (V-04 in report); stop `.spin`/`animate-spin` under
      `prefers-reduced-motion` (`:3380`).
- [ ] **V14 — ReferralPage chrome.** Interpolate `heroTitle`/`heroSubtitle`/`ctaLabel`
      via existing `interpolate()` (`ReferralPage.tsx:55-69`); don't render the intro
      `<p>` when empty; add Retry + Browse-roles to the error shell (`:340-366`) and
      trim its 140px inline padding on mobile.

## C9.10 — Admin Applications visual (appended 2026-12-14; detail in `C9_10_ADMIN_APPS.md`)

- [ ] **C9-10-01 Un-darken secondary admin buttons (Delete/Cancel bug).**
      `.admin-shell .button` (`index.css:7697-7703`) forces every admin
      `.button` solid `#10251d` — Cancel, pagination, timeline actions and
      modal Delete render identical to primary; `.button-outline` is
      site-shell-scoped and unreachable from admin (`App.tsx:269-278`).
      Append scoped overrides: `.button-outline` → white bg / ink text /
      line border; `.modal-delete` → white bg / `#b91c1c` text / `#fecaca`
      border (+ hover wash); define missing `.admin-shell .button-sm`
      (38px). Detail §1/§7.
- [ ] **C9-10-02 Status badge contrast + dot.** Text on 10% tints is
      1.99–3.95:1 (Reviewing/Shortlisted/Hired worst); `.status-dot` has no
      CSS rule. Darken badge text only (New `#595cd9`, Reviewing `#935f07`,
      Shortlisted `#0a7854`, Rejected `#bf3636`, Hired `#147638` — all
      ≥4.6:1), add `.status-dot{7px circle}` + badge `gap:6px`, drop/use
      dead `ASSESSMENT_STATUS_COLORS` (`Applications.tsx:31-43,145-160`).
- [ ] **C9-10-03 Grey-state contrast.** Assessment "Not started" 4.15:1,
      "—" pill 2.39:1, hesitant 4.48:1, unanswered italic 2.56:1 → darken
      (`#475569` new / `#5f6e82` none rendered as plain text, not a pill,
      `Applications.tsx:640-644`; `.assessment-unanswered → #52627a`).
- [ ] **C9-10-04 Modal microcopy contrast.** Info-grid labels 10px
      `#8f9eb3` = 2.72:1 → `#5f6e82`/11px; ShortlistModal help text
      `text-slate-400` = 2.45:1 → `text-slate-600` (`:1508,1524`).
- [ ] **C9-10-05 Detail tabs on phones + semantics.** Tab bar
      (`:996-1021`) needs ≈440px vs ≈298px at 390px. Append ≤720px
      `overflow-x:auto; nowrap; flex:0 0 auto` tabs (or wrap), add
      `tablist/tab/aria-selected`, restate one active style (mint-fill +
      blue-text double rule at `index.css:4166/5008`).
- [ ] **C9-10-06 Coarse-pointer targets.** 32px row action buttons, ~16px
      Timeline text button, ~22px notice dismiss → `@media(pointer:coarse)`
      40px floors (`.action-btn,.modal-close,.footprint-timeline-btn`,
      notice button), mirroring `:10449` precedent.
- [ ] **C9-10-07 Resume card wrap.** `.resume-info` no-wrap row squeezes
      long filenames/button at ≤640px (`:5079-5109`) → wrap + `min-width:0`
      + anywhere-wrap filename; remove leading-space spinner label (`:1157`).
- [ ] **C9-10-08 Modal flex chain.** `.modal-body{flex:1;min-height:0}` +
      `.shortlist-modal form{flex column}` so Shortlist/Application
      footers pin instead of clipping at 90vh on short screens; overlay
      padding 12px under 480px.
- [ ] **C9-10-09 Input zoom + labels.** 13px filter/status inputs → 16px
      on coarse pointers; `id`/`htmlFor` in ShortlistModal (`:1491-1522`,
      incl. orphan label), `aria-label` on search + row icon buttons +
      row status select (`:447-695`).
- [ ] **C9-10-10 Dialog floor.** `role="dialog" aria-modal aria-label` on
      all three `.modal-content`s (`:738,985,1447`) + per-modal Escape
      (reuse ShortlistModal `submitting` guard; AdminLayout `:163-167`
      already yields to modals). Focus trap = decision item.
- [ ] **C9-10-11 Detail header status + hesitant wash.** Render existing
      `StatusBadge` in modal header beside position pill (`:988-989`);
      apply unused `.hesitant-row` in row map (`:517`, CSS `:4506`).
- [ ] **C9-10-12 Colour-matched status selects.** `data-status` on row +
      modal selects (`:664,1201`) + CSS text/border from FIXABLE-02
      palette, so the write control matches the read badge.
- [ ] **C9-10-13 Empty/error recovery.** Suppress empty state when
      `error` set (first-load failure currently shows banner **and**
      "No applications found", `:420-498`); Retry in banner, Clear-filters
      in empty state, distinct truly-empty copy.
- [ ] **C9-10-14 Delete busy state.** `deletingId` disabling row trash +
      modal Delete with spinner swap (mirror `updatingStatus`); separate
      Delete from primary group in footer. (Styled confirm/undo = decision.)
- [ ] **C9-10-15 Footprint glyphs + timeline dots.** Emoji/text glyphs
      (✓⚠↓🔒 `:564-594`) → Lucide 11px icons; add dot colours for the 7
      uncoloured timeline event types (`index.css:4526-4539`) +
      `overflow-wrap:anywhere` on timeline meta (raw UA overflow).
- [ ] **C9-10-16 Assessment option wrap.** `.assessment-option` wraps;
      picked-label drops under text at ≤560px instead of squeezing line 1.
- [ ] **C9-10-17 Table scroll hint (interim only).** ≤900px inset-shadow
      edge on `.admin-table-wrapper` signalling off-screen Actions;
      structural mobile-table fix is a decision item in the detail report.

## C9_14 — Dead ends + perf/robustness (companion to `C9_14_DEADENDS_PERF.md`)

"Fixable now" = single-purpose frontend change using existing routes/APIs.
Not listed: P3 backend SQL pagination (applications/stats/referrals/
candidate-referrals — needs repository/API work, contacts pattern at
`workers-api/src/index.ts:4886` is the template), P4 HTTP-cache exemption
for `/api/jobs` (global `no-store` at `index.ts:132-134` — backend call),
P8 activity-history offset (server has no offset param). Already in flight
in uncommitted WIP at audit time and therefore not listed: CandidateVerify
token scrub + cancellable redirect, Turnstile widget remount on login mode
switch, AdminLogin token-present redirect — re-verify those after commit.

- [ ] **P1 — Landing hash scroll.** Add a mount effect in `LandingPage.tsx`
      (apply the SiteLayout pattern at `SiteLayout.tsx:120-141`: read
      `location.hash`, scroll to target after render, one retry) so
      cross-page `/#process` (`:447`) and `/#contact` (`:591`) land on the
      section. Re-test: `/for-employers` → Talk-to-us, footer links from
      `/careers` and `/campaign/<slug>`.
- [ ] **P2 — Lazy static jobs fallback.** In `lib/jobsApi.ts`, replace the
      static `import { JOBS }` (`:1`) with dynamic `import("@/data/jobs")`
      inside the two catch branches (`:19,34`), and move
      `EXPERIENCE_LEVELS`/`EMPLOYMENT_TYPES`/`WORK_ARRANGEMENTS`/
      `DEPARTMENTS` out of `src/data/jobs.ts:5768-5771` into a small
      constants module (CareersPage `:18-23` currently value-imports them
      from the 264 KB module). Removes the catalogue from the entry graph.
- [ ] **P4a — jobsApi session cache.** Module-level cache + in-flight
      promise in `fetchJobs()` (`jobsApi.ts:10-21`); route the raw fetches
      in `ReferralPage.tsx:263` and `CandidateReferrals.tsx:44` through it;
      parallelize JobPage related-jobs with the slug fetch (`JobPage.tsx:
      282-307` currently waits for `job`) and ReferralPage's jobs match
      with the referral fetch (`:247→263` waterfall).
- [ ] **P5a — Candidate retry buttons.** Hoist loaders and wire Retry into
      the existing banners: CandidateApplications (hoist effect-scoped
      fetch `:225-254`, banner `:328-333`), CandidateOverview (hoist load;
      suppress zero-stats/"0 applications" render while `error` set,
      `:158-171,217-224`), CandidateReferrals (reuse `load()` `:32-38`,
      banner `:87`; suppress zero totals/false-empty while `error`).
- [ ] **P5b — Public retry + error distinction.** CategoryLanding: hoist
      fetch (`:219-239`), Retry beside Browse-all (`:399-407`). JobPage:
      split load-error from dead-slug branch (`:487-509`) with a Retry
      re-running the slug fetch. CampaignLanding: distinguish fetch
      failure from missing campaign (`:75-79→173-205`) + Retry.
      CandidateReferralLanding: add Browse-roles + Retry exits to the
      error branch (`:10`).
- [ ] **P5c — Admin retry buttons.** Reuse existing loaders in banners:
      JobsAdmin `loadJobs` (`:635-654` → `:777-782`), ContactsAdmin `load`
      (`:101-137` → `:288-293`), ReferralsAdmin `load` (`:745-770` →
      `:1222-1227`), AnalyticsInsights (hoist effect load `:148-180` →
      `:279-289`). CampaignsAdmin: add `setLoading(true)` to
      `loadCampaigns` (`:458-463`) + Retry (`:570-575`). Applications
      banner/empty-state recovery already queued as C9-10-13 above.
      Suppress each page's false-empty state while `error` is set
      (Jobs `:789-794`, Contacts `:405-408`, Referrals `:1309-1316`,
      Campaigns `:582-590`, MailAdmin picker `:983-987`).
- [ ] **P6a — Landing roles loading.** Track `fetchJobs()` pending state
      in `LandingPage.tsx:128-136` and render skeleton rows instead of the
      fallback card swap (`:497-505`).
- [ ] **P6b — Candidate blank gates.** Render a CandidateLayout loading
      shell instead of `null` while the token-redirect effect runs
      (CandidateApplications `:297-299`, CandidateProfile `:34`,
      CandidateReferrals `:84`), mirroring CandidateOverview `:148-152`.
- [ ] **P6c — ApplicationSuccess partial params + visible loading.** Guard
      on `!applicationId || !email` (currently both-absent at `:131`);
      render `assessmentLoading` (`:48`) as a skeleton/disabled CTA and
      an inline error+retry on fetch failure (`:95-97`).
- [ ] **P6d — Keep-previous-data on refetch.** Admin/candidate lists:
      don't blank the table to a spinner when rows already exist
      (Applications `:488-492`, ReferralsAdmin `:1304-1308`,
      ContactsAdmin `:400-404`, JobsAdmin `:784-788`, CampaignsAdmin
      `:577-581`, ActivityAdmin `:170-174`, CandidateApplications
      `:335-339`) — dim/overlay the existing rows instead.
- [ ] **P7a — React Query: adopt or remove.** Zero `useQuery` consumers
      (`App.tsx:1,129,228`). Minimal fixable-now half: delete provider +
      dependency. Systematic half: adopt for jobs/admin lists (subsumes
      P4a caching, P5 retry, P6d keep-previous-data).
- [ ] **P7b — Fetch timeout helper.** Add a small `fetchWithTimeout`
      (AbortController + timer, e.g. 15 s) in `lib/` and apply to data
      fetches (verify/login/admin lists/submits). Only PreChecks
      (`PreChecks.tsx:251-271`, unmount abort, no timer) aborts today.
- [ ] **P7c — Admin list race guards.** Add cancelled/request-id guard
      to Applications fetch effect (`:213-251`), ContactsAdmin `load`
      (`:101-137`), ReferralsAdmin `load` (`:745-770`); coalesce
      Applications search+page-reset into one fetch per debounced change
      (mirror ContactsAdmin `:94-97`).
- [ ] **P8a — Category reachability or dead-code removal.** Render the
      built LandingPage category cards (`:47-72,142-153`, gated by
      `departmentCounts` ≥3) and/or link JobPage department text
      (`:749,969`) to `/careers/category/<slug>`; otherwise delete
      `categories`/`departmentCounts` and the full-list retention comment
      (`:131-133`).
- [ ] **P8b — `href="#"` room trigger.** CandidateApplications `:431`:
      use a `<button>` (modal already opens via click) or a real href to
      the applications route with the same handler.
- [ ] **P8c — Signed-in login redirects.** CandidateLogin: redirect when
      `candidate_token` exists (mirror AdminLogin WIP). LandingPage:
      make sign-in links token-aware like SiteLayout (`:230,261,579` vs
      `SiteLayout.tsx:208`).
- [ ] **P8d — Assessment exits.** Add "Save and return to portal" on
      checks (`:622-670`) and questions (`:943-976`) steps → 
      `/candidate/applications` (draft autosave already runs); replace
      latent `if (!config) return null` (`:837`) with the done branch.
- [ ] **P8e — Boundary/noscript exits.** Home link beside Reload in
      `App.tsx:161-171`. `<noscript>` block in `index.html:76-79` with
      contact/careers links.
- [ ] **P8f — ContactsAdmin chip counts.** Label footnote/page-scope the
      footprint chip counts (`:298-315` counts only the current 25-row
      page) or compute them server-side later; interim copy fix only.
- [ ] **P8g — Deterministic Back.** CandidateLogin/CandidateVerify Back:
      link to `/` instead of the `history.length > 1` heuristic
      (CandidateLogin WIP `:383`, CandidateVerify `:164-165`).
- [ ] **P9 — Prefetch gating (optional).** Gate the idle candidate-chunk
      prefetch (`App.tsx:212-226`) on sign-in intent (hover/focus) or
      signed-out landing only, instead of every public page.

## C9.09 — Admin Overview + AnalyticsInsights visual (appended 2026-12-14; detail in `C9_09_ADMIN_OVERVIEW.md`)

- [ ] **C9-09-01 Status-badge contrast + border (V-01).** Darkened badge
      text colours (New `#595cd9`, Reviewing `#935f07`, Shortlisted
      `#0a7854`, Rejected `#bf3636`, Hired `#147638`, fallback `#606a78`;
      all ≥4.6:1 on own tint — current text is 1.99–3.95:1 at 11px) for
      `Overview.tsx:228`; add `border:1px solid transparent` to
      `.status-badge` (`index.css:4075-4082`) so inline `borderColor`
      paints.
- [ ] **C9-09-02 Grey microtext (V-02).** `#7b8494`/`#8a92a0` →
      `#6b7280` (4.83:1) for card labels/subs and all `.overview-empty-line`s
      (`index.css:8477-8495,8570-8574`); overview-scoped table-header
      colour `#525f70` on `#e9ece6` (5.45:1).
- [ ] **C9-09-03 Grid orphans (V-03).** Analytics 4-card row orphaned 3+1
      at ~1020–1265px viewport (nav open): pin `repeat(4,minmax(0,1fr))`
      with 2-col ≤1000px / 1-col ≤560px breakpoints; pin needs-attention
      row to 3-col >720px / 1-col ≤720px (`index.css:8465-8470,8575-8579`).
- [ ] **C9-09-04 Clock/population labels (V-04).** Applications sublabel
      → "total received (all time)"; email heading →
      "Daily referral email limit" + "(UTC)"; `Applies` →
      "Apply submissions (events)", `Logins` → "Candidate logins";
      period sub-lines under Top events/Top jobs/Recent events headings;
      Recent events `Path` → `Path / job`.
- [ ] **C9-09-05 Needs-attention placement/copy (V-05).** Move section
      above Recent applications; `<strong>` counts; `AlertCircle` →
      `Eye` on Reviewing; complete Shortlisted copy to
      "{n} application(s) shortlisted"; zero-total copy →
      "No applications yet."
- [ ] **C9-09-06 Truncation + chip weight (V-07).** "(top 6)/(top 10)/
      (latest 10)" headings; "+N more" for positions/events (frontend
      holds full maps; not top jobs — server pre-slices); positions
      tie-break `localeCompare`; count-proportional chip bars with
      printed numbers retained.
- [ ] **C9-09-07 Progress bar (V-07).** `role="progressbar"` +
      aria-valuenow/min/max + label (`Overview.tsx:147-152`); render
      track only when sendStatus non-null (no misleading 0% bar).
- [ ] **C9-09-08 Malformed-200 false zeros (V-08).** Validate fulfilled
      stats (`total` finite number) and send-status (numeric fields)
      shapes → error/sendFailed instead of `{}`/`null` zeros;
      analytics payload with none of the expected keys → error state,
      not the events-flowing empty line.
- [ ] **C9-09-09 Retry/announce/loading (V-09).** Retry buttons beside
      both alerts + `role="alert"`; mount AnalyticsInsights during
      Overview loading (or skeleton shells) so fetches start together;
      de-nest analytics loading box-in-box.
- [ ] **C9-09-10 Consistent zeros/empties (V-10).** Successful-but-empty
      analytics keeps four `0` cards + cause-specific copy (bare
      one-liner only for 404/network); render Recent events shell with
      empty line instead of omitting the section.
- [ ] **C9-09-11 Recent tables (V-06).** Overview-scoped min-widths
      (600px applications / 480px events) + cell wrap at ≤760px; remove
      hover on static rows (or link candidate name via existing
      `?search=`); `toLocaleString()` dates in both tables;
      `scope="col"` on headers.
- [ ] **C9-09-12 Formatting/headings/labels (V-11/V-12).**
      `toLocaleString()` on all Overview numbers + tabular-nums;
      section h3→h2; 12-entry humanised event-name map; "Top jobs (by
      job slug)"; "Page views (excl. job views)".

## C9.05 — Candidate portal visual (appended 2026-12-14; detail in `C9_05_CANDIDATE.md`)

Live-measured at 1440×900 + 390×844 against a mocked candidate API (populated + zero modes).
Items already queued above are **not** repeated — see cross-refs: C9_08 V1 (cand-shell button
variants), V2 (header-bar flex — measured again in §1: button at x140/y217 under subtitle), V8
(profile-muted colour), V9 (profile saved-CV containment), V11–V13 (referral icons/pills/URL,
`--forest`, brand-label hide, nav targets, stat shadow); C9-10-07 (`.resume-info` wrap, admin side).

- [ ] **C9-05-01 Detail resume row containment (proven overflow).** At 390px the detail
      resume row measures scrollWidth 677 vs clientWidth 380: filename `h4` 449px unbroken,
      "Open Resume" button at x569 fully off-screen (`.resume-info` no-wrap flex, no
      `min-width:0`/`overflow-wrap`, `index.css:5079-5096`). Add `flex-wrap:wrap` +
      `overflow-wrap:anywhere` on the h4 + stack ≤560px. One rule also fixes the admin modal
      (C9-10-07). Profile saved-CV row separately overflows at 608px (C9_08 V9).
- [ ] **C9-05-02 Mobile app-card badge (dead selector, uneven cards).** ≤760px hide targets
      `.status-badge` (`index.css:8211-8213`) but `StatusBadge` renders Tailwind classes only
      (`CandidateApplications.tsx:99-107`): at 390px cards measure 155/279/131px tall.
      Add the `status-badge` class (hide works as designed) or render short "Shortlisted" on
      list cards, keeping "…assessment unlocked" for detail.
- [ ] **C9-05-03 Timeline is a 2-column grid.** `ApplicationTimeline` reuses `.info-grid`:
      desktop steps pair into 544px cells (Received|In review, Shortlisted|Next step, orphaned
      Decision), no rail/dots, pills inline mid-cell — indistinguishable from the contact
      field grid below. Scope the timeline `<ol>` to `grid-template-columns:1fr` (CSS-only,
      new class or `ol.info-grid` rule); optional left rail.
- [ ] **C9-05-04 Next-step panel mobile squeeze.** Panel never stacks ≤760px: at 390px body
      is 203px wide beside the 44px icon tile (panel 309×335). Add
      `@media (max-width:760px){.next-step-panel{flex-direction:column}}` mirroring
      `.candidate-checks-panel` (`index.css:8220`).
- [ ] **C9-05-05 Contrast tokens.** `.info-item label` `#8f9eb3` 10px = 2.72:1 (timeline step
      names + every detail field label) → `#5f6e82` (5.20:1); `.no-resume` body `#8f9eb3` →
      `#5f6e82`; `.candidate-link-row code` `#64748b` on `#f7f8fa` = 4.48:1 → `#526174`.
      (Profile-muted is C9_08 V8.)
- [ ] **C9-05-06 Identity chip at zero + Referrals case.** Overview/Applications pass no
      email when `applications[0]` is absent → chip vanishes, "Welcome, there"/"Welcome."
      (measured, zero-mode). Pass `candidateEmailFromToken(token)` as Profile/Referrals
      already do (`CandidateProfile.tsx:35`, `CandidateReferrals.tsx:85`); optionally
      capitalise the email-derived first name in `CandidateLayout.tsx:43-46` (Referrals
      currently reads lowercase "ada" vs "Ada" elsewhere).
- [ ] **C9-05-07 Zero-state trim.** Applications subtitle still says "Tap an application…"
      at genuine zero and during load (`CandidateApplications.tsx:315-323`); Overview at zero
      keeps "View all" into an empty list plus a duplicate bottom "Browse open roles" CTA
      (`CandidateOverview.tsx:213-215,266-271`). Suppress both conditionally — copy/logic only.
- [ ] **C9-05-08 Header gutter ≤620px.** `.container` goes `calc(100% - 34px)` ≤620px
      (`index.css:3478-3480`, content x=17 at 390) but `.cand-header-inner`/`.cand-nav` stay
      `-48px` (x=24): 7px stagger between sticky header and content columns. Add the cand
      header/nav widths to the ≤620px block.
- [ ] **C9-05-09 Overview next-step icon tile.** Overview card shows a bare unwrapped
      `ClipboardCheck` (`CandidateOverview.tsx:194`) where the detail panel uses a 44px filled
      tile for the same concept. Reuse `.next-step-icon` markup/classes in the overview card.
- [ ] **C9-05-10 Referral table scroll hint (interim).** Activity table is a contained
      620px-min-width inner scroll at 390px (no page overflow) but has no edge affordance —
      Reward column just looks cut off. Add inset-shadow edge on
      `.candidate-referral-table` ≤760px. Stacked-card table = decision item (report §10).

## C9.03 — Apply form (appended 2026-12-14; detail in `C9_03_APPLY.md`)

Frontend-only items unless noted; measured on local preview with
`/api/applications` intercepted (no production submissions).

- [ ] **C9-03-01 Render LinkedIn/portfolio errors (F3).** Add the sibling
      `.field-error` span + `.has-error` class + `maxLength={2048}` to both
      fields (`JobPage.tsx:1169-1192`); today invalid URLs block submit with
      no visible feedback (measured).
- [ ] **C9-03-02 First-error scroll/focus/association (F1/F2).** Query
      `.field-error` after React commits (`requestAnimationFrame`/effect),
      then `focus()` the first invalid control; add error `id`s +
      `aria-describedby`/`aria-invalid`/`aria-required` (mirror the role
      textarea pattern at `:1390`) (`JobPage.tsx:592-602`).
- [ ] **C9-03-03 Keyboard-operable upload (F3).** Real `<button>` dropzone
      (or `tabIndex=0`+key handler) triggering the input; visually-hidden
      focusable input instead of `display:none`; `aria-label` + ≥40px
      target on the new-file remove × (`JobPage.tsx:1427-1491,1457-1468`).
- [ ] **C9-03-04 Dropzone reject/drag states (F11).** Clear input value +
      previous file on reject so error and shown file never disagree;
      drag-over highlight class; no-op picker click in saved-CV mode
      (`JobPage.tsx:1430,1566-1578`).
- [ ] **C9-03-05 Mirror remaining server bounds (F5).** `maxLength` +
      checks for fullName 160 / email 320 / city-country-tz 100 / years,
      english, notice 100 / education 200 / salary 160 (`index.ts:708-726`);
      optionally return `{error, field}` from the first Zod issue and map
      it to per-field errors; past-date refine on `earliestStartDate`
      server-side (`index.ts:727,790-792`).
- [ ] **C9-03-06 Country/timezone escape hatch (F6).** "Other" option +
      free-text swap-in for both required selects (server already accepts
      any ≤100-char string); interim: add UTC−09:00/+04:30/+05:45/+06:30/
      +09:30 and missing countries (`JobPage.tsx:31-158`).
- [ ] **C9-03-07 Semantics pass (F12).** `name`/`autocomplete`
      (`name,email,tel,country-name,address-level2`)/`inputMode` on
      controls; section titles `<div>`→`<h3>`; drop or de-emphasise the
      readonly Position field (duplicates header).
- [ ] **C9-03-08 Delete dead fields (F8).** Remove
      `coverLetter`/`relevantExperience` from state/prefill/payload —
      submitted invisibly on every application today
      (`JobPage.tsx:176-197,362,612-614`); server defaults keep compat.
- [ ] **C9-03-09 Success-hero verification (F7; overlaps P6c above).**
      Show the named receipt only after `GET /api/assessments/:id`
      succeeds; guard `!applicationId || !email`; neutral state otherwise
      (`ApplicationSuccess.tsx:74-101,131-161`).
- [ ] **C9-03-10 Mobile polish (F9).** 16px inputs under coarse pointers
      (iOS zoom; precedent `index.css:10449`); JobPage spacer clearing the
      71px sticky bar (footer tail currently unreachable at max scroll);
      full-width submit ≤620px.
- [ ] **C9-03-11 Prompt-catalogue guard (F10).** Replace hardcoded `95`
      with catalogue-keys ≡ `data/jobs.ts` slug-set equality (verified
      95=95 this cycle; `application-questions.test.ts:25-29`).

## C9.13 — Accessibility / i18n / RTL (appended 2026-12-14; detail in `C9_13_A11Y_I18N.md`)

- [ ] **C9-13-01 Root `lang`/`dir` effect (A1).** Lift the
      `SiteLayout.tsx:38-43` effect into `App.tsx` (runs on every route,
      incl. `/`, `/campaign/:slug`, `/candidate/*`, `/admin/*`,
      `/admin/login`), reading `getStoredLanguage()` + the existing RTL list
      and listening to `LOCALE_CHANGE_EVENT`. One place, all shells; kills
      the SPA leak where soft navigation inherits the previous page's `dir`.
- [ ] **C9-13-02 Logical-property RTL sweep (A2).** Mechanical CSS pass:
      search icon/clear, `.back-top`, `.cand-nextstep-card` border, hover
      `padding-left` shifts, `text-align:left` rules → `inset-inline-*` /
      `margin/padding-inline-*` / `text-align:start`; add
      `[dir="rtl"]` flip (`transform:scaleX(-1)`) for forward chevrons in
      nav/pagination and reset negative `letter-spacing` under RTL.
      No copy change; verify with Arabic stored on Careers + JobPage.
- [ ] **C9-13-03 Modal keyboard floor (A3; extends C9-10-10).**
      Shared handler for the 12 `.modal-overlay` surfaces: Escape-to-close
      (honouring existing submitting/busy guards), initial focus to the
      dialog/close button, focus return to the opener on close; add
      `role="dialog" aria-modal="true" aria-label` where missing (all admin
      modals; NextStepFlow already has the attributes). Full focus *trap*
      stays the decision item C9-10-10 flags.
- [ ] **C9-13-04 Name the icon-only buttons (A4).** Copy each existing
      `title=` string into `aria-label=` (keep `title=`): Applications
      row actions :648-702, JobsAdmin :938-968, CampaignsAdmin :669-704
      (incl. the `<a>` "Open landing page"), ReferralsAdmin :1476-1506,
      ContactsAdmin :541-552; add `aria-label="Remove uploaded CV"` to the
      unnamed X button `JobPage.tsx:1457-1469`. Text already exists.
- [ ] **C9-13-05 Connect admin labels (A7; extends C9-10-09).** Add
      `id`/`htmlFor` pairs in JobsAdmin/CampaignsAdmin/ReferralsAdmin/
      MailAdmin editors (labels already written; 0 `htmlFor` today);
      `aria-label` on Applications search (:447) + status select (:455),
      ContactsAdmin search (:335) + select-all/row checkboxes (:416,436),
      ReferralsAdmin search/select (:1233,1240) using their existing
      placeholder/heading text.
- [ ] **C9-13-06 Route-change focus (A8).** In the existing location
      effects (`SiteLayout.tsx:120-141` and equivalents), after non-hash
      navigation move focus to the shell's `<main tabIndex={-1}>` (targets
      already exist in all four shells); mirror CandidateLogin WT's
      `tabIndex={-1}` pattern. Also drop the hardcoded
      `aria-expanded={false}` on CandidateApplications app cards (:362) —
      or set it true while the detail view is open.
- [ ] **C9-13-07 Assessment/PreChecks names (A5/A6; see also C9-07-03).**
      `aria-pressed` on MCQ option buttons (:887-897) as the interim until
      radio semantics land; `aria-label` on scenario textarea (:911) and
      PreChecks typing textarea (`PreChecks.tsx:808`) from their existing
      prompt/instruction text; `role="status"` on submit-error (:932);
      `role="progressbar"` + `aria-valuenow` on the progress track (:866).
- [ ] **C9-13-08 Uns-suppress focus outlines (A9).** Remove/restore
      `outline:0` in the live `:focus` rules (`.app-field` :2622,
      `.careers-search` :1854, `.filter-group select` :1946,
      `.assessment-textarea` :3238) or append a higher-specificity
      `:focus-visible` restoration block (precedent :10449). Keep the
      border/shadow as enhancement, not replacement.
- [ ] **C9-13-09 Feedback live regions + field errors (A11).**
      `role="status"`/`"alert"` by state on LandingPage `formMessage`
      (:654); `id` on JobPage `.field-error` spans + `aria-invalid`/
      `aria-describedby` on their inputs (mirror CandidateLogin WT /
      CandidatePasswordForm); `role="status"` on plain admin loading divs
      (Applications :488, ActivityAdmin :170); throttle NextStepFlow
      countdown announcements (`NextStepFlow.tsx:331`).
- [ ] **C9-13-10 Reuse existing keys in chrome (A12, no new copy).**
      SiteFooter link labels → already-existing keys (`nav.jobs`, `nav.how`,
      `nav.employers`, `nav.signin` — `SiteFooter.tsx:55-67`); SiteLayout
      sign-in `aria-label` (:210) → `tx("nav.signin")`/`tx("nav.myaccount")`.
      Interim switcher trim already noted under C8 F7: filter
      `LocaleSwitcher` options to `TRANSLATED_LANGUAGES` (`i18n.ts:699`,
      currently unused) or suffix untranslated languages "— English".
- [ ] **C9-13-11 Dates follow stored language (A13).** Pass the stored
      base language to `Intl.DateTimeFormat`/`toLocaleDateString` instead
      of hardcoded `"en-GB"` (JobPage :992, CRRA :19, JobsAdmin :913,
      CampaignsAdmin :547) and give date-fns `format()` a locale in
      CandidateApplications (:373,935). Browser-native formatting, no new
      copy. (Relative "Today/x days ago" strings need translated copy —
      not fixable now.)
- [ ] **C9-13-12 Headings/landmarks (A15).** `CandidateVerify` `<h2>`→`<h1>`
      (×3 branches, text unchanged); add `<main id="admin-login-content">`
      wrapper (+ keep it minimal) in AdminLogin.
- [ ] **C9-13-13 Target-size floor (A16; extends C9-10-06).** Extend the
      `pointer:coarse` block (:10449): `.action-btn`/`.modal-close` → ≥40px,
      `.search-clear` checkbox rows → ≥24px hit area (padding on the
      wrapping `td`/`label`), `.inline-clear` → `padding-block:6px`,
      `.upload-remove` 24px→36px. AA-critical subset is the <24px three.
- [ ] **C9-13-14 Hint contrast one-liner (A17; extends C9-10-04).**
      `text-slate-400` → `text-slate-600` for admin hints in
      ReferralsAdmin (:573,588,604) and Settings (:341) (Applications
      instances covered by C9-10-04). Measured 2.56:1 → ~7:1.

## C9.13 explicitly not fixable-now

- Translating the remaining ~26 pages, LandingPage below-hero copy, JobPage
  form, footer link phrases without keys, `CandidateLayout` nav, skip-link
  and nav-toggle aria strings — needs supplied/reviewed copy per language;
  do not machine-fill dictionaries (same constraint as C8 F7).
- Job/assessment/campaign *content* translation and email localization
  (MailAdmin :495 already discloses the latter) — content/backend decisions.
- Arabic webfont choice and the 10px type-size design pass — design decisions.
- Full modal focus trap (vs the C9-13-03 floor) — interaction-pattern decision.

## C9.02 — Careers + Job visual (appended 2026-12-14; detail in `C9_02_CAREERS_JOB.md`)

Measured on local previews at 1440/768/390/320 (EN + AR). Overlaps already queued and
*not* repeated: C9-13-02 (logical-property sweep for search icon/clear/chevrons),
C9-13-13 (upload-remove target), C9-03-10 (sticky-bar spacer), C9_14 P4a (parallel
related fetch), P5b (JobPage error split).

- [ ] **C9-02-01 Mobile search row wrap.** `.careers-search-row` never wraps
      (`index.css:1833-1841`): search measures **116px @390px, 54px @320px** (placeholder
      invisible) once Filters+Saved-only pills (95+122px) take their share. Let the row
      wrap ≤620px (search full-width first row, pills second) or shrink pills to
      icon+label on one row. Re-test 320/390 EN+ES.
- [ ] **C9-02-02 Open-filters sticky height.** Sticky bar with filters open is **399px
      (47% of 390×844 viewport)** and stays pinned (`index.css:1825-1832`). Cap it:
      `max-height:calc(100dvh - 64px); overflow-y:auto` on `.careers-controls-bar`
      ≤900px (interim CSS-only; auto-collapse on scroll is the nicer pattern).
- [ ] **C9-02-03 RTL hero collage.** `.careers-hero-people` is physically `right:`-anchored
      (`index.css:7584-7591`) while RTL text right-aligns into it — Arabic hero title/intro
      render *under* the photos (screenshot in report §1.1). Anchor the collage with
      `inset-inline-end` and/or hide/shrink it under `[dir="rtl"]`; verify AR + HE.
- [ ] **C9-02-04 Card Save pill logical side.** Absolute `right:24` wrapper
      (`CareersPage.tsx:113-123`) collides with the RTL-start CTA text (measured overlap
      100×17px). Switch to `inset-inline-end:24px` (extends C9-13-02 to this overlay).
- [ ] **C9-02-05 Card CTA/arrow reveal.** `.job-card-cta`/`.job-card-arrow` are
      opacity:0 until `:hover` only (`index.css:2063,2123`) — invisible on touch and
      keyboard. Add `:focus-within` reveal + always-visible under `@media (hover:none)`.
- [ ] **C9-02-06 Save pill edge + size.** Unsaved border `border-slate-300` = 1.48:1;
      pill is 33px tall (`SavedJobsButton.tsx:102-108`). Darken unsaved border to
      slate-500 (#64748b, 4.76:1) and add `min-height:44px` under `pointer:coarse`
      (precedent `index.css:10449`). Same coarse floor for `.filters-toggle` (39px) and
      padded hit area for `.search-clear` (~14px box, `index.css:1867-1878`).
- [ ] **C9-02-07 Remote-tag contrast.** `.job-tag-remote` #0c8771 on its tint = **4.08:1**
      at 10px (`index.css:2091-2095`) → #0a6e5c (5.66:1).
- [ ] **C9-02-08 ≤900px sidebar burial.** Sidebar is `position:static` but last in DOM
      (`index.css:3308-3314`, `JobPage.tsx:966-1014`): at 390px it lands at y≈3,680 as a
      367px duplicate of the header. Interim CSS-only: hide `.job-sidebar` ≤900px
      (header + sticky bar carry Apply; Posted date moves to header meta if wanted).
- [ ] **C9-02-09 Unify sidebar CTA labels (existing keys).** Sidebar "Apply for this
      role"/"All open positions" are hardcoded (`JobPage.tsx:1008,1010-1012`) while the
      header uses `tx("job.applyNow")`/`tx("job.allPositions")` — same screen shows
      two labels for one action. Reuse the header keys.
- [ ] **C9-02-10 Sticky mobile bar vs form footer.** `.sj-sticky-mobile-cta` covers the
      footer's last 71px at max scroll and offers "Apply now" while the submit button is
      on screen (`JobPage.tsx:1538-1547`). Hide it when `#apply`/footer is in view
      (IntersectionObserver) — CSS spacer half is C9-03-10.
- [ ] **C9-02-11 Form-section inline padding.** `.application-form-section` has no
      horizontal padding (`index.css:2467-2471`): kicker/H2/intro sit flush on the outer
      border, inner card edges coincide (screenshots §2.4). Add `padding-inline:24px`
      (40px ≥900px) to the section; header then aligns with the card's text column.
- [ ] **C9-02-12 Related roles presentation.** Title-only 21px links, flush-left vs
      icon-indented lists, async pop-in shifting the form ~168px (`JobPage.tsx:931-948`).
      Render rows with comp/arrangement (data already on each `relatedJob`) and reserve
      min-height/skeleton for the section (fetch timing itself = C9_14 P4a).
- [ ] **C9-02-13 Hero stats + collage at small widths.** Stats wrap into uneven 2-line
      columns with floating separators (`CareersPage.tsx:289-301`); collage is 345px in a
      286px container @320 (third photo clipped, `index.css:7681-7690`). `flex-wrap:wrap`
      + `align-items:baseline` on `.careers-hero-stats`; collage width
      `min(460px,100%)` ≤560px.
- [ ] **C9-02-14 FAQ track min.** `minmax(300px,1fr)` (`index.css:9630`) overflows its
      286px container @320 (items 300px, 3px right edge). → `minmax(min(300px,100%),1fr)`.
- [ ] **C9-02-15 JobPage loading shell.** Spinner-only state has no min-height — footer
      sits ~380px below the nav on slow loads (`JobPage.tsx:467-485`). Add
      `min-height:60vh` (or title/meta skeleton rows) to `.not-found-shell` usage here.
- [ ] **C9-02-16 Results-header honesty.** "Sorted by most recent" shows even at 0
      results and over the alphabetical static fallback (`CareersPage.tsx:496-508`).
      Hide the sort label when `filtered.length===0` (copy change not needed).

## C9.02 explicitly not fixable-now

- Translating the hardcoded strings inventoried in `C9_02_CAREERS_JOB.md` §6 (all form
  labels, filter labels, FAQ, empty/error paragraphs, Save pill, relative dates) and
  only 12 of 165 selectable languages having any dictionary — needs supplied/reviewed
  copy; do not machine-fill. Interim switcher trim already queued as C9-13-10.
- Mobile-sidebar hide-vs-restructure as a *design* (interim CSS hide above), collage art
  direction, and job-content localization — product/content decisions.
