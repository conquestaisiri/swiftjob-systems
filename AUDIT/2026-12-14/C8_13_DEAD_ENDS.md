# C8_13 — Dead ends, broken anchors, gates, unreachable pages (route sweep)

- Date: 2026-12-14 · Auditor: read-only subagent sweep · No code edited.
- Scope: every route in `artifacts/swiftjob-systems/src/App.tsx` (32 routes + catch-all),
  every in-app link/button/form targeting them, hash anchors, auth gates,
  no-way-back states, raw/untranslated strings, unreachable pages.
- Method: full source inventory of all `href`/`to`/`setLocation`/template targets,
  `id=` targets, `<form>`/`<button>` handlers, and auth-gate code in
  `artifacts/swiftjob-systems/src` (excluding `components/ui`), plus per-page reads
  of every public/candidate page and the admin shell. Live GET checks (curl) against
  `https://swiftjob.online` for SPA-fallback behaviour only. Wouter behaviour verified
  in vendored source (`node_modules/wouter/src/use-browser-location.js:42,62` —
  `useLocation` is pathname-only, no search/hash; matching is exact via regexparam).

## Route inventory (App.tsx:234-320) and inbound reachability

| Route | Component | Inbound (in-app) | Gate | Body exits |
|---|---|---|---|---|
| `/` | LandingPage | brands/footers everywhere | none | n/a |
| `/login` | CandidateLogin | SiteLayout nav, footer, LandingPage ×3, JobPage duplicate-error, Assessment error/mobile | none (see F10) | Back button + chrome |
| `/login/confirm` | CandidateVerify | email magic link only (`workers-api/src/services/auth.ts:164`) — by design | token in query | error: `/login` + Back; success auto-redirect (F11) |
| `/candidate` | CandidateOverview | SiteLayout My-account, login success, verify redirect | `candidate_token` presence → `/login` | CandidateLayout nav |
| `/candidate/applications` | CandidateApplications | CandidateLayout nav, footer (signed-in), overview rows, verify button, Assessment links | token → `/login`; 401 → `/login` | nav + detail Back |
| `/candidate/profile` | CandidateProfile | CandidateLayout nav, overview card | token → `/login`; 401 → `/login` | nav (F12 blank flash) |
| `/candidate/referrals` | CandidateReferrals | CandidateLayout nav only | token → `/login`; 401 → `/login` | nav (F12 blank flash) |
| `/careers/apply/success` | ApplicationSuccess | JobPage submit redirect only (`JobPage.tsx:629`) | none — accepts any/no params (F4) | `/careers`, `/`, mailto |
| `/assessment` | AssessmentPage | ApplicationSuccess CTAs, CandidateApplications/Overview CTAs (all carry `id+email+ref+job`) | link params `id+email` required → error step | error/locked/done/intro have exits; checks/questions none in body (F16) |
| `/privacy`, `/terms` | Legal | SiteFooter ×2 (every public page), CandidateLogin note | none | breadcrumb `/` + footer |
| `/for-employers` | ForEmployers | SiteLayout nav, footer, LandingPage ×3 | none | CTAs → `/#contact` (F1) |
| `/careers/category/:department` | CategoryLanding | **only** its own related-categories nav (`CategoryLanding.tsx:483`) + static sitemap (8 URLs) — F2 | none; <3 roles → honest empty state with exits | breadcrumb, Browse-all-jobs, related, mailto |
| `/careers/category` → `/careers` | Redirect (App.tsx:257-259) | — | — | — |
| `/careers/apply` → `/careers` | Redirect (App.tsx:260-262) | — | — | — |
| `/careers/:slug` | JobPage | CareersPage/CategoryLanding cards, LandingPage latest-roles, related roles, campaign CTA, `/r/` redirect | none (apply-before-account by design) | breadcrumb, All positions, `#apply` |
| `/careers` | CareersPage | navs/footers/breadcrumbs everywhere | none | cards, mailto CTA |
| `/referral/:code` | ReferralPage | email/admin-generated only (`workers-api/src/services/email.ts:1182`, `referrals.ts:158`) — by design | code → API; invalid → error branch | error: mailto only (F13); success: Continue (F3) |
| `/r/:code` | CandidateReferralLanding | candidate-referral share links (`workers-api/src/index.ts:3588,3613`) | code → API → `window.location.replace` to job/careers | **error branch: no body exit** (F13) |
| `/campaign/:slug` | CampaignLanding | admin copy-link (`CampaignsAdmin.tsx:666`) + external ads | none; missing → "no longer available" | Browse roles / CTA to job |
| `/admin/login` | AdminLogin | AdminLayout redirect, 401 bounce (`lib/adminAuth.ts:13`) | none (shows form even with token — F10) | Back to site (`AdminLogin.tsx:187`) |
| `/admin` + 9 sub-routes | AdminLayout + pages | AdminLayout nav covers all 10 views (`AdminLayout.tsx:42-117`) | `admin_token` presence → `/admin/login`; per-API 401 → bounce | nav, Logout; no public-site link in shell (only Settings:382) |
| *(catchall)* | NotFound | any unmatched path | none | `/` + `/careers` (`not-found.tsx:28-33`) |

Route-order check: `/careers/apply/success` (App.tsx:245) and
`/careers/category/:department` (253) are registered before `/careers/:slug` (263)
and matching is exact, so no slug swallowing. `/careers/apply/<anything-else>` and
`/careers/category/<dept>/<extra>` fall through to the catch-all 404. Slug parsing in
JobPage/CampaignLanding/ReferralPage/CandidateReferralLanding is safe because wouter
location is pathname-only (query strings such as `?ref=` / `?campaign=` cannot pollute
the slug/code) — verified, not a finding.

## Findings

### F1 — HIGH — Cross-page hash anchors have no scroll handling; `#apply` deep links land at top

- No code anywhere reads `location.hash` or restores fragment scroll on mount
  (grep-verified across `src`; only `scrollIntoView` uses are JobPage form/error and
  Assessment unanswered-question).
- `/#process` and `/#contact` are plain `<a href>` (full document reloads, not wouter):
  SiteLayout nav (`SiteLayout.tsx:11,168-177`), SiteFooter (`SiteFooter.tsx:56,58`),
  and all three ForEmployers CTAs (`ForEmployers.tsx:99,182,270` — the employer's only
  conversion path; the page has no form or mailto of its own). Same-page clicks on
  LandingPage work natively; cross-page arrival depends entirely on browser
  fragment-timing against a JS-rendered target (`LandingPage.tsx:447` `id="process"`,
  `:591` `id="contact"` — targets exist). No app code guarantees the landing position.
- `SiteLayout.tsx:114-117` scrolls to top on every location change, which actively
  defeats fragment intent on SiteLayout pages.
- Deep link `/careers/<slug>#apply`: target `id="apply"` (`JobPage.tsx:973`) renders
  only after the async job fetch, and SiteLayout scrolls top on mount — the fragment
  is consumed before the form exists. In-page Apply clicks work via `scrollToForm`
  (`JobPage.tsx:641-654`, `preventDefault` + `scrollIntoView`); shared/bookmarked
  `#apply` links do not.
- Cosmetic knock-on: SiteLayout "How it works" can never be `aria-current`
  (`isNavActive` compares pathname to `"/#process"`, `SiteLayout.tsx:146-147`).
- Skip links are fine: every `#main-content` / `#admin-content` target exists
  (SiteLayout:245, CandidateLayout:96, CampaignLanding:157/183/217, LandingPage:275,
  AdminLayout:265).

### F2 — MEDIUM — Category landing pages are orphaned inside the app

`/careers/category/:department` has no inbound link from `/`, `/careers`, any JobPage
(department shown as plain text), nav, or footer. The only in-app inbound is
CategoryLanding's own related-categories nav (`CategoryLanding.tsx:480-494`), and the
only other discovery path is the 8 static sitemap URLs
(`public/sitemap.xml`, `/careers/category/{data,engineering,entry-level-task,finance,marketing,marketing-business-operations,operations,senior-executive}`).
LandingPage contains the intended cards as **dead code**: `categories`
(`LandingPage.tsx:47-72`) and `departmentCounts` (`:142-153`) are defined and never
rendered (grep: single occurrence each). A visitor who never leaves the app can never
reach a category page except by landing on one from search/a sitemap and hopping
related links.

### F3 — MEDIUM — ReferralPage Continue can route anonymous prospects into the login wall

`ReferralPage.tsx:382-383,393-409`: when there is no next-step room and no
`meetingUrl`, the CTA falls back to a live-job match (`applyHref`, title-matched
against `/api/jobs` at `:263-285`). If the referred job was closed/renamed or the jobs
fetch fails, `applyHref` stays null and `ctaHref` becomes `/candidate/applications` —
which for a token-less prospect bounces to `/login`, then to an empty portal. The
button meanwhile reads the admin CTA label / "Continue to your next step", not
"Apply". Race: `applyHref` is set asynchronously, so an early click takes the same
login-wall path even when a match exists.

### F4 — MEDIUM — ApplicationSuccess fabricates a confirmation with no application

Direct visit to `/careers/apply/success` with no/invalid params renders the full
"Application received" hero for "the position" with reference "—"
(`ApplicationSuccess.tsx:39-50,112-144`); the portal card and check CTAs silently
disappear. Exits exist (`/careers`, `/`, mailto), so it is misleading rather than
trapping — but a bookmarked/shared success URL affirms a submission that may not exist.

### F5 — MEDIUM (conditional) — Turnstile script failure permanently disables sign-in forms

`lib/turnstile.tsx:30-53`: `loadTurnstileScript` resolves only on `onload` /
`window.onTurnstileLoad` / pre-existing `window.turnstile`. There is no `onerror` and
no timeout, so if `challenges.cloudflare.com` is blocked (ad-blocker, network,
CSP), the promise never resolves and the widget never renders. When a site key is
baked into the build (`enabled` is keyed solely on `VITE_TURNSTILE_SITE_KEY`,
`turnstile.tsx:14-15,111`):
- CandidateLogin magic-link submit stays disabled forever
  (`CandidateLogin.tsx:228-234`). Escape exists: the Password tab still works.
- AdminLogin has **no** escape: submit is enabled but the handler always errors
  "Please complete the security check first." (`AdminLogin.tsx:32-35`); only exit is
  Back to site.
Caveat: `.env.example` ships the key empty and the production build value cannot be
confirmed from the repo (entry bundle contains no key reference; the widget code is
in lazy login/admin chunks). If no key is configured in prod, `enabled=false` and this
finding is latent only.

### F6 — MEDIUM — Load-error states: no retry, and two misleading/unsafe renders

- CareersPage load error (`CareersPage.tsx:476-481`): message only — no retry, no
  clear-filters. (The zero-jobs empty state at `:499-508` likewise offers no CTA.)
- CategoryLanding load error (`CategoryLanding.tsx:399-407`): Browse-all-jobs link,
  but no retry.
- CandidateApplications (`CandidateApplications.tsx:332-352`): on fetch failure the
  error banner renders **and** `applications` stays `[]`, so the page simultaneously
  shows "No applications yet / Browse jobs" — a false empty state. No retry.
- CandidateOverview (`CandidateOverview.tsx:84-85,158-162`): thrown errors show a
  banner over zeroed stats ("You have 0 applications"); a non-401 non-ok response
  skips `setError` entirely and silently renders zeros. No retry.
- CandidateProfile (`CandidateProfile.tsx:26,34`): load failure leaves `loading=false`
  with the EMPTY form editable — a user can type partial data and PATCH it over their
  real profile. No retry/reload affordance.
- CandidateReferrals (`CandidateReferrals.tsx:44,86`): error banner only, no retry
  (create-link still functions).
- Admin Overview is the pattern (`Overview.tsx:90-97`: alert-only error screen, no
  retry button); admin mutation failures across Applications/JobsAdmin/ContactsAdmin/
  ReferralsAdmin/CampaignsAdmin surface via `alert()` (22 call sites) with no in-page
  recovery control.

### F7 — MEDIUM — Raw/untranslated strings are systemic; locale switcher over-promises

- `lib/i18n.ts:1-6,7-50`: only 50 keys exist. Dictionaries: English + 11 partial
  (es, fr, de, pt, it, nl, sv, pl, ar, hi, zh) — `Partial<Record<...>>`, missing keys
  fall back to English per-key (`i18n.ts:691-697`).
- `LocaleSwitcher.tsx:29,38-45` offers the 4 English locales (`lib/locale.ts:43-48`)
  plus 120+ `LANGUAGE_CODES`; every language without a dictionary (and every page
  below) renders English.
- `tx()` call counts per page file: LandingPage 17, CareersPage 12, JobPage 14 —
  **every other page/component is 0**: all Candidate* pages, CandidateLayout,
  AssessmentPage, ApplicationSuccess, CategoryLanding, CampaignLanding, ReferralPage,
  CandidateReferralLanding, Legal, ForEmployers, not-found, App.tsx fallback/error,
  SiteFooter link labels (headings translate; links at `SiteFooter.tsx:55-85` are raw
  English, visible on every public page), SiteLayout titles/aria-labels
  (`SiteLayout.tsx:52-55,186,206,254`), and the entire admin.
- `<html lang="en">` is static (`index.html:2`) and never updated on locale change.
- JobPage hardcodes `en-GB` date formatting (`JobPage.tsx:947-954`).
This is documented fallback behaviour (i18n.ts header), so it is a coverage/truthfulness
finding, not a crash: do not claim non-English locales are translated.

### F8 — LOW — Placeholder `href="#"` on the meeting/room trigger

`CandidateApplications.tsx:433-451`: when a next-step room flow exists, the anchor's
href is `"#"` and the click is intercepted to open the modal. Mouse users are fine,
but middle-click/Ctrl-click/new-tab lands on `#` (top), and no-JS activation jumps to
top. This is the only literal `#` href in the app (all other buttons inventoried have
real handlers — see Checked OK).

### F9 — LOW — Dead links, dead references, dead code

- SiteFooter "LinkedIn" is a plain `<span>`, styled like a link (`SiteFooter.tsx:86`).
- CareersPage FAQ: "Full details in our privacy policy." is plain text, no anchor
  (`CareersPage.tsx:599-601`).
- JobPage privacy note: "See our privacy policy for details." plain text
  (`JobPage.tsx:1482-1487`).
- NextStepFlow error branch instructs "contact HR" with no mailto/link
  (`NextStepFlow.tsx:290-293`; the X/Cancel close controls do exist at `:236,344`).
- LandingPage `categories` + `departmentCounts` dead code (see F2).
- `PerchAdSlot` is exported but rendered nowhere (`PerchAdSlot.tsx:30`; LandingPage:22-23
  comment says intentionally kept) — dead code, not user-facing.

### F10 — LOW — Signed-in users are not redirected away from login pages

CandidateLogin never checks for an existing `candidate_token`; LandingPage's header,
mobile menu, and portal CTA always link to `/login` (`LandingPage.tsx:230,261,578-583`)
even when signed in — unlike SiteLayout's token-aware "My account"
(`SiteLayout.tsx:119-130,184`). Escape exists via SiteLayout header on the login page
itself. AdminLogin likewise shows the form with a valid `admin_token` present
(`AdminLogin.tsx` has no token check; only success navigates to `/admin` at `:68`).

### F11 — LOW — CandidateVerify redirect race; magic-link token left in URL/history

Success schedules `window.location.href = "/candidate"` after 2s
(`CandidateVerify.tsx:53-55`) while the button links to `/candidate/applications`
(`:105-110`) — clicking the button does not cancel the timer, so the user is then
yanked to the overview. Until redirect, the one-use token remains visible in the
address bar and in history (Back returns to a now-used token → error state at
`:118-139`, which does offer recovery). Related: no fetch timeouts anywhere on
verifying/loading screens (CandidateVerify verifying spinner `:69-91`, Assessment
loading, JobPage loading) — a hung request spins indefinitely with chrome-only exits.

### F12 — LOW — Blank-flash candidate gates; JobsAdmin mutations skip the 401 bounce

- CandidateProfile/Referrals/Applications render `null` when tokenless
  (`CandidateProfile.tsx:33`, `CandidateReferrals.tsx:83`,
  `CandidateApplications.tsx:302-304`) — blank white page until the effect's
  `window.location.href = "/login"` fires. Overview flashes shell+spinner
  (`CandidateOverview.tsx:60-64,139-143`). All candidate gates use full-reload
  redirects; invalid-token handling itself is correct per page (401 → clear + `/login`).
- JobsAdmin: `loadJobs` bounces on 401 (`JobsAdmin.tsx:642-645`) but save/delete/
  toggle mutations (`:661-739`) do not — on a mid-session expired token they only
  `alert()` and leave stale data on screen until reload/navigation. Every other admin
  page's fetches route through `isUnauthorized`/`handleAdminUnauthorized` or
  `adminFetch` (verified per file).

### F13 — LOW — Thin error branches on referral landings

- `/r/:code` error branch (`CandidateReferralLanding.tsx:10`) shows heading + API
  message with **no body exit** (SiteLayout chrome only).
- `/referral/:code` error branch (`ReferralPage.tsx:340-366`) offers mailto support
  only — no `/careers` recovery link for prospects holding a dead briefing link.

### F14 — LOW — No-JS visitors get a blank page

`index.html:76-79` is an empty `#root` with no `<noscript>` fallback, message, or
contact link. JS-disabled/blocked visitors see an empty document (even the SPA shell
they may have received 200 for is inert content-wise).

### F15 — LOW — Route error boundary is reload-only

`App.tsx:151-173`: a persistently failing lazy chunk (e.g. stale hashed asset after
deploy) traps the user in reload-loop with no link home/careers. The loading fallback
is also raw English ("Loading page", `App.tsx:133-147`) in all locales.

### F16 — LOW — Assessment checks/questions steps have no in-body exit; latent blank render

AssessmentPage error/locked/done/intro/mobile branches all carry exits
(`AssessmentPage.tsx:368-374,394-401,437-440,480-487,576-583,663-686`), but the
`checks` step (`:494-534`, PreChecks has no cancel/back — only a mailto in help text,
`PreChecks.tsx:650`) and `questions` step (`:711-837`) offer no save-and-exit control;
continuation relies on autosaved drafts + SiteLayout chrome. Latent edge:
`if (!config) return null` (`:701`) renders a fully blank page if the questions step
were ever reached with `track === "none"` (currently guarded upstream at `:262-263`).

### F17 — LOW — "Back" buttons guess from history length

CandidateLogin Back (`CandidateLogin.tsx:342-348`) and CandidateVerify Back
(`CandidateVerify.tsx:147-153`) use `window.history.length > 1` → `history.back()`.
In a tab with prior unrelated history this exits the funnel unexpectedly; the `/`
fallback therefore rarely fires. (CandidateVerify's primary recovery link is unaffected.)

## Checked OK (no finding)

- SPA fallback: no `_redirects`/`404.html` exists in `public/`, and
  `public/_worker.js:134-137` returns `env.ASSETS.fetch` directly — but live GETs
  confirm Cloudflare Pages ASSETS serves the index shell with 200 for deep and bogus
  paths (`/careers`, `/definitely-not-a-route-xyz`, `/login/confirm?token=x`,
  `/candidate/applications` all 200, text/html). Refresh/deep-link/email-link entry
  works; unknown paths reach the in-app NotFound. **Not** a 404 dead end.
- Catch-all NotFound (`not-found.tsx`) has working exits and correct noindex handling.
- JobPage unknown/closed slug → soft-404 branch with "View all positions" exit
  (`JobPage.tsx:475-497`); CampaignLanding unknown slug → closed branch with
  Browse-roles exit (`CampaignLanding.tsx:173-205`); loading branches of both keep
  chrome exits.
- All 10 admin views reachable from AdminLayout nav; admin 401 expiry bounces to
  `/admin/login` consistently (`lib/adminApi.ts:35-39`, `lib/adminAuth.ts:7-14`, and
  per-page `isUnauthorized` checks) — except JobsAdmin mutations (F12).
- Every `<button>`/`<Button>` inventoried (~150 sites) has an `onClick` or is a
  submit inside a wired form; every `<form>` (16 sites) has a real `onSubmit`
  (Landing contact/search, JobPage apply, CandidateLogin ×2, CandidatePasswordForm,
  AdminLogin, admin editors/settings/import). No `href="#"` placeholders besides F8,
  no `javascript:` hrefs, no TODO handlers. Disabled states are transient
  (submitting/saving/busy) except conditional Turnstile (F5) and explained
  MailAdmin send gating (`MailAdmin.tsx:642-667` checklist + disabled reasons).
- Candidate gate correctness per AGENTS.md: portal token gates are enforced in-page
  (not just hidden buttons) on all four candidate routes, and 401s clear the token;
  JobPage apply works without an account and only *prefills* when a valid token
  exists (`JobPage.tsx:297-361`); assessment availability is server-driven
  (`AssessmentPage.tsx:124-137`, locked step reachable only with valid link params).
- Email-borne inbound routes verified in workers-api: `/login/confirm?token=`,
  `/referral/<code>`, `/r/<code>` all generated server-side.
- `/assessment` direct visit with incomplete params → explicit error step with
  Sign-in/Browse exits (`AssessmentPage.tsx:99-105,381-406`), not a blank wall.
- NextStepFlow modal: close (X) and Cancel footer present in waiting/error/ready
  phases (`NextStepFlow.tsx:236,340-350`); error phase has retry (`:299-311`).

## Severity summary

| ID | Severity | Short title |
|---|---|---|
| F1 | High | Cross-page `/ #process`, `/#contact`, deep-link `#apply` have no scroll handling |
| F2 | Medium | Category pages orphaned in-app; landing cards are dead code |
| F3 | Medium | Referral Continue falls back to login wall for anonymous prospects |
| F4 | Medium | ApplicationSuccess shows fake confirmation without params |
| F5 | Medium (cond.) | Turnstile script failure can permanently disable login submits |
| F6 | Medium | Error states lack retry; false-empty and editable-empty renders |
| F7 | Medium | Untranslated strings systemic (50 keys, 11 partial dicts, 120+ picker) |
| F8–F17 | Low | `#` href, dead refs/code, signed-in login loops, verify race, blank flashes, thin referral errors, no-noscript, reload-only boundary, assessment exits, Back heuristic |
