# Cycle 3 — C3-08: Analytics / Ads Re-verification after G8 (READ-ONLY)

Date: 2026-12-12 · Comparator: `AUDIT/2026-12-12/CYCLE2_08_ANALYTICS_ADS.md`
(C2-08 FIXABLE_NOW items 1–3, 5, 7, 8 and the `currency_changed` remainder).
No source edited, nothing built/deployed, no DB/email/live-site access.
Executed node verification from the approved temp dir
(`verify08_c3.js`): enum extraction/parity and an fbq-stub
queue/`callMethod` simulation mirroring `tracking.ts` — outputs quoted
below. Working tree is dirty for in-scope files (`git status`: modified
`App.tsx`, `tracking.ts`, `CampaignLanding.tsx`, `Legal.tsx`,
`workers-api/src/index.ts`; untracked `PerchAdSlot.tsx`, `locale.ts`) —
line numbers are working-tree-at-audit-time, re-grep after merges.

## Verdict: PASS — all 7 scoped G8 items FIXED; nothing STILL-BROKEN in scope

| # | Inspection item | Verdict |
|---|---|---|
| 1 | `PageViewTracker` admin skip + pathname-only (`App.tsx`) | **FIXED** — query/hash stripped; `/admin` and `/admin/*` skipped before the sole `page_view` fire |
| 2 | Locale bridge fires `locale_changed` + `currency_changed`; `getLocaleCurrency` import | **FIXED** — both fired per locale-change event; named imports incl. `LOCALE_CHANGE_EVENT` constant (no literal) |
| 3 | `tracking.ts` `trackCustom` branch; fbq stub `callMethod` path pre-load | **FIXED** — `cta_click`/`referral_start` route via `fbq("trackCustom", …)`, queued pre-load and delivered on takeover (executed simulation) |
| 4 | `CampaignLanding` `claimSessionOnce` dedupe; storage-blocked fallback | **FIXED** — sessionStorage claim + per-mount ref guard; blocked-storage fail-open is correct as documented (collapses within a mount, may refire across remounts) |
| 5 | Enum parity client/server, 12 names | **FIXED/PASS** — executed extraction: identical arrays, identical order, 12/12 |
| 6 | `PerchAdSlot` zero placements | **PASS** — zero JSX/import placements anywhere; component remains dormant with pre-placement gaps (§6) |
| 7 | Legal `currency_changed` claim accuracy | **FIXED** — claim is now accurate for the real UI path (`Legal.tsx:120-121` matches emitted behaviour) |

No P0 proven in-repo: whether `VITE_META_PIXEL_ID` is set in the production
build remains unprovable from the repo (owner item, unchanged). If set,
items 1–4 now govern live delivery, so Meta Test Events is the gating
check for `PageView`, `Lead`, and `trackCustom`.

---

## 1. PageViewTracker — `App.tsx:170-185` — FIXED

- Pathname-only retained: `:175` `location.split(/[?#]/)[0] || location`;
  ref keyed on the stripped pathname (`:176-177`), so query-only changes
  do not refire.
- Admin skip added at `:180`: `if (pathname === "/admin" ||
  pathname.startsWith("/admin/")) return;` placed **before** the sole
  `trackClientEvent("page_view", { path: pathname })` (`:181`; grep
  confirms this is the only `page_view` call site in `src`). Covers
  `/admin` and every `/admin/*` route (`App.tsx:263-313`, incl.
  `/admin/login`) with a correct segment boundary — a hypothetical
  `/adminx` (a public 404, no such route) is not skipped, which is right.
- Because the skip precedes `trackClientEvent`, the routed Meta
  `PageView` from `tracking.ts:226-228` is skipped too — first-party and
  Meta counts both exclude admin surfaces now (C2-08 §2 residual closed).
- Minor non-issue: `lastKeyRef` is set before the admin return (`:177`
  before `:180`), so returning from `/admin/*` to a previously-viewed
  public path refires correctly against the new key; admin-to-admin
  navigation records nothing either way.

## 2. Locale bridge — `App.tsx:12,190-205` — FIXED

- Import correct: `:12` named-imports `getLocaleCurrency` **and**
  `LOCALE_CHANGE_EVENT` from `@/lib/locale` — the C2-08 §3(a) literal
  `"sj-locale-change"` is gone (grep: constant used at `:203-204` for
  both add/remove, cleanup preserved, `[]` deps mount-once at `:205`).
- Both events fire on `detail?.locale` (`:196-201`):
  `locale_changed` with `{ locale: detail.locale }`, then
  `currency_changed` with `properties: { currency:
  getLocaleCurrency(detail.locale) }`. The currency is derived from the
  **new** locale explicitly — `getLocaleCurrency(locale?: string |
  null | undefined)` (`lib/locale.ts:126-130`) resolves via
  `resolveLocale` → `LOCALES` map and only falls back to
  `detectLocale()` when called with no argument, which is not the case
  here. Origin chain unchanged: `LocaleSwitcher.tsx:55` →
  `setLocale` (`locale.ts:165-188`, `isLocaleId` guard `:166`) →
  `CustomEvent(LOCALE_CHANGE_EVENT, { detail: { locale } })` (`:181-184`).
- `currency_changed` is no longer declaration-only: emission sites are
  now the client enum (`tracking.ts:143`), this bridge (`App.tsx:198`),
  the server enum (`index.ts:2206`), and `Legal.tsx:121` — consistent.
- Residual nits (not still-broken): (a) no `isLocaleId(detail.locale)`
  validation in the bridge — only a truthy check; a forged/synthetic
  event could emit `locale_changed` with a raw string (server caps at
  35 chars, `index.ts:2227`) and a `currency_changed` whose currency is
  the `en-US`/USD fallback from `resolveLocale`, mismatched with the raw
  locale. The real path is guarded upstream (`setLocale:166`,
  `LocaleSwitcher:50`), so this is hardening only. (b) Same-value
  re-emission is theoretically possible via a programmatic
  `setLocale(currentLocale)`, but there is no such caller, and the
  native `<select>` `onChange` only fires on an actual value change
  (`LocaleSwitcher.tsx:48-57`). (c) Payload nit: `currency_changed`
  carries no top-level `locale`, so its `locale` column defaults to
  `navigator.language` (`tracking.ts:245-252`), which may differ from
  the locale that produced the currency — traceability only.

## 3. `trackCustom` branch — `tracking.ts:88-127` — FIXED

- Standard/custom split is type-enforced: `META_EVENT_NAMES` is keyed by
  `Exclude<TrackEvent, "cta_click" | "referral_start">` (`:88-96`, no
  prefixed names); `META_CUSTOM_EVENT_NAMES` (`:102-105`) maps the two
  custom events to their raw names. `trackEvent` branches at
  `:118-122`: custom → `window.fbq("trackCustom", name, params ?? {})`,
  standard → `window.fbq("track", …)`. Grep `CustomizeEvent` = 0 hits;
  executed check `noCustomizeEventStrings: true` (C2-08 §1/V8-07 closed).
- Pre-load `callMethod` path verified by reading **and** execution: the
  stub (`:52-59`) dispatches via `callMethod(...args)` when set, else
  `(self.queue ??= []).push(args)` — argument-list-agnostic, so
  `trackCustom` queues identically to standard events. `initTracking`
  installs the stub before `loadScript` (`:80-82`), and `trackEvent`
  calls `initTracking()` first (`:111`) before the `window.fbq` dispatch
  (`:117`), so a pre-load custom call is always queued, never dropped.
  Simulation of the extracted logic: pre-load queue
  `[["trackCustom","cta_click",{a:1}],["trackCustom","referral_start",{}],
  ["track","Lead",{campaign:"x"}]]`; after simulated fbevents takeover
  (`callMethod` set + queue replay) all three delivered, and a post-load
  `trackCustom` delivered directly via `callMethod`
  (`trackCustomQueued/DeliveredPostTakeover/DirectPostLoad: true`).
- Reachability: `referral_start` has a live caller
  (`ReferralPage.tsx:247`); `cta_click` via `trackEvent` has **no**
  current caller (grep `trackEvent(` = definition, `tracking.ts:227`
  internal routing, and the `view_content`/`lead`/`referral_start`
  sites) — the branch is correct but dormant for `cta_click` until a
  caller is wired (taxonomy/owner decision, §FIXABLE_NOW).
- Unchanged pre-existing nits, not regressions: foreign pre-existing
  `fbq` early-return (`:48-51`, canonical behaviour) and
  `initialized = true` set before the ID check/load attempt (`:72`),
  so a throwing `loadScript` would not be retried.

## 4. `claimSessionOnce` — `CampaignLanding.tsx:14-26, 53-63, 118-135` — FIXED

- Helper (`:18-26`): `sessionStorage.getItem(key)` hit → `false`;
  miss → `setItem(key, "1")` → `true`; any throw → `true` (fail-open).
  Used for both Meta events: `view_content`
  (`sj_campaign_view_content_${slug}`, `:53-63`) and `Lead`
  (`sj_campaign_lead_${slug}`, `:124-134`), each additionally guarded by
  a slug-keyed ref (`viewContentTrackedRef:36`, `leadTrackedRef:37`)
  set only after a successful claim (`:57`, `:128`) and before the
  `trackEvent` call. First-party `trackCampaignCta(slug)` remains
  unconditional per click (`:119`) — only the Meta `Lead` is
  session-deduped, per the `:120-123` comment; the C2-08 §6/V8-05
  click-intent residual is closed at the mechanism level.
- Storage-blocked fallback correctness: **correct as designed and
  documented** (`:16-17`). Fail-open guarantees the first
  `view_content`/`Lead` in private mode is not silently dropped
  (fail-closed would lose it always when storage throws). Within a
  mount, the ref collapses repeats: after a blocked-storage claim
  returns `true`, the ref is set, and the `ref !== slug && claim…`
  short-circuit (`:54`, `:125`) prevents refires for that mount —
  exactly what the comment claims, no more. Across a remount in the
  same session with storage still blocked, the ref resets to `null`,
  the claim returns `true` again, and the event refires — a bounded,
  documented over-count in private mode, traded against never losing
  the event. With storage working, a prior-mount claim makes
  `claimSessionOnce` return `false` on every later mount/click
  (ref stays unset, storage re-checked, never fires) — correct
  session-scoped dedupe.
- Claim-before-send caveat (accepted, unchanged pattern from the plain
  visit at `:79-87`): the session key is written before `trackEvent`
  dispatches, so if `fbevents.js` is blocked (ad-blocker) the Meta
  event is lost but the session claim consumed; later mounts will not
  retry. First-party analytics are unaffected (not gated by the claim).
  `trackEvent` never throws out (internal try/catch, `tracking.ts:
  114-126`), so a claim can never strand an exception into the UI.
- Incidental C2-08 FIXABLE_NOW #5 items also landed: `view_content`
  dedupe ref present (`:54-57`), and campaign `job_view` now sends
  `properties: { source: "campaign" }` (`:103-106`).

## 5. Enum parity — executed extraction — PASS (12/12)

Node script extracted both lists from source text and compared ordered
arrays: client `CLIENT_EVENT_NAMES` (`tracking.ts:135-148`) ≡ server
`eventName: z.enum([...])` (`workers-api/src/index.ts:2198-2211`) —
`parityOrdered: true`, counts 12/12, identical order:
`page_view, job_view, job_search, apply_start, apply_submit,
login_success, locale_changed, currency_changed, job_save, job_unsave,
campaign_cta_click, contact_submit`. Liveness update vs C2-08 §8:
`currency_changed` moved from declaration-only to emitted (§2), so the
pair remains deliberately in parity **and** the client/browser whole is
no longer carrying a dead name. Still verified-by-execution rather than
enforced by a shared constant/contract test (unchanged; no test harness
for tracking exists) — parity holds today, drift remains possible.

## 6. `PerchAdSlot` placements — PASS (zero, dormant unchanged)

Grep over `artifacts/swiftjob-systems/src` for
`PerchAdSlot|perchads|adsbygoogle|pagead2|ca-pub-|googlesyndication`:
3 hits only — `PERCH_EMBED_URL` (`PerchAdSlot.tsx:3`), the component
definition (`:27`), and the `LandingPage.tsx:21` comment ("kept for
future guide pages"). Grep `<PerchAdSlot|import.*PerchAdSlot` = 0
matches; artifacts-wide `PerchAdSlot` grep = the same 2 non-comment
hits. Zero placements anywhere, hence zero funnel placements —
expectation retained. The dormant component itself is unchanged
(untracked): hostname allowlist (`:5,22`), 5-pattern blocklist
(`:12-18`, still no `/r/`, `/campaign/`, `/referral/` patterns; bare
`/careers` intentionally unmatched), and no consent gate in
`isAdAllowedHere` (`:20-25`). These remain release gates before any
re-placement (C2-08 FIXABLE_NOW #8), not active brokenness today.

## 7. Legal `currency_changed` claim — `Legal.tsx:115-123` — NOW ACCURATE

`Legal.tsx:120-121` lists "locale or currency changes
(`locale_changed` and `currency_changed`)" among "Events we record".
After §2 this is accurate for the real user path: every
`LocaleSwitcher` change fires both events, all four supported locales
map 1:1 to distinct currencies (`locale.ts:50-55`: en-US→USD,
en-GB→GBP, en-CA→CAD, en-IE→EUR), so a different locale necessarily
means a different currency, and a same-value selection cannot occur
through the native select `onChange` (`LocaleSwitcher.tsx:48-57` is the
sole `setLocale` caller). The C2-08 §3(b) inaccuracy is closed; the
§2 payload/validation nits do not falsify the disclosure (it names the
events recorded, not their column-level payload completeness).

## Method

Read in full: `tracking.ts`, `App.tsx`, `CampaignLanding.tsx`,
`Legal.tsx` (analytics copy), `PerchAdSlot.tsx`, `locale.ts`
(`LOCALES`/`getLocaleCurrency`/`setLocale`), `LocaleSwitcher.tsx`,
server analytics schema (`index.ts:2196-2249`). Greps: `PerchAdSlot`
placements/imports (0 JSX/imports), `currency_changed` (4 hits: enum,
bridge, server enum, Legal — all consistent), `trackCustom`/
`CustomizeEvent`/`callMethod` in `tracking.ts`, `trackEvent(` callers
(7 hits; `referral_start` live, `cta_click`/`trackCustom` branch
dormant for `cta_click`), `trackClientEvent("page_view"` (sole site,
`App.tsx:181`), `claimSessionOnce` uses (2), `not yet accepted` (0 —
C2-08 stale-comment item also gone). Executed node verification (temp
script): enum extraction/parity (true, 12/12 ordered identical) and
fbq-stub simulation (trackCustom queued pre-load, delivered on
`callMethod` takeover, delivered direct post-load; push-self/loaded/
version confirmed). Nothing executed against the live site, Worker,
database, or pixel; no tests exist for tracking.

## FIXABLE_NOW

Code-only hardening — no migration, deploy, env, or data decisions.
**No scoped item is STILL-BROKEN; the following are residuals/nits:**

1. **Bridge validation** (`App.tsx:194-201`): guard with `isLocaleId`
   (import from `lib/locale`, as `LocaleSwitcher` already does) before
   firing either event, so a synthetic/forged `sj-locale-change` cannot
   emit a raw-locale `locale_changed` paired with a fallback-USD
   `currency_changed`. Optionally track the previous locale and skip
   `currency_changed` when the derived currency is unchanged — inert
   today (no same-value caller), cheap insurance.
2. **`currency_changed` payload**: add top-level `locale: detail.locale`
   alongside `properties.currency` (`App.tsx:198-200`) so the row's
   `locale` column reflects the selected locale instead of defaulting
   to `navigator.language` (`tracking.ts:245-252`).
3. **`claimSessionOnce` blocked-storage hardening** (optional,
   `CampaignLanding.tsx:18-26`): add a module-scope `Set<string>`
   fallback checked alongside `sessionStorage`, so repeats are also
   collapsed across remounts within the same SPA session when storage
   throws. Current fail-open+ref behaviour is documented and acceptable;
   this only narrows the private-mode cross-remount over-count.
4. **`cta_click` Meta wiring** (if intended): `trackCustom` branch is
   ready (`tracking.ts:118-119`) but has no `trackEvent("cta_click")`
   caller — wire one or explicitly retire the name (owner taxonomy).
5. **`PerchAdSlot` pre-placement gates** (V8-06, dormant): consent gate
   plus `/r/`, `/campaign/`, `/referral/` block patterns
   (`PerchAdSlot.tsx:12-25`) before any placement; placement itself
   stays an owner/D7 decision — today there are zero placements.
6. **`initialized` retry nit** (`tracking.ts:72`): set the flag only
   after stub+script dispatch succeeds (or reset on throw in `:83-85`)
   so a failed `loadScript` can be retried by a later `trackEvent` —
   pre-existing, low impact (build-time-constant pixel ID).

**Not fixable now (owner/coordinator):** confirm `VITE_META_PIXEL_ID`
in the production build and pixel ownership, then Meta Test Events
check for `PageView`/`Lead`/`trackCustom` delivery (admin exclusion
and pre-load queueing are now code-verified, not live-verified);
canonical Meta `Lead` definition (campaign click vs assessment
completion — mechanism fixed, semantics still owner taxonomy);
remediation/retention of already-stored rows; server-side event-ID
idempotency (migration + deploy); a shared client/server event-name
contract or test enforcing parity by construction.
