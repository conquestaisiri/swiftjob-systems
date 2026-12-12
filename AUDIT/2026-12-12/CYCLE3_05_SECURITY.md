# Cycle 3 — C3-05 Security Re-verification after G2 (READ-ONLY)

Date: 2026-12-12 · Scope: the six mandated re-checks against `AUDIT/2026-12-12/CYCLE2_05_SECURITY.md`
(Turnstile fail-closed, bounded tech-check routes, limiter sweep, Referral `meetingUrl`, analytics HMAC,
multipart `Content-Length` bypass), against the **uncommitted working tree** (`HEAD` still `0c52f6d`;
`git status` shows `workers-api/src/index.ts` etc. modified — verdicts describe the working tree, not `HEAD`).
No code edits, deploys, migrations, DB contact, or real email in this cycle (only this report written).

## Verdict summary

| # | Mandated check | Verdict |
|---|---|---|
| 1 | Turnstile production fail-closed (`isProductionEnvironment`, `index.ts:253–315`) | **FIXED for wrangler-toml deployments; detection is config-dependent** (exact-string var match; absent/overridden var ⇒ fail-open; local `wrangler dev` inherits prod var ⇒ fail-closed locally) |
| 2 | Bounded tech-check routes / zero `c.req.json` left (grep) | **FIXED** — zero hits in `workers-api/src`; both C2 bypass routes now use `parseJson(c)` (64 KB streaming cap) |
| 3 | Limiter sweep correctness / bounds (`index.ts:149–223`) | **PARTIAL** — expiry sweep correct and CPU-bounded, but no hard size cap and head-of-map scan can starve expired tail entries (normal-load accumulation closed; adversarial distinct-key growth not hard-bounded) |
| 4 | Referral GET `meetingUrl` vs ReferralPage consumers | **FIXED (GET disclosure)** — provably no usable URL in GET payload; **`hasMeetingUrl` has zero consumers**; residual: `POST …/reveal` returns the link immediately to any code holder (wait is client-side only) |
| 5 | `analyticsActorKey` HMAC (`index.ts:2160–2185`) | **FIXED (privacy)** — keyed HMAC for candidate *and* admin; summary never selects `actor_key` ✔ unaffected. Caveat: pepper is `JWT_SECRET` (rotation coupling, no version prefix) |
| 6 | Multipart absent-`Content-Length` bypass / streaming cap | **STILL-PARTIAL (unchanged)** — header absent/invalid passes; **no streaming cap exists** on `POST /api/applications`; `formData()` buffers everything before any app-level bound; `httpUrl` still has no `.max()` |

---

## 1. Turnstile production fail-closed — FIXED, with detection edge cases

### 1.1 Mechanism (as deployed via `workers-api/wrangler.toml`)
- `wrangler.toml:4` enables `nodejs_compat`; `:9–11` sets `[vars] NODE_ENV = "production"` (top level, no `[env.*]` sections exist in the file, so these vars apply to every deploy of this config).
- `isProductionEnvironment(c)` (`index.ts:253–270`): `bound = getEnv().NODE_ENV ?? c?.env?.NODE_ENV`; if `bound` is a non-empty string, returns `bound === "production"` immediately. Only if the binding is absent/empty/non-string (or `getEnv()` throws) does it fall through to the `process.env.NODE_ENV` probe (`:264–269`).
- `verifyTurnstile` (`:280–315`): missing secret ⇒ `false` in production (loud `console.error` with route path only, `:287–291`), `true` (fail-open) otherwise; missing token ⇒ `false` (`:295–297`); siteverify must return `success === true` exactly; any fetch/JSON error ⇒ `false` (`:311–314`). Both callers map `false` to 400 before any credential/token work: magic-link (`:1826–1829`, before token generation/email at `:1831–1836`) and admin login (`:2006–2009`, before credential compare at `:2021–2031`).

### 1.2 Edge cases — could it misfire on Cloudflare?
| Case | Behaviour | Assessment |
|---|---|---|
| Normal prod deploy (`wrangler deploy` with this toml) | `initEnv(c.env)` middleware (`:87–90`) runs first on every request, so `getEnv()` returns the runtime env incl. `NODE_ENV="production"` ⇒ prod-detected ⇒ missing `TURNSTILE_SECRET_KEY` fails closed | ✅ Correct |
| Bound var present (any string) | Returned immediately; `process.env` is **never consulted** | ✅ Good priority: a stray `process.env.NODE_ENV=development` mirror cannot downgrade production. Converse: a bound non-production value cannot be "upgraded" by `process.env` either |
| Bound var **absent** (deploy method ignores toml `[vars]`, dashboard-created Worker, or an env section overriding `vars` without `NODE_ENV`) | Falls to `process.env` probe; if the `nodejs_compat` mirror there does not yield `"production"`, returns `false` ⇒ **fail-open when secret missing** | ⚠ Residual: fail-closed depends entirely on the var being present. Detection is a config convention, not an inherent runtime prod signal |
| Bound value case/whitespace (`"Production"`, `" production "`, `"prod"`) | Exact `=== "production"` ⇒ `false` ⇒ fail-open | ⚠ Fragile; toml today is exact, a dashboard edit could silently soften it. Normalize (trim/lowercase) |
| Bound = `""` (empty string) | `??` does not fall back to `c.env` (empty string is non-nullish; in practice `getEnv()` and `c.env` are the same object since `initEnv(c.env)`), length check skips the return, probe falls through to `process.env` | Safe-direction only if `process.env` also says production; otherwise fail-open. Same class as row above |
| `getEnv()` throws (pre-init) | Catch (`:261–263`) — note `c.env` fallback is *unreachable* in that path because the throw jumps straight to the `process.env` probe | Unreachable in request flow (middleware inits first); relevant only to direct/unit invocation. Low risk |
| Local `wrangler dev` | `[vars]` apply in dev too. Key-name inventory only (no values read): `.dev.vars` contains only `DATABASE_URL`; `.dev.vars.example` has **no `NODE_ENV` and no `TURNSTILE_SECRET_KEY` keys** ⇒ local dev is detected as **production** and magic-link/admin-login fail closed (400) until a dev adds `NODE_ENV=development` (or a Turnstile secret) to `.dev.vars` | ⚠ Misfire in the **safe** direction (availability/dev friction, not a hole) — but a fresh setup from `.dev.vars.example` will hit it immediately; document/example it |
| Preview / non-prod Workers deployments using this toml | Top-level vars ⇒ also `"production"` ⇒ fail-closed if the preview lacks the secret | Safe direction; preview login breakage possible |
| `Env` interface (`env.ts:1–19`) | Does **not** declare `NODE_ENV`; code casts `(getEnv() as Env & { NODE_ENV?: unknown })` (`:256`) | TS cannot catch a removed/mistyped binding. Add `NODE_ENV?: string` to `Env` |

**Verdict:** the C2 item-3 code hole (fail-open in *every* environment) is closed for the deployment path this repo actually uses. Residual risk is configuration fragility (rows above), plus the unobservable-from-repo owner fact: whether `TURNSTILE_SECRET_KEY` is actually set as a prod secret (it is not in toml `[vars]`, correctly) — if absent in prod, magic-link and admin login now hard-fail closed with a loud log, which is intended but is an outage if nobody checks the dashboard.

## 2. Bounded tech-check routes — FIXED (zero `c.req.json` left)

- Grep over `workers-api/src` for `c.req.json`, `req.json`, `parseBody`, `.json().catch`: **0 matches**.
- `POST /api/tech-check/token` (`:1334–1341`) and `POST /api/tech-check/application-status` (`:1402–1409`) both use `parseJson(c)` (default 64 KB, `:233–247`) with explicit `null → 400`. `parseJson` streams via `readBoundedRequestBody` (`services/emailDelivery.ts:145–158`): the `Content-Length` check (`:140–143`) is only an early-out — the streaming abort past cap (`:153–155`) is the real bound, so an absent header does **not** bypass it here (contrast §6). `POST /api/tech-check/report/:token` (`:1544`) is likewise `parseJson`-bounded. Remaining tech-check routes take no body (`start`, `download`, `status`).
- Adjacent residual (unchanged, outside the tech-check scope): `POST /api/email/unsubscribe` still does `c.req.text()` (`:514`) and checks length *after* buffering (`:515`); its header pre-check (`:510–511`) has the same absent-header pass-through. Bounded in practice by `emailUnsubscribeLimiter` (500/15 min, `:336–341`, applied `:398–400`). Low.
- `POST /api/tech-check/upload` (`:1699–1717`) unchanged from C2 §2.6: unauthenticated drain sink, but memory-bounded — it streams and breaks past 8 MB (`:1703–1711`) and stores nothing. No dedicated limiter (global `apiLimiter` 100/15 min per IP via `:407`). Returns `ok:true` even when the cap truncated the drain, and breaks without `reader.cancel()`.

## 3. Limiter sweep — correct, CPU-bounded, but not memory-bounded

Evidence: `index.ts:149–223` (threshold 1000 at `:157`, interval 60 s at `:158`, max-inspect 5000 at `:159`, `sweepExpiredRateLimits` `:162–171`; called before lookup in both `rateLimit` `:187` and `checkRateLimit` `:212`).

**Correctness ✔**
- Expiry predicate is consistent everywhere: sweep deletes iff `now > entry.reset` (`:169`), matching the reset checks at `:190` / `:214` (an entry at exactly `now == reset` is still live in all three).
- Deleting the current key during `Map` iteration is spec-safe in JS.
- Inspection accounting is exact: `++inspected > 5000` breaks *before* processing entry 5001, so ≤ 5000 entries are examined per sweep; `lastRateLimitSweepAt` updates even on an early break, so worst-case sweep cost is one 5000-entry scan per 60 s per isolate, O(1) otherwise. Below 1000 entries no sweep runs (harmless).
- `reset` is fixed at creation (`:191`, `:215`) and never extended by hits (`count++` only) — windows are fixed, not sliding, unchanged semantics.

**Bounds gaps (why PARTIAL)**
1. **No hard cap.** The sweep only ever deletes *expired* entries. Distinct-key inflow (attacker-controlled per-email keys via `checkRateLimit`: magic-link `:1810`, login-password `:1935` — schema-bounded email length, but unbounded cardinality) grows the map between sweeps and for as long as entries are unexpired. Nothing evicts live entries or rejects new keys when full. Memory bound = inflow rate × window, per isolate (isolate eviction is the ultimate backstop; per-isolate multiplication itself is the pre-existing infra decision from C1/C2).
2. **Head-scan starvation.** Iteration is insertion-order and capped at the first 5000 entries, with no rotating cursor. If the first 5000 are unexpired 1-hour entries, expired tail entries wait until the head expires. Because `reset` never slides, the head *does* expire within its window (≤ 1 h for the longest buckets: `applicationLimiter` `:348–353`, the 1 h `checkRateLimit` buckets), so starvation is time-bounded — but during that hour the map size is governed by inflow, not by the sweep parameters. An attacker who keeps minting > 5000 fresh long-window keys keeps the expired tail permanently out of reach while present.
3. Sweep runs only via the two limiter entry points — which is every limiter path, so no coverage hole.

**Verdict:** C2 item 8 ("no sweep at all — entries accumulate for isolate life") is closed under normal operation. Adversarial distinct-key flooding is mitigated (≤ 1 h retention beyond expiry, CPU-bounded sweeps) but not hard-bounded.

## 4. Referral GET `meetingUrl` vs ReferralPage consumers — GET disclosure FIXED; reveal residual

### 4.1 Server producer and the precedence proof
- GET handler (`:3471–3523`): `meetingUrl: nextStep.roomLink ? null : referral.meetingUrl` (`:3500`), `hasMeetingUrl: Boolean(referral.meetingUrl)` (`:3501`); content spread strips `roomLink`/`backgroundUrl` (`:3489–3493`); `nextStep.roomLink` is always shipped as `""` with `hasRoomLink: Boolean(nextStep.roomLink)` (`:3508–3515`).
- `getNextStepForReferral` (`services/referrals.ts:444–447`): `roomLink = overrides.roomLink || referral.meetingUrl || global.roomLink` (each trimmed, empty falls through).
- **Proof of no usable leak:** if `referral.meetingUrl` (trimmed) is non-empty, the fallback guarantees `nextStep.roomLink` is non-empty ⇒ GET returns `meetingUrl: null`. The else-branch can only fire when `roomLink` is falsy, which requires trimmed `meetingUrl` empty ⇒ the returned value is necessarily `null`/`""`/whitespace from the DB row, never a usable URL. Truth table:

| `meetingUrl` set? | Override/global room link? | GET `meetingUrl` | GET `hasMeetingUrl` | `hasRoomLink` | Page path |
|---|---|---|---|---|---|
| yes | either | `null` | `true` | `true` (fallback) | flow → reveal POST |
| no | yes | `null` (already empty) | `false` | `true` | flow → reveal POST |
| no | no | raw DB value (`null`/`""`/ws) | `false` | `false` | straight-through CTA to apply fallback |

- The one theoretical crack is a TOCTOU: the handler reads the referral (`:3473`), then `getNextStepForReferral` re-reads it (`referrals.ts:430`); an admin clearing `meetingUrl` between the two reads, with no other room link configured, would ship the just-cleared value from the first read. Negligible (requires a concurrent admin edit in a sub-second window; the link is being revoked, not created).

### 4.2 Every consumer traced
**Public page (`artifacts/swiftjob-systems/src/pages/ReferralPage.tsx`):**
- Type `ReferralData.meetingUrl: string | null` (`:33`) — **`hasMeetingUrl` is not even declared** in the interface.
- `hasNextStepFlow = Boolean(nextStep?.hasRoomLink)` (`:217`); `applyFallback = !hasNextStepFlow && !referral.meetingUrl && !!applyHref` (`:220`); `ctaHref = referral.meetingUrl ?? applyHref ?? "/candidate/applications"` (`:221`).
- `handleContinue`: if `hasNextStepFlow`, opens the flow and returns (`:272–275`) — `ctaHref` is **never assigned** in that branch. `window.location.assign(ctaHref)` (`:276`) is reachable only when there is no room link, i.e. exactly the case where GET provably carried no usable URL. ✔ No broken path: when `meetingUrl` is nulled, `hasRoomLink` is necessarily true, so the page takes the flow branch and `ctaHref`'s `??` chain is moot. (Edge, functionality not security: a DB `""` would survive `??` and `assign("")` reloads; writes normalize `trim() || null` at `index.ts:4141, 4220–4221` and `referrals.ts:259`, though `referralRepository.create` (`repositories.ts:626`) itself does no normalization.)
- Flow branch: `NextStepFlow` is given `roomLink: ""` plus `fetchRoomLink={fireReveal}` (`:479–487`); `fireReveal` POSTs `/api/referrals/:code/reveal` (`:231–243`); `NextStepFlow` only calls it after its client countdown reaches `delay` (`components/NextStepFlow.tsx:100–105`), then renders the returned link (`:215–241`).

**`hasMeetingUrl`:** repo-wide grep — producer only (`index.ts:3501`). **Zero consumers** (the ReferralPage interface doesn't declare it; nothing reads it). Dead field; harmless (existence boolean) but should either be wired into the page type/logic or dropped from the payload.

**Admin (authenticated, intended):** `ReferralsAdmin.tsx` — `ReferralRow.meetingUrl` (`:34`), edit-form state (`:480`), PATCH payload (`:500`), input (`:576`). Reads admin endpoints, not the public GET. `ImportModal.tsx` `meetingUrl` hits (`:21, 78–84, 123, 179`) are a CSV column mapping into admin import payloads — a producer of `meetingUrl` values, not a consumer of the public GET.

**Server-internal (intended recipient):** `services/referrals.ts:588` and `:723` interpolate `${referral.meetingUrl}?ref=${referral.referralCode}` as the `{link}` variable in invitation emails sent to the referral's own email address. (Side observation, not security: if `meetingUrl` is null this stringifies to `null?ref=…`.)

**Candidate portal:** no `meetingUrl` consumer (`CandidateReferrals.tsx` — no hits). `CandidateApplications.tsx` uses `application.nextStep.roomLink` / `meetLink` (`:163, 183, 442, 482, 643`) from the *authenticated candidate application* payload — a different source that does not pass through this GET handler; not affected either way.

### 4.3 Residual: the reveal endpoint has no server-side wait
`POST /api/referrals/:code/reveal` (`:3691–3707`) returns `nextStep.roomLink` (precedence: override → `meetingUrl` → global) to **anyone holding the code, immediately** — no elapsed-time check against `delaySeconds`, no prerequisite visit/click record. The delay is enforced only by the client countdown in `NextStepFlow`. G2 correctly stops the GET payload from pre-disclosing the link, but a code holder who POSTs `…/reveal` directly still bypasses the wait entirely (subject only to `referralClickLimiter`, 20/15 min per IP, `:374–379`). If the wait is meant as a security/pacing control rather than UX theatre, it remains unenforced server-side. Codes are also unchanged: `SJ-XXXX-XXXX` over a 32-char charset (`repositories.ts:65, 596–606`) = 40-bit bearer.

**Verdict:** C2 item 9's GET-disclosure half is FIXED (with proof above and no consumer breakage). The wait-bypass half was never a GET problem and is still open at the reveal endpoint.

## 5. `analyticsActorKey` HMAC — FIXED; rotation coupling noted

- Implementation (`:2160–2185`): HMAC-SHA256 hex (upper-case) of `email.trim().toLowerCase()` keyed by raw `JWT_SECRET` bytes via `crypto.subtle.importKey(..., ["sign"])`; returns `null` (never plaintext/unsalted fallback) when the secret is missing, `< 16` chars, or on any error. Both actors use it: candidate (`:2262`) and admin (`:2271`) — the C2 defects (unsalted `SHA256(email)` for candidates, plaintext email for admins) are gone. The outer try/catch (`:2274–2277`) additionally degrades to anonymous on identity-derivation failure. Note `actorType` is still set to `candidate`/`admin` even when the key comes back `null` (`:2260–2272`) — linkage loss, not a leak.
- **Summary unaffected — confirmed:** `GET /api/admin/analytics/summary` (`:2319–2405`) selects only `eventName`, `jobSlug`, `occurredAt`, `path` (by-event `:2328–2336`, by-job `:2338–2346`, recent `:2348–2358`); `actor_key` appears nowhere in the summary queries, and the frontend `AnalyticsInsights.tsx` has no `actor` reference. `actor_key` is write-only for ingestion/dedup (index at `schema.ts:480`).
- **Secret-rotation implications:**
  1. The pepper *is* the HS256 JWT secret, so rotating `JWT_SECRET` (session invalidation on any rotation) simultaneously re-keys every future `actor_key`. There is **no version prefix/key-id** and no re-keying path (emails are deliberately not stored), so the same actor's history splits at the rotation boundary: distinct-actor counts computed over `actor_key` would double-count across the boundary. Summary aggregates above are unaffected (they don't use `actor_key` at all).
  2. Conversely, a leaked analytics table alone can no longer be dictionary-reversed into emails — reversing now requires `JWT_SECRET`, whose holder can forge session/admin JWTs anyway, so the coupling does not worsen the compromise picture. Pre-rotation rows remain internally linkable under the old key (privacy-positive across the boundary, analytics-negative).
  3. The coupling cost is operational: analytics continuity cannot be preserved independently of session rotation, and a routine JWT rotation silently breaks actor continuity. A dedicated `ANALYTICS_PEPPER` secret with a `v1:` prefix on stored keys would decouple the two. Optional hardening, not a vulnerability.

## 6. Multipart `Content-Length` bypass — STILL-PARTIAL, no streaming cap

Evidence: `POST /api/applications` (`:657–695`), field schema (`:624–655`), file handling (`:761`, `:807–816`).

- Pre-check (`:676–679`): `declaredLength = Number(header ?? "0")`; reject 413 iff `Number.isFinite(declaredLength) && declaredLength > 12 MB`. **Absent header ⇒ `0` ⇒ passes. Non-numeric ⇒ `NaN` ⇒ `Number.isFinite` false ⇒ passes. Negative/`Infinity` ⇒ pass.** A client that omits `Content-Length` (e.g. chunked transfer encoding where the edge forwards it) bypasses the pre-check entirely — this is the C2 §2.5 bypass, unchanged.
- **No streaming cap exists on this route.** `await c.req.formData()` (`:680`) buffers the entire multipart body — string fields *and* file blobs — into memory before any application-level bound applies. Contrast the JSON path (§2), where `readBoundedRequestBody` aborts mid-stream, and tech-check upload, which streams. Here the first real bounds are all *post-buffering*: the non-file copy loop (`:683–690`) has no field-count/byte cap (it copies every string field into `body`), Zod per-field `.max()` constraints run at `:692` (unknown fields are stripped by the non-strict object, but by then they were already materialized twice), and the 10 MB resume check (`:761`) runs before the `arrayBuffer()` copy (`:808`) — but the parser has already buffered the file bytes in memory by then.
- `linkedinUrl`/`portfolioUrl` still route through `httpUrl` (`:624`) which is `z.string().url()` with **no `.max()`** — the C2 FIXABLE_NOW sub-item ("add `.max()` to `linkedinUrl`/`portfolioUrl`") was not done. Values are stored unbounded-length (memory already spent regardless).
- Mitigations present: `applicationLimiter` 10/hour per IP (`:348–353`, applied `:409`) on top of global `apiLimiter` 100/15 min (`:407`); limiter slots are consumed before the handler runs, so oversized attempts count against the budget; honest `Content-Length > 12 MB` is rejected pre-parse; most fields have tight `.max()` (e.g. `roleAnswers` 40 000 at `:652`).
- Net exposure: per IP, ≤ 10 oversized-after-omission submissions/hour (plus global-limiter interplay), each forcing a full-body buffer+parse in the receiving isolate before rejection (most oversized bodies then die at Zod/file checks). Distributed IPs multiply this; isolate memory/CPU pressure is the impact. Unchanged in substance from C2.

---

## FIXABLE_NOW (remaining code-only items, priority order)

1. **Multipart streaming bound (C2 #3, still open):** reject absent/non-finite/negative `Content-Length` on `POST /api/applications`, or better, read the raw body through a bounded reader (12 MB) and construct `FormData` from the bounded bytes; cap non-file field count/bytes inside the copy loop (`:683–690`) before Zod; add `.max(2048)` (or similar) to `httpUrl` (`:624`) covering `linkedinUrl`/`portfolioUrl`. *(Owner action in parallel: commit the working-tree G2 fixes.)*
2. **Turnstile detection robustness:** normalize the comparison (`trim().toLowerCase()`), declare `NODE_ENV?: string` in `Env` (`env.ts`), and consider inverting the default — fail closed unless `NODE_ENV` is *explicitly* a non-production value — so an absent/overridden var cannot silently fail open. Document the local-dev requirement (`NODE_ENV=development` in `.dev.vars`) in `.dev.vars.example`. *(Owner action: confirm prod `NODE_ENV=production` var and `TURNSTILE_SECRET_KEY` secret in the dashboard — unobservable from this repo.)*
3. **Server-side reveal wait (if the delay is a control, not UX):** enforce elapsed time server-side on `POST /api/referrals/:code/reveal` (e.g. require a recorded visit ≥ `delaySeconds` ago for that code), or issue a short-lived reveal token after the visit/click sequence. At minimum, document in code that the wait is client-side-only. (Optional in the same pass: drop the consumer-less `hasMeetingUrl` from the GET payload or declare/use it in `ReferralPage`.)
4. **Limiter hard bound:** add a maximum map size with eviction (oldest-first, or expired-anywhere via a rotating sweep cursor instead of always restarting at the head), so distinct-key flooding cannot grow an isolate's map without limit between sweeps.
5. **Analytics pepper decoupling (optional):** dedicated `ANALYTICS_PEPPER` env with a `v1:` version prefix on stored `actor_key`s, so `JWT_SECRET` rotation no longer silently splits actor history. Summary is unaffected either way.
6. **Minor stragglers:** bounded read for `POST /api/email/unsubscribe` (`c.req.text()` before its length check, `:514–515`); dedicated limiter/gate for `/api/tech-check/upload` (unchanged from C2 #6); lengthen newly generated referral codes by one segment (unchanged from C2 #7 — `repositories.ts:596–606`).

## Verification performed

- Read `index.ts` sections enumerated above (limiters `:148–223`, `parseJson`/Turnstile `:233–315`, global limiter wiring `:393–410`, multipart `:657–695` + file handling `:761–816`, tech-check routes `:1334–1717`, Turnstile callers `:1800–1847` / `:1995–2045`, analytics `:2136–2405`, Referral GET/reveal `:3468–3707`), `config.ts` (full), `env.ts` (full), `wrangler.toml` (full; no `[env.*]` sections), `readBoundedRequestBody` in `services/emailDelivery.ts:133–170`, `getNextStepForReferral`/`getContentForReferral`/email `link` interpolation in `services/referrals.ts`, `ReferralPage.tsx` (full), `NextStepFlow.tsx` (full), referral-code generation in `repositories.ts:65–81, 596–629`, admin consumers (`ReferralsAdmin.tsx`, `ImportModal.tsx` excerpts; `AnalyticsInsights.tsx` actor grep = none).
- Greps: `c.req.json` / `req.json` / `parseBody` in `workers-api/src` = **0**; `meetingUrl|hasMeetingUrl` repo-wide traced (§4.2 — every consumer enumerated; `hasMeetingUrl` producer-only); `actorKey|actor_key` in `workers-api` = ingest sites + schema/index only, none in summary selects; `verifyTurnstile` call sites = exactly 2; `checkRateLimit` call sites = 3 + definition. `.dev.vars`/`.dev.vars.example` inspected by **key name only** (`.dev.vars`: `DATABASE_URL` only; example lacks `NODE_ENV`/`TURNSTILE_SECRET_KEY`); no secret values read or printed anywhere.
- `npm run typecheck` in `workers-api/` — **PASS** (`tsc --noEmit`, clean).
- Admin login tests via the repo CI path (`pnpm --filter @workspace/scripts exec tsx --test ../workers-api/src/services/adminLogin.test.ts`) — **5/5 pass** (identifier acceptance/rejection, exact-password acceptance, wrong-case rejection, exact-characters rejection).
- No files modified besides this report. No deploys, migrations, dashboard/secret inspection, or real email performed; prod `NODE_ENV`/`TURNSTILE_SECRET_KEY` presence remains an owner-only observation (§1.2).
