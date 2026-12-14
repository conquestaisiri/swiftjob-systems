# C11_14 — Final suite re-run + security spot-checks (READ-ONLY verifier)

Date: 2026-12-14 (runs ~23:16–23:25 local). Repo HEAD:
`edc473d53fcbff5bbaf04115f60a378b70b29265` ("Fix regression harness start
dates rotted into the past (server now rejects past dates)").
Node v24.14.1, pnpm 11.18.0 (matches CI `NODE_VERSION: "24"`,
`PNPM_VERSION: "11.18.0"`, `.github/workflows/ci-cd.yml:10-11`).

Constraints honoured: no app-code edits by this verifier; the checker
binary was **not** run or installed (techcheck harness uses synthetic
fixtures only, §1.6f); no production writes (no deploy, migration, email
send, or database write outside the local PGlite harnesses); no preview
server was started by this verifier (checked: no listeners on
4173/5173/8787/3000/8000 before the harness runs). The only files written
by this verifier are this report and a C11.14 section appended to
`AUDIT/2026-12-14/FIXABLE_NOW.md`. Allowed side effects: harness evidence
rewrites under `AUDIT/evidence/` + `AUDIT/runtime/generated/`
(git-ignored generated bundle), `dist/` build output, and the runtime
`pnpm install` (already up to date).

## Verdict

**On committed HEAD `edc473d`: all suite items PASS and all five security
spot-checks PASS; no P0/P1 bypass found.** HEAD equals the current
`origin/main` tip (§2), so the deployed-from-main commit is the verified
code.

**One load-bearing caveat (R6):** parallel C11 sessions were editing the
shared working tree during and after these runs. At the first git check
only `README.md` and `AUDIT/email-previews/synthetic-1.html` were dirty;
by 23:25:31 the tree had uncommitted frontend **and** backend edits
(§2.2), and a workers typecheck of that dirty tree at 23:25:20 failed on
an in-progress edit. The "no uncommitted code changes" criterion
therefore **FAILs at snapshot time — caused by concurrent sessions, not
by this verifier** — and the suite must be re-run once the C11 tree
settles/commits before any deploy claim is based on the working tree.
All suite results below are anchored to HEAD `edc473d` (workers
regressions ran before the 23:24:48 backend edits; the frontend edits
that landed 23:17–23:22 were additionally re-verified at 23:23).

## 1. Suite results (run/record)

| # | Item | Command (exactly as run) | Result | Evidence |
|---|------|--------------------------|--------|----------|
| 1a | Encoding check | `node scripts/check-encoding.mjs` | **PASS** (exit 0), twice | "Encoding check passed: no mojibake or BOM found." First run on HEAD tree; re-run 23:23:12 on the then-dirty frontend tree also PASS. Script scans `artifacts/swiftjob-systems/src`, `index.html`, `workers-api/src`, `workers-api/migrations`, `shared` (`scripts/check-encoding.mjs:11-20,37-52`). |
| 1b | Schema-guard | `node scripts/check-schema-guard.mjs` | **PASS** (exit 0) | "REQUIRED_COLUMNS (47) matches inline SQL list (47); all 27 required tables have a CREATE TABLE across 24 migration file(s)." Exactly the expected **47/27/24**; `workers-api/migrations/*.sql` independently counted = 24 (`scripts/check-schema-guard.mjs:141-143`). Same check as CI `ci-cd.yml:43`. |
| 1c | Libs typecheck | `pnpm run typecheck:libs` (`tsc --build`) | **PASS** (exit 0) | CI step `ci-cd.yml:35-36`. |
| 1c | Workers typecheck | `pnpm exec tsc --noEmit` in `workers-api/` | **PASS** (exit 0) on HEAD | CI step `ci-cd.yml:38-40`. On the dirty tree at 23:25:20 it FAILed (exit 2, `index.ts:5131` syntax) — in-progress parallel edit, see R6. |
| 1c | Frontend typecheck | `pnpm exec tsc -p tsconfig.json --noEmit` in `artifacts/swiftjob-systems/` | **PASS** (exit 0), twice | CI step `ci-cd.yml:45-47`. Re-run 23:23:31 on dirty frontend tree also PASS. |
| 1d | CI tsx suites | `pnpm --filter @workspace/scripts exec tsx --test <10 files>` (verbatim `ci-cd.yml:57`) | **PASS** (exit 0) | **157 tests, 157 pass, 0 fail** (~17.9 s). Files: `shared/mail-recipients.test.ts`, `shared/application-questions.test.ts`, `workers-api/src/services/assessmentAccess.test.ts`, `adminLogin.test.ts`, `email.test.ts`, `emailUnsubscribe.test.ts`, `emailDelivery.test.ts`, `jobs.test.ts`, `meetingDownloadEvents.test.ts`, `artifacts/swiftjob-systems/src/lib/structuredData.test.ts`. |
| 1e | Production build | `pnpm run build` in `artifacts/swiftjob-systems/` | **PASS** (exit 0), twice | 2132 modules transformed; sitemap "108 URLs (5 core, 95 jobs, 8 categories)". First build 61 s, entry `index-*.js` 517.60 kB; re-run on dirty frontend tree 23:23:56 PASS (16.19 s warm, 517.73 kB). Non-fatal warnings only: tooltip sourcemap resolution, >500 kB chunk-size. Same build as CI `build-frontend` (`ci-cd.yml:81-83`). |
| 1f | Runtime regressions (CI order, `ci-cd.yml:51-56`; install step run first: "Already up to date", exit 0) | `node AUDIT/runtime/auth-regression.mjs` | **PASS** (exit 0) | **15/15 PASS** — contact JSON sink, malformed/null/array 400, anonymous password-register rejection, magic-link once-only, portal-before-password, cross-email password-set rejection, session replacement, wrong-password + Bearer/cookie, per-IP login limiter, forged-role/missing-exp token rejection, candidate-cannot-access-admin, malformed cookie, logout revocation, admin login + admin-token-not-candidate-session. |
| 1f | | `node AUDIT/runtime/application-regression.mjs` | **PASS** (exit 0) | **7/7 PASS** — unknown/closed position, missing resume, extension/content mismatch, valid PDF one-application/two-messages, idempotent replay (no duplicate writes/email), candidate view hides pre-shortlist private room data. |
| 1f | | `node AUDIT/runtime/techcheck-regression.mjs` | **PASS** (exit 0) | **39/39 PASS** — ZIP single-executable + pinned-component integrity (tampered launcher → 503), token shape/ownership/one-use, 10-min start deadline idempotency, specs withheld until report, duplicate report 410, late report 410, expired-unstarted retry, cross-application isolation. Fixtures are synthetic text "never executed" (`techcheck-regression.mjs:21-22`); **no checker binary was run**. The 404/410/503/409 lines in stdout are asserted cases. |
| 1f | | `node AUDIT/runtime/email-unsubscribe-regression.mjs` | **PASS** (exit 0) | **4/4 PASS** — canonical sender/tags/RFC 8058 headers, scanner GET does not unsubscribe, one-click POST persists opt-out and blocks later outreach, transactional sign-in mail unaffected. |
| 1f | | `node AUDIT/runtime/referral-regression.mjs` | **PASS** (exit 0) | **5/5 PASS** — single attributed reward, replay creates no second reward, self-referral ignored, admin verify-hire → mark-paid, general links expose a range. |

Totals: **70/70 runtime checks PASS, all five scripts exit 0 on the
first attempt — no PGlite native crash occurred and no retry was
needed.** (This verifier ran no preview server; other sessions' node
processes existed but no common preview ports were listening.) Not run:
deploy/migration steps (`ci-cd.yml:85+`) — those would violate the
no-production-writes constraint.

## 2. Git verification

### 2.1 HEAD ancestry vs origin/main: PASS

- `git rev-parse HEAD` = `edc473d53fcbff5bbaf04115f60a378b70b29265`.
- `git rev-parse origin/main` = same. `git ls-remote origin main` =
  `edc473d… refs/heads/main` (live remote agrees).
- `git merge-base --is-ancestor edc473d HEAD` → exit 0;
  `git merge-base --is-ancestor HEAD origin/main` → exit 0;
  `git rev-list --left-right --count HEAD...origin/main` = `0 0`.
- So HEAD **equals** the current main tip `edc473d` (neither ahead nor
  behind). Current branch is `codex/techcheck-zip-launch-retry`, reported
  "ahead 18" vs its own upstream tracking branch — irrelevant: vs
  `origin/main` it is exactly level. CI deploys on push to `main`
  (`ci-cd.yml:89,264`), so the deployed commit corresponds to this
  verified HEAD.

### 2.2 Uncommitted changes: FAIL at snapshot (parallel sessions, R6)

- At run start: dirty tracked files were only `README.md` and
  `AUDIT/email-previews/synthetic-1.html` (non-code), plus pre-existing
  untracked audit artifacts.
- 23:17–23:22: parallel C11 work landed uncommitted frontend edits
  (`index.css`, `lib/turnstile.tsx`, `AdminLogin.tsx`, `MailAdmin.tsx`,
  `CandidateVerify.tsx`, `JobPage.tsx`; later also `App.tsx`,
  `PreChecks.tsx`, `SiteLayout.tsx`, `AssessmentPage.tsx`,
  `Applications.tsx`, `CandidateReferrals.tsx`, `ReferralPage.tsx`).
  These were re-verified at 23:23 (encoding + frontend typecheck +
  build all PASS).
- 23:24:48: parallel backend edits landed in `workers-api/src/index.ts`,
  `repositories.ts`, `services/applications.ts`,
  `services/techcheck.ts` (73 insertions / 10 deletions; additive
  hardening by diff inspection: status compare-and-swap conflict error,
  `isTokenApplicationBlocked`, etc.). These post-date the suite runs;
  the 23:25:20 dirty-tree workers typecheck failed (exit 2,
  `index.ts:5131` TS1128/TS1434) because that edit was still in flight.
- 23:25:31 snapshot still showed further mutation
  (`AUDIT/runtime/techcheck-regression.mjs` itself modified).
- Untracked code-adjacent items are only a PNG and `qa-screenshots/`
  under `artifacts/swiftjob-systems/` (pre-existing audit artifacts).
  `git status` for `workers-api` migrations/schema, `shared/`, and
  `public/sitemap.xml` showed no unexpected changes from this verifier's
  runs (sitemap regenerated byte-identical by the build).

Conclusion: the committed tree is clean and verified; the working tree
is a moving target owned by concurrent sessions. Re-run §1 on the
settled tree before deploying anything beyond `edc473d`.

## 3. Security spot-checks (by code, at HEAD `edc473d`)

### S1. Assessment Shortlisted + tech-check gates — read / draft / submit: PASS

- Single predicate `canAccessRoleAssessment(status, tech) =
  status === "Shortlisted" && techCheckStatus === "completed"`
  (`workers-api/src/services/assessmentAccess.ts:2-7`), unit-covered for
  all combinations in `assessmentAccess.test.ts:5-12` (one of the 157
  passing in §1d).
- **Read** `GET /api/assessments/:applicationId` (`index.ts:1141-1247`):
  email + reference-code (+ job slug when present) must match the stored
  application else generic 404 (`:1148-1163`); predicate computed from
  recorded tech-check status (`:1167-1171`); draft detail loaded only
  when `assessmentAvailable && existing.status === "in_progress"`
  (`:1174-1176`) and returned only from that gated object (`:1226-1232`);
  locked reads return `status:"locked"`, `draft:null`, no question
  content. A completed result (score/max/completedAt only,
  `:1233-1241`) stays readable after leaving Shortlisted — deliberate,
  documented in-code (`:1207-1208`), exposes no responses.
- **Submit** `POST /api/assessments/:applicationId` (`:1249+`): identity
  404 (`:1258-1270`); not Shortlisted → 403 `assessment_locked`
  (`:1272-1281`); recorded tech-check not completed/usable → 400
  (`:1295-1304` — enforcement equal to draft, code differs, R4);
  track `none` → 400 (`:1328-1333`); grading is server-side downstream.
- **Draft** `POST …/draft` (`:1425+`): identity 404 (`:1434-1444`);
  not Shortlisted → 403 `assessment_locked` (`:1446-1455`); tech-check
  gate → 403 `tech_check_required` (`:1457-1470`); track `none` → 400
  (`:1480-1482`). Both gates re-checked on every save server-side.
- **Candidate portal** `candidateWorkflowView` (`:2772-2795`): same
  predicate (`:2778-2781`); in-progress draft detail availability-gated,
  completed rows contribute only answered-count/score/status — "never
  the responses" (`:2787-2795`).
- **Admin view** `GET /api/admin/applications/:id/assessment`
  (`:3007`): `adminAuth`-gated; admin-only detail is intentional.

Design note (not a bypass): the public assessment routes authenticate by
knowledge of applicationId + email + referenceCode; without the exact
reference code the response is the same generic 404. Residual R2 covers
GET query-string transport. The 23:24:48 parallel backend edit adds a
status CAS-conflict guard in the application-status path (strengthening,
not weakening) — not in HEAD, not suite-verified (R6).

### S2. Saved-jobs auth / ownership: PASS

- All three routes require `candidateAuth`: GET (`index.ts:3706`), POST
  (`:3727`), DELETE (`:3743`). `candidateAuth` (`:2419-2440`) 401s on
  missing token, `validateSessionToken` failure, or invalid/revoked
  session. Scoping email comes **only** from `c.get("user").email`
  (`:3708,3732,3745`) — never body/query/path.
- Repository (`repositories.ts:1853-1889`): every op scoped
  `candidateEmail = trim+lowercase(email)`; add upserts on the unique
  `(candidateEmail, jobSlug)` pair (`:1871-1874`); remove deletes
  `WHERE email = ? AND jobSlug = ?` (`:1882-1887`). Another candidate's
  rows are unreachable; deleting a non-owned slug is a scoped no-op.
- Bounds: zod `jobSlug` 1–120, `title` ≤300 (`index.ts:3722-3725`) plus
  repository `slice(0,300)` (`repositories.ts:1869`). The auth harness
  (§1f) also asserts candidate-session isolation generally.
- Info only (R3): no job-existence check on add — a signed-in candidate
  can store an arbitrary slug under their own account. Self-contained
  data-quality nit.

### S3. Admin 401 matrix: PASS

Backend (the security boundary):

- Census of `workers-api/src/index.ts`: **43** `/api/admin/*` route
  registrations; **42 carry `adminAuth`**; the sole exemption is
  `POST /api/admin/login` (`:2298`), the credential endpoint itself,
  carrying `adminLoginLimiter` (`:403`). No unguarded admin mount.
- `adminAuth` (`:2386-2403`): missing/non-Bearer → 401; failed
  verification → 401. `verifyAdminJwt` (`:2353-2383`) fails closed:
  HS256 only, secret <16 chars → null, role must be `admin`|`hr`,
  email lowercase string containing `@`, numeric `exp` required.
- The other `verifyAdminJwt` call site (`:2584`) is analytics actor
  classification only (sets `actorType="admin"` for event attribution,
  falls back to anonymous on any error, `:2590-2592`) — it grants
  nothing. The auth harness independently asserts "Candidate session
  cannot access admin APIs" (§1f, PASS).

Frontend (defence-in-depth): `adminFetch` wrapper
(`artifacts/swiftjob-systems/src/lib/adminApi.ts`) plus per-page
`isUnauthorized`/`handleAdminUnauthorized` guards are present in every
admin page (grep hits per file: ActivityAdmin 3, AnalyticsInsights 3,
Applications 7, CampaignsAdmin 5, CandidateReferralRewardsAdmin 3,
ContactsAdmin 9, ImportModal 3, JobsAdmin 9, MailAdmin 11, Overview 3,
ReferralsAdmin 24, Settings 6).

### S4. Tech-check token binding / one-use lifecycle: PASS

Service (`workers-api/src/services/techcheck.ts`, HEAD):

- Token = 24 random bytes → 48 hex (`:14-18`); only SHA-256 hash stored
  (`:19-27`, insert `:204-207`); all lookups by hash (`:221-222,276,305`).
- `issueToken` (`:151-210`): fail-closed on missing/terminal
  (`Rejected`/`Hired`, `:58-63,163-171`); refuses over a completed
  usable report (`:174-184`); refuses while a started check runs
  (`:185-193`); retires all outstanding unused tokens first
  (`:196-200`) — one live token per application; 30-min TTL (`:10,203`).
- `start` (`:213-262`): 48-hex shape check, hash lookup, terminal-status
  re-check, then one atomic UPDATE whose CASE preserves first
  `startedAt`/deadline (`:236-256`) — retries cannot extend the 10-min
  window.
- `consumeWithReport` (`:294-335`): one-use claim is a single atomic
  `UPDATE … SET used_at=now() WHERE token_hash=? AND used_at IS NULL
  AND started AND unexpired RETURNING application_id` (`:319-331`) — no
  read-then-write race; second report matches zero rows. Application ID
  comes from the token row, never the payload.
- Specs withheld until use: `getStatus` returns specs only when
  `used_at` set and strips `__swiftjobStartedAt` (`:72-79,288`);
  `getApplicationStatus` returns `specs:null` for in-progress/expired
  states (`:99-148`).

Routes (`index.ts`): `verifyTechCheckOwnership` (`:1605`) gates issuance
(`:1633-1641`) and status reads (`:1708`); download
`GET /api/tech-check/download/:token` (`:1726`) with pinned-hash
verification downstream; standalone MSI route separate (`:1831`);
report consumption at `:1907` derives the application from the token.
Harness (§1f, 39/39) asserts wrong-owner 404, duplicate-report 410,
late-report 410, tampered-launcher 503, cross-application isolation.
(The 23:24:48 parallel edit adds `isTokenApplicationBlocked` for
downloads — additive; not in HEAD, R6.)

### S5. Mail budget enforcement: PASS for referral mail (by-design scope)

- `remaining = max(0, dailyLimit − sentToday)`
  (`workers-api/src/services/referrals.ts:536-544`, `:542`); `sentToday`
  counts `Sent` referral rows from UTC midnight
  (`referralRepository.countSentToday`, via `:538`).
- Default 100/day at every layer (Drizzle `schema.ts:294`, repository
  fallback `repositories.ts:1082-1084`). Admin-settable via
  `PUT /api/admin/referrals/limit` (`index.ts:4850-4878`): finite-range
  1..100000 checked at the route (`:4856-4866`, 400 otherwise),
  service clamps 1..100000 with non-finite → 100 (`referrals.ts:524-534`),
  activity-logged (`index.ts:4868-4872`).
- Enforcement points (all server-side): `sendToReferrals` caps batch at
  `min(requested, remaining)` (`referrals.ts:546-553`);
  `POST /api/admin/mail/send` referral mode gates `remaining <= 0` →
  429 and slices recipients to `remaining` before processing
  (`index.ts:4334,4342-4343`, per-recipient check then skipped via
  `skipStatusCheck:true` `:4359`, trim returned as `skipped` `:4449`);
  single-recipient `sendInvitationToRecipient` enforces its own gate
  unless the route pre-checked (`referrals.ts:713-723`); every send
  atomically claims the row (`markSent`, `:725`) before emailing, so
  concurrent senders cannot double-send the same referral.
- Scope (R1, unchanged and disclosed): the gauge counts/gates
  **referral invitations only**; custom-mode and transactional mail are
  neither counted nor gated. Custom mode remains `adminAuth`-only
  behind the global limiter — a provider-quota/product-meaning
  residual, not an unauthenticated bypass (see C10_11). Concurrent
  in-flight claims can overshoot a snapshot-sliced cap (R5).

## 4. Residuals (none blocking on HEAD)

| ID | Severity | Item | Detail |
|----|----------|------|--------|
| R1 | Low (product/ops) | Mail budget population is referral-only | Custom + transactional mail uncounted/ungated vs Resend's total quota. Authority: `C10_11_MAIL_LIMIT.md`; not re-listed in FIXABLE_NOW to avoid duplication. |
| R2 | Low | Assessment read carries identity in GET query | `GET /api/assessments/:id?email=…&ref=…` (`index.ts:1144-1146`) can land in edge/server access logs. Endpoint/contract change to fix; gates unaffected (S1). |
| R3 | Info | Saved-jobs accepts arbitrary slug/title | Self-scoped only (S2); catalogue-integrity nit. |
| R4 | Info | Submit tech-check gate returns 400, draft returns 403 | `index.ts:1300-1303` vs `:1462-1469` (verified still present at HEAD). Frontend keys off `code`/`error`, so alignment is behaviour-safe but a backend contract change with zero security impact. |
| R5 | Info | Concurrent mail senders can overshoot snapshot cap | `remaining` floors at 0 afterwards; see C10_11 §2.7. |
| R6 | **Process — must action before deploy-from-tree claim** | Working tree mutated by parallel sessions during/after verification | Backend edits landed 23:24:48 (after all suite runs); dirty-tree workers typecheck failed 23:25:20 on the in-flight edit (`index.ts:5131`); tree still changing at 23:25:31. HEAD `edc473d` itself is verified and equals `origin/main`, but **no uncommitted C11 change is covered by this verdict**. Re-run §1 (at minimum workers typecheck + five regressions + tsx suites) after the tree settles/commits; see FIXABLE_NOW C11-14-01. |

## 5. Method notes

- Commands run from repo root (or package dir where noted); exit codes
  captured per invocation. Typechecks run as the three CI components
  (`ci-cd.yml:35-47`), tsx suites verbatim (`:57`), runtime regressions
  in CI order after the CI runtime-install step (`:51-56`). No preview
  server started by this verifier at any point.
- Security conclusions are from code reading at HEAD with file:line
  anchors above, corroborated by the passing harnesses/tests (§1).
  No live/production probing was performed; the checker binary was
  never executed or installed.
- Concurrency: parallel C11 sessions appended their own reports to
  `AUDIT/2026-12-14/` (including `FIXABLE_NOW.md`, +403 lines before
  this verifier's append) and edited app code as detailed in §2.2/R6.
  Nothing here overwrites their files; this verifier's only writes are
  this report and its own FIXABLE_NOW section. Line anchors are HEAD
  `edc473d` anchors; uncommitted parallel edits will shift some.
- Companion authority: `C10_14_SUITE_SECURITY.md` (previous cycle,
  HEAD `c58140f`) for the prior baseline; deltas since then (mail-limit
  range validation at `index.ts:4856-4866`, harness date fix in
  `edc473d`) are reflected in S5/§1 above.
