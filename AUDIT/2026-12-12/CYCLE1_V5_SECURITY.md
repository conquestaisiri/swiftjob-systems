# Cycle 1 — V5 Backend/API Security Re-check (READ-ONLY)

Date: 2026-12-12 · Scope: `workers-api/src/index.ts` (full route inventory), `services/auth.ts`,
`services/emailDelivery.ts` (webhook verify), `env.ts`/`config.ts`; supporting reads: `adminLogin.ts`,
`storage.ts`, `techcheck.ts`, `assessmentAccess.ts`, `meetingDownloadEvents.ts`, `siteUrl.ts`,
`repositories.ts` (code generators). No edits, deploys, DNS, migrations, or real email in this cycle
(the only file written is this report).

## Verdict

**CONDITIONAL PASS.** Route-guard coverage is complete: no `/api/admin/*` route (other than the
login endpoint itself) is missing `adminAuth`, and no `/api/candidate/*` route is missing
`candidateAuth`. The Resend webhook verification is sound. The two new analytics endpoints are
correctly guarded/validated in design.

Sign-off is conditional on the owner verifying two production-secret facts that a repo-only,
read-only cycle cannot observe (secrets are not in `wrangler.toml`):

1. `JWT_SECRET` is set to a long random value (see P0-C1 — the admin verify path does not enforce this).
2. `ADMIN_PASSWORD` is not, and never was, the literal committed in `adminLogin.test.ts` (see P0-C2).

Plus the P1 fixes below (fail-closed Turnstile/env guards, bounded JSON bodies, case-sensitive
admin password). Workers typecheck: **PASS** (`npm run typecheck` → `tsc --noEmit`, clean).

Method note: route counts below were produced by a scripted inventory of `index.ts` (88 single-line
registrations + 1 multi-line registration = **89 routes**, plus 8 `app.use` middleware registrations),
cross-checked against grep. The empty-key JWT behaviour in P0-C1 was executed locally against the
repo's installed `jose` build (sign + verify succeed with a 0-byte key).

---

## Route–auth inventory and exceptions

### Admin routes — 43 under `/api/admin/*`, all guarded except login-by-design

`adminAuth` = Bearer HS256 JWT (`verifyAdminJwt`, role `admin|hr`, lowercase email, `exp` required),
applied as route middleware on every route below.

| Route | Auth |
|---|---|
| `POST /api/admin/login` (index.ts:1826) | **None by design** (credential check + `adminLoginLimiter` 10/15m + Turnstile-if-configured). Issues 1-day HS256 JWT; refuses to issue if `JWT_SECRET` < 16 chars (login path only — see P0-C1). |
| `GET /api/admin/analytics/summary` (:2095) | `adminAuth` ✅ (new endpoint, see §4) |
| `GET /api/admin/stats`, `GET /api/admin/email-delivery/summary`, `GET /api/admin/applications`, `GET /api/admin/applications/:id/assessment`, `GET /api/admin/applications/:id`, `PATCH …/status`, `GET …/resume`, `DELETE /api/admin/applications/:id` (:2334–2664) | `adminAuth` ✅ all |
| `GET/POST /api/admin/jobs`, `GET/PUT/DELETE /api/admin/jobs/:id` (:2683–2745) | `adminAuth` ✅ all |
| `GET/POST /api/admin/campaigns`, `PUT/DELETE /api/admin/campaigns/:id` (:2778–2863) | `adminAuth` ✅ all |
| `POST /api/admin/mail/send`, `GET /api/admin/activities` (:3458, :3633) | `adminAuth` ✅ |
| `GET /api/admin/candidate-referrals`, `PATCH …/:id` (:3660, :3674) | `adminAuth` ✅ |
| `GET /api/admin/referrals`, `…/status`, `…/content`, `…/:id/content`, `PUT …/content`, `POST …/content/apply`, `POST …/content/reset`, `POST /api/admin/referrals`, `POST …/import`, `PATCH …/:id`, `POST …/send`, `PUT …/limit`, `DELETE …/:id`, `DELETE /api/admin/referrals` (clear-all, typed confirm), `POST …/from-contacts` (:3695–4221) | `adminAuth` ✅ all |
| `GET /api/admin/footprints`, `GET /api/admin/contacts`, `DELETE /api/admin/contacts/:id`, `POST …/delete-many`, `POST …/import` (:4052–4166) | `adminAuth` ✅ all |

**Missing `adminAuth`: none**, other than `POST /api/admin/login` which is the credential-exchange
endpoint by design. No `/api/admin/*` route is reachable via the candidate token either: candidate
JWTs carry `role:"candidate"` plus a 64-hex server-side `sessionToken` and fail `verifyAdminJwt`'s
role check; admin JWTs fail candidate verification for the mirror-image reasons (no cross-type confusion).

Caveat on the guard itself: `adminAuth` (index.ts:1906–1923) accepts **any** HS256 token signed with
`JWT_SECRET` whose payload has `role ∈ {admin, hr}`, a lowercase email containing `@`, and a numeric
`exp`. It does not check the secret's length/presence, issuer/audience, or any revocation list
(1-day expiry only). That is the shared-secret model used by login — acceptable **iff** the secret
is strong (P0-C1).

### Candidate routes — 10 under `/api/candidate/*` + password register, all guarded

| Route | Auth |
|---|---|
| `GET /api/candidate/applications`, `GET/PATCH /api/candidate/profile`, `GET/POST /api/candidate/referrals`, `DELETE /api/candidate/referrals/:code`, `GET /api/candidate/applications/:id`, `POST …/:id/background` (retired → 410), `GET …/:id/resume`, `POST /api/candidate/footprint` (:2913–3150) | `candidateAuth` ✅ all (Bearer JWT **or** `swiftjob_session` HttpOnly/Secure/SameSite=Lax cookie; JWT verified **and** server-side session-hash lookup, 7-day expiry — revocation works) |
| `POST /api/auth/register` (:1732) | `candidateAuth` ✅ + per-user limiter. Correctly requires an existing verified session to set a password; application reference codes are explicitly not accepted as proof of email ownership. Revokes all sessions, then reissues. |

Per-object checks inside candidate handlers are email-bound (e.g. `GET /api/candidate/applications/:id`
and `…/resume` 403 on email mismatch; footprint writes require ownership). **Missing `candidateAuth`: none.**

### Public / token-authenticated exceptions (by design — residual risk noted)

| Route(s) | Auth mechanism | Assessment |
|---|---|---|
| `POST /api/auth/magic-link`, `GET /api/auth/verify` (:1645, :1697) | Public request; 256-bit random token, SHA-256-hashed at rest, 15-min TTL, **atomic single-consume**; verify mints cookie + session JWT | Sound. Per-IP (5/15m) + per-email (3/1h) limits. Turnstile fail-open if secret unset (P1-2). |
| `POST /api/auth/login-password` (:1774) | Public; PBKDF2-SHA256 100k, IP limit 10/15m only | P1-5 (no per-email cap, no Turnstile, timing enumeration; 100k < current OWASP 600k guidance — P2). |
| `POST /api/auth/logout` (:1798) | Optional auth; revokes presented token if any, clears cookie | Fine. |
| `GET/POST /api/assessments/:applicationId[/draft]` (:860, :954, :1081) | **Not** `candidateAuth`: knowledge factors `email` + `referenceCode` (60-bit, crypto-generated) | Gates enforced server-side on every read/write per AGENTS.md: `canAccessRoleAssessment` requires `Shortlisted` **and** tech-check `completed` for draft/result exposure; POST/draft re-check `Shortlisted` (403 `assessment_locked`), usable tech report, job-slug match; score graded server-side, client `tool` block overwritten with verified server specs. Residual: only the global limiter guards ref guessing (P2). |
| `POST /api/tech-check/token`, `POST …/application-status` (:1195, :1253) | `email`+`referenceCode` ownership check (`verifyTechCheckOwnership`) | Sound; token issuance retires prior tokens, one running check at a time. |
| `POST /api/tech-check/start/:token`, `GET …/download/:token`, `GET …/download/msi/:token` (retired 404), `POST …/report/:token`, `GET …/status/:token` (:1232–1518) | Bearer token in path: 192-bit random, hashed at rest, 30-min download TTL → 10-min install window, single-use atomic consume; Windows bundle verifies pinned SHA-256 + size caps on R2 objects before serving | Strong. Token-in-URL exposure is mitigated by short TTLs and the app logger never logging URLs. |
| `POST /api/tech-check/upload` (:1549) | **None** — drains and discards up to 8 MB, returns byte count | P2 availability sink (global limiter only). Nothing stored/exposed. |
| `POST /api/applications` (:576) | Public by design (apply-before-account per AGENTS.md); saved-CV reuse additionally requires a valid candidate session whose email matches the application email and owns the source application (:673–692) | Correctly does **not** create/update a candidate profile from the unverified email. No Turnstile (P1-2/P2). |
| `POST /api/contact` (:802), `GET /api/public-stats`, `GET /api/jobs[/:slug]`, `GET /api/sitemap.xml`, `GET /api/healthz`, `GET /api/campaigns/:slug`, `POST …/visit` (:517–1594) | Public | Expected public catalogue/marketing data only; `listPublic()` keeps hidden/inactive roles out. No Turnstile on contact (P2). |
| `POST /api/download-events` (:349) | Bearer `MEETING_DOWNLOAD_EVENT_SECRET`, constant-time compare, **fail-closed 503 when unset**; strict schema + platform/result refine | Sound (contrast Turnstile). |
| `GET/POST /api/email/unsubscribe` (:421, :439) | Signed unsubscribe token (verified via `emailUnsubscribeService`); POST also caps body at 2 KB and requires confirm/one-click | Sound. |
| `GET /api/referrals/:code`, `POST …/visit|click|background|reveal` (:3201–3407) | Knowledge of referral code only (40-bit crypto code); reveal returns the room link | P2: GET payload includes per-referral `meetingUrl`, which can bypass the reveal-wait gating when an admin sets one (see below); 40-bit bearer is weaker than every other bearer in the system. |
| `GET /api/candidate-referrals/:code` (:2215) | Public; strict `SJREF-[A-Z0-9]{8}` format check | Returns only code/job/reward — no owner identity. Fine. |

### New endpoints (§4 detail)

| Route | Auth | Validation verdict |
|---|---|---|
| `POST /api/analytics/events` (:2015) | Public by design (anonymous events); identity server-derived only | `.strict()` schema (client `actor*` fields rejected), enum `eventName`, bounded strings, country `[A-Z]{2}`-normalised, `cf-ipcountry` preferred over client value, future `occurredAt` clamped (+5 min), device from UA. **Caveats (P2):** `properties: z.record(z.unknown())` is unbounded at the schema layer (bounded only afterwards by `sanitizeMeta`: ≤40 flat primitive entries — but the whole body is parsed first, see P1-3); past `occurredAt` is unbounded (back-dated poisoning within the summary's 30-day window); no dedicated limiter/dedupe (global 100/15m only); candidate `actorKey` is unsalted `SHA256(email)` (dictionary-reversible if the table leaks — never returned by any API); admin `actorKey` is the plaintext admin email. |
| `GET /api/admin/analytics/summary` (:2095) | **`adminAuth` present ✅** | `days` clamped 1–30 (fallback 7); selects aggregates only (`byEvent`, per-job views/applies, 10 recent rows of event/time/job/path) — no candidate PII selected or returned. Sound. |

---

## 1. Auth internals

- **Candidate sessions** (`services/auth.ts`): JWT (HS256, `role:"candidate"`, embedded 256-bit
  `sessionToken`) **plus** DB session-hash lookup on every `candidateAuth` call — revocation and
  password-change invalidation actually work. `getJwtSecret()` throws below 16 chars and the throw is
  caught → fail-closed. Magic tokens hashed, atomic consume. Passwords PBKDF2-SHA256/100k/16-byte salt,
  constant-time-ish compare. Minor: `updateSessionLastUsed` writes on every authenticated request
  (write amplification, P2/info); session JWT also returned in JSON bodies, so the HttpOnly cookie is
  defence-in-depth rather than the sole carrier (XSS would already win via localStorage Bearer — accepted model).
- **Admin login** (`adminLogin.ts`): identifier match (email or username, case-insensitive — fine) but
  **password compare is case-insensitive and non-constant-time** (`candidate.toLowerCase() === configured.toLowerCase()`,
  :16–18; the committed test at `adminLogin.test.ts:27–31` enshrines this and contains a plausible real
  credential literal — see P0-C2; value intentionally not reproduced here). Schema allows unbounded
  password length (`min(1)`, no `max`). Rate limit is IP-only 10/15m. Severity driver when combined
  with fail-open Turnstile (P1-1/P1-2).
- **Env handling** (`env.ts`/`config.ts`): secret fields are typed required/optional but there is **no
  runtime startup validation** (the startup guard checks DB schema only). Failure modes are inconsistent:
  candidate auth fail-closed, admin login fail-closed (500), webhook fail-closed (503), download-events
  fail-closed (503), admin **verify fail-open** (P0-C1), Turnstile **fail-open** (P1-2). `wrangler.toml`
  sets only `NODE_ENV=production` + `FRONTEND_URL=https://swiftjob.online` as vars; all secrets live
  outside the repo, so their presence/strength cannot be verified in this cycle.

## 2. Rate limiting

Global dispatcher on `/api/*` (index.ts:323–338): 100 req/15m/IP via `cf-connecting-ip`, with named
buckets replacing (not stacking) the global one for unsubscribe (500/15m), Resend webhook (1000/15m),
download-events (120/15m), and tech-check status polling (`…/application-status` + `status/<48-hex>`:
300/15m/IP+path). Route/`use` limiters stack on top for: applications 10/1h, contact 20/1h, magic-link
5/15m (+3/1h per email inline), admin login 10/15m, candidate password login 10/15m, password-register
10/15m per session email, campaign visit 40/1m, referral visit/click/background/reveal 20/15m
(+2/1h per-referral HR-note throttle inline). This coverage map is good; the mechanism is not (P1-4):

- Buckets are named (never path-derived — the old per-referral-code brute-force hole is fixed and commented).
- **In-memory `Map` per isolate**: limits multiply across isolates/regions and reset on churn; a
  distributed attacker gets far more than the nominal budget, especially against admin login.
- `cf-connecting-ip` absent ⇒ shared `"unknown"` bucket (DoS-the-bucket in non-CF/local contexts; in
  production CF sets the header).
- No eviction sweep: expired keys persist until the same key recurs (slow unbounded growth).

## 3. Turnstile, CORS, file upload

**Turnstile (P1-2).** `verifyTurnstile` (:217–245) returns `true` when `TURNSTILE_SECRET_KEY` is unset
(fail-open, commented as intentional). When set, missing token ⇒ reject, siteverify network error ⇒
reject (fail-closed — good). It guards only magic-link and admin login. It is **not** applied to
`POST /api/applications`, `POST /api/contact`, or `POST /api/auth/login-password` even when configured.
If the secret is unset in production, the two most sensitive unauthenticated endpoints silently lose
bot protection while keeping only the per-isolate IP limits.

**CORS — PASS with notes.** Exact-origin allowlist from `FRONTEND_URL` (set to
`https://swiftjob.online` in `wrangler.toml`); disallowed origins get no `Access-Control-Allow-Origin`;
`"*"` is returned only when the `Origin` header is absent (non-browser clients — browsers always send
Origin on CORS requests, so this is not web-exploitable). No `credentials: true`. `Allow-Headers` is
minimal (Content-Type, Authorization, Idempotency-Key). Notes: the env value is compared as a raw
string (trailing slash/path in config would silently break the legit frontend — availability, not
security); candidate cookie auth relies on SameSite=Lax with no CSRF token — cross-site POST cookies
are withheld by Lax in modern browsers and admin is Bearer-only, so residual CSRF risk is low/same-site only.
Response hardening (nosniff, `X-Frame-Options: DENY`, referrer/permissions policies, HSTS on HTTPS,
`Cache-Control: no-store` on `/api/*`) is applied uniformly — good.

**File upload — validation logic PASS, pre-parse bounding P2.** Resume path: 10 MB enforced in both the
route and `storageService.validateFile`; MIME allowlist (pdf/doc/docx) **and** extension-must-match-MIME
**and** magic-byte signature (`%PDF-`, `PK`, OLE) all required; storage key is random-suffixed with
extension only; downloads (admin + owning candidate only) use attachment disposition with quotes/CRLF
stripped from the filename and `private, no-store`. Saved-CV reuse re-validates ownership (above).
Weakness: size is checked **after** `c.req.formData()` has buffered the entire multipart body, and
non-file fields are copied into an object before Zod caps reject them — no Content-Length/total-body
pre-check (contrast the webhook's bounded reader). Platform body caps bound the worst case; still fixable now.

## 4. Resend webhook verification — PASS

`POST /api/webhooks/resend` (:382–410) + `services/emailDelivery.ts`: secret required (503 fail-closed);
raw body read via `readBoundedRequestBody(…, 64 KB)` (Content-Length pre-check + streaming abort)
**before** verification so the HMAC covers the exact bytes; Svix `id`/`timestamp`/`signature` all
required, timestamp digits-only and within ±5 min; secret must carry the `whsec_` prefix (else reject);
HMAC-SHA256 verified with WebCrypto `subtle.verify` over `id.timestamp.payload`, all `v1` candidates tried;
payload then Zod-validated (bounded fields; extra fields ignored downstream). Processing is allowlist-only
(known event types + `email_id` required), idempotent (`onConflictDoNothing` on provider event id —
replay within the window cannot double-apply), and suppressions are written only for complaints/permanent
bounces with normalised recipient emails. No raw payload is stored. No findings.

Minor related notes: `occurredAt` is taken from the (verified-signer) payload `created_at` — acceptable
since the signer is Resend. The 1000/15m webhook bucket is generous but signature-gated, fine.

## 5. Findings

### P0 — conditional on production secret configuration (verify before sign-off; code fix is Fixable_Now #1/#2)

- **P0-C1 — Admin JWTs forgeable with an empty key if `JWT_SECRET` is unset/short.** `verifyAdminJwt`
  (:1878–1903) encodes `getEnv().JWT_SECRET` directly with no presence/length guard (unlike candidate
  `getJwtSecret()` and unlike the login issuer). Executed locally: `TextEncoder().encode(undefined)`
  yields 0 bytes, and the repo's `jose` build happily signs **and verifies** HS256 with an empty key —
  i.e. if the secret is missing in production, anyone can mint `{role:"admin", email:<lowercase-with-@>,
  exp:<future>}` and pass every `adminAuth` route (legit admin login would 500, masking the misconfig).
  Exploitable **only** under that misconfiguration; with a strong secret the path is sound. Owner must
  confirm the secret is set (length only, never the value); code should fail closed regardless.
- **P0-C2 — Plausible admin credential committed in a test fixture.** `adminLogin.test.ts:27–31` uses a
  realistic password literal as the "configured" password (case variants included, reinforcing P1-1).
  If that value was ever the production `ADMIN_PASSWORD`, it must be treated as compromised (repo
  readers are the attacker set). This cycle cannot verify against the prod secret. Rotate if it was
  ever real; replace the fixture with an obviously fake dummy either way. (Value deliberately not
  reproduced in this report.)

### P1

1. **Admin password comparison is case-insensitive and non-constant-time** (`adminLogin.ts:16–18`),
   schema has no password `max` (index.ts:1820–1824), and the only throttle is 10/15m per IP per isolate.
   Case-folding discards the case entropy of the one shared admin credential.
2. **Turnstile fails open when unconfigured** and covers only 2 of 5 abuse-sensitive unauthenticated
   endpoints (not applications, contact, password login). `TURNSTILE_SECRET_KEY` is optional in `env.ts`.
3. **No bounded JSON body on `parseJson` endpoints** (index.ts:202–212): every JSON route except the
   webhook (64 KB) and unsubscribe POST (2 KB) parses unbounded input before validation. Worst cases:
   analytics `properties` (unbounded `z.record(z.unknown())` pre-sanitize), assessment/assessment-draft
   `responses` (no handler-level cap before grading/save), admin login password, mail-send subject/body.
   Single-isolate memory availability risk (≈128 MB isolate ceiling), bounded only by platform caps.
4. **Rate limiters are per-isolate in-memory maps** with a shared `"unknown"` fallback bucket and no
   eviction: nominal limits (especially admin login 10/15m) are not population-true under distribution.
5. **Candidate password login lacks per-email throttling and Turnstile**, and `loginWithPassword`
   returns immediately for unknown accounts vs PBKDF2 work for known ones (timing account-enumeration).

### P2

- `POST /api/tech-check/upload`: unauthenticated 8 MB drain sink (global limiter only; nothing stored).
- Analytics poisoning surface: no dedupe/dedicated bucket; unbounded past `occurredAt`; unsalted
  `SHA256(email)` candidate actor key; spoofable client `sessionId` (by-design anonymous, noted).
- `GET /api/referrals/:code` exposes per-referral `meetingUrl` immediately, undercutting the
  reveal-after-wait gating applied to `roomLink`; referral codes are 40-bit bearers (vs 192-bit tech
  tokens / 256-bit magic & session tokens).
- Multipart applications: 10 MB file cap enforced after full-body buffering; other fields unbounded pre-Zod.
- Candidate passwords: PBKDF2 100k iterations is below current OWASP guidance (600k for HMAC-SHA256);
  min length 8 with no breached-password check (accepted-risk territory, note only).
- Assessment/tech ownership factors (`email` + 60-bit ref) rely solely on the global limiter — online
  guessing is infeasible, but there is no per-application attempt cap/alerting.
- CORS raw-string origin compare (config fragility); `storage.ts` DOCX check is `PK`-only (inert —
  files are stored, never extracted server-side); session `last_used` write per request; emails in
  app logs (`Magic link sent`, failed admin login identifier) — minor PII hygiene.
- Admin JWTs have no revocation/iss/aud (shared-secret model; 1-day expiry) — accepted risk if secret hygiene holds.

No P0 (unconditional) findings. No missing `adminAuth`/`candidateAuth` on any authenticated route.

## FIXABLE_NOW (code-only; no deploy, DNS, migration, or secret operations performed in this cycle)

1. **Fail-closed admin JWT verify:** route `verifyAdminJwt` through the same guarded secret accessor as
   candidate auth (reject when unset/<16 chars — recommend ≥32) before `jwtVerify`; add tests with
   empty/short secrets. *(Closes P0-C1 at the code layer; confirming/rotating the prod secret remains an owner action.)*
2. **Case-sensitive, constant-time admin password compare** (hash both sides, fixed-length compare);
   add `max` to the login password schema; replace the test credential literal with an obvious dummy
   and add a case-variant-rejection test. *(Owner note: after this fix the exact configured casing must be typed.)*
3. **Production env guard:** when `NODE_ENV=production` (already set in `wrangler.toml`), require
   `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `DATABASE_URL`, `RESEND_WEBHOOK_SECRET`, and
   `TURNSTILE_SECRET_KEY` at the schema-guard middleware; fail 503 closed. Make `verifyTurnstile`
   fail-closed in production when the secret is absent.
4. **Bounded JSON parsing:** reimplement `parseJson` on `readBoundedRequestBody` (e.g. 256 KB default;
   small explicit allowance for assessment payloads), keep 400-on-overflow semantics; bound analytics
   `properties` inside the schema (≤40 flat primitives) and clamp/reject `occurredAt` older than a
   product-agreed window (e.g. 24 h–7 d).
5. **Multipart pre-checks:** reject `Content-Length` > ~12 MB with 413 before `formData()`; cap total
   non-file field bytes during the copy loop (roleAnswers' 40 KB Zod cap respected).
6. **Login-password hardening:** per-email `checkRateLimit` (mirror magic-link pattern, e.g. 5/1h) and a
   dummy PBKDF2 verify for unknown accounts to flatten timing.
7. **Gate or remove `/api/tech-check/upload`:** require a valid tech-check token (reuse `getStatus`)
   if the checker still uses it, else delete the sink; add a dedicated named limiter either way.
   Add a dedicated analytics bucket so event spam stops consuming the global budget.
8. **Limiter housekeeping:** opportunistic sweep of expired entries when the map grows past a threshold
   (distributed limiting via KV/DO is an infra decision — explicitly *not* Fixable_Now).
9. **Referral reveal hygiene:** stop returning `meetingUrl` from `GET /api/referrals/:code` (return a
   boolean instead; room link stays reveal-only) and lengthen newly generated referral codes by one segment.
10. **Analytics actor keys:** HMAC the candidate email with a server pepper instead of unsalted SHA-256
    (note: breaks correlation with historical rows — acceptable, analytics only).

Owner actions required before sign-off (outside this read-only cycle): confirm `JWT_SECRET` presence/strength
and `TURNSTILE_SECRET_KEY` presence via the Workers dashboard/`wrangler secret` listing (names/lengths only);
confirm `ADMIN_PASSWORD` differs from the test literal and rotate it (plus `JWT_SECRET` rotation as hygiene
if either was ever weak/shared) if there is any doubt.

## Verification performed

- Read `AGENTS.md`, `workers-api/src/index.ts` (all 4,263 lines), `services/auth.ts`,
  `services/emailDelivery.ts`, `env.ts`, `config.ts`; supporting reads listed in the header.
- Scripted route inventory: 89 route registrations; 43 `/api/admin/*` (only `POST …/login` without
  `adminAuth`, by design); 10 `/api/candidate/*` + `POST /api/auth/register` (all with `candidateAuth`);
  9 routes carry a route-level limiter in-line, the rest rely on the global/named dispatcher buckets above.
- Executed `jose` sign/verify with empty/short keys against the repo build (P0-C1 evidence).
- `npm run typecheck` in `workers-api/` — **pass** (no output, exit clean). No files modified besides this report.
