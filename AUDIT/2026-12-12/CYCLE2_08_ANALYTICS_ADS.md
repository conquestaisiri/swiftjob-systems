# Cycle 2 — C2-08: Analytics / Ads Fix Verification (READ-ONLY)

Date: 2026-12-12 · Comparator: `AUDIT/2026-12-12/CYCLE1_V8_ANALYTICS_ADS.md`
(V8-01…V8-15). No code edited, nothing built/deployed, no DB/email/live-site
access. Verification script executed from the approved temp dir
(`verify08.js`, node) against the working tree; its enum/stub outputs are
quoted below. Working tree is dirty for all in-scope files (`git status`:
modified `tracking.ts`, `App.tsx`, `ApplicationSuccess.tsx`,
`LandingPage.tsx`, `CampaignLanding.tsx`, `campaignApi.ts`,
`workers-api/src/index.ts`; untracked `PerchAdSlot.tsx`,
`AnalyticsInsights.tsx`) — line numbers are working-tree-at-audit-time,
re-grep after merges.

## Verdict: PASS-with-residuals — all 7 named fixes are present in code; 4 Cycle-1 residuals remain

| # | Inspection item (Cycle-1 ref) | Verdict |
|---|---|---|
| 1 | `tracking.ts` fbq stub vs canonical stub (V8-01) | **PASS** — canonical queueing stub installed before script load; init-once; no snippet PageView. Custom-event naming (V8-07) still unfixed |
| 2 | `App.tsx` PageViewTracker pathname-only (V8-02) | **PARTIAL** — query/hash stripped client-side; `/admin/*` skip **not** implemented, admin views (first-party + Meta) still counted |
| 3 | Locale bridge (V8-04) | **PASS** — `locale_changed` wired via `sj-locale-change`; `currency_changed` deliberately not fired (dead in both enums + Legal copy still claims it) |
| 4 | `ApplicationSuccess` once-guard (V8-03) | **PASS** — `applicationId` gate + sessionStorage dedupe keyed by application ID |
| 5 | `LandingPage` `contact_submit` (V8-04) | **PASS** — success-only, after `response.ok`, `interest` property only |
| 6 | `CampaignLanding` `trackCampaignCta` single-path (V8-05, first-party half) | **PASS** — one helper call = one analytics POST + one visit POST; Meta `Lead` click-intent/no-dedupe residual remains (owner taxonomy) |
| 7 | `index.ts` `analyticsPathname` schema/insert/summary (V8-02) | **PASS** — applied at all three sites (4 occurrences incl. definition) |
| 8 | Enum parity client/server, 12 names | **PASS** — executed comparison: identical arrays, identical order, 12/12 |
| 9 | `PerchAdSlot` placements | **PASS** — zero funnel (indeed zero) placements; component guards unchanged/dormant (V8-06) |
| 10 | Summary endpoint ↔ `AnalyticsInsights` UI contract | **PASS** — field-for-field coherent; inherits residual count caveats (admin page_views, campaign `job_view` conflation V8-10) |

No P0 proven in-repo: whether `VITE_META_PIXEL_ID` is set in the production
build remains unprovable from the repo (owner item, unchanged from Cycle 1).
If it is set, items 1 + the V8-07 custom-name residual now actually deliver
 Meta events, so Test Events verification becomes the gating check.

---

## 1. fbq stub — `artifacts/swiftjob-systems/src/lib/tracking.ts:47-86` — PASS

Canonical Meta snippet shape vs implementation:

| Canonical property | Implementation | Match |
|---|---|---|
| `window.fbq` is a function; if `callMethod` set dispatch to it, else `queue.push(arguments)` | `stubFn` (`:52-59`): `callMethod(...args)` else `(self.queue ??= []).push(args)` | Equivalent — rest-array instead of `arguments` object; replay via apply-style consumption works (simulated: queued `[init,ID]`, `[track,PageView,{}]`, then callMethod takeover delivered `Lead`) |
| `n.push = n` | `stub.push = stub` (`:62`) | Yes |
| `n.loaded = !0` | `stub.loaded = true` (`:63`) | Yes |
| `n.version = '2.0'` | `stub.version = "2.0"` (`:64`) | Yes |
| `n.queue = []` before script | `stub.queue = []` (`:61`), installed at `:80` before `loadScript(fbevents.js)` (`:81`) | Yes — executed check `stubBeforeScript: true` within `initTracking` |
| `_fbq` aliased to `fbq` | `window._fbq = stub` (`:66`) | Yes, when stub is freshly installed |
| Early return if `fbq` already exists | `:48-51` returns existing function | Yes (canonical behaviour; a foreign pre-existing `fbq` missing queue fields is not repaired — same as canonical, noted not counted) |
| Script async, inserted before first script | `loadScript` `:17-25` appends async `<script data-track-src>` to `<head>`, deduped | Functional equivalent |
| `fbq('init', ID)` exactly once, **no** snippet `PageView` | `fbq("init", META_PIXEL_ID)` `:82` behind `initialized` flag (`:15,71-72`); executable-code check `noSnippetPageView: true` (the string occurs only in the `:78` comment) | Yes — matches Cycle-1 warning not to double-count with `PageViewTracker→trackClientEvent("page_view")→trackEvent` (`:212-213`) |

Executed stub checks (node script against the real file text): all true —
queue/pushSelf/loaded/version20/fbq/alias/callMethod/queuePush/
stubBeforeScript/initCall/noSnippetPageView. Simulation of the extracted
logic: `isFn, aliasSame (_fbq===fbq), pushSame (push===fbq), loaded=true,
version="2.0", queueLen=2` pre-load, post-takeover delivery verified.

Minor nits (not failures): `initialized=true` is set (`:72`) before the
`META_PIXEL_ID` check (`:74`) and before the try — harmless because the ID
is a build-time constant, but a throwing `loadScript` would not be retried.
`trackEvent` (`:97-113`) now correctly routes pre-load calls through the
queueing stub instead of the Cycle-1 dead plain array.

**Unfixed adjacent item (V8-07):** `META_EVENT_NAMES` (`:88-95`) still maps
`cta_click→CustomizeEvent_cta_click`, `referral_start→CustomizeEvent_referral_start`
sent via `fbq("track", …)` (`:108`); grep `trackCustom` = 0 hits. With the
stub fixed this is now live-behaviour-if-pixel-set, not masked.

## 2. PageViewTracker pathname-only — `App.tsx:168-180` — PARTIAL (PII fixed, admin-skip not)

`:173` `location.split(/[?#]/)[0]`; sends `{ path: pathname }` only (`:176`);
ref keyed on the stripped pathname (`:174-175`), so query-only changes no
longer refire either. Token/email query params (`/login/confirm?token=…`,
`/assessment?id&email…`, success `?email&id…`) can no longer reach the
client payload — and `tracking.ts:222-229` defaults `path` to
`window.location.pathname` for callers that pass none, so no client path
can contain a query string by construction.

Residual (V8-02 second half): the tracker wraps the whole router
(`App.tsx:220`) with **no `/admin/*` (or token-route) skip** — executed check
`pageViewAdminSkip: false` (no `admin` reference in the tracker). Admin
navigations still record first-party `page_view`, and via
`tracking.ts:212-213` a Meta `PageView` when the pixel is enabled, inflating
the same totals `AnalyticsInsights` displays. Pathname-only ≠ excluded.

## 3. Locale bridge — `App.tsx:189-198` — PASS

`sj-locale-change` listener (mounted once, `[]` deps, cleaned up `:197`)
fires `trackClientEvent("locale_changed", { locale: detail.locale })` on
`detail?.locale`. Chain verified end-to-end: `LocaleSwitcher.tsx:55`
`setLocale(next)` → `lib/locale.ts:180-184` dispatches
`CustomEvent(LOCALE_CHANGE_EVENT="sj-locale-change", {detail:{locale}})`
(`locale.ts:59`). `currency_changed` deliberately not fired — documented
`:185-188` (currency derives from locale; one interaction would be 2 rows).
Residuals: (a) literal `"sj-locale-change"` in `App.tsx:196` vs exported
constant `LOCALE_CHANGE_EVENT` — no compile-time tie (same pattern as
V8-14); (b) `Legal.tsx:120-121` still lists `currency_changed` among
"Events we record" — copy inaccurate for that name (now true for
`locale_changed`); (c) no `isLocaleId` validation of `detail.locale`
(truthy check only; server caps at 35 chars, harmless).

## 4. ApplicationSuccess once-guard — `ApplicationSuccess.tsx:51-72` — PASS

Gate `:53` `if (!applicationId) return;` (direct/bare visits no longer fire;
`scrollTo` still runs first). Dedupe `:55-58`: key
`` `sj_apply_submit_${applicationId}` ``, `sessionStorage.getItem` → early
return, `setItem` **before** `trackClientEvent("apply_submit", …)` (`:63`),
mirroring the `CampaignLanding` visit pattern. Refresh/back within the same
tab-session no longer re-fires first-party or Meta `CompleteRegistration`.
Accepted edge (documented `:60-61`): if storage get/set throws (private
mode), it falls through and fires once per mount — same trade-off as the
campaign visit. Effect is mount-only (`[]`, `:72`); a new tab/session for
the same application would fire again — session-scoped by design, durable
idempotency remains V8-11 (migration, not fixable-now).

## 5. LandingPage contact_submit — `LandingPage.tsx:117-154` — PASS

`interest` captured pre-await from `FormData` (`:122`, before
`currentTarget` nulls). Fires at `:140-144` **after** the `!response.ok`
throw (`:136-137`) and after success state is set (`:138-139`), before
`formEl.reset()` (`:145`) — success-only, once per successful submit (no
dedupe needed; each submit is a distinct enquiry). Payload is
`properties: { interest }` only (string or `undefined`, dropped by
`JSON.stringify`); no email/firstName/message reaches analytics. Ads
placement check on the same file: `:20-21` comment retained, no JSX slot
(executed check `landingJsxPerch: false`).

## 6. CampaignLanding trackCampaignCta — PASS (first-party); Meta Lead residual

Single-path verified: both anchors (hero `:188-194`, sticky `:207-215`)
share `handleCta` (`:92-95`), which calls `trackCampaignCta(slug)` exactly
once (executed check `campaignSinglePath: true`). The helper
(`lib/campaignApi.ts:65-72`) is the sole clicked-CTA path: one
`trackClientEvent("campaign_cta_click", …)` + one
`recordCampaignVisit(slug, true)` keepalive POST (`campaignApi.ts:27-43`).
`CampaignLanding` itself only calls `recordCampaignVisit(slug, false)` for
the session-deduped plain visit (`:51-65`) — no supplementing direct call,
no double visit POST. Residuals unchanged from Cycle 1: Meta
`trackEvent("lead", …)` still fires on click intent per click with no
session dedupe (`:94`, V8-05 taxonomy = owner decision); `view_content`
(`:37-40`) still has no remount dedupe ref; campaign `job_view` (`:80`)
still sends only `jobSlug` (no `source:"campaign"`, V8-10 summary
conflation remains); `campaignApi.ts:61-63` comment still falsely claims
`campaign_cta_click` is "not yet accepted by the backend" (V8-08).

## 7. Server analyticsPathname — `workers-api/src/index.ts` — PASS

`analyticsPathname` (`:2058-2064`, `split(/[?#]/)[0]`, null-safe) applied at
all three named sites — executed count 4 occurrences (1 definition + 3 uses):

- Schema: `path` transform (`:2099-2105`, after `.max(512)`) — ingest-side strip for every event from any client.
- Insert: `path: analyticsPathname(data.path)` (`:2185`) — idempotent second application before the DB write (`:2173-2190`).
- Summary: `path: analyticsPathname(r.path)` (`:2279`) — legacy rows stored pre-fix are stripped on output (comment `:2277-2278`).

Old stored rows are not rewritten (data decision, owner); they can no longer
be echoed with query strings through the summary endpoint.

## 8. Enum parity — PASS (executed)

Node extraction of both lists from source text: client
`CLIENT_EVENT_NAMES` (`tracking.ts:121-134`) and server zod enum
(`index.ts:2077-2090`) are **identical 12/12, same order**:
`page_view, job_view, job_search, apply_start, apply_submit, login_success,
locale_changed, currency_changed, job_save, job_unsave, campaign_cta_click,
contact_submit` (`parity: true`). Liveness update vs Cycle 1: 11/12 now
have runtime callers (`locale_changed` §3, `contact_submit` §5 wired);
`currency_changed` remains declaration-only (client enum + server enum +
`Legal.tsx:121` + the `App.tsx:185` explanatory comment) — retained in
parity deliberately per §3, but dead until removed-or-emitted (see
FIXABLE_NOW). No shared constant/contract test exists; parity is verified
today by execution, not enforced by construction.

## 9. PerchAdSlot placements — PASS (zero)

Grep over `artifacts/swiftjob-systems/src` for
`PerchAdSlot|perchads|adsbygoogle|pagead2|ca-pub-|googlesyndication`:
3 hits only — the `PERCH_EMBED_URL` constant (`PerchAdSlot.tsx:3`), the
component definition (`PerchAdSlot.tsx:27`), and the `LandingPage.tsx:21`
comment. Grep `<PerchAdSlot|import.*PerchAdSlot` = **0 matches**; executed
check `landingJsxPerch: false`. Zero placements anywhere, hence zero funnel
placements — matches the expectation and ADS_POLICY. Component itself is
unchanged (untracked in git): hostname allowlist (`:5,22`), 5-pattern
blocklist (`:12-18`, still no `/r/`, `/campaign/`, `/referral/`, bare
`/careers`, `/privacy`), no consent gate in `isAdAllowedHere` (`:20-25`),
`window.location` read at render (`:23,29`). Dormant V8-06 gaps stand as
release gates before any re-placement.

## 10. Summary endpoint ↔ AnalyticsInsights UI — PASS

Server `GET /api/admin/analytics/summary` (`index.ts:2200-2286`): `days`
clamped 1–30 default 7 (`:2202-2205`); returns `{days, totalEvents,
byEvent: Record<eventName,count>, byJob: [{jobSlug, views, applies}] (top 8,
>0 only, from job_view/apply_submit `:2256-2263`), recent: [{eventName,
occurredAt ISO, jobSlug, path}] (limit 10, path via `analyticsPathname`
`:2270-2280`)}; no `actorKey`/`properties`/email selected.

UI `AnalyticsInsights.tsx` consumes exactly that: fetch without `days`
(`:151`, so server default 7), `unwrap` accepts flat or wrapped (`:76-88`),
`normalizeByEvent` handles the Record shape first (`:90-109`), headline
picks use the server's literal names first — `page_view` (`:193-195`),
`apply_submit` (`:201-214`), `login_success` (`:216-235`) — `byJob` reads
`jobSlug/views/applies` (`:242-255`), recent rows render
`eventName/path(safePath-stripped :136-140,384)/occurredAt` (`:373-392`).
Contract coherent both directions, now with path-stripping on server **and**
UI. Inherited caveats only: `page_view` totals still include `/admin/*`
(§2), "applies" is still the client `apply_submit` count (now
session-deduped, §4 — not derived from the applications table), and
`byJob.views` still sums `CampaignLanding` + `JobPage` views per slug
(V8-10, §6). Counts remain event counts, not uniques.

## Method

Read in full: `tracking.ts`, `App.tsx`, `ApplicationSuccess.tsx`,
`LandingPage.tsx` (handler), `CampaignLanding.tsx`, `campaignApi.ts`,
`AnalyticsInsights.tsx`, `PerchAdSlot.tsx`, `LocaleSwitcher.tsx`,
`locale.ts` (setLocale), `Legal.tsx` (analytics copy), Worker ingestion +
summary (`index.ts:2050-2286`). Greps: `PerchAdSlot` placements/imports,
`trackClientEvent(` call sites (16 hits; `locale_changed`/`contact_submit`
now live, `currency_changed` declaration+Legal+comment only),
`not yet accepted` (2 stale comments remain), `trackCustom` (0),
`analyticsPathname` (4). Executed node verification (temp script): enum
extraction/parity (true, 12/12), stub field/order checks (all true after
excluding comment text), stub queue/callMethod simulation, and boolean
checks for apply-gate, contact-after-ok, pathname-only tracker, locale
bridge, campaign single-path, zero LandingPage JSX slot. No tests exist
for tracking (Cycle-1 glob finding stands); nothing executed against the
live site, Worker, database, or pixel.

## FIXABLE_NOW

Code/comment only — no migration, deploy, env, or data decisions:

1. **Skip admin in PageViewTracker** (`App.tsx:172-177`): return early for
   `pathname.startsWith("/admin")` (covers first-party + routed Meta
   PageView). Token routes are now pathname-safe; exclusion there is a
   counting decision for the coordinator.
2. **`currency_changed` decision** (V8-04 remainder): either remove it from
   both enums (`tracking.ts:129`, `index.ts:2085`) **and** `Legal.tsx:121`
   together, or emit it only when the derived currency actually changes.
   At minimum fix the Legal copy, which currently claims it is recorded.
3. **`trackCustom` branch** (V8-07): route `referral_start`/`cta_click`
   through `fbq("trackCustom", name-minus-prefix, …)` instead of
   `fbq("track", "CustomizeEvent_…")` (`tracking.ts:92,94,108`); verify in
   Meta Test Events once the owner confirms the prod pixel ID.
4. **Session-dedupe campaign Meta `Lead`** per slug in `handleCta`
   (`CampaignLanding.tsx:92-95`, mirror `:56-64`) — dedupe mechanism now;
   canonical `Lead` definition remains an owner decision (V8-05).
5. **Campaign residuals** (V8-10): dedupe ref for `view_content`
   (`CampaignLanding.tsx:37-40`); add `properties:{source:"campaign"}` to
   the campaign `job_view` (`:80`) or split summary `byJob` by path prefix.
6. **Stale comments** (V8-08): delete the false "not yet accepted by the
   backend" notes at `campaignApi.ts:61-63` and `analyticsBridge.ts:27`
   (server enum accepts all 12 — §8); re-check `SavedJobsButton.tsx` /
   `lib/savedJobs.ts` for the same stale text.
7. **Locale bridge constant**: import `LOCALE_CHANGE_EVENT` from
   `lib/locale` in `App.tsx:196` instead of the `"sj-locale-change"`
   literal (compile-time tie; same pattern as V8-14).
8. **`PerchAdSlot` pre-placement gates** (V8-06, dormant): consent gate +
   `/r/`, `/campaign/`, `/referral/` block patterns before any placement —
   placement itself stays an owner/D7 decision; today there are zero
   placements to gate.

**Not fixable now (owner/coordinator):** confirm `VITE_META_PIXEL_ID` in
the production build and pixel ownership, then Test Events check for
`PageView`/`Lead`/`trackCustom` delivery; canonical Meta `Lead`
definition (campaign click vs assessment completion); remediation or
retention of already-stored query-string `path` rows (now stripped on
summary output, still in DB); server-side event-ID idempotency
(migration + deploy, V8-11); whether admin "applies" should derive from
the applications table rather than client analytics events.
