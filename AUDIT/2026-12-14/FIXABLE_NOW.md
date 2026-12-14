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

## Explicitly not fixable-now

- F7 full translation coverage — requires supplied/reviewed translations for the
  50-key dictionary per language and new keys for currently-raw pages; per repo
  guidance do not invent copy. Interim cheap half-fix if wanted: trim the
  LocaleSwitcher to languages/locales actually translated (product decision).
- F5 prod Turnstile enablement — build/env decision outside the frontend code.
