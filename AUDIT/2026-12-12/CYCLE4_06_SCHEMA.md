# Cycle4-C4-06 — Schema/CI re-verification after Cycle3 H11 (2026-12-12)

**Mode:** READ-ONLY. **No DB contact, no migrations applied, no code/schema/CI edits.**
Only this report was written in-repo; scratch harness/copies lived under
`%TEMP%/opencode/cycle4-06-schema/` (outside the repo).
**Corpus:** `AUDIT/2026-12-12/CYCLE3_06_SCHEMA.md`, `scripts/check-schema-guard.mjs`,
`workers-api/src/services/schema.ts`, `workers-api/package.json`, root `package.json`,
`.github/workflows/ci-cd.yml`, `workers-api/migrate.mjs`,
`workers-api/migrations/021_schema_hardening.sql` (+ all 21 migration files for the
bare-run listing replication).
**Method:** guard script on the real tree; negative drift tests (2 mutations + restore)
in a temp copy; verbatim-command run of the `workers-api` `check-schema` script body;
fs-only replication of `migrate.mjs`'s no-arg listing branch (the runner itself was
**never executed** — its top level requires `DATABASE_URL` at `migrate.mjs:22-27` and
calls `neon()` at `:162`); source inspection of CI job/step ordering (no YAML parser
available in this shell — `python` absent — so YAML structure is by line inspection,
not a parse).

---

## Verdict table

| # | Cycle3 ref | Item | Verdict | Evidence (Cycle4) |
|---|---|---|---|---|
| 1 | C3 row 1 / FIXABLE_NOW-1 | Guard parity 35 = 35 | ✅ **FIXED, re-verified** | Real tree (run twice, before and after the drift test): `Schema-guard check passed: REQUIRED_COLUMNS (35) matches inline SQL list (35); all 26 required tables have a CREATE TABLE across 21 migration file(s).` exit 0 both times. The post-drift re-run also proves the temp-copy mutations never leaked into the real `workers-api/src/services/schema.ts`. The script imports only `node:fs`/`node:path`/`node:url` (`check-schema-guard.mjs:9-11`) — pure file/regex work, no DB surface. |
| 2 | C3 row 1 | Negative drift test (temp copy) | ✅ **PASS (0 → 1 → 1 → 0)** | Temp copy at `%TEMP%/opencode/cycle4-06-schema/repo-copy` (script + `schema.ts` + all 21 migrations; real tree untouched). Baseline exit 0 → Drift-A (remove `, 'is_featured'` from inline SQL only; anchor occurred exactly 1×) exit 1 `columns in REQUIRED_COLUMNS but missing from inline SQL list: jobs.is_featured` → Drift-B (rename const `["jobs", "region"]` → `["jobs", "region_X"]`; anchor exactly 1×) exit 1 `… jobs.region_X` → restored to original bytes exit 0. Harness verdict: `DRIFT-TEST: PASS (0,1,1,0)`. Both drift directions fail closed. |
| 3 | C3 FIXABLE_NOW-1 | Guard wired into CI `typecheck` job | ✅ **FIXED (H11)** | `.github/workflows/ci-cd.yml:42-43`: step `Check schema guard parity` / `run: node scripts/check-schema-guard.mjs` inside the `typecheck` job (`:14-15`), between *Typecheck worker API* (`:38-40`) and *Typecheck frontend* (`:45-47`). No `if:` on the step; `continue-on-error` occurs **nowhere** in the file (grep: 0 matches), so a drift failure fails the `typecheck` job. `git diff` confirms this step is an H11 working-tree addition. |
| 4 | C3 FIXABLE_NOW-1 | `package.json` script for the guard | ⚠ **PARTIAL — present in `workers-api`, absent at root, unused by CI** | `workers-api/package.json:10`: `"check-schema": "node ../scripts/check-schema-guard.mjs"` (also an H11 addition per `git diff`). Executed verbatim with cwd `workers-api/` → same pass message, exit 0. **Root `package.json` (24 lines, read in full) has no such script**, and CI does not invoke either script — it calls `node scripts/check-schema-guard.mjs` directly (row 3). Enforcement therefore does not depend on the missing root script; this is an invocation-path inconsistency only (FIXABLE_NOW-2). |
| 5 | C3 row 6 | Deploy ordering: migrations before publish; guard gates deploy | ✅ **FIXED (verified)** | (a) *Within* `deploy-worker`: step `Apply ordered database migrations (001-021)` (`ci-cd.yml:193-202`, `DATABASE_URL: ${{ secrets.DATABASE_URL }}` `:196`, `set -euo pipefail` `:198`, per-file `node migrate.mjs "$migration"` loop `:199-202`) runs **before** `Publish Worker with wrangler` (`:204-209`, `pnpm exec wrangler deploy`). Steps are sequential in one job and the step has no `continue-on-error`, so a failed migration (runner exits 1 on first bad statement, `migrate.mjs:185-189`) fails the job and publish never runs. (b) *Guard gates deploy*: `deploy-worker` declares `needs: typecheck` (`:87`) and `build-frontend` declares `needs: typecheck` (`:61`); `deploy-pages` needs `build-frontend` (`:262`), so a guard failure in `typecheck` blocks both worker publish and frontend deploy (the latter transitively). |
| 6 | C3 row 7 | `migrate.mjs` bare-run loop (no-arg = all files) | ✅ **FIXED, replicated without DB** | Replication harness copied the no-arg branch logic verbatim (`readdirSync` → filter `.sql` → `.sort()` → join, `migrate.mjs:34-43`) against the real `migrations/` dir: `count=21`, `first=001_init.sql`, `last=021_schema_hardening.sql`, `lexical==numeric: true`, all prefixes zero-padded 3-digit: true. Source assertions on the real runner: no-arg branch present; empty-list `process.exit(1)` (`:38-41`); `DATABASE_URL` guard (`:22-27`) precedes the listing so a bare run without a DB fails closed before listing/executing anything; header (`:4-6`) documents no-arg = all files. `migrate.mjs` itself was not executed (would require `DATABASE_URL`; `neon()` at `:162` never reached). CI unaffected either way (explicit per-file arg, row 5). |
| 7 | C3 row 9 / FIXABLE_NOW-2 | Pre-flight comments before first ordered apply | ⚠ **COMMENTS PRESENT (H11), still operator-owned / unverified** | Both queries now appear in **two** places. CI, as comments directly above the migration step (`ci-cd.yml:178-192`): (1) 015-duplicates `SELECT lower(email) AS email_key, job_slug, count(*) … HAVING count(*) > 1;` (`:182-186`) with "resolve explicitly; nothing here dedupes"; (2) salary `SELECT count(*) FROM jobs WHERE salary_min_cents < 0 OR …` (`:189-192`) with "do not weaken 021's CHECKs". Migration header carries the same pair (`021_schema_hardening.sql:5-26`, queries at `:12-16` and `:22-25`). The queries match semantically. **But they are inert YAML/SQL comments — nothing in CI or the runner executes them**, and production DB state remains unverified (no DB contacted this cycle). Visibility at the deploy site is improved; the manual gate itself is unchanged. |
| 8 | C3 FIXABLE_NOW-1 residual | Enforcement actually live on GitHub | ⚠ **NOT YET — working tree only** | `git status`: `.github/workflows/ci-cd.yml` and `workers-api/package.json` are modified (uncommitted), `scripts/check-schema-guard.mjs` is untracked (`??`). The guard step exists in the working-tree files verified here, but remote Actions will not run it until these changes are committed and pushed. (The tree was already dirty from prior cycles; this cycle added no in-repo changes besides this report.) |

Not re-litigated this cycle (out of the C4-06 brief): 021 index declarations and the
`splitStatements` splitter results from Cycle3 rows 2–5 — no new evidence gathered for
or against them here; Cycle3's verdicts stand as the last word on those items.

---

## FIXED

- **Guard parity re-verified on the real tree** (35 = 35, 26 tables, 21 migrations, exit 0) and **negative drift re-verified in a temp copy** (both single-list mutations exit 1 with the offending `table.column` named; restore exit 0).
- **H11 wired the guard into CI**: `ci-cd.yml:42-43` in the `typecheck` job, unconditional, no `continue-on-error` anywhere in the workflow — drift now fails the job instead of waiting for a manual run (closing C3's "script unwired" residual).
- **`workers-api` convenience script added** (`workers-api/package.json:10` `check-schema`) and its command executes cleanly from `workers-api/`.
- **Deploy ordering confirmed**: migrations (`:193-202`) before `wrangler deploy` (`:204-209`) inside `deploy-worker`; `deploy-worker` and `build-frontend` both `needs: typecheck`, so a guard failure blocks publishing.
- **Bare-run replication confirms** no-arg `migrate.mjs` enumerates all 21 files in lexical = numeric order, fail-closed on missing `DATABASE_URL` and on an empty listing — with zero DB contact.
- **Pre-flight queries documented at the deploy site** (`ci-cd.yml:178-192`) in addition to the 021 header.

## STILL-BROKEN

- **Pre-flight gate remains manual and unverified** (C3 row 9, unchanged in substance): the duplicate-`(lower(email), job_slug)` and violating-salary-rows checks are comments in `ci-cd.yml:182-192` / `021:5-26`; nothing executes them, and whether 015/021 already ran in production is unknown without DB contact. On a DB where they have not run, the fail-fast CI migration step will stop the deploy at the first violation rather than stranding later migrations silently — the queries must still be run and resolved by an operator first.
- **H11's CI/script changes are uncommitted**: `ci-cd.yml` and `workers-api/package.json` show as modified and `scripts/check-schema-guard.mjs` as untracked, so the enforcement verified here is not yet live on the remote until committed/pushed.
- **Minor invocation inconsistency**: root `package.json` has no `check-schema` script, and CI bypasses the `workers-api` script (direct `node …`). Enforcement works regardless; the duplication of invocation paths is cosmetic (FIXABLE_NOW-2).
- Residual by-design caveats (unchanged from C3): the two hand-kept lists in `services/schema.ts` still exist (the script detects drift; it does not generate the SQL list); `IF NOT EXISTS` index checks are name-only; no applied-migrations ledger (relies on idempotency).

## FIXABLE_NOW

Safe follow-ups (no DDL/DB contact by this cycle; each needs its own edit/commit pass):

1. **Commit and push the H11 changes** (`.github/workflows/ci-cd.yml`, `workers-api/package.json`, `scripts/check-schema-guard.mjs`, plus the already-dirty `migrate.mjs`/migrations they depend on) so GitHub Actions actually runs the guard step on PRs/`main`. Until then, rows 3–5 above describe working-tree intent, not live enforcement. No code change needed — the verified files are ready as-is.
2. **Single invocation path (optional, non-blocking):** add `"check-schema": "node scripts/check-schema-guard.mjs"` to root `package.json` and/or have CI call `pnpm --filter swiftjob-workers-api run check-schema` instead of direct `node`, so there is one canonical entry point. The direct-`node` CI step works today; this is consistency only.
3. **Run the pre-flight queries before the first ordered 001–021 apply on any DB where 015/021 have not run** (operator step; queries at `ci-cd.yml:182-192` / `021_schema_hardening.sql:12-16,22-25`): duplicates on `(lower(email), job_slug)` and violating salary rows. Resolve explicitly; do not weaken 021's CHECKs. Optionally, a future cycle could convert these into an executed read-only CI check — that needs a deliberate secrets/PR-context decision, so it is not proposed as a silent edit here.
4. **(Carryover, optional)** Generate the inline SQL column list in `verifySchema()` from `REQUIRED_COLUMNS` to remove the hand duplication outright; the guard script then becomes a belt-and-braces assertion rather than the only thing keeping two lists in sync.

*Explicitly not done in this cycle: no migration applied, no database contacted (`migrate.mjs` never executed; its `DATABASE_URL` guard and `neon()` call were only read), no production state inspected, no code/schema/CI/package edits. Scratch copies/harnesses lived only under `%TEMP%/opencode/cycle4-06-schema/`; the real tree's guard was re-run after the drift test to confirm it was untouched (exit 0). This report is the sole in-repo addition.*
