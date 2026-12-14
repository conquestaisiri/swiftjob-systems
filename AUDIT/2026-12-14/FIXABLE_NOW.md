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

## C10.11 MAIL LIMIT (from C10_11_MAIL_LIMIT.md)

- [ ] **C10-11-01 Display mail/send `skipped`.** Server already returns it
      (`index.ts:4405`); add `skipped?: number` to `SendResponse`
      (`MailAdmin.tsx:44-49`) and render "N not attempted — daily referral limit
      reached" in the result panel when `skipped > 0`, including when `failed`
      is empty (header at `:698-711` currently shows plain success). Mirror the
      ReferralsAdmin wording (`ReferralsAdmin.tsx:1107`). Frontend-only.
- [ ] **C10-11-01b Pre-send remaining hint in Mail tab.** Fetch the existing
      `GET /api/admin/referrals/status` in referral mode and show remaining vs
      the entered recipient count in the pre-send checklist (`MailAdmin.tsx:303-314`),
      so the trim is known before sending, not just after. Frontend-only.
- [ ] **C10-11-02 Name the limit's population + clock (copy only).** Overview
      heading "Daily email limit" (`Overview.tsx:136`) → "Daily referral email
      limit"; add "(UTC)" to the today-counts in Settings gauge
      (`Settings.tsx:282`), Overview sublabel (`Overview.tsx:145`), and the
      Referrals strip (`ReferralsAdmin.tsx:1201-1202`) — reset is UTC midnight
      (`repositories.ts:823-824`). No population/clock behaviour change.
- [ ] **C10-11-04 Resync Settings limit input after save.** After the status
      refetch (`Settings.tsx:166-170`), set `limitInput` from
      `statusData.status.dailyLimit` so a rounded/clamped value (e.g. typed
      `100.6`, stored `101`) replaces the typed text. Frontend-only.
- [ ] **C10-11-06 Correct ReferralsAdmin trim attribution.** In `sendSelected`
      (`ReferralsAdmin.tsx:1064-1108`), distinguish trim caused by the admin's
      own "Send first N" from trim caused by `status.remaining` when composing
      the confirm/alert strings; today both are blamed on the daily limit.
      Frontend-only (both values already computed client-side).

## C10.11 explicitly not fixable-now

- Gating custom-mode mail by the daily limit, or counting transactional mail in
  `sentToday` (§2.2) — product decision on what the limit means.
- Raising/removing the per-batch 100 on `/mail/send` (§2.3) — needs
  chunking/Worker-budget validation first; a literal bump is not safe alone.
- Returning `skipped` from `sendToReferrals` (§2.6), PUT clamp→400 contract
  change (§2.4), and the `ALTER TABLE … SET DEFAULT 100` migration for the
  still-5 Postgres column default (§2.5) — backend/migration changes.

## C10.09 — Admin Applications regression (appended 2026-12-14; detail in `C10_09_ADMIN_APPS.md`)

Regression verdict: badge dot/border + 3/5 darkened colours ✓ (Reviewing
4.35:1 / Hired 4.37:1 still <AA; Overview palette untouched), `?status=`
seed ✓, `?search=<uuid>` ✓, assessment summaries ✓, room-link
round-trip ✓, `button-outline`/`modal-delete` overrides ✓ (equal-
specificity source-order win). Detail-modal confirm bypass and
delete-flow coherence remain broken.

- [ ] **C10-09-01 Detail-modal confirm parity + busy state.** Extract the
      row confirm (`Applications.tsx:676-684`) into
      `confirmStatusChange(app, next)` (Rejected stronger wording; New must
      not promise an email — service suppresses it); call it from the
      footer select (`:1201-1204`) before `onStatusChange`. Pass
      `updatingStatus` into `ApplicationModal` (`:898-912`, wiring
      `:864-881`) and disable its select + Delete/Edit while
      `updatingStatus === application.id`; mirror on row Eye/Pencil/Trash
      (`:648-702`). Closes the one-click candidate-email path (C8 §2.1).
- [ ] **C10-09-02 Delete coherence (frontend).** Add `deletingId` state
      disabling both trash entries (`:696-702`, `:1220-1225`) with spinner
      swap; parse server error JSON instead of generic throw (`:380`);
      confirm text gains `app.email` + `app.position` (`:364-367`); on
      success decrement `total`/`totalPages`, `setPage(page-1)` when the
      last row of page N>1 goes (else reload-tick backfill), and set a
      "Deleted …" status notice. Fixes the stranded-empty-page trap.
- [ ] **C10-09-03 Delete errors/audit (server) + CSS hardening.** Route
      (`workers-api/src/index.ts:3206-3226`): surface the retained-for-retry
      message (`applications.ts:226`) instead of flattening to generic 500;
      log `targetEmail`+position (fetch before delete or return from
      service). CSS tail: bump outline/delete selectors to
      `.admin-shell .button.button-outline` / `.button.modal-delete`
      (beat `button[type=submit]` (0,2,1)), add `.admin-shell
      .button.button-sm`, and add `.admin-shell .action-btn-danger`
      rest/hover rules — row-trash red hover is currently overridden by
      teal `.action-btn:hover` (`index.css:6081` > `:3995`).
- [ ] **C10-09-04 Filter coherence after PATCH.** In the success merge
      (`Applications.tsx:332-349`), if `statusFilter` mismatches the
      returned status, remove the row + decrement `total`. Stops moved
      rows lingering in `?status=`-filtered lists.
- [ ] **C10-09-05 Badge completion.** Reviewing `#b45309`→`#935f07`,
      Hired `#15803d`→`#147638` (`Applications.tsx:31-37`; 4.73:1/4.94:1
      computed); share the palette with `Overview.tsx:14-20` (+ dot in its
      recent badge `:224-233`); delete dead `ASSESSMENT_STATUS_COLORS`
      (`Applications.tsx:39-43`).
- [ ] **C10-09-06 Grey-state contrast.** Append `.assessment-badge-new
      {color:#475569}` (6.64:1) / `.assessment-badge-none{color:#5f6e82}`
      (4.77:1); render no-row state (`Applications.tsx:641-643`) as plain
      "Not started" text, not a 2.39:1 `—` pill.
- [ ] **C10-09-07 Deep-link completion.** Make Overview by-status chips
      (`Overview.tsx:158-176`) `<Link href="/admin/applications?status=…">`
      for all five statuses (Rejected/Hired server-side already works).
- [ ] **C10-09-08 ShortlistModal honesty.** Help text
      `text-slate-400`→`text-slate-600` (`:1508,1524`); edit mode: disable
      notify checkbox + "Email is sent only when the status changes" copy,
      force submit label "Save Changes" (`:1530-1547,1570-1576`) — backend
      never emails a no-op save (`applications.ts:150-151`).
- [ ] **C10-09-09 Search-predicate test.** Extract the list predicate
      (`workers-api/src/index.ts:2934-2948`) as a pure helper; node test
      (email.test.ts style) for exact/uppercase-UUID match + name search.

## C10.09 explicitly not fixable-now

- Delete policy (typed confirm, soft-delete/undo, retention, `footprints`
  FK/cleanup for orphans) — product/legal.
- Canonical `meetLink` vs `roomLink` model + dead `backgroundUrl`; resend
  email on no-op edit as a real feature.
- Full URL-driven filter state (sync-back) vs current seed-only
  `?status=`/`?search=`; mobile table strategy, dialog focus trap, dark
  mode (carried from C9-10 Needs decision).

## C10.08 — Profile/Referrals regression + remaining (detail in `C10_08_PROFILE_REFERRALS.md`)

Regression at HEAD `c58140f`: all four C9-8 fixes PASS intact — Profile load-failed
disable+Retry (`CandidateProfile.tsx:26-27,29,35`), links-empty message
(`CandidateReferrals.tsx:91`), revoke JSON guard (`:74`), money exact cents
(`:12`, executed sweep 0…1,000,000 cents = 0 mismatches). Revoke-default resurrection
is also FIXED (`repositories.ts:493-506`). Items below are the still-open remainder;
each is single-purpose with existing APIs/classes. Not listed: partial unique index
for links (needs prod dedupe + migration `025_…` first — see C10-08-05 note).

- [ ] **C10-08-01 Profile completeness: bar + missing list + CV (13th), saved values.**
      Add `savedForm` state (`CandidateProfile.tsx:26`), set it alongside `setForm`
      on load (:27) and save (:29) via a shared `merged` object; replace :33 with
      labelled `[value,label]` items over `savedForm` incl. `[savedForm.resumeFilename,
      "Saved CV"]`, deriving `missingProfileLabels`/`completenessPercent`; after the
      muted hint paragraph (:35) render `.overview-progress-track` with
      `role="progressbar"`/aria-valuenow + "Still to add: …" line. Darken
      `.candidate-profile-muted` `#7a8796`→`#5f6e82` (`index.css:7346`); append
      `.candidate-profile-summary .overview-progress-track{margin-top:12px}` at EOF.
      Frontend-only (GET already returns `resumeFilename`, `index.ts:3629`).
- [ ] **C10-08-02 Overview completeness sync.** Add `resumeFilename?: string | null`
      to `OverviewProfile` (`CandidateOverview.tsx:27-40`), append
      `profile.resumeFilename` to `profileFields` (:127-134 → length 13; :253/:260
      follow automatically), replace `aria-hidden` track wrapper (:256) with
      `role="progressbar"` + aria-valuenow/label. No API change.
- [ ] **C10-08-03 Referral URL: selectable input, no truncation.** Replace
      `<code>{row.url}</code>` (`CandidateReferrals.tsx:91`) with read-only
      `<input className="candidate-link-url" … onFocus={select}>`; append
      `.candidate-link-url{width:100%;…color:#526174}` at `index.css` EOF
      (kills the :5927 ellipsis that hides the `SJREF-` suffix).
- [ ] **C10-08-04 Copy timer + Copied feedback.** Add `copyTimerRef` (`useRef`,
      `CandidateReferrals.tsx:1,29`) with unmount clear; in `copy()` (:61-63)
      `clearTimeout` before arming the new 1800ms timer and `setError("")` on success;
      swap Copy→`Check` icon (`:3,91`) + `.candidate-link-copied` tint class at EOF.
- [ ] **C10-08-05 Idempotent referral-link create (app-level).** In
      `createReferralLink` (`repositories.ts:475-478`) return an existing **active**
      link for same owner+slug first — `isNull(jobSlug)` branch for any-position,
      `eq` otherwise (mandatory branch; `eq(col,null)` never matches) — before the
      insert loop; `POST` handler (`index.ts:3769-3778`) unchanged. Frontend belts:
      `disabled={saving}` on the role select (`CandidateReferrals.tsx:90`), dedupe
      guard on prepend (:56). NOT now: partial unique index + prod dedupe backfill
      (migration `025_…`) — existing duplicates must be counted/deactivated first;
      note the residual concurrent-request race in the PR.
- [ ] **C10-08-06 Pending-rewards label collision.** Add `payoutLabel()` after
      `rewardLabel` (`CandidateReferrals.tsx:13-18`): paid→"Paid", hired→"Awaiting
      payment", rejected→"Not payable", else→"Reward if hired"; rename stat card
      "Pending rewards"→"Hired rewards awaiting payment" (:89, server keeps
      hired-and-unpaid definition `index.ts:3759`); row cell uses `payoutLabel`
      (:93, was raw `payoutStatus`); subcopy → "A reward counts here only after
      SwiftJob verifies the hire; payment follows afterwards." Frontend-only.
- [ ] **C10-08-07 ReferralPage badge residuals.** Pill CSS already landed
      (`index.css:10513`, `1422a54`): add `gap:7px;margin-top:14px;` to that rule;
      wrap the bare "Referred by" fragment (`ReferralPage.tsx:558-563`) in
      `className="referral-referred-by"` (class exists unused, `index.css:6309`).
- [ ] **C10-08-08 ReferralPage sticky mobile CTA.** Factor `ctaLabel` after
      `handleContinue` (`ReferralPage.tsx:393-409`), reuse in sidebar button
      (:594-598); after `.job-body` (:607) insert `.sj-sticky-mobile-cta
      .referral-sticky-cta` bar mirroring `JobPage.tsx:1573` (same
      `button-blue sidebar-apply-btn` classes/`handleContinue`, flex:1) plus
      `.campaign-sticky-spacer` div for footer clearance (`index.css:10446`,
      `SiteLayout.tsx:269`); append
      `@media(min-width:861px) and (max-width:900px){.sj-sticky-mobile-cta.referral-sticky-cta{display:flex}}`
      (utility hides ≥861px at `index.css:10406`, layout single-column ≤900px at :3308;
      flow overlay z-100 already above bar z-30).
- [ ] **C10-08-09 Adjacent: create-link JSON guard.** Mirror revoke at
      `CandidateReferrals.tsx:54`: `await res.json()` →
      `await res.json().catch(() => ({ error: "" }))` so non-JSON errors on create
      show the fallback message, not a raw parser error.

## C10.14 Suite + security spot-checks (from `C10_14_SUITE_SECURITY.md`)

No new fixable-now items. All six suite items pass (encoding; schema
guard 47 cols / 27 tables / 24 migrations; libs + workers + frontend
typechecks; CI tsx suites 157/157 over 10 files; production build;
techcheck-regression harness 39/39), and the five security spot-checks
(assessment Shortlisted+tech-check gates on read/draft/submit,
saved-jobs JWT ownership, admin 401 coverage backend + frontend,
tech-check token binding/one-use, referral mail budget) are enforced
in server code. Residuals are Low/Info and already tracked elsewhere:

## C10.14 explicitly not fixable-now

- Gating/counting custom-mode or transactional mail in the daily budget
  (R1) — product decision on what the limit means; see C10_11 Sect. 2.2
  and its items above. Concurrent-sender snapshot overshoot (R5) is
  documented by-design (`referrals.ts:620-624`).
- Moving assessment-read identity out of the GET query string (R2,
  `AssessmentPage.tsx:126-131`) — needs a POST-read endpoint/contract
  change; gates are unaffected.
- Validating saved-job slug existence on add (R3) and aligning the
  assessment-submit tech-check gate code 400 vs draft 403 (R4) —
  backend contract/data-quality changes with no security impact.

## C10.13 — RTL / i18n (appended 2026-12-14; detail in `C10_13_RTL_I18N.md`)

Supersedes in detail: C9-13-01 (done — App-level sync at `App.tsx:199-216`),
C9-13-02 → C10-13-03/04, C9-13-10 (switcher part) → C10-13-07,
C9-13-11 → C10-13-06, C9-02-03 (done at desktop widths) and C9-02-04 →
C10-13-04. Frontend/CSS only; no new translated copy anywhere below.

- [ ] **C10-13-01 Pre-paint `lang`/`dir`.** `index.html:2` ships
      `lang="en"` with no `dir`; both setters are post-paint `useEffect`s.
      Add a tiny inline `<head>` script reading
      `localStorage["sj-locale"]` (base subtag) and setting
      `documentElement.lang` + `dir` from the RTL list before first paint.
- [ ] **C10-13-02 One RTL list.** Export `RTL_LANGUAGES` from
      `lib/locale.ts` (add missing `ug`, drop dead `sd` — not in
      `LANGUAGE_CODES`); use it in `App.tsx:202` and delete the duplicate
      setter at `SiteLayout.tsx:38-43` (keep its `lang` state for `tx()`).
- [ ] **C10-13-03 Logical-property sweep (live rules only).**
      `.careers-search` padding → `padding-inline-start:40px` and
      `.search-icon`/`.search-clear` → `inset-inline-start/end`
      (`index.css:1846,1861,1869`); same shape for `.filter-input` +
      `.search-wrapper svg` (`:3841,3846`); `.job-section-eoe`
      `border-left` → `border-inline-start` (`:2392`);
      `.app-server-error-link` `margin-left:auto` → `margin-inline-start`
      (`:2729`); `.cand-nextstep-card` border + button margin incl. the
      ≤760px reset (`:10477,10480,10486`); `.desktop-nav` margin (`:658`)
      + `[dir=rtl]` underline origin (`:679`); `.back-top` → 
      `inset-inline-end` (`:1748`); admin/candidate `th` + 
      `.import-dropzone` `text-align:left` → `start` (`:3909,4796`;
      `:6022` only if a live usage surfaces); landing split `border-right`
      → `border-inline-end` (`:6714,6905,9403`); scoped
      `[dir="rtl"]` `letter-spacing:normal` reset for Arabic headings
      (`:7307,2236,2053,2426,10471`). Skip dead generations
      (`.service-row`/`.industry-item`/`.faq-item` — no TSX usage).
- [ ] **C10-13-04 Careers Save pill + hero verify.** Inline `right:24` →
      `insetInlineEnd:24` (`CareersPage.tsx:113-123`; measured 100×17px
      overlap with the RTL CTA in C9_02 §1.3, now more visible with the
      `:10528` touch/keyboard CTA reveal). Re-preview Arabic hero at
      1024/1440/390: collage override (`:10524`) is unverified at
      901–~1150px where the 520px text block can still meet the collage.
- [ ] **C10-13-05 Chevron flipping.** Append
      `[dir="rtl"] .dir-flip{transform:scaleX(-1)}` at EOF of `index.css`
      (after `:10531`) and tag forward/back icons, or use pure-CSS scoped
      rules where hooks exist: `.candidate-app-card-chevron` (`:8049`),
      `.admin-pagination svg` (flips Previous+Next correctly,
      `Applications.tsx:718,728`, `ContactsAdmin.tsx:567,577`),
      `.job-breadcrumb li[aria-hidden="true"] svg` (`JobPage.tsx:732,738`),
      `.mobile-nav a:not(.button) svg` (`SiteLayout.tsx:249,256`),
      `.candidate-back-btn`/`.sidebar-back` svgs. TSX sites if tagging:
      `CandidateOverview.tsx:206,215,238,249`, `LandingPage.tsx:406`,
      `AssessmentPage.tsx:566,851,1039`, `CampaignLanding.tsx:194,243,263`.
      `ArrowUpRight` flip-vs-keep is a design call — exclude by default.
- [ ] **C10-13-06 Dates follow stored language.** Add a displayed-locale
      helper + `Intl.RelativeTimeFormat` helper in `lib/locale.ts`
      (pass stored base through; keep the 4 `en-*` currency mappings for
      money — `resolveLocale:83-112` currently collapses ar/de → en-US,
      and `detectLocale:137-157` is the split-brain twin). Swap the
      `"en-GB"` sites (`JobPage.tsx:995`, `CandidateReferralRewardsAdmin.tsx:19`,
      `JobsAdmin.tsx:913`, `CampaignsAdmin.tsx:547`), give date-fns calls a
      locale or route them through the helper
      (`CandidateApplications.tsx:373,792,935`, `Applications.tsx:547,1228`),
      and dedupe the hand-rolled relative dates (`CareersPage.tsx:37-54`,
      `CategoryLanding.tsx:78-94`, `ContactsAdmin.tsx:50-64`) into the
      lib. Browser data only — no dictionary copy. Decide `ar` digits vs
      `ar-u-nu-latn` in the helper. Skip admin sites if R2 option (i) wins.
- [ ] **C10-13-07 Honest switcher labels (interim option B).** In
      `LocaleSwitcher.tsx:38-45,93-102`, mark codes outside
      `TRANSLATED_LANGUAGES` (`i18n.ts:699`) — "— English" suffix or an
      optgroup split — and make `getLanguageLabel` (`locale.ts:371-379`)
      return endonyms via `Intl.DisplayNames([code])` (العربية for `ar`)
      instead of always-English names. Preserves the 120+ requirement;
      owner may still choose trim (option A) — see explicitly-not below.
- [ ] **C10-13-08 Reuse existing keys in chrome.** Footer link labels →
      `tx("nav.jobs")`/`nav.how`/`nav.employers`/`nav.signin`
      (`SiteFooter.tsx:55-57,67,76`); SiteLayout sign-in `aria-label` →
      the corresponding `tx()` keys (`SiteLayout.tsx:210`).
- [ ] **C10-13-09 Read the locale cookie (or stop writing it).**
      `setLocale` writes `sj-locale` for 1 year (`locale.ts:178`) and
      `Legal.tsx:169-177` promises it applies the locale, but
      `getStoredLanguage()` (`:352-368`), `detectLocale()` and
      `LocaleSwitcher.tsx:20-26` only read localStorage. Add cookie as the
      fallback reader (aligns code to disclosure).
- [ ] **C10-13-10 Bidi islands.** `dir="ltr"` + `unicode-bidi:isolate`
      on mono code/email/phone spans in RTL-prone surfaces (portal ref
      code `CandidateApplications.tsx:932`, referral link row, footer
      contact spans `SiteFooter.tsx:39-49`). Zero `dir=` attributes exist
      in TSX today.

## C10.13 explicitly not fixable-now

- **Surface-language policy (report R2):** force `en/ltr` on admin (and
  portal until translated) vs keep global stored `dir` — product
  decision; edit point would be the App sync (`App.tsx:201-208`) or the
  two layouts. Do not add `LocaleSwitcher` to portal/admin before this.
- **Switcher scope (report R6 options A/C/D):** trimming to the 12
  dictionaries reverses the documented owner requirement
  (`locale.ts:308-311`); translating more languages needs reviewed copy
  per dictionary (17 chrome + 26 careers/job keys in `i18n.ts`) — never
  machine-fill. Interim honesty labelling is C10-13-07.
- Translating the remaining surfaces (portal, assessment, forms, FAQ,
  footer phrases without keys, CategoryLanding body, job/assessment/
  campaign content, email) — needs supplied/reviewed copy and new keys;
  the 5 current `translate()` consumers are inventoried in R6.
- Arabic webfont choice, Latin/arab digit policy beyond the C10-13-06
  helper default, and the `ArrowUpRight` flip convention (C10-13-05
  excludes it pending a design call).

## C10.10 — Admin ops regression (from `C10_10_ADMIN_OPS.md`)

Regression-checked against C9-11/C9-12 claims. Already verified landed —
not repeated: JobsAdmin 401 on all four fetch sites (R1), expired-job
exclusion in Mail/Campaign pickers with server backstop (R2), contacts
import extended-fields chain incl. migration 023 + startup guard (R3),
Settings `.admin-alert-ok` green (R5, 8.19:1), save-notice timer race and
echo-merge (R7a/R7b). Remaining items below are residual/new.

- [ ] **C10-10-01 ContentEditor: disable inputs until seed lands (F-A).**
      Add `disabled={!seedReady}` to the textarea/input (`ReferralsAdmin.tsx:374-390`),
      a loading row in the body, and `merge per-field on seed arrival`
      instead of the all-or-nothing dirty guard (`:261-268`) — typing
      before the seed currently leaves global values in untouched fields,
      which the parent diff (`:985`) then writes as overrides. Gate
      Reset (`:424`) on `seedReady` too; add a request-sequence guard in
      `openContentEditor` (`:919-948`).
- [ ] **C10-10-02 ContentEditor: seed-failure state (F-A).** Track
      `seedFailed` in `openContentEditor`: on throw/non-ok/malformed set
      an error + Retry instead of leaving `editorSeed` null forever
      (Save permanently disabled behind "Loading current content…",
      `:451-457`; the "fall back to global" comment at `:943-945` is
      now false). Also teach `interpolatePreview` (`:218-226`) the
      documented `{referredBy}` token (`:99`) and add an Email-tab
      preview (currently none, `:393`).
- [ ] **C10-10-03 Mail Send: disable on red checklist (F-B).** Extend
      the Send `disabled` (`MailAdmin.tsx:674-679`) with the same
      predicates the checklist flags red — `mode === "referral" && !jobSlug`,
      `mode === "custom" && (!subject.trim() || !body.trim())`
      (mirrors `handleSend` guards `:243-258`) — or derive it from
      `checklist.some(i => !i.ok)` excluding the hard-coded rows
      (`:334-342`). Update the "display-only" comment (`:300-302`).
- [ ] **C10-10-04 Picker: surface hidden selections + dedupe count (R4).**
      In `PickerModal` header (`MailAdmin.tsx:954`) show selected-visible
      vs selected-hidden-by-search ("N selected · M hidden by search");
      either add all `selected` items regardless of filter or warn
      before dropping hidden ones at `:1033`. Count additions after the
      parent's dedupe (`:756-761`) in the button label or a post-add
      notice. Split the picker empty state (`:983-987`) into
      load-error / no-data / no-match with Clear search.
- [ ] **C10-10-05 Settings: `!loaded` disable on card-2 fields (R7c).**
      Both branches render `disabled={savingContent}` only
      (`Settings.tsx:341, 354`); change to `disabled={savingContent || !loaded}`
      to match the limit input (`:301`) so failed-load editing is not
      silently discarded by Retry's `setContent` (`:132`).
- [ ] **C10-10-06 Settings: decouple status refetch from save success
      (R7c).** `saveLimit`'s refetch (`Settings.tsx:166-170`) runs inside
      the save `try`; a refetch failure throws via `adminFetch` and
      shows "Failed to save limit" for a saved limit. Wrap the refetch
      in its own try/catch (keep old gauge) and still flash success.
      (Input resync after refetch is C10-11-04.)
- [ ] **C10-10-07 Settings gauge: bind denominator to Sent + states
      (R6).** Reword to "Sent today: X of Z · Remaining: Y"
      (`Settings.tsx:282-284`); add `role="progressbar"` +
      `aria-valuenow/min/max` to the track (`:286`), amber at ≥75% and
      red + "Limit reached" at remaining 0, an explicit
      "usage unavailable" line when `sendStatus` is null (replacing the
      silent collapse at `:279`), and `tabular-nums`.
- [ ] **C10-10-08 Settings: per-card save feedback (R7a residue).**
      Render the notice inside each card's save row (or scroll it into
      view) and extend past 2500 ms / add dismiss; add `role="status"`
      to the banner (`:265`). Clear the timer on unmount.
- [ ] **C10-10-09 Contacts: show imported extended fields (R3 residue).**
      API already returns them (`index.ts:4918-4921`); declare
      city/country/source/notes/referredBy/jobTitle/meetingUrl on
      `ContactRow` (`ContactsAdmin.tsx:23-34`) and render city/country
      under the address cell (`:475-478`) as the cheap first step.
      (Full column set = design call, see report.)

## C10.10 explicitly not fixable-now

- Whether re-import should overwrite non-empty existing contact values
  (currently fill-if-empty, `repositories.ts:1299-1305`) and whether
  no-op rows should count as "updated" (`:1313-1315`) — data-semantics
  decision.
- Campaign destination validation server-side for retained expired
  slugs (`services/campaigns.ts:44-86`) — backend contract change; the
  picker-side exclusion (R2) already landed.
- Whether migration 023 is applied in production — ops verification,
  not code; the startup guard (`services/schema.ts:78-84`) makes a
  missing migration fail loudly rather than silently.

## C10.05 — Candidate shell regression (detail in `C10_05_CANDIDATE.md`)

Live-verified at 1440/390 (mock API, populated + zero + profile-fail modes): `--forest`,
next-step stack, identity chip at zero + capitalisation, and profile lockout PASS;
header-bar flex and cand-shell outline PASS on Profile/Referrals with regressions below.
Already-queued overlaps not repeated: C10-08-01/03/06 (completeness bar, referral URL,
payout wording), C9-05-03/07/08 carried into 10/11/05 below only where still open.

- [ ] **C10-05-01 [P1] Applications header-bar regression.** Global flex
      (`index.css:10508`) + unwrapped `<h1>`+`<p>` siblings
      (`CandidateApplications.tsx:313-324`) puts the subtitle flush-right of the title
      above 720px (measured x730, same y). Wrap h1+p in a `<div>` like Profile/
      Referrals, or scope the rule to `:has(>.button)`.
- [ ] **C10-05-02 [P1] Revoke lost its red.** `.cand-shell .button-outline` (0-2-0,
      `index.css:10509`) beats `.candidate-link-revoke` (0-1-0, `:7330`) — Revoke
      measures identical ink/sage to Copy. Append
      `.cand-shell .candidate-link-revoke{color:#a53d3d;border-color:#e4bcbc}` after it.
- [ ] **C10-05-03 [P2] Ghost + button-sm parity on cand-shell.** No `.cand-shell`
      ghost rule: Sign out (`CandidateLayout.tsx:81`) still transparent/borderless.
      Mirror site-shell `:7970-7978`; give `.button-sm` site-shell padding/font
      (`0 14px`/11px) instead of min-height only (`10510`).
- [ ] **C10-05-04 [P2] Saved-CV squeeze, not stack.** At 390 the filename span is
      44×215px (was overflow, now a per-character column; container 242px tall).
      `@media(max-width:760px)` column layout + `span{flex:none;width:100%}`.
- [ ] **C10-05-05 [P2] Header gutter ≤620px** (carried C9-05-08): cand header/nav
      width `calc(100% - 34px)` alongside `.container` (measured x24 vs x17 @390).
- [ ] **C10-05-06 [P2] Stat-card shadow parity** (carried): add
      `.candidate-stat-card` to the `:10498` list — Referrals stats stay flat
      281×119 vs shadowed panels on the same page and 280×106 Overview cards.
- [ ] **C10-05-07 [P2] Overview next-step icon tile** (carried C9-05-09): wrap bare
      `ClipboardCheck` (`CandidateOverview.tsx:195`) in `.next-step-icon`.
- [ ] **C10-05-08 [P2] Contrast leftovers:** `.candidate-profile-muted` `#7a8796`→
      `#5f6e82` (`:7346`, also used by Overview completeness), `.no-resume` `#8f9eb3`→
      `#5f6e82` (`:5100`), `.candidate-link-row code` `#64748b`→`#526174` (`:5927`;
      input replacement itself is C10-08-03).
- [ ] **C10-05-09 [P3] Zero-state trim** (carried C9-05-07): Overview at 0 hides
      "View all" + duplicate bottom CTA and greets by token-email first name (chip
      already does; hero says "Welcome, there"); Applications suppresses "Tap an
      application…" at `length===0` as well as loading/error.
- [ ] **C10-05-10 [P3] Detail chrome:** move `CandidatePasswordForm` (`:326`) into
      the list branch so it (and the list subtitle) don't sit above the detail view.
- [ ] **C10-05-11 [P3] Brand pill + nav targets** (carried): hide
      `.cand-brand-label` ≤520px (wraps 91×42 @390 while user-name hides);
      `.cand-nav-link` min-height 44px (measured 38px).
- [ ] **C10-05-12 [P3] Recent-row status label:** map "New"→"Received" via the
      StatusBadge label logic in `CandidateOverview.tsx:235` (measured raw "New").

## C10.05 explicitly not fixable-now

- Merging `.cand-*` and `.candidate-*` generations (stat/panel/next-step/title
  systems, F-E–F-G/M) — design-system decision; items above only narrow seams.
- Sticky-header height/nav restructuring (173px @390) — navigation-pattern call.
- Timeline rail/rows and referral-table→cards redesigns — structural; see F-H/F-N.

## C10.12 — Keyboard/focus (detail in `C10_12_KEYBOARD_FOCUS.md`)

Verified still open at trace time. Overlaps already queued (not repeated as new
work): C9-13-03 modal floor, C9-13-04 title-only names, C9-13-06 route-change
focus, C9-13-08 outline unsuppression, C9-13-13 target floor (44px half),
C9-03-02/03 apply error-focus + upload operability, C9-10-10 admin dialog
floor, C9-07-01/03 assessment error/radio. Items below are the deltas this
trace adds or sharpens. All frontend-only, existing strings/classes.

- [ ] **C10-12-01 [P1] Un-gut the five live `:focus` rules — cascade-exact
      list (extends C9-13-08).** Delete `outline:0/none` (keep border/shadow
      as enhancement) at `index.css:2622-2628` (`.app-field`, apply),
      `:1854-1858` (`.careers-search`), `:1946-1949` (`.filter-group select`,
      careers + admin), `:3238-3241` (`.assessment-textarea`, border-only
      today — worst case), `:9862-9865` (`.password-row`, portal — **not** in
      C9-13-08's list). Delete dead `.contact-form` block `:1670-1676` (no
      consumer in tsx) or fix it the same way. Do not touch the rescued set
      (`.filter-input:3852`, `.status-select:4008`, `.filter-select:3865`,
      `.job-editor-field:4904`, `.input-wrapper:5685`, `.landing-v2-form:7045`)
      beyond optionally removing their base `outline:none` — they pass only
      by the `:10346` tie-break (report §2.2).
- [ ] **C10-12-02 [P1] Upload remove-× name (residue of C9-03-03).** Add
      `aria-label="Remove uploaded CV"` to the unnamed new-file ×
      (`JobPage.tsx:1492-1503`; saved-CV sibling at `:1476-1486` already has
      one). The keyboard-operable dropzone half is C9-03-03 — still open:
      `div onClick` `:1462-1464` + `display:none` input `:1521` means Tab
      jumps checkbox→Submit on a required field.
- [ ] **C10-12-03 [P1] Modal inventory correction + trap decision evidence.**
      11 `.modal-overlay` instances exist at trace time, not 12 (C9-13-03):
      NextStepFlow, Campaigns editor, Applications timeline/detail/shortlist,
      Jobs editor, Import, Referrals content/edit/timeline, Mail picker —
      per-modal lines in report §3. Beyond the C9-13-03 floor
      (Escape/initial/return), the trace shows the dialog is **last in Tab
      order** (rendered after its table, e.g. `JobsAdmin.tsx:980`,
      `Applications.tsx:735`) and NextStepFlow's overlay has no click-out
      (`NextStepFlow.tsx:212`). Reuse M5's guard for any Escape handler:
      `Applications.tsx:1407-1409,1463`. Radix `ui/dialog.tsx` is unused —
      adopting it is the alternative to hand-rolling trap/initial/return ×11.
- [ ] **C10-12-04 [P2] Self-unmounting focused controls (new).** After
      activation these unmount and focus drops to body: careers clear-search
      (`CareersPage.tsx:349-357`) and clear-filters (`:462-466,:501-505`) →
      refocus the search input / Filters toggle (refs already pattern-matched
      in `SiteLayout.tsx:163`); SiteLayout Back-to-top (`:273-282`) →
      focus `<main tabIndex={-1}>` after scroll (target exists `:269`);
      portal detail swap (`CandidateApplications.tsx:359-365` → detail
      `:924-926`) → focus the detail Back button or heading on mount, and
      drop/fix hardcoded `aria-expanded={false}` (`:362`).
- [ ] **C10-12-05 [P2] Apply CTA + error focus (sharpens C9-03-02).**
      `scrollToForm` (`JobPage.tsx:689-702`) must move focus (form wrapper
      needs `tabIndex={-1}` at `:1021`, then `.focus()`), not only scroll —
      header CTA's next Tab currently lands on "All positions" (`:782`).
      Invalid submit (`:599-605`): focus first invalid *control* (not just
      scroll `.field-error`), and add `id`+`aria-describedby`/`aria-invalid`
      mirroring LinkedIn (`:1184-1199`) on remaining fields.
- [ ] **C10-12-06 [P2] Assessment scroll-no-focus (sharpens C9-07-01).**
      Focus the existing `tabIndex={-1}` error div instead of only scrolling
      (`AssessmentPage.tsx:108-115,984-993`); "Answer all questions" button
      (`:1043-1059`) → focus first option button of first unanswered
      question (question div `:922-927` is not focusable). Scenario textarea
      (`:955-981`) + PreChecks typing textarea (`PreChecks.tsx:842-860`):
      add `aria-label` from existing prompt text (no new copy needed).
- [ ] **C10-12-07 [P3] Sub-24px AA breaches (extends C9-13-13).** Careers
      clear-search → padding to ≥24px box (`index.css:1867-1878`);
      admin notice dismiss 22px → padding 3px→7px (`:3809-3820`);
      AdminLogin dismiss × → padding/min-size 24px (`AdminLogin.tsx:118-134`);
      careers `.inline-clear` → `padding-block:6px` (`index.css:1988-1997`);
      bare table checkboxes 16px → enlarged hit area on wrapping `td`
      (`:4234-4239`; label-wrapped ones already fine).
- [ ] **C10-12-08 [P3] AdminLogin landmark (half of C9-13-12).** Wrap in
      `<main id="admin-login-content" tabIndex={-1}>` + `sj-skip-link`
      mirroring `AdminLayout.tsx:191,264-266` — the only route outside a
      shell (`App.tsx:286` vs `:287-337`).

## C10.12 explicitly not fixable-now

- Full focus *trap* vs. Escape/initial/return floor for the 11 modals, and
  adopting Radix Dialog vs. a shared hand-rolled hook — interaction-pattern
  decision (evidence in report §3; C9-13-03 floor can land first).
- Radiogroup arrow-key semantics for assessment options (operable as buttons
  today) and the 44px AAA pass — design decisions; C10-12-07 covers only the
  24px AA breaches.
- Translated `aria-label`s for the 15 title-only row actions — English
  strings exist (copy title→aria-label per C9-13-04); localized variants need
  supplied copy, not machine-filled dictionaries.

## C10.07 — Assessment regression (detail in `C10_07_ASSESSMENT.md`)

Regression-checked against C9-07 at HEAD `c58140f` (file unchanged since fix
commit `1422a54`). Verified landed, not repeated: `savedAt` on both session
writes, pick-newer restore, progressbar semantics, options/textarea disabled
while submitting, manual Retry-save + honest draft-failure copy, error Retry
+ `?email=` prefill + demoted secondaries. Items below are the partial/
failed remainder of those fixes plus one fresh race. C9-07 items not listed
here (load timeout, radio semantics, typing checks, per-status copy) remain
queued in the C9.07 section above.

- [ ] **C10-07-01 Narrow the scroll guard.** `AssessmentPage.tsx:97-106`
      allowlists only intro/done/locked/error, so entering `checks`/
      `questions` no longer resets scroll (intro→checks→questions land
      mid-page). Scroll on every step change except
      `questions→submitting` and `submitting→questions`.
- [ ] **C10-07-02 Focus the submit error.** Element has `ref` +
      `tabIndex={-1}` + `role="alert"` (`:984-993`) and scrolls into view
      (`:108-115`) but `.focus()` is never called. In the effect, after
      `scrollIntoView`, call `submitErrorRef.current?.focus({preventScroll:true})`;
      honour `prefers-reduced-motion` for the smooth scroll. Apply the
      same scroll treatment to the draft-failure banner (`:1005-1025`),
      which currently never scrolls.
- [ ] **C10-07-03 Draft status beside progress + Saved state.** Move a
      *persistent* (always-mounted, text-swap) `aria-live="polite"` region
      into the quiz head (`:896-920`) showing Saving…/Saved/Couldn't save,
      instead of the conditionally mounted bottom-only indicator
      (`:995-1003`). In `scheduleDraftSave` (`:266-285`) reset
      `draftRetryRef` and clear `draftSaveError` when a fresh edit starts
      a new save, so Saving… never renders simultaneously with the stale
      error banner and post-exhaustion edits get a full retry budget.
- [ ] **C10-07-04 Retry-save button hygiene.** Move the button out of the
      `role="alert"` div (`:1006-1024`), add
      `disabled={step === "submitting"}` (it stays live during the submit
      POST today), and clear `pendingDraftSaveRef` + the debounce timer
      in the manual-retry handler so it cannot double-POST the same draft.
- [ ] **C10-07-05 Locked heading neutrality.** Lead copy is neutral
      (`:602-606`) but the heading still asserts "Your application is
      under review" (`:601`) for Rejected/Hired too (server collapses all
      non-Shortlisted to `"locked"`, `index.ts:1180-1187`). Copy-only:
      heading → "Your assessment isn't available yet" (keep the lead).
- [ ] **C10-07-06 Device gate: Recheck where it matters.** Render the
      Recheck button in the `mobile` (blocked) branch too, not only in
      the first-paint `checking` flash (`:517-534`; `deviceGuard.ts:216-227`
      makes `checking` effectively unreachable by pointer). Exclude
      `submitting` from `computerRequired` (`:482-486`) so a mid-POST
      verdict flip cannot hide the submit error behind the gate; delete
      the dead render-time mobile intro branch (`:722-766`); add spinner
      + `aria-live="polite"` and a neutral eyebrow to the checking branch.
- [ ] **C10-07-07 `handleStart` timestamp hardening.** Guard
      `Number.isNaN(serverAt)` (unparseable `updatedAt` currently makes
      the server draft always win, `:369-374`) by treating NaN as 0;
      validate parsed session `mcq` values are integers 0–3 before
      `setAnswers` (`:375-387`) so a corrupt copy cannot poison every
      later draft save with 400s.
- [ ] **C10-07-08 Cancel draft-retry timer on submit.** After
      `flushPendingDraftSave` fails, its 2s retry timer (`:251-256`)
      survives into the submit POST and can fire during/after it
      (server-safe but noisy). Clear `draftSaveTimerRef` and
      `pendingDraftSaveRef` when `handleSubmit` settles
      (success, race-loser, locked) in `AssessmentPage.tsx:395-480`.

## C10.07 explicitly not fixable-now

- Pick-newer cross-clock/multi-tab semantics — needs a server-issued
  revision in the draft payload or per-field merge (backend change).
- Touchscreen-laptop hard-block policy (`deviceGuard.ts:81-84`) and
  per-status locked copy for Rejected/Hired — product/backend decisions
  already recorded under C9-07.

## C10.03 — Apply regression + fresh hunt (detail in `C10_03_APPLY.md`)

Regression at HEAD `c58140f`, executed on local preview with `/api/applications`
intercepted + local Worker harness (no prod writes): LinkedIn/portfolio errors
render (R1 PASS), first-error scroll after commit lands (R2 scroll PASS), mobile
inputs measure 16px ≤720px (R4 PASS). Partial/failed: "Other" submits literal
`Other` with no free-text capture (R3), spacer pads `.job-body` before the footer
so the © bar stays under the sticky bar (R5), focus still never moves. Fresh
hunt: upload keyboard path, remove-button label, server past-date, dead fields
all still open — executed proofs in the detail report.

- [ ] **C10-03-01 Complete "Other": free-text swap-in (R3; completes
      C9-03-06).** When country/timezone select equals `Other`
      (`JobPage.tsx:1124,1166`), render a text input bound to the same field
      (label e.g. "Your country"/"Your time zone"), required + ≤100 chars;
      validate non-empty (and not the literal select placeholder). Server
      already accepts any ≤100-char string (`index.ts:711,713`) — no API
      change. Today the payload/stored record is literally `Other`/`Other`
      (intercepted + harness 201).
- [ ] **C10-03-02 Move footer clearance after the footer (R5; completes
      C9-03-10 spacer half).** Replace the misplaced
      `@media (max-width:860px){.job-body{padding-bottom:76px}}`
      (`index.css:10516`) — `.job-body` precedes `<SiteFooter/>`
      (`SiteLayout.tsx:269-271`), so max-scroll still puts the © bar
      (768–822px @390×844) under the 71px bar (top 773px). Add clearance
      after footer content, e.g.
      `@media (max-width:860px){body:has(.job-body) .site-footer{padding-bottom:calc(22px + 76px + env(safe-area-inset-bottom,0px))}}`
      (or a SiteLayout prop). Keep or drop the `.job-body` gap as cosmetic.
- [ ] **C10-03-03 Focus the first invalid control (R2 remainder; same
      delta as C10-12-05's invalid-submit half — implement once).** In the
      rAF callback (`JobPage.tsx:601-604`) after `scrollIntoView`, focus the
      first error's control (`closest(".app-field")` input/select/textarea,
      role textarea, or dropzone for resume errors). Error ids/described-by
      for other fields remain C9-13-09 — not duplicated here.
- [ ] **C10-03-04 Keyboard-operable upload (H1; C9-03-03 still open).**
      Make the dropzone (`JobPage.tsx:1462-1471`) a real
      `<button type="button">` (or `tabIndex={0}` + Enter/Space) triggering
      the input, and/or swap `display:none` (`:1521`) for a
      visually-hidden-but-focusable input. Verify Tab from the last role
      textarea reaches upload before Submit (measured today: Submit →
      footer links, upload skipped). CV is required, so this blocks
      keyboard-only completion.
- [ ] **C10-03-05 Label + enlarge the new-file remove button (H2; name
      half = C10-12-02 — implement once).** Add
      `aria-label={`Remove ${resumeFile.name}`}` to the × at
      `JobPage.tsx:1492-1503` (saved-CV twin at `:1479` already labelled) and
      raise `.upload-remove` 24px → ≥40px hit box (`index.css:2702-2712`;
      target-size half overlaps C9-13-13).
- [ ] **C10-03-06 Server past-date refine (H3).** Add a refine to
      `earliestStartDate` in `workers-api/src/index.ts:727` (and mirror in
      `schema.ts:87`): date string ≥ today (UTC, matching the client's
      `toISOString` check at `JobPage.tsx:578-583`), message "Start date
      cannot be in the past." Executed today: `2020-01-01` and yesterday
      both return 201 and store. Update AUDIT runtime fixtures hardcoding
      `2026-10-01` to future-relative dates when this lands.
- [ ] **C10-03-07 Delete dead fields client-side (H4; C9-03-08 still
      open).** Remove `coverLetter`/`relevantExperience` from the form
      interface/initial state (`JobPage.tsx:176-197`), the invisible profile
      prefill (`:362`) and thereby the `Object.entries(form)` payload
      (`:615-617`). Executed-safe: harness omission returns 201 storing
      `""` (server defaults `index.ts:729-730`); keep Candidate/Admin
      rendering of legacy stored values untouched.
- [ ] **C10-03-08 URL length mirror (R1 residual).** Add
      `maxLength={2048}` + a client >2048 error (rendered under-field like
      the validity errors at `JobPage.tsx:1192-1226`) to both URL inputs;
      measured `maxLength=-1` today vs server `.max(2048)` (`index.ts:704`).

## C10.03 explicitly not fixable-now

- Strict server-side country/timezone enums (beyond the C10-03-01 free
  text) — would break legacy prefilled applications; data decision carried
  from C9-03 §11.
- Local-timezone "today" semantics for the past-date refine — UTC-date
  comparison (client parity) is the fixable-now default; interpreting the
  candidate's zone is a product call (report §5).
- R4 width-vs-coarse nuance (13px inputs on ≥721px coarse tablets) —
  recorded Info in the report; fold into C9-13-13 if wanted.
