# C8.14 — Saved jobs (migration 022, repository, API, frontend sync)

**Verdict: PASS_WITH_ISSUES** — the happy path is correct by code (migration ↔ Drizzle schema
parity, session-bound repository, idempotent upsert, server-first merge with local-only
migration), but two defects break the feature's main promises in realistic flows: (1) the
one-shot `serverSyncStarted` latch suppresses the first signed-in sync when a `SavedJobsButton`
mounted while anonymous and sign-in happens by SPA navigation (password login), and (2) toggle/
migrate fetches never check `res.ok`, so HTTP failures (401/429/500) are silently treated as
success — a failed unsave resurrects on the next sync. No production DB was contacted and no
build was run (per instructions); the read-only `scripts/check-schema-guard.mjs` was executed
and passes.

## 1. Migration 022 vs `schema.ts` vs startup guard

| Aspect | Migration `workers-api/migrations/022_saved_jobs.sql` | Drizzle `workers-api/src/schema.ts:627-654` | Match |
|---|---|---|---|
| Table/columns | `id uuid PK DEFAULT gen_random_uuid()`, `candidate_email text NOT NULL`, `job_slug text NOT NULL`, `title text NOT NULL DEFAULT ''`, `created_at/updated_at timestamptz NOT NULL DEFAULT now()` (`:6-13`) | `uuid id defaultRandom()`, `text candidateEmail/jobSlug notNull`, `title notNull default("")`, `timestamp(withTimezone) defaultNow() notNull` ×2 (`:630-639`) | ✅ exact |
| Unique index | `idx_saved_jobs_candidate_slug (candidate_email, job_slug)` (`:15-16`) | `uniqueIndex("idx_saved_jobs_candidate_slug")` on same columns (`:642-645`) | ✅ |
| List index | `idx_saved_jobs_candidate_created (candidate_email, created_at DESC)` (`:17-18`) | `index(...).on(candidateEmail, createdAt.desc())` (`:646-649`) | ✅ |
| FK | none — plain `text` email and slug, no FK to `candidate_accounts`/`jobs` | same (no references) | ✅ (orphan rows possible, §5) |

- **Startup guard** (`workers-api/src/services/schema.ts`): `saved_jobs` is in
  `REQUIRED_TABLES` (`:34`), so a missing table fails every request closed with 503 via the
  `verifySchemaOnce()` middleware (`workers-api/src/index.ts:139-147`); the cached promise
  resets on failure (`services/schema.ts:123-129`), so applying the migration recovers without
  a redeploy. **Gap:** no `saved_jobs.*` entries exist in `REQUIRED_COLUMNS` (`:37-73`) or in
  the inline SQL column list (`:91-97`), and index existence is never checked — a `saved_jobs`
  table missing `title`/`created_at` or the unique index would pass startup and fail only at
  query time (POST upsert needs the unique index, §2). Table-existence-only is consistent with
  most other tables in the guard, but it is weaker than the schema parity above suggests.
- **Guard script:** `node scripts/check-schema-guard.mjs` → PASS (35 REQUIRED_COLUMNS ==
  inline SQL; all 27 required tables have a `CREATE TABLE` across 22 migration files). This
  confirms `022` is picked up and no column-list drift exists.
- **Apply path:** `workers-api/migrate.mjs:34-42` (no-arg) applies all `migrations/*.sql`
  sorted; CI loops `migrations/*.sql` before `wrangler deploy` (`.github/workflows/ci-cd.yml:200-210`)
  — the glob includes 022 despite the step being named "(001-021)" (`:194`, stale label only).
  022 is fully `IF NOT EXISTS`-idempotent, safe to re-run. Whether 022 has actually been applied
  to the production database **cannot be verified from code** (§7).

## 2. `savedJobsRepository` (`workers-api/src/repositories.ts:1791-1827`)

- `listForCandidate`: email `trim().toLowerCase()` (`:1793`), `WHERE candidate_email = ?`
  `ORDER BY created_at DESC` (`:1794-1798`). **No LIMIT** — unbounded per-candidate rows.
- `add`: normalized email, insert with `title.trim().slice(0,300)`, then
  `onConflictDoUpdate(target=[candidateEmail, jobSlug], set={title, updatedAt: now})`
  (`:1800-1813`) — matches the migration's unique index exactly, so concurrent/duplicate saves
  are race-safe idempotent upserts. `createdAt` is preserved on conflict (re-save does not
  bump ordering; GET exposes `createdAt` as `savedAt`, see §3). `jobSlug` is **not** trimmed
  in the repository (the route's Zod schema trims it, §3; direct repo callers would not).
- `remove`: normalized email + exact slug match (`:1816-1826`), returns nothing — deleting a
  non-existent row is a silent no-op (route therefore always reports success, §3).

## 3. Routes `GET/POST/DELETE /api/candidate/saved-jobs` (`workers-api/src/index.ts:3513-3558`)

- **Auth:** all three behind `candidateAuth` (`:2262-2283`), which accepts a Bearer token or
  the `swiftjob_session` cookie (`:2255-2260`) and derives `user.email` solely from the
  validated session (`:2277-2281`, `authService.validateSessionToken`). No client-supplied
  email is trusted — binding is to the verified session, consistent with AGENTS.md. Missing/
  invalid/expired token → 401. Global `/api/*` rate limit (100/15 min/IP, `:352-357,428-443`)
  and `Cache-Control: no-store` (`:132-134`) apply.
- **GET** (`:3513-3527`): rows → `{slug: jobSlug, title, savedAt: createdAt ISO}` newest-first.
  Note `title:""` rows are returned as-is (frontend drops them, §4/§5).
- **POST** (`:3534-3548`): Zod `jobSlug` trim/min1/max120, `title` trim/max300/optional
  default `""` (`:3529-3532`); malformed/oversized JSON → `parseJson` null → 400 (`:252-266`).
  Returns `201 {savedJob:{slug,title}}` (no `savedAt`; frontend ignores the body). **No check
  that the slug is a real/published job** — any string ≤120 chars is storable, and there is no
  per-candidate row cap server-side.
- **DELETE** (`:3550-3558`): raw `:slug` param, no trim/length/existence validation; always
  `200 {success:true}` — idempotent, which suits retry-based sync. Errors on all three routes
  are caught → logged → generic 500 (no detail leak).

## 4. Frontend: anonymous vs signed-in, merge/migrate, toggle sync

Store: `artifacts/swiftjob-systems/src/lib/savedJobs.ts` (localStorage key
`sj-saved-jobs-v1`, cap 200, sanitize/dedupe-first-wins `:63-101`, memory fallback for blocked
storage `:114-157`, same-tab CustomEvent + cross-tab `storage` event `:159-314`).
`SavedJobsButton.tsx:66-92` subscribes on mount and toggles optimistically/locally first.

- **Anonymous:** `authToken()` reads `localStorage["candidate_token"]` (`savedJobs.ts:325-331`);
  null → `syncToggleToServer` (`:333-335`) and `syncSavedJobsFromServer` (`:357-359`) return
  immediately. Saves are device-local only; the button is fully functional with no sign-in gate.
  Matches the migration header's intent (`022_saved_jobs.sql:1-4`).
- **Signed-in happy path:** first `subscribeSavedJobs` triggers one
  `syncSavedJobsFromServer` (`:306-309`). It GETs the server list, sanitizes it, computes
  `localOnly = local − server slugs`, merges as `sanitizeList([...serverJobs, ...localOnly])`
  (`:366-372`) — **server wins for shared slugs** (title+`savedAt`), `localOnly` appended after —
  persists + dispatches, then sequentially POSTs each `localOnly` entry to migrate anonymous
  saves into the account (`:374-387`). Every later toggle fires `syncToggleToServer` with a
  freshly-read token: POST on save, `DELETE /:slug` (slug `encodeURIComponent`-ed) on unsave
  (`:189-214,333-355`). This works **after a full page load with a valid token present**.
- **Merge caveats:** ordering is server-block-then-local-block, not globally newest-first
  (a just-saved anonymous job lands after older server saves, despite the newest-first contract
  at `:18`); the merged list is re-capped at 200, silently truncating the tail; deletion is
  never propagated by merge — it is a union, so a stale local copy on device B resurrects a job
  unsaved on device A (no tombstones).
- **Stale docs:** the module header (`:1-26`, "there is no account/backend sync yet… never
  sends the candidate's data anywhere") and `SavedJobsButton.tsx:40-41` ("frontend-only") now
  contradict `:316-391`. Misleading, not functional.

## 5. Failure modes (by code inspection)

| # | Failure | Behaviour | Severity |
|---|---|---|---|
| F1 | **Sync latch vs SPA login.** `serverSyncStarted` is set `true` before the (possibly token-less) sync call and never reset (`savedJobs.ts:306-309,323`). Password login navigates via SPA `setLocation("/candidate")` (`CandidateLogin.tsx:99`), unlike magic-link's full reload (`CandidateVerify.tsx:54`). | Browse anonymously (button mounts → latch consumed with no token) → sign in with password in the same page load → server saves are never fetched and anonymous saves never migrate until a full reload. New toggles still sync (fresh token read), masking the stall. Same latch blocks retry after any failed first sync (network/401/503) for the whole session; the "later sync will retry" comment (`:385`) is false in-session. | **High** |
| F2 | **HTTP errors treated as success.** Toggle sync (`:340-349`) and migrate loop (`:376-383`) `await fetch` with no `res.ok` check; only network throws are caught. | 401 (expired token), 429 (shared 100/15-min bucket — a 200-entry anonymous migrate alone can exhaust it), or 500 (e.g. schema 503) are silently swallowed. Failed **save**: recoverable on reload (still `localOnly`, re-migrated). Failed **unsave**: local copy already removed → next sync's server list re-adds it — **the job resurrects and the delete is lost**. Token is never cleared by this module on 401 (other candidate pages do). | **High** |
| F3 | **Cross-account carry-over on a shared browser.** Single un-namespaced localStorage key (`:41`); no logout path clears it (sign-out only removes `candidate_token`, e.g. `CandidateOverview.tsx:102-104`; `clearSavedJobs` has no UI caller). | User A's merged saves remain visible anonymously after logout; if user B signs in on the same browser, A's entries are `localOnly` vs B's server list and are **migrated into B's account**. Slugs/titles only (low sensitivity), but it breaks account isolation. | Medium |
| F4 | **Empty-title server rows vanish.** POST allows omitted/blank title → stored `""` (`index.ts:3531`, repo `repositories.ts:1807`); frontend `sanitizeEntry` requires non-empty title (`savedJobs.ts:71`). | A row created via direct API (or any future title-less path) is dropped by `sanitizeList` on sync — invisible on a fresh device. Same-device local copy survives via the `localOnly` path. Normal UI saves always send a non-empty title (slug fallback, `:202-203`). | Medium (edge) |
| F5 | Validation mismatch: frontend accepts slug/title of any length; backend caps slug 120 / title 300 (Zod rejects, repo slice never reached). | Over-limit save persists locally, POST 400s silently (F2), and every reload re-attempts migration of the same entry. Real catalogue slugs/titles are far shorter — latent only. | Low |
| F6 | Cross-device deletion (union merge, §4) and in-flight race: unsaving a `localOnly` job during the sequential migrate loop can be re-POSTed by the loop's stale snapshot after its DELETE. | Resurrection until manually unsaved again with connectivity. | Medium (inherent to design; race Low) |
| F7 | Guard blind spots (§1): columns/index for `saved_jobs` unchecked; no FK/existence check on slug; no server-side per-candidate cap (GET unbounded, frontend truncates at 200). | Manually-created partial table or >200 server rows degrade at runtime, not startup. | Low |
| F8 | Cookie-only session: backend accepts `swiftjob_session` cookie, frontend sync only sends Bearer from `candidate_token`. | Sync silently stays anonymous if only the cookie exists. Current login pages always set the localStorage token, so latent. | Low |
| F9 | Storage blocked/corrupt: handled — memory fallback (`:51,142-157`), corrupt JSON → `[]` then signed-in sync rehydrates from server (`:132-137,366-372`). `clearSavedJobs` (`:222-233`) is local-only with no server deletes and no caller — if ever wired to UI while signed in, server rows would resurrect on next sync. | Graceful (except clear semantics). | Low |

**Positives worth noting:** session-derived identity (no unverified-email binding), exact
migration↔schema parity, race-safe upsert, idempotent DELETE, graceful anonymous/offline local
behaviour, other-tab sync via `storage` events, and fail-closed startup if 022 is unapplied.

No saved-jobs-specific test exists (glob `**/*saved*` finds only the migration and the lib;
no matches in `AUDIT/runtime/`), so none of F1–F6 is pinned by a harness.

## 6. FIXABLE_NOW

1. **Fix the sync latch (F1):** only set `serverSyncStarted` when a token was present and the
   sync completed (or key the latch by token); reset it on `!res.ok`/network failure so a later
   mount retries; and/or call `syncSavedJobsFromServer()` from the login success paths
   (`CandidateLogin.tsx:95-99`). Code-only, in `savedJobs.ts` (+ login page).
2. **Check `res.ok` in toggle/migrate fetches (F2):** treat non-ok as failure; keep a small
   persisted pending-ops queue (pending saves/deletes) replayed on next sync — the pending-delete
   side is what prevents unsave resurrection. Also clear `candidate_token`/surface nothing
   (stay silent to the user, but stop burning requests) on 401, mirroring `CandidateOverview.tsx:73-75`.
3. **Empty-title round-trip (F4):** server-side, default `title` to `jobSlug` when blank
   (route or repository), or relax `sanitizeEntry` to fall back to slug. One-line-class change.
4. **Account isolation (F3):** call `clearSavedJobs()` on sign-out, or namespace the storage key
   by account once signed in (anonymous key migrates on first sync, then is replaced). Code-only.
5. **Guard completeness (F7, partial):** add `saved_jobs` columns to both `REQUIRED_COLUMNS`
   and the inline SQL list in `services/schema.ts` (parity enforced by `check-schema-guard.mjs`).
   Index existence would need a `pg_indexes` check — larger than the current one-round-trip shape.
6. **Merge ordering (§4):** sort merged list by `savedAt` desc before `persist` in
   `syncSavedJobsFromServer` (`savedJobs.ts:370`).
7. **Stale comments (§4):** update `savedJobs.ts:1-26` and `SavedJobsButton.tsx:40-41` to describe
   the signed-in sync. Cosmetic but currently actively misleading.
8. **Tests:** add a saved-jobs runtime harness (repo upsert/delete + frontend merge/latch/F2
   cases); registering it in CI is a separate workflow edit.

## 7. Not fixable now / operator-owned / unverified

- **Production state unverified:** whether migration 022 has been applied to the live database
  (table + both indexes) cannot be determined from code; the CI glob (`ci-cd.yml:200-203`) will
  apply it on the next deploy, but a manual `wrangler deploy` without migrating first takes the
  whole API to 503 by design (guard, §1). Needs an operator DB check / deploy-order confirmation.
- **Cross-device deletion propagation (F6)** beyond the pending-delete queue in FIXABLE_NOW-2
  (device-local) requires server-side tombstones or a sync-version design — a schema/product
  decision, not a now-fix.
- **Slug legitimacy / caps (F7):** rejecting non-existent or unpublished job slugs and imposing a
  per-candidate server cap are policy decisions (needs a `jobService` lookup in the POST route);
  not made here.
- No build, typecheck, or live API call was run (per task constraints — avoid `dist` conflicts);
  all findings are by code inspection plus the read-only schema-guard script (PASS, §1).
