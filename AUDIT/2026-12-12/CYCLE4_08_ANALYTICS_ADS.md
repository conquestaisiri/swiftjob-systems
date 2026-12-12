# Cycle 4 — C4-08: Analytics / Ads Re-verification after Cycle3 H8 + Coordinator App Swap (READ-ONLY)

Date: 2026-12-12 · Comparator: `AUDIT/2026-12-12/CYCLE3_08_ANALYTICS_ADS.md`
(C3 verdicts + its `FIXABLE_NOW` 1–6). No source edited, nothing built/deployed,
no DB/email/live-site access. Executed node verification from the approved temp
dir (`verify08_c4.js`): enum extraction/parity, `trackLocaleChange` validation/
payload simulation, PerchAdSlot blocklist regexes extracted from source and run
on 31 path samples, a faithful extracted-logic mirror of
`loadScript`/`installFbqStub`/`initTracking`/`trackEvent` against a stubbed
`document` (success, `onerror`, synchronous `appendChild` throw, silent-block,
no-pixel scenarios), and `claimSessionOnce` storage scenarios — outputs quoted
below. Working tree is dirty for in-scope files (`App.tsx`, `tracking.ts`,
`CampaignLanding.tsx`, `workers-api/src/index.ts` modified; `PerchAdSlot.tsx`,
`locale.ts`, `analyticsBridge.ts` untracked) — line numbers are
working-tree-at-audit-time, re-grep after merges.

## Verdict: PASS — C3 FIXABLE_NOW #1, #2, #6 FIXED; #5 path half FIXED; #3/#4 residuals remain; nothing regressed in scope

| # | Inspection item | Verdict |
|---|---|---|
| 1 | App locale listener now via `trackLocaleChange` — validation + locale/currency payload shapes | **FIXED** (C3 #1, #2) — `isLocaleId` gate before either event; `currency_changed` now carries top-level `locale` (executed, §2) |
| 2 | `tracking.ts` fbq stub + retry reset logic | **FIXED with residuals** (C3 #6) — `onerror` removes the dead script and resets `initialized`; sync-throw catch resets too. Residuals: duplicate queued `init` on retry, silent-never-load latch, init-after-event ordering on the append-throw path (§3) |
| 3 | `trackCustom` pre-load queueing | **PASS** — executed: queued pre-load in order, delivered on `callMethod` takeover, direct post-load. `cta_click` branch still dormant-by-design (C3 #4 not done, §4) |
| 4 | `CampaignLanding` `claimSessionOnce` | **PASS, unchanged** — executed storage scenarios reproduce C3 exactly; module-`Set` hardening (C3 #3) NOT implemented (§5) |
| 5 | `PerchAdSlot` blocklist regexes | **PARTIAL FIX** — `/campaign`, `/referral`, `/r` patterns added and executed correct incl. segment boundaries; consent gate still absent; placements still zero (§6) |
| 6 | Enum parity client/server | **PASS** — executed extraction: identical ordered arrays, 12/12 (§7) |
| 7 | `PageViewTracker` admin skip; Legal `currency_changed` claim | **PASS, unchanged** (§8) |

No P0 proven in-repo. Whether `VITE_META_PIXEL_ID` is set in the production
build remains unprovable from the repo (owner item, unchanged from C3).

---

## 1. Coordinator App swap — `App.tsx:12-14, 187-200` — clean

- Imports (`:12-14`): `LOCALE_CHANGE_EVENT` from `@/lib/locale`, and
  `trackClientEvent` + `trackLocaleChange` from `@/lib/tracking`, plus
  `initAnalyticsBridge` from `@/lib/analyticsBridge`. The C3 inline bridge
  (direct `trackClientEvent` calls in `App`) is gone; the locale effect is now
  a thin adapter (`:193-200`): cast `detail`, pass `detail?.locale` to
  `trackLocaleChange`, `[]` deps, cleanup removes the same handler. No literal
  `"sj-locale-change"` in `App`.
- The other swap half, `useEffect(() => initAnalyticsBridge(), [])` (`:189`),
  was spot-checked for analytics regressions: the bridge is an idempotent
  singleton (`analyticsBridge.ts:35-37`, returns the same cleanup, resets on
  cleanup `:56-61`), validates `detail.slug` is a non-empty string before
  firing (`:42-44`), and its duplicated `"sj-job-saved"` literal matches
  `SavedJobsButton.tsx:25` with an identical `{slug,title,saved}` detail shape
  (`SavedJobsButton.tsx:27-31,84-88` vs `analyticsBridge.ts:45-48`). No
  double-count path: one listener while active, save interaction wrapped in
  try/catch. (Dev StrictMode effect double-invoke is absorbed by the singleton.)

## 2. Locale bridge via `trackLocaleChange` — `tracking.ts:308-315` — FIXED (C3 #1, #2)

- Validation: `trackLocaleChange(locale: unknown)` returns early unless
  `isLocaleId(locale)` (`tracking.ts:309`; `isLocaleId` at `locale.ts:64-69`:
  `typeof string && LOCALE_IDS.includes`). Import at `tracking.ts:4`. The C3
  residual — forged/synthetic event emitting a raw locale paired with a
  fallback-USD `currency_changed` — is closed: executed simulation of the
  extracted logic fired **0 events for all 12 invalid inputs** (`undefined`,
  `null`, `""`, `"fr-FR"`, `"en-AU"`, `"EN-US"`, `"en-us"`, `"en-US "`, `123`,
  `{}`, `["en-GB"]`, `true`).
- Payload shapes (executed for all 4 valid locales):
  `locale_changed` → `{ locale }` (props only; `properties` defaults to `{}`
  in `trackClientEvent:284`);
  `currency_changed` → `{ locale, properties: { currency:
  getLocaleCurrency(locale) } }` (`tracking.ts:311-314`). The top-level
  `locale` on `currency_changed` is the C3 #2 fix: `trackClientEvent` only
  falls back to `navigator.language` when `props.locale` is falsy
  (`:261-268`), so the stored row's `locale` column (`index.ts:2420`,
  `data.locale`) now reflects the selected locale. Currency mapping executed
  1:1 and distinct: `en-US→USD, en-GB→GBP, en-CA→CAD, en-IE→EUR`
  (`locale.ts:50-55`), so for a *changed* locale the currency necessarily
  changed; `getLocaleCurrency` is called with the explicit valid locale, never
  the `detectLocale()` default (`locale.ts:126-130`).
- Server acceptance: both shapes fit `analyticsEventSchema`
  (`index.ts:2311-2354`): `locale: analyticsText(35)` (`:2342`),
  `properties: z.record(z.unknown())` (`:2352`); all 14 payload keys built at
  `tracking.ts:270-285` are in the extracted server key list (executed).
  `path` is auto-filled from `window.location.pathname` (`:252-259`) and the
  server strips query/hash (`analyticsPathname`, `index.ts:2255-2261`).
- Real path unchanged and guarded upstream: `LocaleSwitcher.tsx:48-57`
  (`isLocaleId` at `:50`, native `<select>` fires `onChange` only on an actual
  change) → `setLocale` (`locale.ts:165-188`, guard `:166`) →
  `CustomEvent(LOCALE_CHANGE_EVENT, {detail:{locale}})` (`:180-184`).
- Hypothesis checked and ruled out: `MailAdmin.tsx` accepts a `fr-CA` mail
  locale (`:41-49`) and appears to call `setLocale(value)` (`:193`), but that
  `setLocale` is the local `useState` setter (`MailAdmin.tsx:114`), not
  `locale.ts:setLocale` — it never dispatches `sj-locale-change`, so `fr-CA`
  cannot reach the bridge (and the `isLocaleId` gate would reject it anyway).
- Residual nits (unchanged/inert): a synthetic event carrying a *valid* locale
  can still emit rows (inherent to the anonymous client endpoint; now
  constrained to correctly-paired locale/currency); a programmatic
  `setLocale(currentLocale)` would refire both events — no such caller exists
  (grep: sole real `setLocale(` call site is `LocaleSwitcher.tsx:55`).

## 3. fbq stub + retry reset — `tracking.ts:19-99` — FIXED with residuals (C3 #6)

What changed vs C3: `loadScript` now takes `onError` and, on script error,
removes the dead element *before* invoking it (`:26-31`); `initTracking`
passes a callback resetting `initialized = false` (`:89-93`), and its catch
also resets (`:95-97`). C3's latch (`initialized=true` set before the load
attempt, never reset) is closed for the two failure modes that signal.
Executed against a stubbed `document` (extracted-logic mirror):

- **Onerror path (primary):** after firing the first script's `onerror`,
  executed state was `{initialized:false, scriptRemoved:true, headLen:0}` —
  the `querySelector(...data-track-src...)` guard (`:20-21`) no longer
  short-circuits. The next `trackEvent` retried: new script appended
  (`appendsTotal:2`, `headLen:1`), events queued and delivered on takeover.
  **Residual A — duplicate queued `init`:** the stub and its queue are *not*
  cleared on error, so the retry re-queues `fbq("init", …)` (`:94` runs again;
  executed `initEntriesInQueue:2`, both delivered on takeover; pre-failure
  queued events are likewise retained and delivered — no-loss, plausibly
  intended). Whether fbevents tolerates a second `init` is a live-pixel
  question, not code-provable here; severity low, worth a Test Events look.
- **Synchronous throw path:** with `appendChild` throwing once, executed
  `initialized:false` after the first call (catch at `:95-97`), retry then
  succeeded. **Residual B — ordering:** `loadScript` (`:89`) runs *before*
  `fbq("init",…)` (`:94`), so when append throws, `initTracking` returns
  before queueing `init`; `trackEvent` then queues the actual event
  (`:133-138`). Executed retry queue was `[["track","Lead",{}],["init",…]]` —
  event ahead of init. Only reachable if `appendChild`/`createElement` throws
  synchronously (rare); Meta's handling of track-before-init is again a
  live-pixel question. Low.
- **Silent block (residual C):** if the script neither loads nor errors (no
  `onerror` ever fires), `initialized` stays `true` forever — executed
  `{initialized:true, scripts:1, appends:1}` after repeated calls; there is no
  timeout. The retry therefore covers signalling failures only.
- **Pre-existing script element (residual D, code-inspect):** if
  `querySelector` finds an element it returns early (`:20-21`) without
  attaching `onerror`; a foreign pre-existing element that then fails never
  triggers the reset.
- Unchanged, confirmed by execution: no-pixel build latches `initialized=true`
  with no stub/script (`:80-82` before the ID check; executed
  `{hasFbq:false, scripts:0}`) — harmless because the ID is a build-time
  constant; stub metadata `loaded/version="2.0"/push===self/_fbq===fbq`
  (executed); foreign pre-existing `fbq` returned as-is (`:57-59`).
- Dedup while pending intact: repeated `initTracking`/`trackEvent` before
  load append exactly one script (executed).

## 4. `trackCustom` pre-load queueing — `tracking.ts:101-143` — PASS (re-verified by execution)

- Branch unchanged: standard events via `fbq("track",…)` (`:136-138`), custom
  via `fbq("trackCustom", name, params ?? {})` (`:134-135`), type-enforced
  split (`Exclude<…>` at `:102`). `initTracking()` runs first (`:127`), so the
  stub is always installed before dispatch.
- Executed (stubbed document): pre-load queue was
  `[["init","123456"],["trackCustom","cta_click",{a:1}],
  ["trackCustom","referral_start",{}],["track","Lead",{campaign:"x"}]]` —
  argument-list-agnostic stub (`:60-66`,
  `callMethod` else `(queue ??= []).push(args)`); on simulated takeover all
  four delivered in order, and a post-load `trackCustom` delivered directly
  via `callMethod`. `referral_start` live caller unchanged
  (`ReferralPage.tsx:247`); `cta_click` still has **no** caller (grep hits are
  the type `:10`, the map `:118-121`, the branch `:134`, and the explicit
  dormant-by-design comment `:115-117`). C3 #4 remains an owner taxonomy
  decision, now honestly documented in code.

## 5. `claimSessionOnce` — `CampaignLanding.tsx:18-26` — PASS, unchanged (C3 #3 NOT done)

- Code identical to C3: `getItem` hit → `false`; miss → `setItem("1")` →
  `true`; any throw → `true` fail-open (`:19-25`). Used for `view_content`
  (`:53-63`) and Meta `Lead` (`:124-135`), each with a slug-keyed ref set only
  after a successful claim (`:57`, `:128`). First-party `trackCampaignCta`
  stays unconditional per click (`:119`).
- Executed extracted-logic scenarios reproduce C3 exactly:
  working storage → `[mount1-fire, mount1-suppressed, mount2-suppressed]`;
  blocked storage and setItem-throws-only →
  `[mount1-fire, mount1-suppressed, mount2-fire]` (ref collapses within a
  mount; cross-remount refire when storage throws). The documented trade-off
  (`:16-17`) still holds; the C3 #3 module-scope `Set` fallback was **not**
  implemented — accepted private-mode over-count, not a regression.
- Claim-before-send caveat unchanged: session key written before dispatch, so
  a blocked `fbevents.js` loses the Meta event but consumes the claim.
  `trackEvent` still never throws out (`tracking.ts:140-142`).

## 6. `PerchAdSlot` blocklist — `PerchAdSlot.tsx:12-28` — path patterns FIXED, consent still absent, placements zero

- Patterns extracted from source and executed on 31 pathname samples
  (`isAdAllowedHere` tests `window.location.pathname`, `:26-27`; host allowlist
  `swiftjob.online`/`www.swiftjob.online`, `:5,25`). Results by group:
  - **BLOCKED:** `/admin`, `/admin/`, `/admin/applications`; `/candidate/*`;
    `/login`, `/login/confirm`; `/assessment`; **`/campaign`,
    `/campaign/spring-26` (new)**; **`/referral`, `/referral/CODE` (new)**;
    **`/r`, `/r/CODE` (new)**; `/careers/some-job`, `/careers/apply`,
    `/careers/apply/success`, `/careers/category/technology` (the
    `/^\/careers\/.+/` pattern `:20` — by-design per comment `:9-11`, note it
    also blocks the category landing if a future "guide page" placement was
    intended there).
  - **ALLOWED:** `/`, `/careers`, `/careers/` (bare list, trailing slash),
    `/for-employers`, `/privacy`, `/terms` (public content pages — ads would
    be eligible there if placed, subject to the missing consent gate), and
    segment-boundary lookalikes `/adminx`, `/candidatex`, `/loginx`,
    `/campaignx`, `/referralx`, `/rx` (correct: no such routes; they are
    public 404s). All `(?:\/|$)` boundaries behave executed-correct.
  - Latent nit (code-inspect): literals carry no `i` flag, so upper-case
    variants (`/Admin`, `/CAMPAIGN/x`) would be ALLOWED; real routes are
    lower-case, dormant component — hardening only.
- Consent gate: still absent (`isAdAllowedHere:23-28` checks hostname + path
  only; executed grep `consent` = 0 hits). C3 #5 is therefore half done.
  Also note `allowed` is computed at render from `window.location.pathname`
  (`:32`) without a route subscription — before any placement in persistent
  layout, re-evaluation on SPA navigation should be confirmed.
- Placements: grep `PerchAdSlot|perchads|adsbygoogle|pagead2|ca-pub-|googlesyndication`
  over `src` = 3 hits only (`PERCH_EMBED_URL:3`, definition `:30`,
  `LandingPage.tsx:21` comment). Zero JSX/import placements — component
  remains dormant; the pattern fix is preventive, not active-brokenness repair.

## 7. Enum parity — executed extraction — PASS (12/12)

Node extraction compared ordered arrays: client `CLIENT_EVENT_NAMES`
(`tracking.ts:151-164`) ≡ server `eventName: z.enum([...])`
(`index.ts:2313-2326`) — `identicalOrdered:true`, counts 12/12, identical
order: `page_view, job_view, job_search, apply_start, apply_submit,
login_success, locale_changed, currency_changed, job_save, job_unsave,
campaign_cta_click, contact_submit`; `onlyClient:[]`, `onlyServer:[]`. Still
verified-by-execution, not enforced by a shared constant/contract test (no
tracking test harness exists; globs for tracking/analytics tests = 0) — drift
remains possible.

## 8. PageViewTracker + Legal — PASS, unchanged

- `PageViewTracker` (`App.tsx:170-185`) survived the swap byte-for-byte in
  behaviour: pathname-only (`:175`), admin skip before the sole `page_view`
  fire (`:180-181`), which also excludes the routed Meta `PageView`
  (`tracking.ts:242-244`).
- Legal copy (`Legal.tsx:120-121`) still accurately describes the emitted
  behaviour; §2's payload completion (top-level `locale` on
  `currency_changed`) only strengthens traceability against that disclosure.

## Method

Read in full: `App.tsx`, `tracking.ts`, `analyticsBridge.ts`, `locale.ts`,
`LocaleSwitcher.tsx`, `CampaignLanding.tsx`, `PerchAdSlot.tsx`, `Legal.tsx`
(analytics copy), server analytics schema/endpoint (`index.ts:2255-2261,
2302-2430`), `MailAdmin.tsx` locale handler (hypothesis check, §2),
`SavedJobsButton.tsx` event contract (§1). Greps: `trackLocaleChange` (sole
caller `App.tsx:196`), `currency_changed|locale_changed` (enum/bridge/Legal
only), `trackEvent(` callers (7 hits; `cta_click` dormant), `PerchAdSlot`
placements (0 JSX/imports), `consent` in PerchAdSlot (0), `initAnalyticsBridge`
(sole call `App.tsx:189`). Executed node verification (temp script): enum
parity 12/12 ordered; locale validation 0/12 invalid fired, 4/4 valid pairs
with distinct currencies; Perch regexes on 31 samples; fbq stubbed-document
scenarios (success queue→takeover→direct; onerror reset+retry with 2 queued
inits; append-throw reset with event-before-init ordering; silent-block latch;
no-pixel latch); `claimSessionOnce` 3 storage scenarios. Nothing executed
against the live site, Worker, database, or pixel; no edits made.

## FIXABLE_NOW

Code-only hardening — no migration, deploy, env, or data decisions.
**No scoped item regressed; C3 #1/#2/#6 are FIXED. Residuals:**

1. **Retry `init` duplication** (`tracking.ts:89-94`): on an onerror retry the
   queue gains a second `fbq("init",…)` (executed). Guard the re-init (e.g.
   track whether `init` was already queued and skip, or clear/rewrite the
   queue on error) so takeover replays exactly one `init`. Confirm against
   Meta Test Events if a retry has occurred in production.
2. **Append-throw ordering** (`tracking.ts:89-94`): queue `init` *before*
   `loadScript` (the stub queues it safely) so a synchronous load failure can
   never leave a tracked event ahead of `init` in the queue (executed:
   `[track Lead, init]`).
3. **Silent-block latch** (`tracking.ts:78-93`): a script that neither loads
   nor errors never resets `initialized` (executed). Optional: a load timeout
   that resets the flag (and removes the element) so a later `trackEvent` can
   retry; also attach `onerror` when reusing a pre-existing script element
   found by the `querySelector` guard (`:20-21`).
4. **`claimSessionOnce` blocked-storage hardening** (still open from C3,
   `CampaignLanding.tsx:18-26`): module-scope `Set<string>` fallback alongside
   `sessionStorage` to also collapse cross-remount repeats in private mode.
   Documented fail-open behaviour is acceptable; this only narrows over-count.
5. **`cta_click` Meta wiring** (still open from C3, owner taxonomy):
   branch ready (`tracking.ts:134-135`), no caller; wire one or retire the
   name. Code now documents it as dormant-by-design (`:115-117`).
6. **`PerchAdSlot` pre-placement gates** (C3 #5 remainder, dormant): add a
   consent gate to `isAdAllowedHere` (`PerchAdSlot.tsx:23-28`) — path
   patterns incl. `/campaign`, `/referral`, `/r` are now executed-correct —
   and confirm `allowed` re-evaluates on SPA navigation if ever placed in
   persistent layout (`:32` reads pathname at render only). Placement itself
   stays an owner/D7 decision; today there are zero placements. Optional:
   case-insensitive patterns.
7. **Locale same-value refire** (inert, `tracking.ts:308-315`): optionally
   skip when the valid locale equals the previously tracked one. No current
   caller can trigger it (native select + guarded `setLocale`).

**Not fixable now (owner/coordinator):** confirm `VITE_META_PIXEL_ID` in the
production build and pixel ownership, then Meta Test Events check for
`PageView`/`Lead`/`trackCustom` delivery — including whether a retried load
double-`init` (§3A) or track-before-init (§3B) was ever replayed live;
canonical Meta `Lead` definition (campaign click vs assessment completion —
mechanism fixed, semantics still owner taxonomy); remediation/retention of
already-stored rows; server-side event-ID idempotency (migration + deploy);
a shared client/server event-name contract or test enforcing parity by
construction.
