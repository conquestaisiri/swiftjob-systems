# C8_04 — Candidate authentication audit (read-only)

Date: 2026-12-14 · Scope: candidate magic link, password register/login/set-password,
logout/revocation, cookie vs `localStorage`, Turnstile fail-closed matrix, throttles,
expiry, sign-in UI (Back below card = `history.back`), post-login redirects.
Method: static source audit only. No live requests, no secret values read, no code edited.
Production values of `TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY` and `VITE_API_URL`
are **not in the repo** (`workers-api/wrangler.toml:9-11` sets only `NODE_ENV=production`,
`FRONTEND_URL=https://swiftjob.online`), so every finding that depends on them is stated
conditionally.

## Verdict

The server core is sound: 256-bit random tokens hashed at rest, atomic one-time magic
consume, DB-backed revocable sessions, HS256 pin + strict JWT shape checks, and
password-set deriving the email from the verified session (never a client-supplied
application id — AGENTS.md compliant). The weaknesses are around that core, not in it:
the HttpOnly cookie is issued **and** the same 7-day bearer is returned in JSON and kept
in `localStorage`, which nullifies the cookie; logout is implemented four different ways
in the UI and only one surfaces server failure; password login has no Turnstile; all
throttles are per-isolate in-memory; and there is no post-login destination preservation.

## Flow map (as built)

| Flow | Route | Auth required | Turnstile | Session issued | Frontend storage | Redirect |
|---|---|---|---|---|---|---|
| Request magic link | `POST /api/auth/magic-link` (`workers-api/src/index.ts:1943`) | none | **yes** | — (15-min token emailed) | — | success copy only |
| Redeem magic link | `GET /api/auth/verify?token=` (`index.ts:1995`) | token in query | no | yes | `localStorage candidate_token` (`CandidateVerify.tsx:44`) | `/candidate` after 2 s (`:53-55`) |
| Password login | `POST /api/auth/login-password` (`index.ts:2072`) | email+password | **no** | yes | `candidate_token` (`CandidateLogin.tsx:95`) | `/candidate` via wouter (`:99`) |
| Register / set-password | `POST /api/auth/register` (`index.ts:2030`) | **valid candidate session** | no | revokes all, issues fresh | `candidate_token` (`CandidatePasswordForm.tsx:29`) | stays on page |
| Logout | `POST /api/auth/logout` (`index.ts:2113`) | optional (bearer or cookie) | no | revokes presented token only | removed (see F-02) | `/login` |

Session shape (`workers-api/src/services/auth.ts:77-99`): random 32-byte `sessionToken`
stored only as SHA-256 hash in `candidate_sessions`; the JWT carries
`{sessionToken, email, role:"candidate"}`, HS256, `exp` 7 d. `candidateAuth`
(`index.ts:2262-2283`) requires JWT shape **and** a live, unrevoked, unexpired DB row
whose email matches (`auth.ts:125-144`), so a forged JWT alone (e.g. after a
`JWT_SECRET` leak) is not sufficient — good defence in depth. `getCandidateToken`
(`index.ts:2253-2260`) prefers `Authorization: Bearer` over the `swiftjob_session` cookie.

## Positive controls verified

- Magic tokens: 32 random bytes, SHA-256 hashed at rest (`auth.ts:20-32,48-63`),
  15-min `expiresAt`, **atomic single-use claim** (`repositories.ts:329-348`) — replays
  and parallel clicks cannot mint two sessions. Email/UI copy agrees: 15 min, one use
  (`services/email.ts:981`, `CandidateLogin.tsx:163`, `CandidateVerify.tsx:135`).
- Session expiry is triple-aligned at issuance: DB row 7 d (`auth.ts:8,80`), JWT `exp`
  7 d (`:97`), cookie `Max-Age=604800` (`index.ts:2250`). No sliding renewal —
  `updateSessionLastUsed` (`repositories.ts:386-392`) touches only `lastUsedAt`.
  A session dies 7 days after issuance regardless of activity.
- Passwords: PBKDF2-HMAC-SHA256, 100 000 iterations, 16-byte salt, `pbkdf2$iter$salt$hash`
  (`auth.ts:170-254`); verify reads iterations from the stored string (upgrade-safe)
  and compares in constant-time-ish loop (`:231-237`). Length 8–200 enforced server-side.
- Register/set-password (`index.ts:2030-2063`): requires `candidateAuth`, derives email
  from the session, rejects a mismatched body email with 403, then
  `revokeAllSessions` + fresh token + cookie (`:2051-2055`). No unauthenticated
  password claim via application reference — matches AGENTS.md.
- Errors are generic where it matters: password login returns one
  "Incorrect email or password." for unknown account and wrong password (`index.ts:2101`);
  magic-link request always returns success for any valid email (`:1985-1988`).
- API responses set `Cache-Control: no-store` on `/api/*` (`index.ts:132-134`) and the
  request logger never logs URLs (`:93-97`); analytics strips query strings
  (`App.tsx:175-194`), so the magic token in `/login/confirm?token=` is not persisted
  by first-party analytics.

---

## Findings

### F-01 · Medium-High — Cookie is duplicated into `localStorage`; HttpOnly protection nullified

Every successful auth returns the raw session JWT in the JSON body
(`index.ts:2014` verify, `:2055` register, `:2104` login-password) **in addition to**
setting the HttpOnly cookie (`index.ts:2249-2251`:
`swiftjob_session=…; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800`).
The frontend then stores that JWT in `localStorage` under `candidate_token`
(`CandidateVerify.tsx:44`, `CandidateLogin.tsx:95`, `CandidatePasswordForm.tsx:29`)
and sends it as `Bearer` from every portal page
(`CandidateOverview.tsx:68-71`, `CandidateApplications.tsx:230`,
`CandidateProfile.tsx:26`, `CandidateReferrals.tsx:32`, `JobPage.tsx:298-310,601-603`,
`lib/savedJobs.ts:325-363`).

Consequences:

1. Any XSS (or malicious extension) can read the full 7-day bearer from
   `localStorage` — the cookie's `HttpOnly` buys nothing because the identical
   credential is JS-readable by design. There is no CSP header on the API boundary
   (`index.ts:121-135` sets nosniff/DENY/Referrer-Policy/Permissions-Policy only).
2. The cookie is functionally dormant: portal guards gate on
   `localStorage.getItem("candidate_token")`, not on the cookie
   (`CandidateOverview.tsx:61-64`, `CandidateApplications.tsx:217-220`,
   `CandidateProfile.tsx:26`, `CandidateReferrals.tsx:40`), and almost no portal
   fetch sends `credentials:"include"` (only `CandidatePasswordForm.tsx:24` and
   `CandidateApplications.tsx:268` do). A valid cookie with cleared `localStorage`
   is treated as signed out; a stale `localStorage` token is treated as signed in
   by `SiteLayout` (`SiteLayout.tsx:119-130`, presence check only).
3. Because `Bearer` wins in `getCandidateToken` (`index.ts:2254-2257`), a stale
   local token masks a newer valid cookie — the request 401s, the page deletes the
   local token and redirects to `/login`, discarding a session that would have worked.

Fix direction: pick one carrier. Cookie-only means: stop returning `token` in JSON,
add a `GET /api/candidate/me`-style bootstrap (or rely on `candidateAuth` cookie path),
send `credentials:"include"` everywhere (and enable CORS credentials server-side —
`corsOptions` at `index.ts:107-117` has none). That is a coordinated migration, not a
one-line fix (see FIXABLE_NOW exclusions).

### F-02 · Medium — Logout revocation is inconsistent across the four portal pages

Server: `POST /api/auth/logout` revokes the presented token and, on DB failure,
returns 503 **without clearing the cookie** (`index.ts:2113-2130`).

- `CandidateApplications.tsx:261-277` — correct: checks `response.ok`, sends
  `credentials:"include"`, keeps the local token and shows an error on failure,
  guards double-submit with `signingOut`.
- `CandidateOverview.tsx:95-105` — swallows errors (`.catch(() => undefined)`, no
  `ok` check), always removes `candidate_token` and redirects. A 503 leaves the
  server session valid and the cookie set, while the UI claims sign-out.
- `CandidateProfile.tsx:29` and `CandidateReferrals.tsx:81` — same swallow pattern
  on one line; also omit `credentials:"include"`, so cross-origin deployments would
  not even clear the cookie on the success path.

In all cases `localStorage.removeItem` is the only client-side guarantee. A token
copied anywhere (devtools, XSS, another tab's state) survives a "failed" logout
until its 7-day expiry, because logout revokes only the single presented session
(`auth.ts:146-153`) and there is no "revoke all my sessions" UI.

Related: logout revokes only the **bearer** token when bearer and cookie differ
(bearer precedence, F-01.3). The cookie header is cleared, but if the cookie named a
different session, that DB row stays valid for 7 days — orphaned, though its value
is no longer in the browser.

### F-03 · Medium — Password login has no Turnstile; bot defence is throttle-only

`verifyTurnstile` is called only from magic-link (`index.ts:1972`) and admin login
(`:2152`). `POST /api/auth/login-password` (`:2072-2109`) has no captcha field at all
(schema `candidatePasswordSchema` `:2024-2027` is email+password only; the login form
renders no widget, `CandidateLogin.tsx:255-336`). Credential stuffing against
password login is therefore bounded solely by the in-memory throttles (F-05):
10/15 min per IP + 5/hour per email. Register/set-password likewise has no Turnstile,
mitigated by requiring a valid session first.

### F-04 · Medium — Turnstile fail-closed matrix is correct server-side but can dead-end sign-in

Server logic (`index.ts:268-350`): if `TURNSTILE_SECRET_KEY` is unset, verification
passes **only** when normalized `NODE_ENV` ∈ {`development`,`test`,`staging`};
production/unset/empty/unrecognized fails closed with a loud log (`:320-328`).
If a secret is set, a missing token fails, siteverify must return `success === true`,
and any fetch/parse error fails (`:330-349`). This part is genuinely fail-closed.

The dead-ends come from the frontend key being independent of the server secret —
`lib/turnstile.tsx:14-15` enables the widget from `VITE_TURNSTILE_SITE_KEY` alone:

| Server secret | Frontend site key | `NODE_ENV` | Magic-link result |
|---|---|---|---|
| set | set | any | works iff token valid |
| set | **unset** | any | **permanent 400** — UI submits no token, server requires one |
| **unset** | set | production/unset/unknown | **permanent 400** — user solves widget, server still fails closed |
| unset | unset | production/unset/unknown | permanent 400, no widget shown to explain why |
| unset | unset | development/test/staging | open (no bot check) — intended for local dev |
| set | set, siteverify down/error | any | fail-closed 400 (correct, but indistinguishable to the user) |

The client comment at `turnstile.tsx:6-11` still describes "the API's fail-open
behaviour when no secret is configured" — stale since the server was made fail-closed
(`workers-api/.dev.vars.example:50-57` has the current story). Because neither value
is in the repo, production's cell in this table cannot be confirmed from source;
whichever cell production is in, a one-sided key rotation silently breaks candidate
sign-in with only "Security check failed, please try again" (`index.ts:1974`) shown.

### F-05 · Medium — All throttles are per-isolate memory; per-email counters enable lockout

`rateLimits` is a module-level `Map` (`index.ts:150`): per Worker isolate, lost on
eviction/restart, unshared across PoPs. An attacker distributed across isolates/regions
multiplies every allowance by roughly the isolate count. Additional properties:

- Missing `cf-connecting-ip` collapses all such callers into one shared `"unknown"`
  bucket (`:203`, `:367` pattern) — collateral lockout.
- Hard cap 10 000 keys evicts oldest-first (`:170-178`): flooding distinct keys
  (e.g. distinct emails) evicts victims' buckets, resetting their counts.
- Magic link: per-IP 5/15 min (`:397-402`) + global API 100/15 min (`:352-357`) +
  **per-email 3/hour** (`:1956-1961`). The per-email check runs **before** the
  Turnstile check (`:1956` before `:1972`), so 3 captcha-failing requests from
  distributed IPs exhaust a victim's hourly magic-link budget — a cheap lockout DoS
  against any known email.
- Password login: per-IP 10/15 min (`:2065-2070`) + per-email 5/hour (`:2081-2086`),
  incremented before credential verification — successful logins also count.
- Register/set-password: 10/15 min keyed by authenticated email (`:2030-2032`); the
  key function reads `c.get("user").email`, which works only because `candidateAuth`
  is chained first — fragile to route reordering.
- `GET /api/auth/verify` and `POST /api/auth/logout` have no dedicated limiter (global
  100/15 min only). Verify brute-force is impractical (256-bit token), so this is
  acceptable, but token-guessing still costs a DB hash lookup per attempt.

### F-06 · Low-Medium — Turnstile widget disappears after mode switch; submit can wedge

The widget mounts in an effect with empty deps (`turnstile.tsx:71-98`) into a div
rendered only in magic mode (`CandidateLogin.tsx:222-226`). Switching to the Password
tab and back unmounts the div but does not re-run the effect: the widget never
re-renders into the new div. If the user had not solved it before switching,
`turnstile.enabled && !turnstile.token` disables submit (`CandidateLogin.tsx:231-234`)
with no widget to solve — recovery requires a full reload. If they had solved it, the
stale (still unused) token is submitted, which works once.

### F-07 · Low — No post-login destination is preserved anywhere

- Guards redirect bare to `/login` with no `next`/returnTo:
  `CandidateOverview.tsx:62`, `CandidateApplications.tsx:218`,
  `CandidateProfile.tsx:26`, `CandidateReferrals.tsx:40`.
- Password success always goes to `/candidate` (`CandidateLogin.tsx:99`).
- Magic success auto-redirects to `/candidate` after 2 s
  (`CandidateVerify.tsx:53-55`) while simultaneously offering a
  `/candidate/applications` link (`:105-110`) — clicking it races the timer.
- `?from=application` (`CandidateLogin.tsx:20-21`) and `?email=` only change copy and
  prefill; a candidate arriving from `ApplicationSuccess.tsx:164-169` lands on the
  overview, not back at their application. There is no allowlisted returnTo parameter
  in either the login page, the magic-link request body, or the verify link.
- Already-signed-in users opening `/login` are not redirected to `/candidate`; they
  can mint additional sessions by authenticating again.

### F-08 · Low — Sign-in "Back" is inside the card and delegates to `history.back()`

`CandidateLogin.tsx:338-352`: the Back button sits in `.auth-footer` **inside**
`.auth-card` (centered, `margin-top:28px`, `index.css:5716-5723`), not below the card.
Its handler is `window.history.length > 1 ? window.history.back() : setLocation("/")`
(`:342-348`), mirrored on the verify error screen (`CandidateVerify.tsx:144-156`).
Issues: `history.length > 1` is also true when the previous entry is an external
referrer, a `/login?email=…` resend reload (`CandidateLogin.tsx:174-179`, which also
drops `from=application`), or `/login/confirm` itself — "Back" then leaves the site
or loops, and its label never names the destination. The fallback to `/` for
direct landings (history length 1) is correct.

### F-09 · Low — Password-login timing distinguishes account existence

`loginWithPassword` returns immediately when no `candidate_accounts` row exists
(`auth.ts:278`), skipping the 100k-iteration PBKDF2 that a wrong password pays
(`:279-283`). Response text is generic (F-positive above) but response time reveals
whether an email has a password account. `hasPasswordAccount` (`auth.ts:256-265`)
exists but is dead code (no callers). A dummy-hash verify on the miss path would
equalize timing; note the throttles (F-05) already bound online probing.

### F-10 · Low — Multiple outstanding magic tokens and unlimited concurrent sessions

`generateMagicToken` (`auth.ts:48-63`) does not invalidate earlier unconsumed tokens
for the same email: requesting 3 links (the hourly cap) yields up to 3 simultaneously
valid 15-minute sign-in links in different inboxes/tabs. Similarly every login mints a
new session row with no per-account cap and no session list/revoke UI; the only
bulk revocation is password-set (`index.ts:2052`). Expired rows are pruned only
opportunistically on generation (`auth.ts:60,88` `void cleanup…`); the cron handler
(`index.ts:4860-4867`) prunes email events only, so revoked/expired session rows
linger until the next login by anyone.

### F-11 · Low — Password policy and set-password UX

Minimum 8 characters, no complexity/breach-list check (server `:2026`, form
`CandidatePasswordForm.tsx:50`) — `"password"` is accepted. The set-password form has
no confirm-password field and no show/hide toggle (`CandidatePasswordForm.tsx:46-57`),
so a typo silently sets a wrong password; recovery exists only via magic link
(the form copy says so, `:32`, and the login page documents it,
`CandidateLogin.tsx:323-334`). Login-password has no `minLength`, so a <8-char attempt
round-trips to the server's generic "Email and password are required." (`index.ts:2076`).

### F-12 · Info — Smaller inconsistencies

- `CandidateLogin.tsx:50,85` and `CandidateVerify.tsx:35` hardcode relative `/api/…`
  while portal pages use `API_BASE = VITE_API_URL ?? ""`. Same-origin production is
  unaffected; a cross-origin `VITE_API_URL` build would split auth from portal calls.
- Success registration message claims "Your other sessions have been signed out"
  (`CandidatePasswordForm.tsx:32`) — true server-side, but other tabs keep their
  in-memory token state until their next fetch 401s; only `SiteLayout` listens to
  `storage`/`candidate-session-change` (`SiteLayout.tsx:124-125`) and only `JobPage`
  ever dispatches the latter (`JobPage.tsx:314`). Login flows never dispatch it.
- `validateSessionToken` awaits a DB write (`updateSessionLastUsed`) on every
  `candidateAuth` call (`auth.ts:141`) — a write per authenticated request.
- No dedicated auth unit tests exist: `workers-api/src/**/*.test.ts` covers admin
  login comparison and email formatting (incl. magic-link mail,
  `email.test.ts:111`) but nothing for token consume races, PBKDF2 verify, session
  validation, or the Turnstile matrix (helpers are not exported). Coverage is a
  static script, `AUDIT/tests/batch-a-auth-json.mjs`.

---

## Expiry summary

| Credential | TTL | Enforcement | Renewal |
|---|---|---|---|
| Magic token | 15 min | DB `expires_at > now` + unconsumed, atomic claim | none; single use |
| Candidate session (JWT + DB row + cookie) | 7 days | JWT `exp` **and** DB `expires_at > now` **and** `revoked=false` | none (hard expiry) |
| Password account | until changed | PBKDF2 hash at rest | changed via authenticated register (revokes all sessions) |

## Throttle summary

| Route | Per-IP | Per-email/account | Global | Turnstile |
|---|---|---|---|---|
| `POST /api/auth/magic-link` | 5 / 15 min | 3 / hour | 100 / 15 min | yes |
| `GET /api/auth/verify` | — | — | 100 / 15 min | no (token is the secret) |
| `POST /api/auth/login-password` | 10 / 15 min | 5 / hour | 100 / 15 min | **no** |
| `POST /api/auth/register` | (via global) | 10 / 15 min (session email) | 100 / 15 min | no (authenticated) |
| `POST /api/auth/logout` | — | — | 100 / 15 min | no |

All buckets are in-memory per isolate (F-05) — treat every number above as a local
ceiling, not a global guarantee.

---

## FIXABLE_NOW

Code-only fixes; no schema migration, no new infrastructure/secrets, no deploy-time
env change required. Ordered by value.

1. **Unify logout** (F-02): extract the `CandidateApplications.tsx:261-277` pattern
   (check `res.ok`, `credentials:"include"`, keep token + show error on failure)
   into a shared helper used by Overview, Profile and Referrals. Server-side, also
   revoke the cookie token when it differs from the bearer token
   (`index.ts:2113-2123`) and clear the cookie even on the 503 path.
2. **Reorder magic-link gates** (F-05): run `verifyTurnstile` before the per-email
   `checkRateLimit` (`index.ts:1956-1972`) so failed captchas cannot exhaust a
   victim's 3/hour budget.
3. **Fix Turnstile widget remount** (F-06): render the widget container in both modes
   (hidden) or re-run the render effect when the magic form remounts
   (`turnstile.tsx:71-98`, `CandidateLogin.tsx:222-226`); update the stale fail-open
   comment (`turnstile.tsx:6-11`) to match `index.ts:268-350` and the
   site-key/secret pairing requirement (F-04).
4. **Preserve destination** (F-07): add an allowlisted internal `next` parameter
   (portal paths only) through guards → `/login` → magic-link body/verify → final
   redirect; remove the 2 s timer race on `CandidateVerify.tsx:53-55` by using one
   destination.
5. **Replace `history.back()` Back buttons** (F-08): link to an explicit internal
   target (`/` or the `from=application` origin path) with a label naming it;
   keep the direct-landing fallback. Apply to both `CandidateLogin.tsx:338-352` and
   `CandidateVerify.tsx:144-156`. Preserve `from` on the resend link (`:175`).
6. **Invalidate prior magic tokens** (F-10): delete unconsumed tokens for the email
   inside `generateMagicToken` before insert (single UPDATE/DELETE in
   `repositories.ts:307-314` area) — code-only, no migration.
7. **Timing equalization** (F-09): run a dummy PBKDF2 verify against a fixed stored
   hash when no account row exists in `loginWithPassword` (`auth.ts:278`); delete or
   use dead `hasPasswordAccount` (`:256-265`).
8. **Dispatch session-change on login/logout/401-clear** everywhere
   `candidate_token` is set/removed (pattern exists at `JobPage.tsx:314`), so
   `SiteLayout` and other tabs stay in sync without reload.
9. **Set-password UX** (F-11): add confirm-password + show toggle to
   `CandidatePasswordForm.tsx`; add `minLength` and a length-specific message to the
   password-login form instead of the server's generic error.
10. **Add auth unit tests** (F-12): export/test the Turnstile env matrix
    (`mustFailClosedWithoutTurnstileSecret`), PBKDF2 round-trip, atomic consume, and
    session-shape validation; extend `AUDIT/tests/batch-a-auth-json.mjs` to assert
    the unified logout helper and gate ordering.

Excluded from FIXABLE_NOW (need a decision or infra, not just code):

- Cookie-only sessions (F-01): requires dropping JSON token return, credentialled
  CORS, `credentials:"include"` across the portal, and a cookie-bootstrap endpoint —
  a coordinated auth migration with regression risk, not a quick patch.
- Durable/global rate limiting (F-05): needs KV/Durable Objects or Cloudflare rate
  rules; the in-memory limiter can stay as a first line.
- Turnstile on password login (F-03): needs a product decision plus a matching
  site-key/secret deployment check (F-04 matrix) before it can fail closed safely.
- Confirming production's Turnstile cell (F-04): requires inspecting deployed env
  values, which are intentionally not in the repo.
