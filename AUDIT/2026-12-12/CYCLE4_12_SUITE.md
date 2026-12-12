# Cycle 4 — C4-12 Verification Suite (read-only runner)

- **Date:** 2026-12-12
- **Repo:** `C:\Users\USER\Desktop\SWIFT JOB-Systems`
- **Scope:** encoding check, frontend + workers typechecks, schema-guard script, production build (entry/vendor/ImportModal/top chunk sizes), CI `tsx` suites (all CI files incl. new `jobs.test.ts`, test count recorded), AUDIT/runtime harnesses (auth/application/techcheck/email-unsubscribe/referral, PGlite), sitemap static count, stray/BOM scan. No code edits (build-regenerated `dist/` + `sitemap.xml` and harness-regenerated `AUDIT/runtime/generated/worker.mjs` only; both pre-existing/ignored outputs).
- **Environment:** Node `v24.14.1`, pnpm `11.18.0` (matches CI `NODE_VERSION: "24"`, `PNPM_VERSION: "11.18.0"` in `.github/workflows/ci-cd.yml`), git `2.53.0.windows.2`.
- **CI test command source:** `.github/workflows/ci-cd.yml:56` (8 files, incl. `../workers-api/src/services/jobs.test.ts`):
  `pnpm --filter @workspace/scripts exec tsx --test ../shared/mail-recipients.test.ts ../shared/application-questions.test.ts ../workers-api/src/services/assessmentAccess.test.ts ../workers-api/src/services/adminLogin.test.ts ../workers-api/src/services/email.test.ts ../workers-api/src/services/emailUnsubscribe.test.ts ../workers-api/src/services/emailDelivery.test.ts ../workers-api/src/services/jobs.test.ts`
- **CI harness lines:** `.github/workflows/ci-cd.yml:52-55` run auth, application, techcheck, email-unsubscribe (referral harness run additionally here per brief; it is not in the CI list — see §7 note).
- **Coordinator harness fix verified present** in `AUDIT/runtime/harness.mjs`: `NODE_ENV: 'development'` in harness env (`harness.mjs:37`) and FormData `Content-Length` serialization — body serialized via `new Response(body)`, `Content-Type`/`Content-Length` headers set explicitly (`harness.mjs:50-59`). All 5 harnesses pass under it (§7).

## Summary

| # | Step | Result | Exit | Duration |
|---|---|---|---|---|
| 1 | `node scripts/check-encoding.mjs` | **PASS** | 0 | 0.250 s |
| 2 | Frontend typecheck (`pnpm exec tsc -p tsconfig.json --noEmit` in `artifacts/swiftjob-systems`, CI form) | **PASS** | 0 | 9.804 s |
| 3 | Workers typecheck (`pnpm exec tsc --noEmit` in `workers-api`, CI form) | **PASS** | 0 | 16.238 s |
| 4 | `node scripts/check-schema-guard.mjs` | **PASS** | 0 | 0.146 s |
| 5 | `pnpm run build` in `artifacts/swiftjob-systems` (production build) | **PASS** (1 non-failing warning, see §5) | 0 | 23.738 s wall (Vite: 17.85 s) |
| 6 | CI `tsx --test` suites (8 files, **71 tests**) | **PASS** (71/71) | 0 | 3.796 s wall (runner: 2671.3966 ms) |
| 6b | Extra non-CI file `meetingDownloadEvents.test.ts` (run separately, not in CI list) | **PASS** (3/3) | 0 | 1.232 s wall |
| 7 | AUDIT/runtime PGlite harnesses (5: auth/application/techcheck/email-unsubscribe/referral) | **PASS** (70/70 checks) | 0 each | 5.699 / 5.476 / 3.846 / 4.472 / 5.022 s |
| 8 | Sitemap static generation count (via build `prebuild` + independent recount) | **PASS** (108 URLs) | 0 | — (in §5 build) |
| 9 | `git status --short` + untracked stray scan (`.js` shadows, BOM rescan) | **PASS** (informational; dirty tree pre-existing; BOM 184 files vs Cycle 3's 183 explained in §9c) | 0 | — |

First batch (§1–§4) was run concurrently, so §2–§3 durations are contention-inflated; exits/diagnostics unaffected. Every step passed, so `FIXABLE_NOW` is `none` for blocking items per step; two optional non-blocking CI-coverage notes are recorded in §6b/§7.

---

## 1. Encoding check — PASS (0.250 s)

Command: `node scripts/check-encoding.mjs`

```text
Encoding check passed: no mojibake or BOM found.
EXIT=0 DURATION_MS=250
```

Script scans `artifacts/swiftjob-systems/src`, `artifacts/swiftjob-systems/index.html`, `workers-api/src`, `workers-api/migrations`, `shared` for UTF-8 BOM (EF BB BF) and mojibake patterns (U+FFFD / double-encoded sequences).

- `FIXABLE_NOW`: none.

## 2. Frontend typecheck — PASS (9.804 s, concurrent batch)

Command (CI form, `.github/workflows/ci-cd.yml:47`, run in `artifacts/swiftjob-systems`): `pnpm exec tsc -p tsconfig.json --noEmit`

```text
EXIT=0 DURATION_MS=9804
```

No diagnostics emitted.

- `FIXABLE_NOW`: none.

## 3. Workers typecheck — PASS (16.238 s, concurrent batch)

Command (CI form, `.github/workflows/ci-cd.yml:40`, run in `workers-api`): `pnpm exec tsc --noEmit`

```text
EXIT=0 DURATION_MS=16238
```

No diagnostics emitted.

- `FIXABLE_NOW`: none.

## 4. Schema-guard equivalence script — PASS (0.146 s)

Command: `node scripts/check-schema-guard.mjs`

```text
Schema-guard check passed: REQUIRED_COLUMNS (35) matches inline SQL list (35); all 26 required tables have a CREATE TABLE across 21 migration file(s).
EXIT=0 DURATION_MS=146
```

- `FIXABLE_NOW`: none.

## 5. Production build — PASS (23.738 s wall; Vite 17.85 s)

Command: `pnpm run build` in `artifacts/swiftjob-systems` (runs `prebuild` sitemap generation, then `vite build --config vite.config.ts`)

```text
$ node scripts/generate-sitemap.mjs
Sitemap: static mode (no API base configured); using src/data/jobs.ts only.
Generated sitemap with 108 URLs (5 core, 95 jobs, 8 categories)
$ vite build --config vite.config.ts
vite v7.3.6 building client environment for production...
transforming...
src/components/ui/tooltip.tsx (2:0): Error when using sourcemap for reporting an error: Can't resolve original location of error.
✓ 2128 modules transformed.
rendering chunks...
computing gzip size...
✓ built in 17.85s
EXIT=0 DURATION_MS=23738
```

### Chunk sizes (as reported by Vite; kB / gzip kB) — entry / vendor / ImportModal / top chunks

| Asset | Raw (Vite) | Gzip | On-disk (`dist/public/assets`) |
|---|---|---|---|
| `assets/index-tQMmsVb2.js` (**entry**) | **485.04 kB** | 115.19 kB | 473.67 KiB (485,041 bytes) |
| `assets/ImportModal-CrU7hG3-.js` (**ImportModal**) | **341.62 kB** | 117.18 kB | 333.62 KiB (341,624 bytes) |
| `assets/vendor-DU9ufTl8.js` (**vendor**: `react`, `react-dom`, `react-dom/client`, `wouter` per `vite.config.ts` `manualChunks`) | **190.67 kB** | 60.94 kB | 186.20 KiB (190,665 bytes) |
| `assets/index-DEyAET9y.css` | 249.95 kB | 44.75 kB | 244.09 KiB (249,950 bytes) |
| `index.html` | 3.65 kB | 0.96 kB | — |

Top remaining JS chunks (Vite raw / gzip):

| Asset | Raw | Gzip |
|---|---|---|
| `assets/AssessmentPage-BTdiKqDS.js` | 32.38 kB | 10.32 kB |
| `assets/ReferralsAdmin-DotWf8eA.js` | 30.27 kB | 8.42 kB |
| `assets/Applications-BUCrFD70.js` | 28.66 kB | 7.89 kB |
| `assets/CandidateApplications-DPMPQOOB.js` | 24.76 kB | 6.41 kB |
| `assets/format-C3_8z-wY.js` | 20.26 kB | 5.90 kB |
| `assets/MailAdmin-D2MCCFV9.js` | 19.92 kB | 6.24 kB |
| `assets/JobsAdmin-DuCLscWA.js` | 18.59 kB | 5.26 kB |
| `assets/Legal-8iPK_9w1.js` | 15.38 kB | 5.41 kB |
| `assets/CampaignsAdmin-B2kqENtf.js` | 12.17 kB | 4.13 kB |
| `assets/ContactsAdmin-CL4JA1xZ.js` | 11.14 kB | 3.79 kB |
| `assets/CategoryLanding-CAex4FL1.js` | 10.93 kB | 3.94 kB |
| `assets/Overview-C_yTzieh.js` | 10.26 kB | 3.13 kB |
| `assets/ForEmployers-yPxCbTgH.js` | 10.08 kB | 3.18 kB |
| All remaining lazy/icon chunks | ≤ 8.76 kB each | ≤ 3.77 kB each |

Full remaining chunk list from build output: `assessmentTracks 8.76`, `CandidateProfile 7.59`, `CandidateLogin 7.54`, `ReferralPage 7.50`, `CandidateReferrals 7.28`, `Settings 6.58`, `ApplicationSuccess 5.98`, `CampaignLanding 5.36`, `ActivityAdmin 5.03`, `NextStepFlow 4.50`, `CandidateReferralRewardsAdmin 4.42`, `AdminLogin 3.95`, `deviceGuard 3.68`, `CandidateVerify 3.57`, `not-found 1.89`, `CandidateReferralLanding 1.17` kB, plus icon chunks ≤ 0.46 kB (lock, key-round, trash-2, rotate-ccw, save, shield-check, laptop, turnstile, pencil, eye, history, copy, download, mail, circle-check, plus, chevron-left).

On-disk cross-check (`dist/public/assets`, 50 files; top sizes): `index-tQMmsVb2.js 473.67 KiB`, `ImportModal-CrU7hG3-.js 333.62 KiB`, `index-DEyAET9y.css 244.09 KiB`, `vendor-DU9ufTl8.js 186.20 KiB`, `AssessmentPage-BTdiKqDS.js 31.62 KiB`, `ReferralsAdmin-DotWf8eA.js 29.56 KiB`, `Applications-BUCrFD70.js 27.98 KiB`. `dist/public` overall: 87 files, 11,427.8 KiB total (largest entries are public images).

Change vs Cycle 3 (observable only): entry 485.04 kB raw (was 484.63), `JobsAdmin` 18.59 kB (was 17.79), `CandidateApplications` 24.76 kB (was 23.92); vendor and ImportModal raw sizes unchanged (190.67 / 341.62 kB). No `(!) Some chunks are larger than 500 kB` warning (largest chunk 485.04 kB).

Build warnings (non-failing):

1. `src/components/ui/tooltip.tsx (2:0): Error when using sourcemap for reporting an error: Can't resolve original location of error.` — sourcemap reporting warning only (same as Cycles 2–3); build completed, exit 0.
2. No chunk-size >500 kB warning this run.

- `FIXABLE_NOW`: none blocking. Optional follow-up (not a failure): investigate the recurring `tooltip.tsx` sourcemap warning.
- `dist/` is gitignored (`.gitignore:4: dist`), confirmed via `git check-ignore -v artifacts/swiftjob-systems/dist/public/index.html` → `.gitignore:4:dist`.

## 6. CI test suites — PASS (71/71, 3.796 s wall)

Command (verbatim from `.github/workflows/ci-cd.yml:56`, 8 files):

```text
pnpm --filter @workspace/scripts exec tsx --test ../shared/mail-recipients.test.ts ../shared/application-questions.test.ts ../workers-api/src/services/assessmentAccess.test.ts ../workers-api/src/services/adminLogin.test.ts ../workers-api/src/services/email.test.ts ../workers-api/src/services/emailUnsubscribe.test.ts ../workers-api/src/services/emailDelivery.test.ts ../workers-api/src/services/jobs.test.ts
```

Result: `tests 71, pass 71, fail 0, cancelled 0, skipped 0, todo 0, duration_ms 2671.3966`, `EXIT=0 DURATION_MS=3796`. (The `{ id: 'stub-email-id', attempt: 1 } Email sent` lines in the raw transcript are stub-sender stdout from the email-delivery tests, not failures.)

Test names (71, in runner order):

```text
✔ role families receive focused questions
✔ every currently published fallback role has its own opening application prompt
✔ custom question overrides are bounded, normalized, and unique
✔ answers are bound to current server prompts, not client-supplied labels
✔ required, duplicate, and unknown role answers are rejected
✔ job-description defaults replace only known boilerplate
✔ parses plain addresses and named recipients case-insensitively
✔ reports malformed entries and deduplicates without hiding the duplicate
✔ ignores empty lines and rejects invalid display-name addresses
✔ admin login accepts configured email or username, ignoring case and surrounding spaces
✔ admin login rejects identifiers that are not configured
✔ admin password comparison requires the exact password, including letter casing
✔ admin password comparison rejects wrong-case variants of the configured password
✔ admin password comparison still requires the exact characters
✔ role assessment requires shortlist and completed technical check
✔ application notification is concise, escaped, and links to its own admin record
✔ applicant confirmation names the right role and states the real next-step order
✔ status emails use accurate concise copy for each supported transition
✔ magic link mail is short, one-time, expiring, and escapes its personalized greeting
✔ referral invitation uses the selected role and escapes authored content
✔ technical-check notice points to the matching application and excludes report/email details
✔ referral click notice renders the lead, source, device, and timestamp
✔ referral click notice does not label an unknown device as a laptop
✔ contact notification escapes form content and supports multiline messages
✔ administrator-authored messages retain the shared shell and escape subject/body
✔ optional outreach templates include a visible unsubscribe link; transactional mail does not
✔ email identity, reply-to, and public links are pinned to swiftjob.online
✔ transactional and outreach senders fall back to EMAIL_FROM when stream-specific vars are unset
✔ stream-specific senders select transactional vs outreach From addresses
✔ invalid sender domains are rejected for EMAIL_FROM and both stream-specific vars
✔ sender lengths at the caps are accepted and quoted display names with separators work
✔ postal address appears in the shared footer only when EMAIL_POSTAL_ADDRESS is configured
✔ support email accepts the apex and valid swiftjob.online subdomains, and skips malformed ones
✔ getSupportMailbox is bare for replyTo/mailto while getSupportEmail keeps the display form for visible text
✔ postal address is trimmed and capped, and the footer caps lines and line length
✔ postal caps slice on code-point boundaries and never split a surrogate pair
✔ buildResendEmailPayload enumerates provider fields and never leaks internal fields
✔ every emailService method sends from its documented stream with a clean Resend payload
✔ accepts a correctly signed, fresh Resend event and normalizes recipient addresses
✔ rejects modified payloads and stale signatures
✔ unsubscribe tokens encrypt and normalize the recipient address
✔ unsubscribe token authentication rejects tampering
✔ unsubscribe links always use the canonical .online domain
✔ invalid recipient addresses cannot receive unsubscribe tokens
✔ parseStrictDate rejects impossible calendar dates (rollovers)
✔ parseStrictDate rejects impossible times and malformed shapes
✔ parseStrictDate accepts leap dates and well-formed datetimes
✔ normalizeInput stores date-only expiresAt at end of that UTC day
✔ normalizeInput preserves the exact instant of datetime expiresAt
✔ normalizeInput rejects rollover postedDate/expiresAt and accepts leap postedDate
✔ normalizeInput maps absent/null/empty expiresAt to null
✔ normalizeInput accepts a complete salary pair with currency
✔ normalizeInput accepts fully-unset structured salary
✔ normalizeInput rejects a min-only salary pair
✔ normalizeInput rejects a max-only salary pair
✔ normalizeInput rejects a salary pair without a currency
✔ normalizeInput rejects zero salary bounds
✔ normalizeInput rejects an inverted complete salary pair
✔ normalizeInput accepts canonical salary cents tokens
✔ normalizeInput rejects non-canonical salary cents tokens
✔ normalizeInput accepts canonical referral cents and rejects loose tokens
✔ normalizeInput accepts recognized boolean tokens for isFeatured/isActive
✔ normalizeInput rejects garbage boolean tokens instead of silently falsing
✔ update preserves existing structured fields when keys are absent
✔ update clears nullable structured fields on explicit null
✔ update clears nullable structured fields on explicit empty string
✔ update clears isFeatured to false on explicit null
✔ update clears isFeatured to false on explicit empty string
✔ update preserves a hidden job's isActive when the key is absent
✔ update rejects a post-merge inverted pair (new min above preserved max)
✔ update rejects a post-merge inverted pair (new max below preserved min)
```

Count delta vs Cycle 3 (41 → 71, +30): `jobs.test.ts` contributes 27 tests (the `parseStrictDate`/`normalizeInput`/`update…` block above, last 27 lines), and `email.test.ts` gained 3 since Cycle 3 (`sender lengths at the caps…`, `getSupportMailbox is bare…`, `postal caps slice on code-point boundaries…`). 41 + 27 + 3 = 71. ✓ File-count note: `workers-api/src/services/jobs.test.ts` is currently **untracked** (`??` in §9a) although CI references it — it must be committed for CI to run it on a fresh checkout.

- `FIXABLE_NOW`: none blocking. Optional (outside this runner's remit): commit the untracked `jobs.test.ts`; consider adding `meetingDownloadEvents.test.ts` to the CI list (§6b).

### 6b. Extra non-CI suite — `meetingDownloadEvents.test.ts` PASS (3/3, informational)

This file exists on disk (`workers-api/src/services/meetingDownloadEvents.test.ts`, also untracked) but is **not** in the CI verbatim list at `ci-cd.yml:56`. Run separately for completeness under the brief's "all files" wording:

Command: `pnpm --filter @workspace/scripts exec tsx --test ../workers-api/src/services/meetingDownloadEvents.test.ts`

```text
✔ anonymous meeting download events accept only the small approved data set
✔ download event validation rejects identity, precise location, and mismatched routing
✔ event authentication requires a configured exact shared secret
ℹ tests 3  ℹ pass 3  ℹ fail 0  ℹ duration_ms 317.0464
EXIT=0 DURATION_MS=1232
```

- `FIXABLE_NOW`: none blocking. Optional: add this file to `.github/workflows/ci-cd.yml:56` so its 3 tests run in CI (would make the on-disk total 74).

## 7. AUDIT/runtime PGlite harnesses — PASS (70/70 checks, all 5)

Each harness spins an in-process PGlite database, applies all migrations, bundles the worker via esbuild with the neon-local alias, and intercepts Resend `fetch` to a synthetic sink (no network, no production credentials). `AUDIT/runtime/node_modules/@electric-sql/pglite` was already present, so the CI `pnpm --dir AUDIT/runtime install` preamble was not re-run; node invocations are the CI forms (`ci-cd.yml:52-55`) plus referral per brief.

| Harness | Command | Result | Exit | Duration |
|---|---|---|---|---|
| auth | `node AUDIT/runtime/auth-regression.mjs` | **PASS 15/15** | 0 | 5.699 s |
| application | `node AUDIT/runtime/application-regression.mjs` | **PASS 7/7** | 0 | 5.476 s |
| techcheck | `node AUDIT/runtime/techcheck-regression.mjs` | **PASS 39/39** | 0 | 3.846 s |
| email-unsubscribe | `node AUDIT/runtime/email-unsubscribe-regression.mjs` | **PASS 4/4** | 0 | 4.472 s |
| referral | `node AUDIT/runtime/referral-regression.mjs` | **PASS 5/5** | 0 | 5.022 s |

Check names:

- **auth (15):** Valid contact JSON reaches email sink; Malformed, null and array JSON return 400; Anonymous password registration cannot create or overwrite accounts; Magic-link request reaches synthetic mailbox and verifies once; Verified owner can access portal before setting a password; Verified user cannot set another email password; Verified owner sets password and replaces existing sessions; Existing password cannot be overwritten anonymously; Wrong password rejected and correct password produces usable Bearer/cookie sessions; Password login rate limit blocks repeated attempts per IP without locking another IP; Signed tokens with invalid role, email or missing expiry rejected; Candidate session cannot access admin APIs; Malformed candidate cookie is handled without a server error; Logout revokes the session and clears the shared cookie; Admin login/read still work and admin token is not a candidate session.
- **application (7):** Unknown position rejected before any write; Closed position rejected; Missing resume rejected; Mismatched extension and content rejected; Valid PDF creates one application and two captured messages; Replayed submission returns the original application without duplicate writes or email; Stored candidate view does not expose private room data before shortlist.
- **techcheck (39):** The downloaded ZIP contains exactly one self-contained executable; The executable inside the ZIP embeds the BAT and original MSI with its versioned footer; Windows package protocol is versioned and the launcher key is content-addressed; Windows checker collects detailed hardware, OS, storage, and available WinSAT data; Windows runner uses its collect/submit steps and does not run a stress benchmark; Windows runner rejects malformed one-time tokens; Detailed hardware report is rendered as readable candidate/admin rows; Generated checker source does not bypass execution policy or collect hostnames; MSI is no longer offered as an independent token download; Checker package endpoint still rejects invalid or expired tokens; Windows package route verifies its pinned components and returns a one-file ZIP; Install-window start time is stored privately in the existing report JSON without a schema migration; Windows launcher discloses the collection and requires Continue before starting anything; Windows launcher starts the installation window, scans concurrently with visible MSI, and reports only after success; Windows launcher provides the report path expected by the generated checker batch; Windows launcher surfaces a specific start error from the checker script; Candidate page auto-polls, shows specs only after receipt, and has no manual verify/continue control; Bundle endpoint ignores metadata and fails closed when R2 launcher bytes do not match the pinned hash; Checker token issuance verifies candidate ownership and returns no-store responses; Token issuance no longer accepts PII-bearing GET URLs; A token cannot submit hardware before its installer start event; Unstarted report is rejected without storing specifications; Starting the checker sets a ten-minute server deadline; Repeated starts are idempotent and cannot extend the deadline; Application status exposes running state but withholds specs until report receipt; A running candidate check cannot be invalidated by issuing a second token; A second candidate can start a separate token at the same time; A ten-minute, five-second status-poll run stays under its dedicated limiter; A successful, started report is stored against its candidate token; Report receipt responses are explicitly non-cacheable; Admin application detail can retrieve the completed technical-check specs; Concurrent reports remain isolated between applications; Application status rejects mismatched candidate identity without returning another report; A one-time token rejects duplicate reports; A report arriving after the ten-minute deadline is rejected; Expired token status contains no specifications; A downloaded but unstarted link cannot begin after its 30-minute launch expiry; An expired unstarted link exposes no device report and can be retried with a fresh link; Candidate can request a new one-time link after an unstarted link expires. (One expected log line during the run: `The stored Windows checker package failed its integrity check.` with HTTP 503 — part of the "Bundle endpoint … fails closed" check, which passed.)
- **email-unsubscribe (4):** outreach uses the canonical sender, tags, visible opt-out, and RFC 8058 headers; a scanner GET validates the preference page but does not unsubscribe the recipient; RFC 8058 one-click POST persists an opt-out and blocks later outreach; transactional sign-in mail remains available after outreach opt-out.
- **referral (5):** Application with a valid role referral creates one attributed reward; Repeated application does not create a second referral reward; Self-referral is ignored; Admin can verify a hire and then mark the reward paid; General referral links expose a range instead of a misleading fixed reward.

Note: the coordinator-fixed harness is confirmed working — all five harnesses, including the FormData-bearing application/referral submissions, pass with `NODE_ENV=development` + explicit `Content-Length` serialization in `harness.mjs:37,50-59` (no length-guard rejections observed). The harness files themselves (`harness.mjs`, `auth-regression.mjs`, `referral-regression.mjs`) appear as tracked modifications in §9a, consistent with this cycle's coordinator fix.

- `FIXABLE_NOW`: none blocking. Optional (outside this runner's remit): `referral-regression.mjs` is not in the CI harness list (`ci-cd.yml:52-55` covers only auth/application/techcheck/email-unsubscribe) although it passes locally in 5.022 s — adding `node AUDIT/runtime/referral-regression.mjs` to CI would close that coverage gap.

## 8. Sitemap static generation count — PASS (108 URLs)

The sitemap is generated in static mode by the build `prebuild` step (`artifacts/swiftjob-systems/scripts/generate-sitemap.mjs`), with no API base configured:

```text
Sitemap: static mode (no API base configured); using src/data/jobs.ts only.
Generated sitemap with 108 URLs (5 core, 95 jobs, 8 categories)
```

Independent recount of the generated files (post-build):

```text
SITEMAP artifacts/swiftjob-systems/public/sitemap.xml        URL_TAGS=108 LOC_TAGS=108 BYTES=11336
SITEMAP artifacts/swiftjob-systems/dist/public/sitemap.xml   URL_TAGS=108 LOC_TAGS=108 BYTES=11336
```

Delta vs Cycle 3: 100 → 108 URLs (+8).

- `FIXABLE_NOW`: none.

## 9. Git status + stray-file / BOM scan — PASS (informational)

### 9a. `git status --short` summary (taken after the build in §5)

```text
TOTAL=103 MODIFIED=65 UNTRACKED_ENTRIES=38 DELETED=0
 65 files changed, 7436 insertions(+), 1547 deletions(-)   [git diff --stat]
UNTRACKED_EXPANDED_COUNT=123   [git ls-files --others --exclude-standard; collapsed untracked directories expanded to files]
```

The working tree was already dirty before this run (65 modified tracked files + 38 untracked entries / 123 expanded untracked files, including this audit directory). This runner made no source edits; only build outputs were regenerated (`dist/` gitignored, `sitemap.xml` rewritten by the build script, `AUDIT/runtime/generated/worker.mjs` rewritten by the harnesses).

Modified tracked files (65): `.gitattributes`, `.github/workflows/ci-cd.yml`, `AUDIT/runtime/auth-regression.mjs`, `AUDIT/runtime/harness.mjs`, `AUDIT/runtime/referral-regression.mjs`, `README.md`, `artifacts/swiftjob-systems/index.html`, `artifacts/swiftjob-systems/public/_worker.js`, `artifacts/swiftjob-systems/public/llms.txt`, `artifacts/swiftjob-systems/public/robots.txt`, `artifacts/swiftjob-systems/public/sitemap.xml`, `artifacts/swiftjob-systems/scripts/generate-sitemap.mjs`, `artifacts/swiftjob-systems/src/App.tsx`, `artifacts/swiftjob-systems/src/components/site/ClientMarquee.tsx`, `artifacts/swiftjob-systems/src/components/site/SiteFooter.tsx`, `artifacts/swiftjob-systems/src/components/site/SiteLayout.tsx`, `artifacts/swiftjob-systems/src/data/jobs.ts`, `artifacts/swiftjob-systems/src/index.css`, `artifacts/swiftjob-systems/src/lib/campaignApi.ts`, `artifacts/swiftjob-systems/src/lib/contact.ts`, `artifacts/swiftjob-systems/src/lib/tracking.ts`, `artifacts/swiftjob-systems/src/pages/Admin/ActivityAdmin.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/AdminLayout.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/Applications.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/CampaignsAdmin.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/ContactsAdmin.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/ImportModal.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/JobsAdmin.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/MailAdmin.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/Overview.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/ReferralsAdmin.tsx`, `artifacts/swiftjob-systems/src/pages/ApplicationSuccess.tsx`, `artifacts/swiftjob-systems/src/pages/AssessmentPage.tsx`, `artifacts/swiftjob-systems/src/pages/CampaignLanding.tsx`, `artifacts/swiftjob-systems/src/pages/CandidateApplications.tsx`, `artifacts/swiftjob-systems/src/pages/CandidateLogin.tsx`, `artifacts/swiftjob-systems/src/pages/CandidateProfile.tsx`, `artifacts/swiftjob-systems/src/pages/CandidateReferrals.tsx`, `artifacts/swiftjob-systems/src/pages/CandidateVerify.tsx`, `artifacts/swiftjob-systems/src/pages/CareersPage.tsx`, `artifacts/swiftjob-systems/src/pages/JobPage.tsx`, `artifacts/swiftjob-systems/src/pages/LandingPage.tsx`, `artifacts/swiftjob-systems/src/pages/Legal.tsx`, `artifacts/swiftjob-systems/src/pages/ReferralPage.tsx`, `artifacts/swiftjob-systems/src/pages/not-found.tsx`, `artifacts/swiftjob-systems/vite.config.ts`, `replit.md`, `workers-api/.dev.vars.example`, `workers-api/migrate.mjs`, `workers-api/migrations/009_assessments.sql`, `workers-api/package.json`, `workers-api/src/env.ts`, `workers-api/src/index.ts`, `workers-api/src/repositories.ts`, `workers-api/src/schema.ts`, `workers-api/src/services/adminLogin.test.ts`, `workers-api/src/services/adminLogin.ts`, `workers-api/src/services/assessments.ts`, `workers-api/src/services/email.test.ts`, `workers-api/src/services/email.ts`, `workers-api/src/services/jobs.ts`, `workers-api/src/services/referrals.ts`, `workers-api/src/services/schema.ts`, `workers-api/src/services/storage.ts`, `workers-api/src/services/techcheck.ts`.

Untracked entries (38, as collapsed by `git status --short`): `AUDIT/2026-12-12/`, `AUDIT/email-previews/contact-dark-pale-mint.png`, `AUDIT/email-previews/contact-dark.html`, `AUDIT/email-previews/contact-dark.png`, `AUDIT/email-previews/contact-light.html`, `AUDIT/email-previews/contact-light.png`, `AUDIT/email-previews/render-contact-preview.ts`, `AUDIT/qa-screenshots/`, `PLAN/`, `artifacts/swiftjob-systems/public/SwiftJob_ Find Talent, Build What’s Next.png`, `artifacts/swiftjob-systems/public/swiftjob-social-card.png`, `artifacts/swiftjob-systems/qa-screenshots/`, `artifacts/swiftjob-systems/scripts/neutralize-templated-jobs.mjs`, `artifacts/swiftjob-systems/src/components/SavedJobsButton.tsx`, `artifacts/swiftjob-systems/src/components/site/LocaleSwitcher.tsx`, `artifacts/swiftjob-systems/src/components/site/PerchAdSlot.tsx`, `artifacts/swiftjob-systems/src/lib/analyticsBridge.ts`, `artifacts/swiftjob-systems/src/lib/locale.ts`, `artifacts/swiftjob-systems/src/lib/savedJobs.ts`, `artifacts/swiftjob-systems/src/lib/structuredData.ts`, `artifacts/swiftjob-systems/src/pages/Admin/AnalyticsInsights.tsx`, `artifacts/swiftjob-systems/src/pages/CategoryLanding.tsx`, `artifacts/swiftjob-systems/src/pages/ForEmployers.tsx`, `audit-jobberman-hero.png`, `audit-live-desktop-full.png`, `audit-live-desktop-hero.png`, `deployments/`, `reports/`, `scripts/check-encoding.mjs`, `scripts/check-schema-guard.mjs`, `swiftjob-tracker-extension/`, `tools/`, `workers-api/migrations/019_analytics_events.sql`, `workers-api/migrations/020_companies_employers_billing.sql`, `workers-api/migrations/021_schema_hardening.sql`, `workers-api/src/services/jobs.test.ts`, `workers-api/src/services/meetingDownloadEvents.test.ts`, `workers-api/src/services/meetingDownloadEvents.ts`.

### 9b. Compiled `.js` shadows

- `shared/src` **does not exist**. The `shared/` package is flat and contains only 5 files, all TypeScript: `application-questions.test.ts`, `application-questions.ts`, `mail-recipients.test.ts`, `role-application-prompts.ts`, `role-content.ts`.
- Recursive scan of `shared/` + `workers-api/src/` for `*.js`, `*.mjs`, `*.cjs`, `*.d.ts`: **none found** (`SHARED_WORKERS_JS_MJS_CJS_DTS_COUNT=0`).
- Same-basename `.js` shadow scan (a `.js` file with a sibling `.ts`/`.tsx` of the same basename) across `shared/` and `workers-api/src/`: **none found** (`SAME_BASENAME_SHADOWS=0`).
- Untracked `.js` files (`git ls-files --others --exclude-standard`, 5 of 123 expanded untracked files): `deployments/swiftjob-meeting-download/functions/download-routing.js`, `deployments/swiftjob-meeting-download/functions/download-routing.test.js`, `deployments/swiftjob-meeting-download/functions/index.js`, `swiftjob-tracker-extension/background.js`, `swiftjob-tracker-extension/content.js`. None has a same-basename `.ts`/`.tsx` sibling (`TS_SIBLING_EXISTS=False` for all 5), so none is a compiled shadow of a TypeScript source; they are standalone untracked project files, noted here only.

### 9c. Independent BOM rescan

Standalone first-bytes (EF BB BF) scan over `artifacts/swiftjob-systems/src`, `workers-api/src`, `workers-api/migrations`, `shared`, `scripts` (recursive, `node_modules` excluded), plus `artifacts/swiftjob-systems/index.html` (extensions `.ts/.tsx/.js/.mjs/.css/.html/.md/.json/.sql`):

```text
BOM_SCAN_FILES=184
BOM_FOUND=0
Breakdown: artifacts/swiftjob-systems/src=121, workers-api/src=31, workers-api/migrations=21, shared=5, scripts=5, index.html=1
```

Consistent with §1 (repo encoding script also passed over its overlapping roots).

Count note vs Cycle 3 (183 files): the actual scan covered **184** files, exactly +1 — `workers-api/src` now contains 31 extension-matching files (was 30), the addition being the new `workers-api/src/services/jobs.test.ts`. No BOM was found in any of the 184 files, so this is an explained count delta, not a failure.

- `FIXABLE_NOW`: none for stray/BOM items. The dirty tree (65 modified / 38 untracked entries) predates this run and is outside this runner's read-only remit; untracked screenshot/audit/deployment artifacts (`audit-*.png`, `AUDIT/qa-screenshots/`, `artifacts/swiftjob-systems/qa-screenshots/`, `deployments/`, `reports/`, `tools/`, `swiftjob-tracker-extension/`, `PLAN/`) are noted for the owning cycle, not actioned here. One item does affect CI reproducibility (noted in §6): `workers-api/src/services/jobs.test.ts` (and `meetingDownloadEvents.test.ts`) are untracked while CI references the former.

---

## Overall verdict

**ALL STEPS PASS.** Encoding clean (§1), both typechecks clean (§2–§3), schema-guard equivalence holds (§4: 35 = 35 columns, 26 tables, 21 migrations), production build succeeds (§5: 2128 modules, Vite 17.85 s, entry `index-tQMmsVb2.js` 485.04 kB raw / 115.19 kB gzip, vendor `vendor-DU9ufTl8.js` 190.67 / 60.94 kB, ImportModal `ImportModal-CrU7hG3-.js` 341.62 / 117.18 kB, no >500 kB warning), **71/71** CI `tsx` tests pass (§6; Cycle 3's 41 + 27 new `jobs.test.ts` tests + 3 new email tests; extra non-CI `meetingDownloadEvents.test.ts` also passes 3/3, §6b), all 5 PGlite runtime harnesses pass with the coordinator-fixed harness (§7: auth 15, application 7, techcheck 39, email-unsubscribe 4, referral 5 = 70 checks), sitemap generates 108 static URLs (§8; was 100), and no `.js` shadows or BOMs were found (§9; BOM rescan covered 184 files — Cycle 3's 183 plus the new `jobs.test.ts` — with 0 BOMs).

**Failures: none. `FIXABLE_NOW` items: none blocking.** Optional, non-blocking follow-ups for the owning cycles (outside this read-only remit): (1) recurring `tooltip.tsx` sourcemap warning (§5); (2) commit untracked `jobs.test.ts` / `meetingDownloadEvents.test.ts` so CI can run them from a fresh checkout (§6, §9a); (3) add `meetingDownloadEvents.test.ts` to the CI test list (§6b) and `referral-regression.mjs` to the CI harness list (§7).
