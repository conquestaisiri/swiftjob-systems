# Cycle 4 — C4-05 Security Re-verification after Cycle 3 H1 (READ-ONLY)

Date: 2026-12-12 · Scope: the five mandated re-checks against
`AUDIT/2026-12-12/CYCLE3_05_SECURITY.md` — multipart `Content-Length` required logic,
Turnstile fail-closed matrix, limiter hard-cap eviction, reveal-wait enforcement
(server clamp, anchor semantics, ReferralPage client compatibility), and the
`analyticsActorKey` `v1:` HMAC format — against the **uncommitted working tree**
(`HEAD` still `0c52f6d`; `workers-api/src/index.ts` modified — verdicts describe the
working tree, not `HEAD`). No code edits, deploys, migrations, DB contact, or real
email in this cycle (only this report written).

## Verdict summary

| # | Mandated check | Verdict |
|---|---|---|
| 1 | `Content-Length` required logic, `POST /api/applications` (`index.ts:764–775`) | **FIXED for absent/invalid headers** — strict `^\d+$` + finite + ≥ 1, else 400; > 12 MB ⇒ 413. Browser `fetch(FormData)` always sends it; chunked/streaming clients now get 400 (safe direction). Residual (honestly commented at `:758–763`): a *lying* small declared length is only stopped by edge/platform limits + the per-IP limiter — there is still no in-code streaming cap before `formData()` |
| 2 | Turnstile fail-closed matrix (`index.ts:267–349`) | **FIXED** — default inverted (fail closed unless normalized env is explicitly `development`/`test`/`staging`); unset/empty/unknown/`production` all fail closed; bound var wins over `process.env`. Residuals: explicit `staging`/`test` fail-open by design; a bound `development` typo in prod would open; `NODE_ENV` still undeclared in `Env`; local `wrangler dev` friction is **not documented** (`.dev.vars.example` has neither key; README/`replit.md`/`turnstile.tsx` still claim "captcha stays off while unset", now false under this repo's toml) |
| 3 | Limiter hard-cap eviction (`index.ts:160–189`) | **FIXED (bound)** — size ≤ 10 000 per isolate is now an invariant (proof §3); eviction runs pre-insert on both paths, outside the 60 s sweep gate. Tradeoff: evicted buckets restart at count 1 (fail-open for that bucket, incl. the cross-IP per-email buckets) — a flooding-cost tradeoff, documented in code |
| 4 | Reveal-wait enforcement (`index.ts:3843–3898`; `services/referrals.ts:438–455`) | **PARTIAL** — server now enforces elapsed ≥ delay since the most recent click (425 + `retryAfterSeconds`/`Retry-After`), delay clamped 5–300 s (12 default) from the same source the GET ships. But: anchor is global per referral code, not per visitor (stale clicks satisfy instantly; any click re-locks everyone); and the client **discards 425 entirely** — `fireReveal` returns `""`, `NextStepFlow` shows a generic error with a manual retry that never re-anchors, so a never-clicked visitor dead-ends until they close and click Continue again |
| 5 | Actor HMAC `v1:` format (`index.ts:2274–2300`) | **FIXED** — `v1:` + 64-char upper-case hex HMAC-SHA256, single writer for candidate and admin; `text` column fits 67 chars + index fine; summary confirmed unaffected (never selects `actor_key`). Rotation-split caveat unchanged but now version-labelled |

---

## 1. Multipart `Content-Length` required logic — FIXED for omission; lying-header residual remains

Evidence: `index.ts:736–776` (route), `:703` (`httpUrl` now `.max(2048)` — the C3 sub-item,
done; covers `linkedinUrl`/`portfolioUrl` at `:713–720`), client at
`artifacts/swiftjob-systems/src/pages/JobPage.tsx:535–574`.

Current gate (`:764–775`): `raw = header?.trim() ?? ""`; reject **400** unless
`/^\d+$/.test(raw)` **and** `Number.isFinite(declared)` **and** `declared >= 1`;
reject **413** iff `declared > 12 MiB`. Truth table (spot-checked by executing the
same expressions in Node):

| Header value | Result | Note |
|---|---|---|
| absent | 400 | **the C2/C3 bypass — closed** |
| `""`, `"abc"`, `"12.0"`, `"-1"`, `"+1"`, `"1e6"`, `"0x10"` | 400 (regex) | non-numeric/negative/exponent forms all rejected; `Number()` quirks no longer reachable |
| `"0"`, `"000"` | 400 (`< 1`) | a real multipart body is never 0 bytes |
| `" 123 "` | passes as 123 | header OWS is trimmed by the stack/code anyway |
| `"0123"` | passes as 123 | harmless |
| exactly 12 MiB | passes to `formData()` | boundary inclusive |
| 12 MiB + 1 | 413 | pre-parse |
| 400-digit string | 400 (`Number` = `Infinity` → not finite) | code 400 not 413; immaterial |
| duplicate `Content-Length` headers | 400 | Fetch joins duplicates with `", "` ⇒ regex fails — safe direction |

**Browsers vs chunked clients.**

- The real UI submits `fetch("/api/applications", { method: "POST", body: FormData })`
  (`JobPage.tsx:570–574`). Browsers (and undici/Node fetch with a `FormData` body) serialize a
  known-length body and send `Content-Length`; they do not chunk `FormData`. The H1 gate
  therefore does not break the shipped application form.
- Clients that legitimately omit the header — streaming multipart writers in Go/Python/Node
  that don't know the length up front, `curl` with chunked upload, some proxies/`fetch` with a
  `ReadableStream` body — now receive **400 "Invalid Content-Length header."** instead of
  being accepted. That is a deliberate fail-closed compatibility tradeoff (documented at
  `:755–757`): these are not the shipped UI, and accepting them reopens the omission bypass
  unless a true streaming cap replaces the header check.

**Residual (unchanged in kind, narrowed).** The gate trusts the declared length;
`await c.req.formData()` (`:776`) still buffers the whole delivered body before any
in-code bound, and the non-file copy loop (`:779–786`) still has no field-count/byte cap.
A client that *lies* (declares a small valid length while streaming far more) is stopped
only by Cloudflare edge protocol limits (the edge ordinarily enforces declared-vs-actual
length / TE+CL handling) plus `applicationLimiter` 10/hour per IP (consumed pre-handler at
`:443`, on top of global `apiLimiter` at `:441`). The in-code comment (`:758–763`) discloses
exactly this. Verdict: the C3 mandate ("reject absent/non-finite/negative **or** bounded
reader") was implemented via the reject branch; the bounded-reader branch remains open as
defence in depth.

Adjacent unchanged minor: `POST /api/email/unsubscribe` still uses the old pattern —
`Number(header ?? "0") > 2048` pre-check (`:544–545`) then `c.req.text()` buffering with the
length check *after* (`:548–549`); an absent header passes the pre-check there. Bounded in
practice by `emailUnsubscribeLimiter` (500/15 min). Not part of the H1 route fix.

## 2. Turnstile fail-closed matrix — FIXED; local-dev documentation gap remains

Evidence: `index.ts:267–349` (allowlist `:274–278`, `normalizeNodeEnv` `:280–284`,
`mustFailClosedWithoutTurnstileSecret` `:286–303`, `verifyTurnstile` `:314–349`),
`wrangler.toml:9–11`, `env.ts` (full), `config.ts:9–14`, middleware `initEnv` (`index.ts:87–90`),
callers magic-link (`:1936–1939`, before token generation/email) and admin login
(`:2116–2119`, before credential compare at `:2131–2141`) — both still map `false` → 400
before any credential/token work. `getEnv()` throws pre-init (`config.ts:10–11`), but the
`:87–90` middleware runs `initEnv(c.env)` first on every request, so the throw path is
unreachable in request flow.

Secret missing (`!getEnv().TURNSTILE_SECRET_KEY`, `:318–328`) — decision matrix
(normalized = `trim().toLowerCase()`, non-empty string):

| Effective `NODE_ENV` source value | `mustFailClosed…` | `verifyTurnstile` | Assessment |
|---|---|---|---|
| `"production"`, `" Production "`, `"PRODUCTION"` | true | **false (400)** | ✅ normalization (C3 ask) done |
| unset / `""` / whitespace-only, and `process.env` also unset/empty | true (null) | **false** | ✅ inverted default — the C3 fragility is gone |
| unknown: `"prod"`, `"qa"`, `"local"`, `"dev"`, `"canary"` | true (not allowlisted) | **false** | ✅ fail-closed; note `"dev"` ≠ `"development"` |
| `"development"`, `"test"`, `"staging"` (any case/spacing) | false | true (verification skipped) | ⚠ by design; `staging` with real data and no secret has no bot check |
| secret present (any env) | n/a | token must pass `siteverify` (`success === true`); missing token/fetch/JSON error ⇒ false | ✅ unchanged, env gate irrelevant |

**Bound-var precedence** (`:289–301`): `normalize(getEnv().NODE_ENV ?? c.env.NODE_ENV)`,
then `??=` the `process.env.NODE_ENV` probe only if the bound result normalized to `null`.

| Bound var | `process.env` | Effective | Note |
|---|---|---|---|
| `"production"` | `"development"` | production → closed | ✅ bound pins; stray process mirror cannot downgrade |
| `"development"` | `"production"` | development → **open** | ⚠ symmetric: a dashboard typo `"Development"` in prod silently opens (now at least case-insensitively exact) |
| `"qa"` (unknown) | `"development"` | qa → closed | ✅ unknown bound is not rescued by process |
| `""` / whitespace / absent / non-string | `"development"` | development → open | ⚠ empty bound does not pin closed; falls through to the process mirror |
| `""` / absent | unset | null → closed | ✅ safe |
| non-string (e.g. number) bound | `"test"` | test → open | normalize→null, then process probe; `c.env` is not re-consulted (same object in request flow anyway) |
| `getEnv()` throws (pre-init/direct call) | any | process probe only; `c.env` fallback is *inside* the throwing expression (`:290`) so unreachable | unreachable via HTTP (middleware inits first); unit harnesses calling with a fake `c.env` but no `initEnv` will fail closed — test friction, safe direction |

**Local `wrangler dev` friction — present and still undocumented.**

- `wrangler.toml:10` sets top-level `[vars] NODE_ENV = "production"`, which applies to
  `wrangler dev` too. `.dev.vars` currently contains only the `DATABASE_URL` key
  (key-name inventory only; no values read), and `workers-api/.dev.vars.example` (52 lines,
  read in full) contains **neither** `NODE_ENV` **nor** `TURNSTILE_SECRET_KEY`.
- Result: a fresh local setup per the example is detected as production with no secret ⇒
  magic-link and admin login return 400 with no widget to solve (the frontend widget only
  renders with a site key, `turnstile.tsx:14–15`) until the dev adds
  `NODE_ENV=development` to `.dev.vars` (overrides the toml var in dev) or a secret.
- Worse, three in-repo docs now contradict the code: `README.md:105` and `replit.md:60`
  ("captcha stays off while unset") and `turnstile.tsx:10–11` ("matching the API's
  fail-open behaviour when no secret is configured") — all false under this toml + gate;
  the statement is true only under an explicit `development`/`test`/`staging` env, which
  none of them mention. The C3 FIXABLE_NOW item ("document/example it") was not done.
- `Env` (`env.ts:1–19`) still does **not** declare `NODE_ENV`; the cast at `:290` remains,
  so TS still cannot catch a mistyped binding (C3 ask not done; low risk now that the
  default is fail-closed).
- Unobservable-from-repo (owner check, unchanged): whether prod actually has
  `TURNSTILE_SECRET_KEY` set. If absent, the two gated routes hard-fail closed with the
  loud log at `:321–324` — intended, but an outage until noticed.

## 3. Limiter hard-cap eviction — bound FIXED; eviction is fail-open per bucket

Evidence: `index.ts:149–241` read in full (constants `:157–161`, `evictOldestRateLimitsIfOversized`
`:169–177`, `sweepExpiredRateLimits` `:179–189`, `rateLimit` `:194–220`, `checkRateLimit`
`:223–241`). Grep confirms the only `rateLimits.set` sites in the file are `:209` and `:233`,
and the only deletes are `:174` (hard-cap) and `:187` (expiry sweep).

**Invariant (size ≤ 10 000 per isolate).** Both insertion paths call
`sweepExpiredRateLimits(now)` synchronously before any `set`, with no `await` between the
sweep and the insert in the same call stack (JS single-threaded; interleaving can only
occur at awaits, of which there are none in the critical section). If `size ≥ 10 000` the
sweep first evicts oldest-inserted down to the 8 000 target, so the subsequent insert lands
at ≤ 8 001; if `size ≤ 9 999` the insert lands at ≤ 10 000. Hence the map can never exceed
the hard cap after any completed call, regardless of the 60 s sweep interval (eviction at
`:180` runs *before* the threshold/interval gates at `:181–182`). Loop cost at trigger is
bounded: `excess = size − 8000 ≤ 2000`, breaking as soon as `excess` hits 0.

**Correctness notes / tradeoffs.**

1. **Evicted buckets restart at count 1** (acknowledged at `:167–168`). This includes the
   per-email buckets that exist specifically to be cross-IP: `magiclink:email:…` 3/hour
   (`:1920–1925`, checked *before* Turnstile at `:1936` — slot consumed even on captcha
   failure, good) and `loginpassword:email:…` 5/hour (`:2045–2050`, beside the per-IP
   `cand-login` limiter at `:2029–2034`). An attacker who floods ≥ ~10 000 distinct keys in
   one isolate (requires many IPs: per-IP route limiters gate minting at 5/15 min for
   magic-link and 10/15 min for password login; the dummy emails need no captcha because
   the per-email check precedes `verifyTurnstile`) can evict a victim's bucket from the
   head-2000 and reset its count — defeating the cross-IP protection for that account, at
   botnet-scale cost. Memory safety was bought with a fail-open eviction; that tradeoff is
   now explicit but should be a conscious owner decision for the two per-email buckets.
2. **"Oldest" = oldest *first-inserted*, not LRU.** `Map.set` on an existing key (expired
   overwrite at `:209`/`:233`) preserves original insertion order, so a long-lived hot
   bucket sits at the head indefinitely and is evicted first under flood despite recent
   activity (same root cause as the C3 head-scan note). Impact limited to the reset in (1).
3. **Expiry-sweep starvation unchanged** (head-first 5 000 scan, no rotating cursor,
   `:185–188`) — but now redundant for memory: expired tail entries merely occupy cap slots
   and cause live head entries to be evicted sooner. Expired-entry retention beyond expiry
   is still ≤ window + sweep reach, and total memory is hard-bounded.
4. Per-isolate multiplication (one 10 000-entry map per isolate) remains the pre-existing
   infra caveat from C1–C3; the cap bounds each isolate, not the fleet.

## 4. Reveal-wait enforcement — server gate FIXED; anchor is global; client mishandles 425

Evidence: reveal handler `index.ts:3843–3898`; delay source
`services/referrals.ts:425–457` (`getNextStepForReferral`); click recording
`services/referrals.ts:353–370` + `repositories.ts:877–897`; client
`ReferralPage.tsx:231–277`, `NextStepFlow.tsx:67,93–145,247–273`; GET producer `:3652–3667`.

### 4.1 Delay source and clamp (server)

- Source: `parseInt(overrides.nextStepDelay ?? global.nextStepDelay ?? "", 10)`
  (`referrals.ts:438–441`), then `Number.isFinite ? clamp(delayRaw, 5, 300) : 12` (`:453–455`).
  Both the GET payload (`index.ts:3630–3632, 3662`) and the reveal handler (`:3846`) read the
  same function — client countdown and server gate use identical values. Admin UI
  (`Settings.tsx:304–305`, min 5 / max 300) and the application-side write clamp
  (`index.ts:2928`) agree.
- Consequences of `parseInt` + clamp (executed spot-check): `"0"` → 5 (an admin **cannot**
  set 0 to disable the wait for a known referral; the handler's `delaySeconds > 0` gate at
  `:3857` only passes trivially for *unknown* codes, where `getNextStepForReferral`
  returns `delaySeconds: 0`/empty room at `referrals.ts:431–433` — no link leaks).
  `"-10"` → 5, `"99999"` → 300, `"12abc"` → 12, `""`/absent → 12.
- Empty-string override quirk: `??` does not fall through on `""`, so a stored empty
  per-referral override yields `parseInt("")` = NaN → **12**, silently ignoring a global
  value ≠ 12 (`repositories.ts:976–984` returns the raw JSONB record). Minor functional
  wart, same in the candidate path (`index.ts:3247–3259`).

### 4.2 Anchor semantics (server)

- Anchor: `referrals.lastClickedAt`, overwritten unconditionally on **every** click
  (`repositories.ts:891–892`), set app-side to `new Date()` (`services/referrals.ts:361`)
  when `POST /api/referrals/:code/click` runs (`index.ts:3762–3831`). The reveal handler
  (`:3857–3884`) requires `Date.now() − lastClickedAt ≥ delay` when `delaySeconds > 0`;
  missing/unparseable anchor ⇒ 425 with `retryAfterSeconds = delaySeconds`;
  early ⇒ 425 with `ceil(remaining)` (min 1) plus a `Retry-After` header. Reveal success
  is recorded via `waitUntil` only after the gate (`:3886–3890`).
- **The anchor is global per referral code — not bound to any visitor, session, or IP.**
  Implications the code comment (`:3847–3855`) does not state:
  1. *Pre-warmed anchor:* any click older than the delay — including a genuine recipient's
     click days ago — satisfies the gate instantly for a direct `POST …/reveal` caller who
     never waited in this session. The gate enforces "a click happened ≥ delay ago", not
     "this visitor waited".
  2. *Self-anchoring:* a code holder POSTs `/click` (sets anchor = now), waits the delay,
     POSTs `/reveal`. That is the intended pacing; the wait is wall-clock theatre against
     a determined holder, not secrecy — the code remains the bearer.
  3. *Re-locking:* any new click (second tab, second recipient, attacker with the code,
     within `referralClickLimiter` 20/15 min per IP, `:408–413`) resets the anchor and
     re-locks the link for **everyone**, including someone who already revealed
     successfully — reveal success does not consume/record anything that exempts later
     calls. Trivial pacing-DoS per code.
- TOCTOU (negligible, same class as C3 §4.1): handler reads `getNextStepForReferral(code)`
  (`:3846`) then re-reads the referral (`:3858`); a concurrent delete in between skips the
  gate (`referral` null) and returns the first read's link.

### 4.3 Client retry UI compatibility (ReferralPage / NextStepFlow) — the weak point

- **Happy path works**, for a timing reason worth recording: `handleContinue` *awaits* the
  `POST /click` (`ReferralPage.tsx:254–266`) before opening the flow (`:272–275`);
  `NextStepFlow` starts its countdown on open (`NextStepFlow.tsx:93–101`). Server elapsed
  at reveal time therefore = client countdown + click round-trip, i.e. server time is
  *ahead* — at countdown expiry the 425 gate passes with the RTT as margin.
- **425 handling is absent.** `fireReveal` (`ReferralPage.tsx:231–243`) does
  `if (!res.ok) return ""` — status, body `retryAfterSeconds`, and `Retry-After` are all
  discarded (repo grep: zero TSX references to `425`/`retryAfter`). `NextStepFlow`
  translates `""` into its generic error phase (`NextStepFlow.tsx:110–114`, "Something went
  wrong…"), and its manual retry (`:131–145`, button `:257–269`) re-POSTs **reveal only** —
  no countdown to `retryAfterSeconds`, no auto-retry, and crucially **no re-POST of
  `/click`**. The server comment "the client retry succeeds once the elapsed time reaches
  the delay" (`index.ts:3851–3853`) is true only for the manual tap, after the delay,
  when an anchor exists.
- Failure modes:
  1. *Transient early 425* (sub-second clock/parse skew): user sees an error screen
     instead of "still preparing"; one tap on "Try again" after the remaining moment
     succeeds. Recoverable, misleading copy.
  2. *Never-clicked anchor* (the `/click` fetch failed — it is best-effort with the error
     swallowed at `ReferralPage.tsx:267–268`, or the visitor reached the flow without a
     recorded click): `lastClickedAt` is null ⇒ **425 forever via the retry button**,
     because retrying reveal never sets an anchor. The only recovery is closing the modal
     and pressing Continue again (which re-POSTs `/click`) — nothing in the UI says so.
     This is a real (if narrow) dead-end introduced by server enforcement without client
     follow-through.
  3. Manual retry taps also burn the shared `referralClickLimiter` budget (20/15 min/IP,
     shared across visit/click/reveal), after which taps return 429 → still `""` → still
     the error screen.
- `hasMeetingUrl` remains producer-only dead weight (`index.ts:3653`; not declared in
  `ReferralPage.tsx:28–35`, zero consumers) — unchanged from C3, harmless.

## 5. Actor HMAC `v1:` format — FIXED; summary unaffected (re-confirmed)

Evidence: `analyticsActorKey` `index.ts:2274–2300`; ingestion `:2368–2410`; summary
`:2434–2518`; `schema.ts:456,480`; frontend `AnalyticsInsights.tsx` (actor grep = none).

- Format: `` `v1:${hex}` `` where hex is HMAC-SHA256 of `email.trim().toLowerCase()`
  keyed by raw `JWT_SECRET` bytes — 3 + 64 = **67 chars**. Column is `text("actor_key")`
  (`schema.ts:456`), so no truncation; the `(actorKey, occurredAt)` index (`:480`) is fine.
- Both actors go through the one function (`:2377` candidate, `:2386` admin); the single
  insert is `:2407–2410`. Returns `null` (never plaintext/unsalted) when the secret is
  missing, `< 16` chars, or on error (`:2276–2277, 2297–2299`); outer catch degrades to
  anonymous (`:2389–2392`). No other writer constructs `actor_key` — grep over
  `workers-api/src` shows ingest sites + schema/index only.
- **Summary unaffected — confirmed by full read:** `GET /api/admin/analytics/summary`
  selects only `eventName`, `jobSlug`, `occurredAt`, `path` (by-event `:2443–2451`,
  by-job `:2453–2461`, recent `:2463–2473`) and pathnames are re-stripped on output
  (`:2513`). `actor_key` appears in no summary query; the `v1:` change is internal to
  ingestion/dedup only, exactly as the `:2268–2273` comment states.
- Caveats carried from C3, unchanged in substance: the pepper is still `JWT_SECRET`
  (rotation re-keys future keys and splits history — now at least *labelled* by the `v1:`
  prefix, though with emails deliberately unstored there is still no re-keying path), and
  `actorType` is set even when the key is `null` (linkage loss, not a leak).

---

## FIXABLE_NOW (remaining code-only items, priority order)

1. **Reveal 425 client contract (the one functional regression risk):** make `fireReveal`
   (`ReferralPage.tsx:231–243`) surface non-OK status — on 425, wait `retryAfterSeconds`
   (or show it in `NextStepFlow` and auto-retry), and on the no-anchor case re-POST
   `/click` before retrying reveal (or have the server distinguish "no click recorded"
   from "too early"). Until then, a failed click POST dead-ends legitimate users on the
   error screen. Optional same-pass: drop the consumer-less `hasMeetingUrl` (`index.ts:3653`)
   or declare/use it in `ReferralPage`.
2. **Document local-dev Turnstile behaviour + declare the env var:** add `NODE_ENV` and
   `TURNSTILE_SECRET_KEY` entries (with the fail-closed explanation and the
   `NODE_ENV=development` local override) to `workers-api/.dev.vars.example`; correct the
   stale "captcha stays off while unset" claims in `README.md:105`, `replit.md:60`, and
   `turnstile.tsx:10–11`; add `NODE_ENV?: string` to `Env` (`env.ts`) so the `:290` cast
   becomes type-checked. *(Owner action in parallel: confirm prod `TURNSTILE_SECRET_KEY`
   secret presence in the dashboard — unobservable from this repo.)*
3. **True streaming bound for multipart (defence in depth):** read the raw body through a
   bounded reader (12 MB) and build `FormData` from the bounded bytes instead of trusting
   the declared `Content-Length` before `formData()` (`index.ts:776`), and apply the same
   bounded read to `POST /api/email/unsubscribe` (`:544–549`, still `?? "0"` + post-buffer
   check). The current header gate + honest code comment at `:758–763` are acceptable if
   this is consciously deferred.
4. **Limiter eviction policy decision:** the hard cap is correct for memory, but eviction
   resets the cross-IP per-email buckets (`magiclink:email:…`, `loginpassword:email:…`).
   If that tradeoff is unacceptable, exempt/prioritise those prefixes in
   `evictOldestRateLimitsIfOversized` (evict expired first, then oldest non-sensitive), or
   accept-and-document. Also consider refreshing insertion order on overwrite if
   "oldest" should mean "least recently used".
5. **Minor stragglers:** referral override `nextStepDelay: ""` should fall through to the
   global value instead of forcing 12 (`services/referrals.ts:438–441` `??` → `||` on the
   trimmed string, mirroring the room-link precedence at `:444–447`); consider whether a
   successful reveal should consume/exempt the anchor so one click cannot re-lock a code
   for everyone (`index.ts:3857–3884`).

## Verification performed

- Read `index.ts` sections: limiters/Turnstile/`parseJson` `:148–354`, limiter wiring
  `:351–501`, unsubscribe `:543–562`, multipart `:700–876` (schema, gate, copy loop),
  Turnstile callers `:1907–1959` / `:2095–2149`, analytics actor key + ingestion
  `:2246–2420`, summary `:2434–2518`, candidate next-step `:3237–3261`, referral GET
  `:3625–3675`, visit/click/reveal `:3677–3898`, admin delay validation `:2917–2936`;
  `config.ts` (full), `env.ts` (full), `wrangler.toml` (full), `.dev.vars.example` (full).
- Read `services/referrals.ts:340–379, 415–469`, `repositories.ts:877–897, 976–984`,
  `schema.ts:444–483`; client `ReferralPage.tsx` (full), `NextStepFlow.tsx` (full),
  `JobPage.tsx:525–594` (submit path), `lib/turnstile.tsx` (full).
- Greps: `rateLimits.set|delete` in `index.ts` = 4 sites (2 sets, both post-sweep);
  `NODE_ENV|TURNSTILE` across `workers-api/` = toml + `env.ts` + `index.ts` only (absent
  from `.dev.vars.example`); `425|retryAfter|hasMeetingUrl` in frontend `src` = zero TSX
  consumers (CSS `#425060` colour hits only); `actor` in `AnalyticsInsights.tsx` = none;
  `actorKey|actor_key` in `workers-api/src` = single writer + schema/index/guard only.
  `.dev.vars` inspected by **key name only** (`DATABASE_URL` sole key); no secret values
  read or printed anywhere.
- Executed spot-checks (Node) for the `Content-Length` regex/`Number` table and the
  `parseInt`-then-clamp delay table in §1/§4.1 — all match the report.
- `npm run typecheck` in `workers-api/` — **PASS** (`tsc --noEmit`, clean).
- Admin login tests via the repo CI path (`pnpm --filter @workspace/scripts exec tsx --test ../workers-api/src/services/adminLogin.test.ts`) — **5/5 pass**.
- No files modified besides this report. No deploys, migrations, dashboard/secret
  inspection, or real email performed; prod `TURNSTILE_SECRET_KEY` presence and the
  standing of the uncommitted working tree remain owner observations.
