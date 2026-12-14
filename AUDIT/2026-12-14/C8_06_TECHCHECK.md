# C8_06 — Technical check audit

**Date:** 2026-12-14 · **Mode:** read-only source audit · **Checker binary:** not run, not installed, not downloaded from R2/production

## Scope and method

Reviewed:

| Area | Files |
|---|---|
| Candidate UI | `artifacts/swiftjob-systems/src/components/PreChecks.tsx` (872 lines) |
| Tech-check branch / mobile gate | `artifacts/swiftjob-systems/src/pages/AssessmentPage.tsx`, esp. tech-check steps at `:93-151`, `:232-267`, `:333-379`, `:494-534`, `:536-699` |
| Device guard | `artifacts/swiftjob-systems/src/lib/deviceGuard.ts` |
| Service | `workers-api/src/services/techcheck.ts`, `techcheckPackage.ts`, `assessmentAccess.ts`, `assessments.ts:33-52` |
| Routes | `workers-api/src/index.ts` assessment routes `:1090-1456`; tech-check routes `:1461-1863`; rate limiter `:352-443`; candidate workflow view `:2615-2689` |
| Native checker | `workers-api/tools/techcheck-launcher/Program.cs`, `build.ps1`; generated Windows batch + macOS `.command` in `techcheckPackage.ts:196-291`, `techcheck.ts:293-321` |
| Storage | `workers-api/src/schema.ts:590-607`, `workers-api/migrations/011_tech_checks.sql` |
| Existing evidence | `AUDIT/evidence/techcheck-regression.json` — 39/39 PASS, synthetic fixtures only |

The regression script was **not re-run**: it rewrites `AUDIT/evidence/techcheck-regression.json`, which would breach the “write only this file” constraint. Its stored results are cited as prior synthetic evidence, not as fresh execution. No production database, email, R2 binary, MSI, or launcher EXE was accessed or executed. The MSI itself has no source/build files in this repo (only a pinned SHA-256), so MSI internals are out of verifiable scope — see C8-TC-11.

## Verdict

**Conditional pass on the core server design; no P0/P1 found.** The Shortlisted gate, token binding, one-use consumption, expiry ladder, and Windows deliberate-launch consent are correctly implemented in the main paths. Four P2 issues remain: completed checks can be re-minted by direct API call, the report is self-asserted JSON (installer consent is client-side only), the terminal-status gate is checked only at mint time, and the macOS checker lacks the Windows disclosure/failure handling.

## Gate matrix (verified in source)

| Operation | Identity required | Shortlisted required? | Tech-check bound? | Notes |
|---|---|---|---|---|
| `POST /api/tech-check/token` (`index.ts:1480`) | email + referenceCode matching the application row (`verifyTechCheckOwnership`, `:1465-1478`), else generic 404 | **No — correct.** Tech check is separate from role assessment (AGENTS.md). Only `Rejected`/`Hired`/missing application are blocked (`techcheck.ts:53-56,152-164`) | — | Mints 30-min token; 409 if a started check is running |
| `POST /api/tech-check/start/:token` (`:1527`) | Bearer token only | No | Token → application row | First call sets `startedAt` + 10-min deadline; repeats are idempotent and cannot extend it (`techcheck.ts:200-219`) |
| `GET /api/tech-check/download/:token` (`:1578`) | Bearer token only | No | Token-bound | Serves macOS script or Windows ZIP; **does not consume the token** |
| `GET /api/tech-check/download/msi/:token` (`:1680`) | — | — | — | Always 404; direct-MSI bypass of the launcher was removed |
| `POST /api/tech-check/report/:token` (`:1688`) | Bearer token only; **no client application ID trusted** | No | Application ID comes from the consumed token row (`techcheck.ts:267-282`) | Requires started + unexpired + unused; allow-listed fields |
| `GET /api/tech-check/status/:token` (`:1816`) | Bearer token only | No | Token-bound | `specs` null until `used_at` set |
| `POST /api/tech-check/application-status` (`:1548`) | email + referenceCode | No | Application-bound | `specs` only when a usable completed report exists |
| `GET /api/assessments/:id` (`:1090`) | email + referenceCode (+ job slug if supplied) | Server computes `assessmentAvailable = Shortlisted && techCheck completed` (`assessmentAccess.ts:2-7`) and withholds draft/result unless available or already completed | Yes | Payload carries only tech-check `status/checkedAt/typingRequired` — no hardware specs (`:1165-1171`) |
| `POST /api/assessments/:id` (`:1195`) | email + referenceCode | **403 `assessment_locked` unless `Shortlisted`** (`:1218-1227`) | 400 unless completed usable report (`:1241-1250`); server overwrites client `tool` block with recorded specs (`:1258-1267`); score graded server-side | Client score never trusted |
| `POST /api/assessments/:id/draft` (`:1350`) | email + referenceCode | **403 unless `Shortlisted`** (`:1371-1380`) | 403 `tech_check_required` unless completed usable (`:1382-1395`) | Same gates on every write, per AGENTS.md |

UI mirrors this: `AssessmentPage` sends incomplete tech-checks to `intro → checks` regardless of Shortlisted (`:124-137`, `:262-267`), and after `PreChecks` completes routes to `questions` only if `assessmentAvailable`, else `locked` with copy “Your technical check is saved…” (`:519-528`, `:421-445`). Status, tech-check, and assessment stay visibly distinct in the locked/done branches (`:447-492`) and in `candidateWorkflowView` (`index.ts:2660-2687`), which also withholds specs.

### Expiry ladder (verified)

1. **Mint:** `expiresAt = now + 30 min` (`techcheck.ts:10,183`). Re-minting retires prior unused tokens (`:176-180`) and is refused with 409 while a started, unexpired check exists (`:165-173`).
2. **Start:** first start call rewrites `expires_at = now + 10 min` and stores `__swiftjobStartedAt` inside the report JSONB (`:200-219`); later calls return the original values unchanged.
3. **Report:** `consumeWithReport` requires `used_at IS NULL AND startedAt IS NOT NULL AND expires_at > now()` in a single atomic `UPDATE … RETURNING application_id` (`:267-282`) — a genuine one-use, server-side deadline. Duplicate/late/unstarted reports all fail (410 at the route).
4. **Status:** expired-unstarted applications read back as `not_started` with `expired:true` and `specs:null`, so a fresh token can be minted (`techcheck.ts:132-141`).

### Token hygiene (verified)

- 24 random bytes → 48 hex chars (`techcheck.ts:14-18`); only the SHA-256 hash is stored (`:19-27`, schema PK `token_hash`); every lookup re-hashes and regex-validates `^[a-f0-9]{48}$` (`:197,236,262`; batch builder also validates, `techcheckPackage.ts:197-198`).
- Hardware details stay out of email: the completion notice passes only application ID/reference/name/position (`index.ts:1789-1797`), and the timeline meta carries only the reference code (`:1775-1782`).
- All tech-check responses send `Cache-Control: no-store`; request logging records method/status only, never URLs (`index.ts:93-97`).
- Report bodies pass through the 64 KB `parseJson` cap (`index.ts:252-266`) plus a field allow-list with per-field length caps (`:1699-1740`).

### Windows deliberate launch (verified, strong)

- Page disclosure before download: fields collected, “no stress test or new benchmark, no serial numbers”, 30-min start / 10-min install windows, cancel sends no report (`PreChecks.tsx:614-618`); intro note repeats run-then-installer sequence (`AssessmentPage.tsx:658-660`).
- Launcher `ShowConsentPrompt()` runs **before** start/collect/installer (`Program.cs:55-60`), with Continue/Cancel and a field list matching the batch (`:184-232`). Cancel returns 0 with nothing started.
- Only after Continue: `start` POST, background `collect`, then normal (non-silent) `msiexec /i` in a normal window (`:62-110`); no `/qn`/`/quiet` anywhere. Submit happens only if collect succeeded, the installer exit code is 0/3010/1641, and the 10-minute window was not exceeded (`:112-155`). Temp dir is deleted in `finally` (`:168-181`).
- Download route verifies both pinned SHA-256 hashes and size caps and fails closed with 503 (`index.ts:1605-1636`); the launcher re-verifies the embedded MSI hash before consent (`Program.cs:31-38`).
- No `ExecutionPolicy Bypass`, no hostname/serial collection in generated scripts (regression-checked).

### Mobile block (verified as best-effort UI gate)

`AssessmentPage` blocks `intro/checks/questions/submitting` unless `useDeviceGuard()` reports `desktop`, showing a “Checking/Continue on a computer” screen (`:333-379`), with honest copy that browser checks “may not identify every phone using desktop-site mode” (`:344`). The guard itself documents its limits (`deviceGuard.ts:3-13`). This is a usability gate, not attestation — see C8-TC-02/C8-TC-06.

---

## Findings

### C8-TC-01 (P2) — A completed technical check can be re-minted and overwritten via the API

`issueToken` blocks only terminal application statuses and a *running* check; it never checks for an existing completed report (`techcheck.ts:144-190`). Any holder of the email+reference pair can `POST /api/tech-check/token` after completion, run a second checker (or forged report, C8-TC-02), and the newest completed row wins in `getApplicationStatus` (`:119-131`). Consequences: device specs can change after the role assessment snapshot was taken at submit (`index.ts:1259-1267`), and each consumed report fires a fresh HR email + timeline event (`:1764-1806`). The UI hides this (completed candidates never re-enter `checks`), but AGENTS.md requires enforcement in every API, “not just by hiding a button”. If re-checks are ever intended (e.g. device change), they need an explicit admin-gated reset, not silent re-minting.

### C8-TC-02 (P2) — The accepted report is self-asserted JSON; installer/consent/mobile gates are bypassable by direct API calls

The server accepts any allow-listed body with a non-empty `os` and (`cpu` or `ramGB > 0`) from anyone holding the token, after a `start` POST (`techcheck.ts:74-89,258-283`; `index.ts:1741-1751`). A candidate can therefore mint a token, `POST start`, `POST report` with invented specs — never downloading, running, consenting in the launcher, or installing the MSI — and be marked `completed`/`verified=true`. The regression suite itself exercises exactly this API-only path with a synthetic report. The token is embedded in plaintext in the downloadable batch/`.command`, so the “proof” is possession of a value the candidate legitimately holds.

Impact is bounded — it cannot unlock the role assessment (Shortlisted gate is server-side), cannot touch another application (token-bound row), and `deviceGuard.ts:8-12` honestly states the report “is not cryptographic proof of the physical device”. But UI/server language (“verified”, `PreChecks.tsx:407`; submit-time `verified: true`, `index.ts:1263`) overstates the assurance, and the device-suitability purpose of the check can be falsified by the candidate themselves. Treat as an integrity limitation to disclose internally, not as a cross-candidate vulnerability. Field-level validation is also thin: `checkedAt` is any ≤200-char string, numeric fields accept any float in `[0, 1e9]` (`index.ts:1726-1739`).

### C8-TC-03 (P2) — Terminal-status gate is enforced only at mint time

`Rejected`/`Hired` are blocked in `issueToken` (`techcheck.ts:53-56,156-164`), but `start`, `download`, and `consumeWithReport` never re-check application status. A token minted before an admin rejects/hires the application can still be started and can still submit a completing report afterwards (firing the HR/timeline side effects). The same applies to a candidate whose application is deleted between mint and report only via FK cascade, which does remove the token row — status changes have no such backstop.

### C8-TC-04 (P2) — macOS checker: no pre-collection disclosure/consent, and false “DONE” on report failure

`buildMacTool` (`techcheck.ts:293-321`) collects OS/CPU/RAM/screen, then calls `start`, then `report` — with no Continue/Cancel prompt and no field list before collection. The page copy is correspondingly vague (“reports basic device details once”, `PreChecks.tsx:617`) versus the detailed Windows disclosure. Worse, the report `curl` result is unchecked: on failure the script still prints “DONE - Check complete!” (`:314-319`), while the page polls indefinitely for a report that will never arrive. The Windows launcher/batch handles both failure modes correctly; macOS does not. There are also no Gatekeeper/right-click-open instructions for a downloaded unsigned `.command`.

### C8-TC-05 (P3) — Speed stage asserts “passed” unconditionally; speed/typing/browser evidence is never validated

- `PreChecks.tsx:588` hard-codes `<Row ok={true}>Internet speed test passed…` at the system stage, even when measurement failed (`downMbps=-1`, `:131-134`) — Continue is always available after measuring (`:558-572`), so the “passed” claim can be false.
- Speed, browser, and typing results flow through `onComplete` into the draft/submit `systemCheck` as client-supplied data (`AssessmentPage.tsx:289-293,508-511`); the server overwrites only the `tool` block (`index.ts:1259-1273`) and imposes no thresholds — typing gibberish for 60 s completes the required typing stage (`PreChecks.tsx:428-440`). If these are informational, copy should say so; if they are requirements, neither client nor server enforces a floor. (Whether a pass mark *should* exist is a product decision — see FIXABLE_NOW.)
- The upload probe hits the unauthenticated `/api/tech-check/upload` sink (`index.ts:1847-1863`, drains ≤8 MB, nothing stored). It sits under the generic API limiter (100/15 min/IP isolate), so abuse bandwidth is bounded but the endpoint is open to anyone.

### C8-TC-06 (P3) — Device guard: touchscreen false positives, duplicated mobile branches, no server counterpart

- `deviceGuard.ts:81-84` makes any real touch ever seen (`touchSeen`, a process-wide latch that never resets, `:19,33-49`) a hard “mobile” verdict, overriding fine-pointer/hover signals. A touchscreen/convertible laptop user who taps the screen once is blocked for the whole session on `intro/checks/questions/submitting`. Coarse-pointer/no-hover hard reasons (`:126-136`) have the same hybrid-device risk.
- `AssessmentPage` has two mobile mechanisms: the reactive `useDeviceGuard` gate (`:338-379`, links to `/candidate/applications`) and a render-time `analyzeDevice()` branch inside `intro` (`:544-588`, links to `/login`). The latter is largely unreachable dead code behind the former and offers a different escape link.
- `PreChecks` itself contains no guard; it relies entirely on the parent. Today it is mounted only behind the gate (`:494-534`), but any future mount (e.g. candidate portal) would silently lose the block. Server tech-check routes likewise never see or require a device verdict (see C8-TC-02).
- Desktop Linux passes the guard but hits `platform:"other"` in `PreChecks` (`:145-150,647-652`) with the misleading “The Windows checker is not available right now” — there is no Linux checker, and the copy should say the platform is unsupported rather than temporarily unavailable.

### C8-TC-07 (P3) — Download is not one-use, platform is not token-bound, and “Download again” silently invalidates the previous file

`GET /download/:token` serves the bundle repeatedly until the token is used or expires — including *after* `start`, while the UI disables its button (`PreChecks.tsx:625`). The page copy “one-time download” (`:589-591`) describes report consumption, not download. `?platform=` is caller-chosen (`index.ts:1591-1592`); the token row has no platform column, so a Windows token can fetch the macOS script and vice versa. Conversely, clicking “Download ZIP again” before running the first file mints a new token and retires the first (`techcheck.ts:176-180`), so the older EXE now fails at `start` with an expired-link message — recoverable, but the UI never warns. The token also travels in the download URL path and is embedded in plaintext in the bundle on the candidate’s disk until expiry (mitigated by 30-min TTL, hash-at-rest, one-use report, and no-URL logging).

### C8-TC-08 (P3) — Token issuance is not atomic: concurrent mints can create two live tokens or kill a just-started one

`issueToken` runs check-active → retire → insert as separate statements with no transaction or locking (`techcheck.ts:165-188`). The “one live tool at a time” invariant (`:174-175`) holds sequentially (regression-proven) but two parallel requests can both pass the active check, and a mint racing a `start` can expire the just-started row. Impact is confusion/DoS on one’s own application, not cross-candidate exposure. A partial unique index or advisory lock would close it (schema change — see FIXABLE_NOW constraints).

### C8-TC-09 (P3) — Polling/expiry UX edges in PreChecks

- On persistent network error the poller retries forever (15 s/20 s waiting, 5 s running) with no cap or backoff growth (`PreChecks.tsx:306-313`); the error branch’s delay reads a stale `toolRunState` closure (`:309`).
- The `cf-connecting-ip + path` status limiter (300/15 min, `index.ts:361-368`) keys `/application-status` identically for all candidates behind one NAT IP: two candidates polling at 5 s intervals exhaust ~360 requests/15 min and one gets 429s (handled as retryable errors, but noisy). This also contradicts the “buckets are NAMED, never derived from path” rule stated at `:192-194`.
- “Start the checker by HH:MM” shows local time with no date (`PreChecks.tsx:662-665`); on resume from `in_progress` the countdown is absent until the first poll returns `expiresAt` (`:172-180,302`).
- If the popup is blocked, download falls back to same-tab navigation (`:236-238`), abandoning the polling page and its state.

### C8-TC-10 (P3) — “Recorded securely” is claimed before the draft save is confirmed

`AssessmentPage.onComplete` fires `void enqueueDraftSave(...)` and immediately advances (`:508-528`); `enqueueDraftSave` swallows network errors and ignores HTTP statuses (`:160-185`), and the draft endpoint legitimately rejects non-Shortlisted/track-none saves — so the typing-done copy “Recorded securely with your application” (`PreChecks.tsx:861`) and “Bringing up your role assessment…” (`:864`, also wrong for the locked/none outcomes) can precede or substitute for a confirmed write. The server-side tool report itself is already recorded (that is what `toolVerified` poll saw), so only the speed/typing/browser payload is at risk if the tab closes at that moment.

### C8-TC-11 (Info/residual) — Native binaries are hash-pinned but not source-auditable here; no signing guidance

The launcher source is reviewed above, and both R2 objects are content-addressed with SHA-256 pins verified server-side (`techcheckPackage.ts:1-11`; `index.ts:1626-1636`) and launcher-side (`Program.cs:18-19,31-38`). However: the MSI has no source in-repo, so its install behaviour (files/services/custom actions/uninstall) cannot be verified from this audit; `build.ps1` compiles the launcher with Framework `csc.exe` and no signing step (`:19`), so SmartScreen/unknown-publisher warnings are expected but the page never tells candidates to expect them *from the official download* nor warns against disabling protections. Binaries were not executed per instructions.

---

## FIXABLE_NOW

Exact, not-applied edits. Code/copy only; items needing a migration, signing certificate, or product decision are marked and excluded from “now”.

1. **Block re-mint after completion (C8-TC-01).** In `techCheckService.issueToken` (`workers-api/src/services/techcheck.ts:144-164`), before the active-check, query for any `used_at IS NOT NULL` row with a usable report for the application; if found, throw a new `TechCheckAlreadyCompletedError`. Map it in `POST /api/tech-check/token` (`workers-api/src/index.ts:1506-1519` pattern) to `409 {ok:false, code:"already_completed"}`. In `PreChecks.issueToken` (`PreChecks.tsx:197-208`), handle that code by switching to the application-status poll (or showing “Technical check already recorded”) instead of a generic error.
2. **Re-check terminal status at start/download/report (C8-TC-03).** In `consumeWithReport` (`techcheck.ts:267-282`) add `EXISTS (SELECT 1 FROM applications a WHERE a.id = tech_check_tokens.application_id AND a.status NOT IN ('Rejected','Hired'))` to the `UPDATE … WHERE` clause; apply the equivalent join/filter in `start` (`:200-219`) and in the download route’s validity check (`index.ts:1580-1590`). Keep the generic 410 response so token holders cannot probe application status.
3. **Fix the speed “passed” claim (C8-TC-05, copy/logic part).** Replace the hard-coded row at `PreChecks.tsx:588` with a derived verdict, e.g. `ok={downMbps !== null && downMbps > 0 && upMbps !== null && upMbps > 0}` and label “could not measure” when negative/null, mirroring the speed stage (`:533-556`). Do **not** invent a pass threshold here — whether speed/typing have floors is a product decision (below).
4. **macOS disclosure + honest failure (C8-TC-04).** In `buildMacTool` (`techcheck.ts:293-321`): (a) before any `sw_vers`/`sysctl` collection, print the four collected fields and prompt `Type CONTINUE to run the one-time check:` with `read`, exiting unless the answer matches; (b) check the report `curl` exit status and print “FAILED - the report was not sent…” with `exit 1` instead of unconditional DONE; (c) update the mac copy at `PreChecks.tsx:617` to list `os/cpu/ramGB/screen` and to say right-click → Open if Gatekeeper blocks the `.command`.
5. **Align online Windows disclosure with the native prompt + SmartScreen note (C8-TC-04/11, copy only).** Extend `PreChecks.tsx:614-618` to name edition/system type, CPU cores/threads/max clock, installed+available memory, disk letters/sizes/free space (the launcher list at `Program.cs:206-209`), and add: “Windows may show an unknown-publisher/SmartScreen warning because the checker is unsigned — only continue for the file you downloaded from this page; never disable Windows protections.”
6. **Single mobile gate + touchscreen tolerance (C8-TC-06).** (a) Delete the render-time `analyzeDevice()` mobile branch in `AssessmentPage.tsx:544-588`; the top-level guard (`:338-379`) already covers `intro`, and one link (`/candidate/applications`) should remain. (b) In `deviceGuard.ts:81-84`, stop treating `touchSeen` alone as a hard reason when a fine pointer and hover are present and no mobile UA/platform signal exists — downgrade it to a scored signal in that combination. (c) Change the `platform:"other"` copy at `PreChecks.tsx:648-651` to “This checker is not available for this device type…” (it currently blames Windows on Linux/iOS).
7. **Await/verify the completion draft before claiming it saved (C8-TC-10).** In `AssessmentPage.tsx:508-511`, `await` the enqueue promise and surface failure (retry banner) instead of `void`; make `enqueueDraftSave` (`:160-185`) propagate non-OK HTTP statuses instead of discarding them (treating the expected 403 locked/track-none rejections as benign). Reword `PreChecks.tsx:861-865` so “recorded” refers to the confirmed server report, and make the sub-copy conditional on the actual next step (assessment vs locked vs done), as the system-stage copy already does (`:716-719`).
8. **Copy honesty for downloads (C8-TC-07, copy only).** Change “one-time download” (`PreChecks.tsx:589-591`) to “downloadable until it is used or expires; the report can be submitted once”, and add “Download again replaces the previous unused file — run the newest download” next to the re-download button (`:638-644`). Binding platform to the token row and making downloads single-use are design decisions (below), not copy fixes.
9. **Polling/limiter hygiene (C8-TC-09).** (a) Cap consecutive poll errors (e.g. stop after the server-reported expiry is known or after N failures) and fix the stale-state delay at `PreChecks.tsx:309` by reading run state from the fetched payload, not the closure. (b) For `/application-status`, key the dedicated limiter by IP + a hash of the requested `applicationId` from the parsed body, or document the shared-NAT budget; do not key by raw path (`index.ts:361-368,430-442`). (c) Show date+time (or relative minutes) for the start-by deadline (`PreChecks.tsx:662-665`).

### Explicitly not fixable now (decisions/operations, not code edits)

- **Cryptographic device/installer attestation** (signed reports, nonce challenge from the MSI): closes C8-TC-02 properly but requires checker redesign/repackaging and key management.
- **MSI source + code-signing** (C8-TC-11): obtain/build the MSI source, sign launcher+MSI, rotate pins in `techcheckPackage.ts`/`Program.cs` together; never run/install to “test” without explicit instruction.
- **Atomic mint + platform binding** (C8-TC-07/08): partial unique index on live tokens and/or a `platform` column — additive migration + schema-guard update per AGENTS.md, applied outside development.
- **Speed/typing pass marks:** product decision; today they are completion-only by design or omission — pick one and make copy/server agree.
- **Linux checker support** and **admin-assisted reset/re-check** for changed devices: product scope, not defects to patch silently.
