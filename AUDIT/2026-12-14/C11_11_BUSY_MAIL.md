# C11_11 — BUSY/MAIL verification (public activity, landing stats/feed/toast, mail limits)

Read-only, code-only verification, 2026-12-14. No edits (other than this file and the
`FIXABLE_NOW.md` append), no email sent, no live DB/API/Resend check attempted — whether
migration 024 has been *applied* in production cannot be confirmed from the repo (§4).

## Verdict in one paragraph

Everything in scope passes as specified, with two low-severity residuals. `/api/public-activity`
is defence-in-depth clean: the repository selects only `position/country/createdAt`, the handler
re-maps to exactly `position/country/appliedAt`, and the client type mirrors that — no ids, no
PII, `Cache-Control: public, max-age=60`, and empty/error both collapse to "render nothing".
The stats band filters zero values at two levels, `AnimatedNumber` honours reduced-motion and
cleans up its observer/RAF, and the toast dismisses, pauses on hover/focus, does not cycle under
reduced-motion, and carries no `aria-live`. Mail: `skipped` is now displayed in both MailAdmin
(panel line) and ReferralsAdmin (alert line, backed by a new server `skipped`), PUT validates
1..100000 with a 400 (no silent clamp), the service guards NaN→100, migration 024 updates only
factory-5 rows *and* alters the column default to 100, every code default is 100, and the
per-batch 100 is disclosed at four frontend sites. Residuals: (1) the mobile toast offset does
not add safe-area inset, so on notched phones it can sit under the sticky bar; (2) MailAdmin's
result *header* still shows plain success when only `skipped>0` (the summary line discloses it).

## 1. Trace matrix

### 1a. `/api/public-activity`

| Item | Location | Finding | Verdict |
|---|---|---|---|
| Repo select (least privilege at source) | `workers-api/src/repositories.ts:151-163` | Selects only `position, country, createdAt`; `orderBy desc(createdAt).limit(8)` | ✅ |
| Handler mapping | `workers-api/src/index.ts:1114-1136` (`:1119-1126`) | Filters blank `position`; emits exactly `{position (trimmed), country (trimmed or null), appliedAt (ISO string)}`. No `id`/email/name/reference anywhere | ✅ |
| Cache-Control | `index.ts:1130` | Success: `public, max-age=60`. Error path (`:1134`, 500) sends no cache header | ✅ |
| Client type + fetch | `campaignApi.ts:91-107` | `PublicActivityItem {position, country\|null, appliedAt}` — mirrors server exactly; non-ok/non-array/exception → `[]` (`:101-106`) | ✅ |
| Empty state | `LandingPage.tsx:702,892` | Feed section and toast both render only `activityItems.length > 0`; empty/error → no heading, no placeholder, no fake entries | ✅ |

Info: blank-position rows are dropped *after* the `LIMIT 8`, so the payload can hold fewer
than 8 items — harmless (frontend renders what it gets). `public, max-age=60` on a non-PII
payload is appropriate for shared caches; no `s-maxage` needed.

### 1b. Landing stats band + `AnimatedNumber`

| Item | Location | Finding | Verdict |
|---|---|---|---|
| Band guard | `LandingPage.tsx:548-551` | Renders only if any of `openJobs/applicationsProcessed/countriesReached > 0`; null stats (fetch error, `campaignApi.ts:81-89`) → nothing | ✅ |
| Zero filter | `LandingPage.tsx:556-569` (`:561`) | `.filter(s => s.value > 0)` after the `openJobs \|\| jobs.length` fallback (`:557`) — a 0 stat never renders "0" | ✅ |
| Reduced-motion | `LandingPage.tsx:112-115` | `matchMedia("(prefers-reduced-motion: reduce)")` → `setDisplay(value)`, returns before creating observer/RAF | ✅ |
| Observer cleanup | `LandingPage.tsx:117-135` | `disconnect()` on intersect (`:120`) and in effect cleanup (`:133`); `cancelAnimationFrame(raf)` in cleanup (`:134`); deps `[value]` re-arms cleanly | ✅ |

Info (not defects): first paint shows `0` until the effect runs (and until 35% visibility for
the count-up path) — by design for an odo­meter. The outer guard (`:549-551`) does not include
the `jobs.length` fallback, so an all-zero API stats object hides the band even if the static
jobs fallback is non-empty; conversely a positive sibling stat can surface `jobs.length` as
"Open remote roles" (`:557`). Mixed-source, product call — not fixable-now.

### 1c. Activity feed / toast

| Item | Location | Finding | Verdict |
|---|---|---|---|
| Cycle effect | `LandingPage.tsx:223-234` | 7s interval increments `toastIndex`; cleanup `clearInterval` (`:233`) | — |
| Dismiss | `:190,916-923`, guard `:224,892` | Close button (`aria-label="Dismiss activity notifications"`) sets `toastDismissed`; toast unmounts and the cycle effect stops. Session-only (reload re-shows) — acceptable | ✅ |
| Pause on hover | `:895-896` | `onMouseEnter/Leave` → `toastPaused`; effect deps include it (`:234`), interval cleared while paused, restarts fresh on leave | ✅ |
| Pause on focus | `:897-898` | `onFocus/onBlur` on container (React synthetic focus bubbles from the close button) → same pause path | ✅ |
| Reduced-motion no-cycle | `:227-229` | Effect returns before creating the interval; static first item still displays (`:904` index 0) | ✅ |
| No aria-live spam | `:893-899` (absence), `:721-734` | Toast `div` has no `role`/`aria-live`; feed `<ul>` is a plain static list. Grep: zero `aria-live` in `LandingPage.tsx`. Same data is statically readable in the feed for AT users | ✅ |
| Mobile offset above sticky bar | `index.css:10541` vs `LandingPage.tsx:926-956` | `@media (max-width:760px){.activity-toast{bottom:92px}}`; sticky bar hidden ≥761px (`:956` `<style>`) — breakpoints align | ⚠️ §2.1 |

### 1d. Mail limits

| Item | Location | Finding | Verdict |
|---|---|---|---|
| Server `skipped` (mail/send) | `index.ts:4317-4330,4434` | Referral-mode budget trim `recipients.slice(0, remaining)`; returns `skipped: recipients.length − toProcess.length` (0 in custom mode/no trim) | ✅ |
| Server `skipped` (referrals/send) | `services/referrals.ts:643` | `sendToReferrals` now returns `skipped: ids.length − sendable.length` alongside `{sent, failed, status}` — closes C10_11 §2.6 server half | ✅ |
| MailAdmin display | `MailAdmin.tsx:47,720-725` | `SendResponse.skipped?: number` declared; panel renders "· **N** not sent (daily send limit)" when `>0` — closes C10-11-01 (summary half; header half is §2.2) | ✅/⚠️ |
| ReferralsAdmin display | `ReferralsAdmin.tsx:1109` | Alert appends "`${data.skipped} more were not attempted by the server (daily limit)`" under a `typeof === "number" && > 0` guard; bases don't double-count (client `notAttempted` is vs `ids`, server `skipped` vs `toSend`) | ✅ |
| PUT range validation | `index.ts:4850-4878` | Non-finite → 400 (`:4857-4859`); `rawLimit < 1 \|\| > 100000` → 400 "between 1 and 100000" (`:4860-4865`), checked on the *raw* value before `Math.round` (`:4866`). No silent clamp anymore (closes C10_11 §2.4) | ✅ |
| Service NaN guard | `services/referrals.ts:524-534` | `rounded = Math.round(limit)`; finite → clamp 1..100000, non-finite → **100** (`:529-531`). Safe standalone; via PUT, NaN/Infinity already 400 | ✅ |
| PUT audit log | `index.ts:4868-4872` | `detail:{limit (rounded), requested: rawLimit, persisted: settings}` retained | ✅ |
| Migration 024 | `migrations/024_daily_send_limit_resend.sql:6-10` | `UPDATE … SET 100 WHERE id=1 AND daily_send_limit=5` (factory-5 only; custom admin values preserved) **and** `ALTER TABLE … SET DEFAULT 100` — closes C10_11 §2.5 in full. Rerun-safe (second run matches no rows) | ✅ |
| Default 100 everywhere | `repositories.ts:1082,1084` (insert + synthetic return); `schema.ts:294` Drizzle `.default(100)`; `024:7,10`; historical seed `004_referrals.sql:30,35` (`DEFAULT 5`, seed 5) superseded by 024 in lexical order (`migrate.mjs:35-37` `.sort()`; 024 is the last of 001–024) | ✅ (applied-state unverified, §4) |
| Per-batch 100 disclosure | Server `.max(100)` `index.ts:4254`; MailAdmin: send-guard error `:240-242` ("Maximum 100 recipients per send"), checklist `:307-310` ("N of 100 recipients"), inline alert `:430-433` ("limit is 100 unique recipients per send"), Send disabled `:679` | ✅ |

Boundaries (PUT, raw-value check): `0`→400, `0.9`→400 (even though it would round to 1),
`1`→ok, `100000`→ok, `100000.4`→400, `NaN`/`Infinity`→400 at the route (service alone would
map both to 100), `"500"`→500 accepted (`Number()` coercion, `index.ts:4856`).

Carried, still open (already queued, not duplicated here): ReferralsAdmin trim attribution
blames the daily limit even when the admin's own "Send first N" caused it
(`ReferralsAdmin.tsx:1069-1085,1109` — C10-11-06); no pre-send `remaining` hint in MailAdmin
(checklist `:304-314` has no status fetch — C10-11-01b).

## 2. Findings (residuals)

### 2.1 (Low) Mobile toast offset ignores safe-area inset — can slide under the sticky bar

`index.css:10541` sets `.activity-toast{bottom:92px}` at ≤760px. The sticky bar
(`LandingPage.tsx:927-940`) is `padding:12px … calc(12px + env(safe-area-inset-bottom))` around
a `min-height:48` button (`:950`) plus a 1px border ≈ **73px + safe-area**. With a 0 inset the
toast clears it by ~19px; once the device inset exceeds ~19px (most notched phones: 34px+),
the toast's bottom edge sits *below* the bar's top edge — and the bar wins the overlap
(`z-index:60` at `:934` vs toast `z-index:55`, `index.css:10539`). The spacer (`:926`) correctly
uses `calc(76px + env(safe-area-inset-bottom, 0px))`; the toast rule doesn't. CSS-only fix in
FIXABLE_NOW.

### 2.2 (Low) MailAdmin header still reads as plain success when only `skipped>0`

The summary line now discloses the trim (`MailAdmin.tsx:720-725`), but the panel header keys
solely off `result.failed.length === 0` (`:700-703`): with 0 failures and `skipped>0` it renders
the green check + plain "Delivery result". The disclosure exists; the header contradicts its
tone. Frontend-only fix in FIXABLE_NOW.

### 2.3 (Info) Things checked and cleared

- Toast pause restarts a full 7s interval on resume (remaining time not preserved) — acceptable,
  and the close button remains reachable by keyboard (focus pauses cycling via `:897`).
- Reduced-motion is sampled when the cycle effect runs (mount/deps); toggling the OS setting
  mid-session won't start/stop an already-running interval until deps change. Edge case only.
- `AnimatedNumber` reduced-motion path sets the final value in an effect, so the very first
  paint can flash `0` before settling — no animation occurs, so the requirement holds.
- Server-side, a direct API batch >100 still returns the generic 400 ("valid recipient emails
  are required", `index.ts:4271-4276`) without stating the batch reason; the frontend discloses
  it at four sites (table above). Raising/lowering the cap itself remains the C10_11 §2.3
  chunking decision — not fixable-now.
- Service-direct callers of `setDailySendLimit` (only the PUT route exists today) still get a
  silent clamp for finite out-of-range input; the route contract (400) is what clients see.

## 3. Cleared

- No other `public-activity` consumer leaks more than the 3-field type (`campaignApi.ts:91-95`
  is the only client; grep for `public-activity` returns just handler + this fetch).
- No `aria-live`, `role="status/alert"`, or auto-announcement anywhere in the toast/feed markup.
- No stale "default 5" / "max 100 daily" statements in app code outside historical migration 004;
  C10_11's §2.4 (silent clamp) and §2.5 (column default) and the `sendToReferrals` skipped gap
  (§2.6 server half) are all closed in code.
- Migration 024 does not touch custom admin values: the `AND daily_send_limit = 5` predicate
  means a row set to e.g. 250 stays 250 (correct per "default 100 everywhere" — defaults, not
  forced values).

## 4. Scope limits

Static verification only: no server, DB, or Resend was contacted, so (a) whether 024 has been
applied to the production database, (b) the live `Cache-Control` header on the deployed
endpoint, and (c) rendered mobile-toast overlap on a physical notched device are inferred from
code, not observed. Migration ordering follows `migrate.mjs:35-37` lexical sort; fresh
provisioning ends at default 100 (004 seeds 5 → 024 rewrites + alters default) provided the
full ordered set runs.
