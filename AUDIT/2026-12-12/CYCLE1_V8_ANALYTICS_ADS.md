# Cycle 1 — V8: Analytics + Ads Wiring Coherence (READ-ONLY)

Date: 2026-12-12 · Scope: `tracking.ts` Meta routing + 12-event taxonomy,
`analyticsBridge.ts` + `App.tsx` init, every `trackClientEvent`/`trackEvent`
call site in `artifacts/swiftjob-systems/src`, Worker analytics zod enum +
admin summary, `PerchAdSlot` guards/placements, `CampaignLanding` CTA path,
`SavedJobsButton` event. Policy comparator: `AUDIT/2026-12-12/ADS_POLICY.md`.
No code edited, nothing deployed, no email/data touched.

**Snapshot caveat:** the working tree is dirty (several in-scope files are
modified/untracked from concurrent cycle work, per `git status`). Line numbers
are for the working tree at audit time. One file changed *during* this audit:
`LandingPage.tsx` still had `<PerchAdSlot />` at the first grep (~line 654)
and had it removed (with the explanatory comment at line 20–21) by the final
grep. Ads findings below describe the **final** state; this churn is itself
evidence the tree must be re-grepped after merges.

---

## Verdict: FAIL — do not trust these numbers for funnel or ads decisions

Site behaviour is unaffected (every tracker is fire-and-forget, failures
swallowed). The *measurement* is not trustworthy:

| Layer | Verdict |
|---|---|
| First-party enum coherence (client ↔ server) | **PASS** — identical 12 names, same order |
| First-party call-site wiring | **CONDITIONAL** — 9/12 live, sound per-mount guards, but refresh/remount duplicates and 3 dead events |
| Meta pixel | **FAIL if enabled** — bootstrap stub is missing, so the pixel never initializes; custom-event names non-canonical; `Lead` conflated |
| Admin summary endpoint/UI contract | **PASS** on shape; inherits the inflated/PII-bearing rows below |
| Ads placement today | **PASS by absence** — zero placements (matches ADS_POLICY recommendation) |
| Ads readiness to re-enable | **FAIL** — no consent gate, guard gaps (dormant while unplaced) |

**P0: none proven.** No finding blocks the site, and the repo cannot prove
`VITE_META_PIXEL_ID` is set in the production build (build-time env only).
If that ID *is* set in production, V8-01 escalates to P0 for paid-attribution
purposes. Owner must confirm the build env — see Fixable-now vs owner items.

---

## Findings P1

### V8-01 (P1) Meta pixel bootstrap is broken — events queue into a dead array
`tracking.ts:34-46` sets `window._fbq ??= []`, loads `fbevents.js`, then, since
`window.fbq` is not yet a function, pushes `["init", ID]` onto the plain
`_fbq` array. There is **no canonical fbq stub anywhere** (grep `fbq|fbevents`
in the artifact hits only `tracking.ts`; `index.html` has no pixel snippet).
Fetched `fbevents.js` (v2.9.447) begins by dereferencing the bare global
`fbq.version=…`, which presupposes the snippet stub (`window.fbq` function
with `.queue`/`.push`/`.loaded`/`.version`, `_fbq` aliased to it). Without
that stub the script cannot initialize as intended, the queued `init` is
never consumed, and later `trackEvent` calls (`tracking.ts:67-75`) either
push onto the same dead array or call an uninitialized `fbq`. Result: when
`VITE_META_PIXEL_ID` is set, **zero Meta events are delivered, silently**
(try/catch at `:76-78` swallows everything). First-party POSTs are unaffected.
Fix: install the proper stub before `loadScript`, init exactly once (the
`initialized` flag at `:15,35` is sound), and do **not** copy the standard
snippet's extra `fbq('track','PageView')` — `PageViewTracker` already sends
PageView via the routing at `tracking.ts:177-179`, so adding it would create
the very double-count this audit was asked to check for.

### V8-02 (P1) `page_view` stores the full query string — tokens/emails in analytics, admin routes pollute the funnel
`App.tsx:141-151` keys the event on `location + useSearch()` (full search
string) and sends it as `path` (`tracking.ts:187-195,215,222`). Routes whose
query carries secrets/PII therefore write them to `analytics_events.path`:
`/login/confirm?token=…` (`CandidateVerify.tsx:9`), `/assessment?id&email&ref&job`
(`ApplicationSuccess.tsx:94`), `/careers/apply/success?…email&id…`
(`JobPage.tsx:512-522`), `/login?email=…`. The server stores `path` verbatim
(`workers-api/src/index.ts:2000,2080`) and the summary endpoint returns it raw
(`:2129,2165-2173`); only the admin UI strips it (`AnalyticsInsights.tsx:136-140`).
Separately, `PageViewTracker` wraps the whole router (`App.tsx:180,262`), so
every `/admin/*` navigation also records a `page_view` (and, once V8-01 is
fixed, a Meta PageView) counted in the same totals the owner reads.
Fix (client + server defence in depth): send pathname only (or an allowlist
such as `utm_*`/`campaign`/`q`), skip `/admin/*` and token-bearing routes, and
strip `?…` from `path` in the zod schema on ingest. Already-stored rows are a
data decision for the owner (out of scope here).

### V8-03 (P1) `apply_submit` fires per mount of the success page — refresh/back/direct visits inflate conversions
The sole caller, `ApplicationSuccess.tsx:51-63`, is a bare `useEffect(…, [])`:
no dedupe ref/session key (contrast the campaign visit logic in
`CampaignLanding.tsx:51-65`) and not even gated on `applicationId` being
present — a direct visit to `/careers/apply/success` fires `apply_submit`
(first-party + Meta `CompleteRegistration` via `tracking.ts:177-179`) with
`jobSlug: undefined` and `position: "the position"`. Refreshing or
back-navigating to the success URL re-fires both systems. The summary counts
these rows as applies (`workers-api/src/index.ts:2151-2152`;
`AnalyticsInsights.tsx:201-214`), so admin "applies" can exceed real
applications. `main.tsx` has no StrictMode wrapper, so dev double-effects are
not the cause; genuine remounts are. Fix: sessionStorage dedupe keyed by
`applicationId` + gate on a non-empty `applicationId`.

### V8-04 (P1) Three of twelve first-party events are dead: `contact_submit`, `locale_changed`, `currency_changed`
Grep-verified: these names occur only at declaration (`tracking.ts:93-94,98`)
and in Privacy copy (`Legal.tsx:120-121`, which tells users they *are*
recorded).
- `contact_submit` — the landing enquiry form succeeds at
  `LandingPage.tsx:109-123` (`POST /api/contact`, then reset) with no tracking
  call. The obvious caller exists and is unwired.
- `locale_changed` — `LocaleSwitcher.tsx:48-57` calls `setLocale()` only;
  `lib/locale.ts:165,181-182` dispatches `sj-locale-change`, consumed solely
  by other switchers (`LocaleSwitcher.tsx:40`). Nobody bridges it to
  analytics (unlike the `sj-job-saved` bridge).
- `currency_changed` — there is no independent currency action: currency is
  derived from locale (`lib/locale.ts:125-129`) and the switcher is a single
  combined select. The event is conceptually obsolete unless a separate
  currency picker is added.
Fix: wire `contact_submit` on success (`properties: { interest }` only — no
email/message); wire `locale_changed` via the `sj-locale-change` event
passing the chosen locale; remove `currency_changed` from **both** enums +
Legal copy, or emit it only when the derived currency actually changes
(1 interaction = 2 rows — document whichever is chosen). Removing from the
server enum alone is safe (zero callers) but must ship with the client change.

### V8-05 (P1) Meta `Lead` is conflated, and campaign CTA fires it on click intent
`trackEvent("lead")` has two unrelated callers: every campaign CTA click
(`CampaignLanding.tsx:92-95`, from both hero `:185-191` and sticky `:204-212`
anchors — a click, before any application exists) and assessment completion
(`AssessmentPage.tsx:313-316`, a candidate who already applied). Meta
aggregates them into one `Lead` conversion; neither is deduped (repeated
CTA clicks/back-navigation recount; contrast the session-deduped visit at
`CampaignLanding.tsx:56-64`). The plain `<a href>` CTA also navigates
immediately: the first-party POST survives via `keepalive` (`tracking.ts:226`),
but a queued fbq call may be lost on unload. Fix: owner picks one canonical
`Lead` definition; minimum viable fix now is session-dedupe per campaign slug
(mirror the visit logic) and moving the click-intent event to a custom event.

### V8-06 (P1 before any re-placement; dormant today) Ad consent + guard gaps in `PerchAdSlot`
Currently compliant **only because nothing renders the component** (see Ads
section). If reused (e.g. future guides): (a) `isAdAllowedHere()`
(`PerchAdSlot.tsx:20-25`) has no consent check — `embed.js` loads near-viewport
with no PECR/ePrivacy opt-in, and `Legal.tsx` discloses Meta (`:154-165`) and
the locale cookie (`:167-178`) but never Perch/advertising cookies
(ADS_POLICY §5); (b) the blocklist (`:12-18`) omits `/r/`, `/referral/`,
`/campaign/`, `/for-employers`, bare `/careers`, `/privacy`, `/terms` —
ADS_POLICY §4 recommended adding `/^\/r(?:\/|$)/` before reuse; it is a
blocklist, not the guides-only allowlist the policy recommends; (c) the guard
reads `window.location.pathname` at render (`:23,29`) — safe for a
route-mounted slot, stale if ever placed in a persistent layout (ADS_POLICY
§2 limitation). Treat (a)+(b) as release gates for any placement.

---

## Findings P2

- **V8-07 Meta custom names non-canonical.** `tracking.ts:54,56` map
  `cta_click → "CustomizeEvent_cta_click"` and `referral_start →
  "CustomizeEvent_referral_start"`, sent via `fbq("track", …)`. Canonical API
  for custom events is `trackCustom`. The former is dead (zero callers); the
  latter is live (`ReferralPage.tsx:247`) and may be dropped/nonstandard —
  unverifiable from the repo, and currently masked by V8-01. Verify with Meta
  Test Events after the stub fix; add a `trackCustom` branch. Related
  inconsistency: `view_content` fires only on `CampaignLanding.tsx:37-40`;
  the main content surface `JobPage` never fires Meta ViewContent.
- **V8-08 Stale coordinator comments now false.** `analyticsBridge.ts:27-30`,
  `campaignApi.ts:61-63`, `SavedJobsButton.tsx:15-18` and `lib/savedJobs.ts:22-24`
  claim `job_save`/`job_unsave`/`campaign_cta_click` are "not yet accepted" by
  the backend. The Worker enum accepts all of them (`workers-api/src/index.ts:1987-1990`).
  Risk: a future dev "fixes" the phantom gap by supplementing calls (the exact
  double-fire the comments warn against). Comment-only fix.
- **V8-09 `job_search` filters silently dropped server-side.** Client sends
  `properties.filters: string[]` (`CareersPage.tsx:245-247`); server
  `sanitizeMeta` (`workers-api/src/index.ts:3277-3289`, shared with referral
  meta) keeps only string/number/boolean values, so `filters` is discarded
  (`queryLength` survives). Fix: join to a comma string client-side, or extend
  the sanitizer deliberately.
- **V8-10 Campaign `job_view` conflates with JobPage views in summary.**
  `CampaignLanding.tsx:80` sends only `jobSlug`; the DB `path` distinguishes
  `/campaign/…`, but `byJob` groups by slug only (`workers-api/src/index.ts:2114-2158`),
  so campaign landings + job pages sum into one `views` number. Add
  `properties: { source: "campaign" }` or split summary by path prefix. Also
  `view_content` (`CampaignLanding.tsx:37`) has no dedupe ref unlike its
  sibling `job_view` ref (`:75-81`) — remounts refire Meta ViewContent.
- **V8-11 No server-side dedupe for analytics POSTs.** Public ingestion
  (`workers-api/src/index.ts:2015-2091`) inserts every valid event; there is
  no event-id column/unique constraint (`workers-api/src/schema.ts:429-464`,
  migration 019). All dedupe is per-mount client refs, lost on refresh/remount.
  Durable fix needs a client-generated event ID + unique index (migration +
  deploy — not fixable-now, see below).
- **V8-12 `locale` column does not mean chosen locale.** `tracking.ts:196-203`
  defaults to `navigator.language`; no caller passes `props.locale`. Even
  `page_view` rows report browser language, not the `sj-locale` selection.
  Fix alongside V8-04 by passing `detectLocale()`.
- **V8-13 Admin `actorKey` stored as raw email** (`workers-api/src/index.ts:2046-2047`)
  while candidates are SHA-256-hashed (`:2036-2038`). Summary never exposes
  `actorKey`, so impact is internal consistency only; hash admins the same way.
- **V8-14 Bridge literal sync risk.** `analyticsBridge.ts:10` hardcodes
  `"sj-job-saved"` vs `SavedJobsButton.tsx:25` `JOB_SAVED_EVENT` (type-only
  import gives no compile-time equality check on the string). A rename
  silently kills `job_save`/`job_unsave`. Export the constant from a shared
  lib or assert equality in a test.
- **V8-15 `trackClientEvent` sends no credentials.** Fetch omits
  `credentials` (`tracking.ts:222-229`); candidate/admin actor derivation
  (`workers-api/src/index.ts:1930-1937,2029-2053`) then only works same-origin.
  Fine for the current same-origin deploy; silently degrades to `anonymous`
  if `VITE_API_URL` ever points cross-origin.

---

## Call-site inventory (runtime sites only; comments/defs excluded)

### `trackClientEvent` (first-party POST `/api/analytics/events`, `tracking.ts:169-233`)

| # | Event | Site | Trigger | Dedupe / guard | Systems hit |
|---|---|---|---|---|---|
| 1 | `page_view` | `App.tsx:150` (`PageViewTracker` `:141-154`) | every route change | ref keyed on path+search collapses same-URL repeats; per-mount only | first-party + Meta `PageView` (routed `:177-179`) |
| 2 | `job_save`/`job_unsave` | `analyticsBridge.ts:46` | `sj-job-saved` window event from `SavedJobsButton.tsx:83-88` | singleton listener (`analyticsBridge.ts:36-38`); one dispatch per toggle; other mounted buttons only re-sync state, never dispatch | first-party only |
| 3 | `campaign_cta_click` | `campaignApi.ts:67` via `trackCampaignCta` (`:65-72`) | campaign CTA click (`CampaignLanding.tsx:93`) | none (repeat clicks recount — V8-05) | first-party + `POST /api/campaigns/:slug/visit {clickedCta:true}` (`:71`) |
| 4 | `apply_submit` | `ApplicationSuccess.tsx:54` | success-page mount | **none — V8-03** | first-party + Meta `CompleteRegistration` |
| 5 | `login_success` | `CandidateLogin.tsx:96` | password login OK (token stored `:95` first) | handler-level; mutually exclusive with #6 | first-party |
| 6 | `login_success` | `CandidateVerify.tsx:45` | magic-link verify OK | `attemptedTokenRef` (`:27-30`) + single-use token | first-party |
| 7 | `job_search` | `CareersPage.tsx:245` | filter/query change, 600 ms debounce (`:233-258`) | debounce; skips empty/no-filter states | first-party (`filters` dropped server-side — V8-09) |
| 8 | `job_view` | `JobPage.tsx:334` | job loaded | ref per slug (`:332-335`) | first-party |
| 9 | `apply_start` | `JobPage.tsx:538` | first form focus (`onFocusCapture`) | `applyStartedRef`, reset on slug change (`:323-325,535-539`) | first-party |
| 10 | `job_view` | `CampaignLanding.tsx:80` | campaign job loaded | ref keyed `slug:jobSlug` (`:75-81`) | first-party (conflated in summary — V8-10) |

Indirect chains verified: save toggle → `sj-job-saved` →
`initAnalyticsBridge()` (init at `App.tsx:158`, cleanup returned from effect)
→ event #2. Its only placement is `CareersPage.tsx:120` (sibling of, not
inside, the card `Link`, `:107-122`); the button's `preventDefault`/
`stopPropagation` (`SavedJobsButton.tsx:74-92`) means a save never navigates,
so no spurious `job_view`/`page_view`. Campaign non-click visit
(`CampaignLanding.tsx:51-65`) goes session-deduped straight to
`recordCampaignVisit(slug, false)` — it is **not** an analytics event and
does not double with #3 (distinct `clickedCta` payloads, one code path each).

### `trackEvent` direct (Meta-only, never POSTed to the Worker)

| Event | Site | Trigger | Guard |
|---|---|---|---|
| `view_content` | `CampaignLanding.tsx:37-40` | campaign fetch succeeds | `cancelled` flag (`:24,28`); no remount dedupe (V8-10) |
| `lead` | `CampaignLanding.tsx:94` | CTA click (hero + sticky anchors share `handleCta:92-95`) | none (V8-05) |
| `lead` | `AssessmentPage.tsx:313-316` | assessment POST returns OK | submit button `disabled` while submitting (`:801`), step→done removes form |
| `referral_start` | `ReferralPage.tsx:247` | Continue click | `tracking` flag (`:246,253,270`); fires before backend click succeeds, sequential retries recount |

No other callers exist (grep over `src/`). `CandidateReferralLanding`
(`/r/:code`) fires nothing.

### Init wiring
`main.tsx:8` calls `initTracking()` once pre-render (no StrictMode);
`trackEvent` re-calls it defensively (`tracking.ts:63`) behind the
`initialized` flag. `initAnalyticsBridge()` runs in `App.tsx:158` with proper
cleanup; the singleton guard (`analyticsBridge.ts:36-38`) prevents a second
listener — this specific double-count the bridge was built to avoid is handled
correctly. With no `VITE_META_PIXEL_ID`, `trackEvent` returns at
`tracking.ts:64` and first-party POSTs continue — the documented no-op holds
for Meta, not for first-party (by design).

---

## Enum coherence check

Client `CLIENT_EVENT_NAMES` (`tracking.ts:86-99`) vs server zod enum
(`workers-api/src/index.ts:1978-1991`): **identical 12/12, same order**
(`page_view, job_view, job_search, apply_start, apply_submit, login_success,
locale_changed, currency_changed, job_save, job_unsave, campaign_cta_click,
contact_submit`). Payload fields also align exactly with the `.strict()`
schema (`:2013`): every field `trackClientEvent` sends (`tracking.ts:205-220`)
is declared (`sessionId, entityType/Id, jobSlug, source, medium, campaign,
path, locale, country, device, properties, occurredAt`); `undefined` fields
are dropped by `JSON.stringify`. DB has no CHECK on `event_name`
(`schema.ts:439`, migration 019) — the zod enum is the sole gate. No mismatch
today; the two lists are maintained in separate repos-of-record with no shared
constant or contract test (none found), so drift is possible — V8-04's
`currency_changed` removal must touch both sides together.

Liveness of the 12: live — `page_view, job_view, job_search, apply_start,
apply_submit, login_success, job_save, job_unsave, campaign_cta_click` (9);
dead — `locale_changed, currency_changed, contact_submit` (3, V8-04).
`country` is never sent by any caller (server derives it from
`cf-ipcountry`); `device` client value is accepted then overwritten
server-side (`workers-api/src/index.ts:2010,2083`) — coherent.

Meta taxonomy (`tracking.ts:4-10,50-57`): `page_view→PageView`,
`view_content→ViewContent`, `lead→Lead`, `cta_click→CustomizeEvent_cta_click`
(dead), `apply_submit→CompleteRegistration`, `referral_start→
CustomizeEvent_referral_start`. Only `page_view`/`apply_submit` are reachable
via `trackClientEvent` routing; the other four are Meta-only and invisible to
the first-party summary (ad-blockable, and currently undelivered per V8-01).

---

## Summary endpoint coherence
`GET /api/admin/analytics/summary` (`workers-api/src/index.ts:2095-2179`,
`adminAuth`): days clamped 1–30 (default 7), returns
`{days,totalEvents,byEvent,byJob,recent}` with aggregates only — no
`actorKey`/`properties`/email selected. `byJob` counts only `job_view` +
`apply_submit` per slug, top 8 (`:2143-2158`). Client
`AnalyticsInsights.tsx` (mounted `Overview.tsx:276`) fetches it without a
`days` param (`:151`) and its defensive normalisation matches the server keys
exactly (`page_view`, `apply_submit`, `login_success` at `:194,202,217`);
its alias fallbacks are harmless. Caveats are upstream (V8-02 raw `path` in
`recent`, V8-03/V8-10 inflated counts) — the contract itself is coherent.
Counts are event counts, not unique sessions/users; nothing in the schema
supports uniqueness claims.

---

## Ads vs ADS_POLICY.md
Final grep (`PerchAdSlot` usage, `adsbygoogle|pagead2|ca-pub-|googlesyndication|perchads`
over the artifact): **zero placements, zero AdSense**. The only `perchads`
hit is the embed URL constant in the (now unused, untracked-in-git)
`PerchAdSlot.tsx:3`; `.perch-ad-*` CSS remains at `index.css:6781+` as dead
code. This satisfies ADS_POLICY §4's recommendation (no ads on funnel pages;
landing slot removed — the §6 snippet has effectively been applied to
`LandingPage.tsx`, whose `:20-21` comment says so) and §1's "confirm AdSense
against live site" remains an owner check outside the repo.

Component guards as written (`PerchAdSlot.tsx`): hostname allowlist
`swiftjob.online`/`www` (`:5,22`); blocklist `^/admin`, `^/candidate`,
`^/login`, `^/assessment`, `^/careers/.+` (`:12-18`, bare `/careers` allowed);
render + effect double-check (`:29-32,77`); `IntersectionObserver` lazy load
at 400px rootMargin (`:59-67`); single-injection flag + disconnect + cleanup
`script?.remove()`/`replaceChildren()` (`:39-47,70-74`); visible
"Advertisement" label + aria-label (`:80-82`). Gaps before reuse are V8-06
(consent, `/r/`+campaign/referral patterns, guides-only allowlist vs blocklist,
SPA-navigation staleness). **No placement = no current policy violation.**

---

## Double-firing summary
No systematic same-interaction double-fire was found in either system:
`page_view` is ref-guarded and Meta receives it once (no snippet PageView —
but see V8-01 fix warning); `job_save` has exactly one dispatch + one
singleton listener; campaign CTA fans out to three *different* systems by
design (`campaign_cta_click`, `/visit`, Meta Lead) with a single
`trackCampaignCta` call (`campaignApi.ts:65-72` honours its own
replace-don't-supplement contract, `CampaignLanding.tsx:93`); `login_success`
callers are mutually exclusive; assessment `Lead` is gated by the submitting
state. Residuals are repeat-interaction recounts, not duplicates:
success-page remounts (V8-03), CTA re-clicks (V8-05), campaign→job double
`job_view` across two surfaces (legitimate views, conflated reporting —
V8-10), and referral retries.

---

## FIXABLE_NOW (code/comment only; no migration, deploy, env, or data decisions)

1. Fix fbq stub in `tracking.ts` (proper queue stub before script load; keep
   single init; no extra PageView). *Verifying a pixel ID exists in the prod
   build env is an owner item.*
2. Gate + session-dedupe `apply_submit` in `ApplicationSuccess.tsx` on
   `applicationId` (mirror `CampaignLanding.tsx:56-64` pattern).
3. `page_view`: send pathname-only from `App.tsx:150`, skip `/admin/*` +
   token routes; strip `?…` from `path` in the Worker zod transform
   (`workers-api/src/index.ts:2000`) as defence in depth.
4. Wire `contact_submit` at `LandingPage.tsx:121` success (interest only).
5. Wire `locale_changed` on `sj-locale-change` (pass `detectLocale()` +
   currency in `properties`); decide `currency_changed` keep/remove with
   V8-04 (removal = both enums + `Legal.tsx` together).
6. Session-dedupe campaign CTA Meta `Lead` per slug (taxonomy itself = owner).
7. `trackCustom` branch for `referral_start`/`cta_click` names; dedupe ref
   for `view_content`; `properties.source="campaign"` on campaign `job_view`.
8. Join `job_search` filters to a string (or extend `sanitizeMeta`) — V8-09.
9. Delete/update the four stale "not yet accepted by backend" comments (V8-08).
10. Consent-gate + `/r/`/campaign/referral block patterns in `PerchAdSlot`
    *before* any placement (V8-06) — code-ready, placement remains D7/owner.

**Not fixable now (owner/coordinator decisions):** confirm
`VITE_META_PIXEL_ID` in the production build and pixel ownership; canonical
Meta `Lead` definition; D7 ads decision (remove vs guides-only) + PECR/CMP
consent mechanism + Perch disclosure in `Legal.tsx`; server event-ID
idempotency (migration + deploy, per repo rules not during development);
remediation of already-stored query-string paths in `analytics_events`;
whether admin summary "applies" should be derived from the applications
table instead of client analytics events.

## Method
Read in full: `tracking.ts`, `analyticsBridge.ts`, `App.tsx`, `main.tsx`,
`campaignApi.ts`, `CampaignLanding.tsx`, `SavedJobsButton.tsx`,
`PerchAdSlot.tsx`, `ADS_POLICY.md`, `AnalyticsInsights.tsx`, `workers-api`
analytics ingestion + summary + schema/migration 019. Greps over `src/`:
`trackClientEvent|trackEvent(|initTracking|initAnalyticsBridge`,
`PerchAdSlot|perchads|adsbygoogle|…`, `locale_changed|currency_changed|
contact_submit|cta_click`, `fbq|fbevents|VITE_META`, `StrictMode`,
`/api/contact`, consent/advertising terms. Externally fetched the current
`fbevents.js` header to verify the stub assumption (V8-01). No tests exist
for tracking to run (glob-verified); read-only per brief — nothing executed
against the live site, Worker, or database.
