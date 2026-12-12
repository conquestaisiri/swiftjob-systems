# Cycle4-I12 - Verification Prep / Final-Gate Checklist (READ-ONLY)

Date: 2026-12-12 (snapshot taken during this pass, approx. 17:29 +01:00)
Repo: `C:\Users\USER\Desktop\SWIFT JOB-Systems`
Role: Cycle4-I12 verification prep. No code was edited. The only repo file
written by this pass is this report. No migrations, deploys, secret puts,
email sends, or production database access were performed.

## Timing caveat (read first)

**This is a prep snapshot, not a final pass.** Sibling fix agents were
mid-flight while the checks below ran, so any of them may have changed files
underneath a running typecheck. The four checks in section 1 are stable
enough to report now, but the final gate in section 3 must be re-run from
the top, in order, only after all sibling fixes have landed and no writer
is active. A pass recorded here must never be quoted as the final-gate
result.

Environment at snapshot: Node `v24.14.1`, pnpm `11.18.0` (matches
`NODE_VERSION: "24"` / `PNPM_VERSION: "11.18.0"` in
`.github/workflows/ci-cd.yml:9-11`).

Selective `git status --short` at snapshot for load-bearing paths:

```text
 M .github/workflows/ci-cd.yml
 M AUDIT/runtime/referral-regression.mjs
 M README.md
 M workers-api/package.json
?? scripts/check-encoding.mjs
?? scripts/check-schema-guard.mjs
?? workers-api/src/services/jobs.test.ts
?? workers-api/src/services/meetingDownloadEvents.test.ts
```

Consequence: CI now references files that are still untracked in this tree
(`jobs.test.ts`, `meetingDownloadEvents.test.ts`, both check scripts) and
modified-but-uncommitted files. A fresh-checkout/push CI run cannot pass
until the owning agents commit those paths. That is a commit-set
prerequisite for the final gate (step 0 below), not a failure of the
checks that were run locally.

## 1. Current pass/fail snapshot (checks stable now)

Only the four checks named in the brief were executed in this pass. The
tsx suites, the AUDIT/runtime harnesses, and the production build were
**not** re-run here; they appear only as final-gate steps in section 3.

| # | Check | Exact command run | Result | Exit |
|---|---|---|---|---|
| 1 | Encoding (mojibake + UTF-8 BOM) | `node scripts/check-encoding.mjs` | **PASS** - `Encoding check passed: no mojibake or BOM found.` | 0 |
| 2 | Schema guard parity | `node scripts/check-schema-guard.mjs` | **PASS** - `Schema-guard check passed: REQUIRED_COLUMNS (35) matches inline SQL list (35); all 26 required tables have a CREATE TABLE across 21 migration file(s).` | 0 |
| 3 | Workers typecheck | `pnpm --filter swiftjob-workers-api run typecheck` (script: `tsc --noEmit`, `workers-api/package.json:9`) | **PASS** - no diagnostics | 0 |
| 4 | Frontend typecheck | `pnpm --filter @workspace/swiftjob-systems run typecheck` (script: `tsc -p tsconfig.json --noEmit`, `artifacts/swiftjob-systems/package.json:11`) | **PASS** - no diagnostics | 0 |

Notes:

- Checks 3-4 are the package-script forms of the CI forms
  (`pnpm exec tsc --noEmit` in `workers-api/`, `ci-cd.yml:38-40`;
  `pnpm exec tsc -p tsconfig.json --noEmit` in `artifacts/swiftjob-systems/`,
  `ci-cd.yml:45-47`). Both forms are listed in the final gate.
- Check 1 is **not** wired into CI: a grep for `encoding` in
  `.github/workflows/ci-cd.yml` returns no hits. It must be run locally
  (step 1 of the final gate); push CI alone will not catch a
  mojibake/BOM regression.
- Verified by inspection only (not executed here): all 9 test files in the
  CI tsx list exist, all 5 AUDIT/runtime harness files exist, and
  `workers-api/migrations/` contains exactly 21 `.sql` files (`001` to
  `021`, zero-padded).

## 2. CI workflow final state (`.github/workflows/ci-cd.yml`, inspected in full)

| Item | Verdict | Evidence (current file) |
|---|---|---|
| Schema-guard step | **PRESENT** | `Check schema guard parity` at `ci-cd.yml:42-43` (`node scripts/check-schema-guard.mjs`), inside the `typecheck` job, between the workers typecheck (`:38-40`) and the frontend typecheck (`:45-47`). No `if:` on the step and no `continue-on-error` anywhere in the file (grep: 0 matches), so a drift failure fails the job. `workers-api/package.json:10` also defines `check-schema`, but CI calls `node` directly. |
| Migrations loop | **PRESENT, fail-fast, ordered 001-021** | `deploy-worker` job is `main`-only (`:85-90`). The step at `:194-203` runs in `./workers-api` with `DATABASE_URL`, `set -euo pipefail`, then `for migration in migrations/*.sql; do node migrate.mjs "$migration"; done` (`:200-203`). Lexical glob order equals numeric order for the zero-padded prefixes; `migrate.mjs` exits nonzero on the first bad statement and `set -e` stops the step and the deploy. It runs **before** `wrangler deploy` (`:205-210`). Operator pre-flight (015 duplicates query, 021 salary-violation query, do-not-weaken) is documented in the comment block `:174-193`. Do not run this loop locally (see section 3, "not in the gate"). |
| Secrets guarded puts | **PRESENT, required fail-closed + optional guarded** | Step `Set Worker secrets` `:212-258`. Required loop (`:232-240`): for `DATABASE_URL RESEND_API_KEY EMAIL_FROM HR_EMAIL JWT_SECRET ADMIN_EMAIL ADMIN_PASSWORD`, it puts the value only when non-empty and otherwise prints `Required deployment secret $var is missing` to stderr and `exit 1` - never an empty put. Optional individually guarded `if [ -n "${VAR:-}" ]` puts (`:241-258`): `ADMIN_USERNAME`, `RESEND_WEBHOOK_SECRET`, `EMAIL_FROM_TRANSACTIONAL`, `EMAIL_FROM_OUTREACH`, `EMAIL_POSTAL_ADDRESS`, `SUPPORT_EMAIL`. All puts pipe `printf '%s' "$VAR"` into `pnpm exec wrangler secret put VAR --name swiftjob-workers-api` (`:235,242,245,248,251,254,257`). No unguarded optional put remains. |
| Test list incl. `jobs` + `meetingDownloadEvents` | **PRESENT (9 files)** | Single tsx invocation at `ci-cd.yml:57`: `../shared/mail-recipients.test.ts`, `../shared/application-questions.test.ts`, `../workers-api/src/services/assessmentAccess.test.ts`, `../workers-api/src/services/adminLogin.test.ts`, `../workers-api/src/services/email.test.ts`, `../workers-api/src/services/emailUnsubscribe.test.ts`, `../workers-api/src/services/emailDelivery.test.ts`, `../workers-api/src/services/jobs.test.ts`, `../workers-api/src/services/meetingDownloadEvents.test.ts`. This supersedes `CYCLE4_12_SUITE.md`, whose snapshot predates the `meetingDownloadEvents` addition (8 files / 71 tests there). Expected total on an unchanged tree is 71 + 3 = 74, but the final gate must record the actual runner total, not assume it. |
| Harness list incl. referral | **PRESENT (5 harnesses)** | `ci-cd.yml:51-56`: install preamble (`pnpm --dir AUDIT/runtime install --lockfile=false --ignore-workspace`) then, in order, `node AUDIT/runtime/auth-regression.mjs` (`:52`), `application-regression.mjs` (`:53`), `techcheck-regression.mjs` (`:54`), `email-unsubscribe-regression.mjs` (`:55`), `referral-regression.mjs` (`:56`). This supersedes the older suite note that referral was not in CI. |

Other structure confirmed while reading the file in full: `typecheck` job
(`:14-57`) gates `build-frontend` (`needs: typecheck`, `:59-83`, build at
`:81-83`) and `deploy-worker` (`needs: typecheck`, `:85-88`);
`deploy-pages` (`:260-292`) needs `build-frontend` and is `main`-only.

## 3. Final gate checklist (exact commands, in order)

Run only after every sibling fix agent has finished. If any step exits
nonzero: stop, fix that step, and restart the checklist from step 1 (later
passes are invalidated by the fix). Record exit code and output per step.
Steps 1-8 are the local gate; nothing in this gate deploys, migrates, or
touches production (see "Not in the gate" below).

**Step 0 - preconditions**

- Confirm no fix agent is still writing; skim `git status --short` and
  confirm every path CI references is tracked/committed in the change set
  being gated (at snapshot these were untracked: `scripts/check-encoding.mjs`,
  `scripts/check-schema-guard.mjs`, `workers-api/src/services/jobs.test.ts`,
  `workers-api/src/services/meetingDownloadEvents.test.ts`).
- Confirm Node 24 / pnpm 11.18.0: `node --version` and `pnpm --version`.
- Clean checkout only: from repo root, `pnpm install --frozen-lockfile`
  (CI `ci-cd.yml:32-33`).

**Step 1 - encoding (local only; not in CI)** - cwd: repo root

```bash
node scripts/check-encoding.mjs
```

Pass evidence: `Encoding check passed: no mojibake or BOM found.`, exit 0.

**Step 2 - libraries typecheck** - cwd: repo root (CI `ci-cd.yml:35-36`)

```bash
pnpm run typecheck:libs
```

**Step 3 - workers typecheck** - cwd: `workers-api/` (CI `ci-cd.yml:38-40`)

```bash
pnpm exec tsc --noEmit
```

Equivalent from repo root: `pnpm --filter swiftjob-workers-api run typecheck`.

**Step 4 - schema-guard parity** - cwd: repo root (CI `ci-cd.yml:42-43`)

```bash
node scripts/check-schema-guard.mjs
```

Pass evidence: `REQUIRED_COLUMNS (35) matches inline SQL list (35); all 26
required tables have a CREATE TABLE across 21 migration file(s).`, exit 0.
(Numeric counts are the snapshot values; re-derive them from the output if
siblings changed the schema.)

**Step 5 - frontend typecheck** - cwd: `artifacts/swiftjob-systems/`
(CI `ci-cd.yml:45-47`)

```bash
pnpm exec tsc -p tsconfig.json --noEmit
```

Equivalent from repo root: `pnpm --filter @workspace/swiftjob-systems run typecheck`.

**Step 6 - runtime harnesses + CI tsx suites** - cwd: repo root,
verbatim CI block (`ci-cd.yml:49-57`)

```bash
pnpm --dir AUDIT/runtime install --lockfile=false --ignore-workspace
node AUDIT/runtime/auth-regression.mjs
node AUDIT/runtime/application-regression.mjs
node AUDIT/runtime/techcheck-regression.mjs
node AUDIT/runtime/email-unsubscribe-regression.mjs
node AUDIT/runtime/referral-regression.mjs
pnpm --filter @workspace/scripts exec tsx --test ../shared/mail-recipients.test.ts ../shared/application-questions.test.ts ../workers-api/src/services/assessmentAccess.test.ts ../workers-api/src/services/adminLogin.test.ts ../workers-api/src/services/email.test.ts ../workers-api/src/services/emailUnsubscribe.test.ts ../workers-api/src/services/emailDelivery.test.ts ../workers-api/src/services/jobs.test.ts ../workers-api/src/services/meetingDownloadEvents.test.ts
```

Notes: the install line writes `AUDIT/runtime/node_modules` (required on a
clean checkout, as in CI). Record the actual tsx totals (`tests/pass/fail`)
and each harness result; zero failures required. Do not substitute a
subset of the file list.

**Step 7 - production build** - cwd: `artifacts/swiftjob-systems/`
(CI `ci-cd.yml:81-83` build-frontend job)

```bash
pnpm run build
```

This runs the `prebuild` sitemap generation, then `vite build` into
`dist/public`. Record exit code, the sitemap URL count, and whether any
chunk-size (>500 kB) warning appears. Equivalent from repo root:
`pnpm --filter @workspace/swiftjob-systems run build`.

Optional superset (not a CI substitute): repo-root `pnpm typecheck`
(`README.md:51`, root `package.json:10`) additionally typechecks the
`scripts` package. The gate above is the CI-faithful sequence plus step 1.

**Not in the gate (inspect only; operator/CI `main` deploy path):**

- The migrations loop (`ci-cd.yml:194-203`), `pnpm exec wrangler deploy`
  (`:205-210`), all `wrangler secret put` calls (`:212-258`), the DMARC
  DNS step (`:110-172`), and the Pages deploy (`:260-292`). Running any of
  these locally mutates production; per `AGENTS.md` they require an
  explicit user instruction for that specific action.
- The 015/021 pre-flight queries in the comment at `ci-cd.yml:179-193`
  (also `README.md:87-91`) are operator-owned before the first ordered
  apply on an existing database where 015/021 have not run. Steps 1-7
  need no `DATABASE_URL`.
- A successful local gate does not mean migrations were applied, email
  was delivered, or anything was deployed.

## 4. README wording fix (C4-01 flag; NOT edited by this pass)

Flag source: `AUDIT/2026-12-12/CYCLE4_01_EMAIL.md:40,77` (R-1 incidental,
P3 docs). Current text at `README.md:97-98` still says:

> CI only auto-applies `017` and `018` - apply the full ordered set
> (including `019`-`021`) yourself before deploying.

That contradicts `README.md:138-139` (Worker deploy applies migrations
`001`-`021` in order, fail-fast) and the loop at `ci-cd.yml:194-203`.
Exact replacement for `README.md:97-98` (apply by the owning agent; this
prep pass did not edit it):

```diff
 traffic to a new deployment. CI only auto-applies `017` and `018` — apply the
-full ordered set (including `019`–`021`) yourself before deploying.
+traffic to a new deployment. On `main`, CI applies the full ordered set
+`001`–`021` in order (fail-fast) before deploying the Worker; for any
+non-CI/manual deploy, apply that same ordered set yourself first.
```

In plain text, the sentence after "routing traffic to a new deployment."
should read: "On `main`, CI applies the full ordered set `001`-`021` in
order (fail-fast) before deploying the Worker; for any non-CI/manual
deploy, apply that same ordered set yourself first." Scope is lines
97-98 only; the manual-apply instructions at `README.md:59-69` and the
015/021 prerequisites at `README.md:87-91` stay unchanged.

## 5. Limits of this prep pass

- Executed: encoding check, schema-guard script, workers typecheck,
  frontend typecheck (section 1), plus read-only inspection of
  `README.md`, `.github/workflows/ci-cd.yml`, both check scripts, and the
  relevant `package.json` files, and a selective `git status`.
- Not executed: tsx suites, AUDIT/runtime harnesses, production build,
  sitemap recount, any migration/deploy/secret/email/DNS action, and any
  fresh-checkout CI run. Counts quoted from `CYCLE4_12_SUITE.md` are that
  earlier snapshot's results, explicitly superseded where noted.
- Because sibling fixes were mid-flight, section 1 is a point-in-time
  snapshot only. The final gate (section 3) must be re-run end-to-end
  after those fixes land, and its recorded exit codes are the only
  evidence that may be cited as the final result.
