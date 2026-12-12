# Cycle 2 — C2-05 Security Fix Verification (READ-ONLY)

Date: 2026-12-12 · Scope: Cycle 1 `CYCLE1_V5_SECURITY.md` FIXABLE_NOW list (items 1–10) against the
current working tree of `workers-api/src/index.ts`, `services/adminLogin.ts` (+ test), `services/auth.ts`,
`services/emailDelivery.ts`, `env.ts`/`config.ts`, `repositories.ts`, `services/referrals.ts`.
No code edits, deploys, migrations, or real email in this cycle (the only file written is this report).

**Important framing:** the Cycle 2 fixes are present as **uncommitted working-tree modifications**
(`git status` shows `index.ts`, `adminLogin.ts`, `adminLogin.test.ts`, etc. as modified, not committed).
All verdicts below describe the working tree, not `HEAD`. This matters for the owner-rotation flag (§3).

## Verdict summary — Cycle 1 FIXABLE_NOW items

| # | Cycle 1 item | Verdict |
|---|---|---|
| 1 | Fail-closed admin JWT verify (P0-C1 code layer) | **FIXED** (code layer; prod secret strength remains owner-confirm, §3) |
| 2 | Case-sensitive, constant-time admin password compare + schema `max` + dummy test credential | **FIXED** in working tree (owner rotation still open — history/prod, §3) |
| 3 | Production env guard + Turnstile fail-closed in production | **STILL-BROKEN** — no env guard; `verifyTurnstile` still fails open when secret unset |
| 4 | Bounded JSON parsing (`parseJson`) + analytics schema bounds | **PARTIAL** — 64 KB default + 2 MB import caps done; 2 routes bypass `parseJson`; analytics past-`occurredAt` and in-schema `properties` bound not done |
| 5 | Multipart pre-checks (12 MB before `formData()`; cap non-file fields during copy) | **PARTIAL** — `Content-Length` > 12 MB rejected pre-parse; header-only (absent/invalid passes) and no in-loop field-byte cap |
| 6 | Login-password hardening (per-email throttle + dummy PBKDF2 timing) | **PARTIAL** — per-email throttle FIXED; dummy-verify timing still absent |
| 7 | Gate/remove `/api/tech-check/upload`; dedicated analytics bucket | **STILL-BROKEN** — unauthenticated 8 MB drain sink unchanged; analytics still on global limiter only |
| 8 | Limiter housekeeping (expired-entry sweep) | **STILL-BROKEN** — in-memory per-isolate maps, no sweep/threshold |
| 9 | Referral reveal hygiene (drop `meetingUrl` from GET; lengthen codes) | **STILL-BROKEN** — `meetingUrl` still returned by `GET /api/referrals/:code`; codes still 2×4 chars |
| 10 | Analytics actor keys (HMAC pepper instead of unsalted SHA-256) | **STILL-BROKEN** — unsalted `SHA256(email)` and plaintext admin email unchanged |

Enumerated task checks all verified individually in §1: `verifyAdminJwt` guard ✅, `parseJson` 64 KB +
import-route 2 MB caps ✅ (with the two bypasses in §2.4), login-password per-email throttle ✅,
multipart 12 MB pre-check ✅/partial, `adminLoginSchema` password `max(200)` ✅,
case-sensitive constant-time compare ✅, dummy test credential ✅ (working tree; history caveat §3),
auth token-confusion routes ✅ (§2).

---

## 1. Enumerated checks — evidence

### 1.1 `verifyAdminJwt` guard (`index.ts:1961–1991`) — FIXED
Returns `null` before `jwtVerify` when `JWT_SECRET` is unset or `< 16` chars (:1968–1970), mirroring the
candidate guard (`services/auth.ts:11–18`, throws < 16, caught → fail-closed in `verifySessionToken`).
HS256 pinned (`algorithms: ["HS256"]`, :1974); role must be `admin|hr`, email must be lowercase containing
`@`, `exp` must be numeric (:1978–1986) — unchanged from Cycle 1. `adminAuth` (:1994–2011) now 401s on any
empty/short-secret deployment instead of accepting forgeable tokens. The login issuer repeats the same
< 16 refusal (:1931–1933). Residual notes: threshold is 16, not the ≥ 32 Cycle 1 recommended; the guard is
duplicated at three sites (issuer, admin verify, candidate accessor) rather than one shared accessor — a
consistency risk only.

### 1.2 `parseJson` 64 KB default + import-route 2 MB caps — FIXED for `parseJson` callers
`parseJson` (:208–222) defaults to `64 * 1024` (:210) and streams through `readBoundedRequestBody`
(`emailDelivery.ts:133–170`: `Content-Length` pre-check :140–143, streaming abort past cap :153–155,
fatal UTF-8 decode); malformed/oversized/non-object bodies return `null` → callers answer 400 (assessment
handlers explicitly, e.g. :1010, :1151). Only the two admin bulk-import routes pass a larger cap:
`POST /api/admin/referrals/import` (:4005) and `POST /api/admin/contacts/import` (:4289), both
`2 * 1024 * 1024`, both behind `adminAuth`. This is stricter than Cycle 1's suggested 256 KB default.
Watch item: assessment/draft payloads now also fall under the 64 KB default with no explicit allowance —
no evidence in this cycle that legitimate payloads exceed it, but payload-size telemetry would confirm.
Bypasses are in §2.4.

### 1.3 Login-password per-email throttle (`index.ts:1840–1877`) — FIXED (throttle half)
Route keeps the per-IP `candLoginLimiter` (10/15m, :1833–1838) and adds, after schema parse and before any
credential work, `checkRateLimit("loginpassword:email:<normalized-email>", 5, 1h)` (:1849–1854) → 429 on
excess (:1855–1863). Mirrors the magic-link pattern as specified. Note: the counter increments on every
attempt including successes, so > 5 sign-ins/hour for one email (all IPs) will 429 — availability trade-off,
not a security regression.

### 1.4 Multipart 12 MB pre-check (`index.ts:614–620`) — present, header-only
`Content-Length` > `12 * 1024 * 1024` → 413 before `c.req.formData()` (:616–619); the 10 MB resume cap
remains at :701. Limitations: absent header defaults to `"0"` and a non-numeric header yields `NaN`
(`Number.isFinite` false) — both pass through to full buffering, bounded only by platform caps; and the
non-file copy loop (:623–630) has no running byte/count cap (Zod field caps, e.g. `roleAnswers` 40 KB at
:592, apply only after the copy). See §2.5.

### 1.5 `adminLoginSchema` password `max(200)` (`index.ts:1903–1907`) — FIXED
`email` is `.min(1).max(254)`, `password` is `.min(1).max(200)` (:1905). Combined with the 64 KB body cap,
oversized-password memory pressure on this route is closed.

### 1.6 `services/adminLogin.ts` compare + test credential — FIXED (working tree)
- `matchesAdminPassword` (:24–36): exact, case-sensitive, no trimming; XOR-folds over `max(len)` bytes
  seeded with the length difference, no early exit on mismatch (empty-input early return leaks length only).
  Identifier matching stays case-insensitive/trimmed by design (:2–13) — `toLowerCase` remains there only.
- Repo grep (counts/line-numbers only, no values printed): 0 hits for password-proximity `toLowerCase`
  compares in `workers-api/src` (60-char window pattern); `adminLogin.ts` retains exactly 2 `toLowerCase`
  uses, both in the identifier matcher.
- `adminLogin.test.ts:5–6` now defines the configured password as an obviously fake test-only dummy with an
  explanatory comment; wrong-case variants are asserted rejected (:34–38) and truncation/extension/padding/
  empty candidates are asserted rejected (:40–48).
- Old-credential absence (values never printed): literals from the committed prior test version were
  extracted programmatically — the two credential-like literals on password-comparison lines (mixed case +
  digit, 9–10 chars) have **0 hits** in the tracked working tree (`git grep`) and 0 in the searched source
  trees; remaining matches were non-credential literals (identifier fixtures/module path). **But** the same
  two literals still hit in the git index/`HEAD` (`git grep --cached`: 1 file each) — see §3.

### 1.7 Auth token-confusion routes — no confusion found
- Admin side: `adminAuth` accepts Bearer only (:1995), HS256-pinned, role `admin|hr`, lowercase email,
  numeric `exp` — and now the secret-length guard (§1.1). Candidate JWTs (`role:"candidate"`) fail the role
  check.
- Candidate side: `candidateAuth` (:2027–2048) resolves Bearer-or-cookie via `getCandidateToken` (:2018–2025),
  then `validateSessionToken` (`auth.ts:125–144`) requires candidate role + 64-hex `sessionToken`
  (`verifySessionToken`, `auth.ts:109–112`) **and** a live DB session-hash match with matching email.
  Admin JWTs (no `sessionToken`, role `admin`) fail at the JWT layer; any JWT presented via the
  `swiftjob_session` cookie still goes through the same candidate verification, so cookie placement buys
  nothing. Logout's `revokeSession` is likewise candidate-only (admin token = harmless no-op + cookie clear).
- Saved-CV reuse in the public application route uses `validateSessionToken` + email match + source-application
  ownership (:705–716) — admin tokens cannot pass.
- Analytics actor derivation (:2134–2158) tries candidate validation first, then admin JWT from the
  `Authorization` header only; worst case is actor misclassification in analytics, not privilege confusion.
- Guard coverage re-checked: no single-line `/api/admin/*` registration lacks `adminAuth` other than
  `POST /api/admin/login` by design; the multi-line candidate route was read directly and carries
  `candidateAuth` (:3226–3232, retired 410 endpoint).
- Both verifiers pin `algorithms: ["HS256"]` — no `alg` confusion.

---

## 2. Remaining Cycle 1 items — detail

### 2.1 (Item 3) Production env guard + Turnstile fail-closed — STILL-BROKEN
No `NODE_ENV`-based production env guard exists (`NODE_ENV` does not appear in `index.ts`; `env.ts:16`
keeps `TURNSTILE_SECRET_KEY` optional; `config.ts` `getEnv()` only returns bindings). The startup
middleware still verifies DB schema only (:137–145). `verifyTurnstile` (:227–255) still returns `true`
whenever the secret is unset (:231–234), in every environment. Fail-closed sites unchanged (webhook 503,
download-events 503, admin login 500 on missing `ADMIN_*`/short `JWT_SECRET` at :1927–1933, candidate auth
throw). Turnstile is still applied only at magic-link (:1740) and admin login (:1920) — not applications,
contact, or login-password.

### 2.2 (Item 6, timing half) Dummy PBKDF2 verify — STILL-BROKEN
`loginWithPassword` (`auth.ts:267–286`) still returns `null` immediately when no account row exists (:278);
no dummy PBKDF2 work flattens the known-vs-unknown account timing difference. PBKDF2 remains 100k
iterations (:9) — unchanged P2 note.

### 2.3 (Item 4, analytics half) — STILL-BROKEN sub-items
Body size is now bounded by the 64 KB `parseJson` cap, but at the schema layer `properties` is still
`z.record(z.unknown())` (:2116) — the ≤ 40 flat-primitive bound still exists only in post-parse
`sanitizeMeta` (:3396–3408). `occurredAt` is future-clamped (+5 min) but arbitrarily far past is accepted
(:2161–2166).

### 2.4 (Item 4, bypasses) — STILL-BROKEN residual
Two routes still parse unbounded JSON directly, bypassing `parseJson`:
`POST /api/tech-check/token` (:1263) and `POST /api/tech-check/application-status` (:1321), both
`c.req.json().catch(() => ({}))`. These are credential-bearing ownership endpoints (email + referenceCode),
so the bypass also sits on a brute-force-sensitive surface. (The unsubscribe POST at :449–468 retains its
own 2 KB checks; the Resend webhook retains its bounded reader at :401.)

### 2.5 (Item 5, residual) — see §1.4. Header-only pre-check + no in-loop field-byte cap.

### 2.6 (Item 7) Tech-check upload sink + analytics bucket — STILL-BROKEN
`POST /api/tech-check/upload` (:1615–1631) is unchanged: unauthenticated, drains to 8 MB, stores nothing,
no dedicated limiter (global `apiLimiter` only). Analytics POST (:2120) likewise has no route limiter —
the code comment at :2053–2054 states this explicitly as reliance on the global limiter.

### 2.7 (Item 8) Limiter housekeeping — STILL-BROKEN
`rateLimits` (:148) with `rateLimit` (:153–178) and `checkRateLimit` (:181–198) still overwrite only the
same key on expiry; no size threshold, no sweep. Per-isolate multiplication and the shared `"unknown"`
bucket for missing `cf-connecting-ip` (:161) are unchanged (distributed limiting remains an infra decision,
as Cycle 1 noted).

### 2.8 (Item 9) Referral hygiene — STILL-BROKEN
`GET /api/referrals/:code` still returns `meetingUrl: referral.meetingUrl` (:3336) while withholding only
`roomLink`. Since `getNextStepForReferral` falls back to `meetingUrl` as the room link
(`services/referrals.ts:430–433`), anyone with the code still gets the room link immediately, bypassing any
reveal wait. New codes remain 2 segments × 4 chars over a 32-char charset (`repositories.ts:65, 596–606`)
= 40-bit, unchanged.

### 2.9 (Item 10) Analytics actor keys — STILL-BROKEN
Candidate `actorKey` is still unsalted `sha256Hex(email)` (:2141–2143); admin `actorKey` is still the
plaintext admin email (:2152). No HMAC/pepper anywhere in the analytics path.

---

## 3. Owner-rotation item — **STILL OPEN / CANNOT BE CLOSED FROM THE REPO**

P0-C2 is only half-discharged: the working tree no longer contains the old test credential (§1.6, verified
by value-blind grep: 0 hits in tracked working tree), **but the committed history still does** — the two
credential-like literals from the prior test still hit in the git index/`HEAD` (the fixes are uncommitted
modifications), and this cycle cannot observe the production `ADMIN_PASSWORD` value. Therefore:

- **If the old literal was ever the production `ADMIN_PASSWORD`, it must be treated as compromised and
  rotated.** A working-tree edit does not purge git history; do not rewrite history to hide this — rotate
  instead. Owner must confirm the prod value differs (length/equality check only, never paste the value).
- After rotation, note the exact-casing consequence of §1.6: the configured casing must now be typed exactly;
  mixed-case variants that previously worked will be rejected.
- Related owner-confirms from P0-C1: code is now fail-closed for unset/< 16-char `JWT_SECRET` on both verify
  paths, but prod secret presence/**strength** (≥ 32 recommended) and `TURNSTILE_SECRET_KEY` presence remain
  dashboard-only facts, unobservable from this repo-only cycle.
- Committing the working-tree security fixes promptly is itself part of closing this item — until committed,
  the `HEAD` test fixture remains the vulnerable version for anyone cloning at `HEAD`.

---

## 4. FIXABLE_NOW (remaining code-only items, priority order)

1. **Migrate the two `c.req.json()` tech-check routes** (`/api/tech-check/token`,
   `/api/tech-check/application-status`) to `parseJson(c)` (64 KB) — closes the last unbounded-JSON bypass
   (§2.4). *(Owner action in parallel: ADMIN_PASSWORD rotation per §3; commit the working-tree fixes.)*
2. **Production env guard:** when `NODE_ENV=production`, require `JWT_SECRET` (≥ 32), `ADMIN_EMAIL`,
   `ADMIN_PASSWORD`, `DATABASE_URL`, `RESEND_WEBHOOK_SECRET`, `TURNSTILE_SECRET_KEY` at the schema-guard
   middleware, fail 503 closed; make `verifyTurnstile` fail closed in production when the secret is absent.
3. **Multipart streaming bound:** treat absent/invalid `Content-Length` as reject-or-stream-counted; cap
   total non-file field bytes/count inside the copy loop (:623–630) before Zod; add `.max()` to
   `linkedinUrl`/`portfolioUrl`.
4. **Dummy PBKDF2 verify** for unknown accounts in `loginWithPassword` (fixed dummy hash/salt, same
   iteration count) to flatten the account-enumeration timing signal.
5. **Analytics hardening:** bound `properties` in-schema (≤ 40 flat primitives), clamp/reject `occurredAt`
   older than an agreed window, add a dedicated named limiter bucket, HMAC candidate actor keys with a
   server pepper (and hash, do not store plaintext, the admin actor key).
6. **Gate or remove `/api/tech-check/upload`** (valid tech-check token, else delete) with a dedicated
   limiter either way.
7. **Referral reveal hygiene:** remove `meetingUrl` from `GET /api/referrals/:code` (return a boolean),
   keep the room link reveal-only; lengthen newly generated referral codes by one segment.
8. **Limiter sweep:** opportunistic expired-entry eviction when `rateLimits` grows past a threshold.
   (Distributed limiting via KV/DO remains an infra decision — not Fixable_Now.)
9. **Secret-length consistency:** raise the minimum `JWT_SECRET` length from 16 to ≥ 32 at all three sites
   (login issuer :1931, `verifyAdminJwt` :1968, candidate `getJwtSecret` `auth.ts:14`) — after confirming
   the prod secret's length satisfies it.

## Verification performed

- Read `index.ts` sections enumerated above (auth, limiters, multipart, analytics, referrals,
  tech-check), `services/adminLogin.ts` (full) + `adminLogin.test.ts` (full), `services/auth.ts` (full),
  `readBoundedRequestBody` in `emailDelivery.ts`, `env.ts`/`config.ts`, referral code generators in
  `repositories.ts`, and the `roomLink` fallback in `services/referrals.ts`.
- Count-only greps (no credential values printed anywhere): password-proximity `toLowerCase` = 0 in
  `workers-api/src`; route-guard scan = no unguarded single-line `/api/admin/*` or `/api/candidate/*`
  registrations (login excepted by design; multi-line candidate route read directly);
  `git grep` on tracked working tree for prior-test credential-like literals = 0 hits,
  `git grep --cached` = 1 file each (history caveat, §3).
- `npm run typecheck` in `workers-api/` — **PASS** (`tsc --noEmit`, clean).
- Admin login tests via the repo CI path
  (`pnpm --filter @workspace/scripts exec tsx --test ../workers-api/src/services/adminLogin.test.ts`) —
  **5/5 pass** (identifier acceptance/rejection, exact-password acceptance, wrong-case rejection,
  exact-characters rejection).
- No files modified besides this report. No deploys, migrations, secret listing, or real email performed;
  production secret facts in §3 remain owner-only observations.
