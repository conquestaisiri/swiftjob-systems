# C10_06 — Technical-check hardening regression audit

**Date:** 2026-12-14 · **Mode:** read-only source audit + synthetic regression run · **Checker binary:** not run, not installed, not downloaded (no R2/production access)

## Scope and method

Regression-check of the Windows-only hardening landed in `e48aca5` (“Tech check: enforce Windows-PC-only at token, download, start and report”) and the Cycle-9 follow-ups in `1422a54` (“…harness UA”), verified against current HEAD `c58140f`. Prior baseline: `C9_06_TECHCHECK.md` (findings C9-TC-01…10).

| Fix under test | Commits / files |
|---|---|
| Windows gates at token/download/start/report (UA + client hints + checker UA) | `e48aca5`: `workers-api/src/index.ts:1540-1579` helpers, gates at `:1605/:1705/:1653/:1807`; `workers-api/src/services/techcheckPackage.ts:247,264` batch `-UserAgent` |
| macOS download rejection | `e48aca5`: `index.ts:1717-1719`; `PreChecks.tsx` client guards |
| Report Windows-OS requirement | `e48aca5`: `index.ts:1859-1872` |
| `harness.mjs` default UA (CI regression) | `1422a54`: `AUDIT/runtime/harness.mjs:49`; CI at `.github/workflows/ci-cd.yml:54` |
| `PreChecks` 409-completed polling branch | `1422a54`: `PreChecks.tsx:197-206` |
| Early Windows-required notice | `1422a54`: `PreChecks.tsx:510-520`; `e48aca5` system-stage copy |
| Typing early-finish + passage scroll + contrast | `1422a54`: `PreChecks.tsx:387-402,410-416,797-840,861-873` |

Verification: source trace of every gate/branch, plus **one fresh local run** of `node AUDIT/runtime/techcheck-regression.mjs` (synthetic fixtures only — in-memory ZIP/EXE fixtures, stubbed R2, in-process PGlite; script header at `:21-22` “never executed”). Result: **39/39 PASS**, exit 0. The run rewrites `AUDIT/evidence/techcheck-regression.json`, but the written bytes are **identical to the committed file** (`git status` clean for that path afterwards) and `AUDIT/runtime/generated/` is gitignored, so the repo is unchanged by the run. No checker EXE/MSI was executed, installed, or fetched.

## Verdict summary

| # | Fix | Verdict |
|---|---|---|
| 1 | Windows-only gates: token / download / start / report | **PASS** (source-verified; no negative-path test coverage — see §1) |
| 2 | macOS download rejection | **PASS** (dead `buildMacTool` generator remains — C9-TC-07, §2) |
| 3 | Report Windows-OS requirement | **PASS** (route-level substring check; shape/caveats §3) |
| 4 | `harness.mjs` default UA / CI regression | **PASS — verified by execution** (39/39; coverage caveat §4) |
| 5 | `PreChecks` 409-completed polling branch | **PASS** (source-traced end-to-end; untested by suite, §5) |
| 6 | Early Windows-required notice | **PARTIAL** (present inside `PreChecks`; intro page + portal panel still omit it, §6) |
| 7a | Typing early-finish button | **PASS with minor edge** (empty-input click submits 0 WPM / 0%, §7) |
| 7b | Typing passage scroll | **PARTIAL** (wrong `offsetTop` origin — no positioned scroll container, §7) |
| 7c | Typing contrast | **PASS** (measured: todo text 2.54:1 → 5.20:1, §7) |

No P0/P1 regression found in the hardening itself. The gates did not break the legitimate Windows paths (browser token/download, checker start/submit, harness/CI), the 409-completed dead end from C9-TC-02 is closed, and the C9-TC-01 CI break is fixed and now execution-verified. Remaining issues are coverage gaps, one partial copy fix, and one fragile scroll calculation — all in FIXABLE_NOW below.

---

## 1. Windows-only gates at token/download/start/report — PASS

Helpers (`index.ts:1540-1579`, unchanged since `e48aca5`):

- `hasMobileClientHint` (`:1544-1548`): rejects on `sec-ch-ua-mobile: ?1`, or on any present `sec-ch-ua-platform` not matching `/windows/i` (quoted `"Windows"` passes).
- `isWindowsBrowserUserAgent` (`:1550-1553`): non-empty, no `MOBILE_CLIENT_RE` (`Android|iPhone|iPad|iPod|Windows Phone|webOS|BlackBerry|Opera Mini|Mobile`), must match `/Windows NT/i`.
- `isWindowsBrowserRequest` (`:1555-1560`) = `!mobileHint && Windows browser UA` — used at **token** (`:1605`) and **download** (`:1705`).
- `isWindowsCheckerRequest` (`:1562-1566`) = `!mobileHint && (UA === "SwiftJobWindowsChecker/1.0" || Windows browser UA)` — used at **start** (`:1653`) and **report** (`:1807`).
- Uniform rejection `403 {ok:false, code:"windows_pc_required", error:…}` + `Cache-Control: no-store` (`:1568-1579`). The spoofability disclaimer comment (`:1532-1539`) is retained and accurate (C9-TC-04 residual, unchanged).

Placement/order regressions checked — all correct, no state mutation on rejection:

- **Token** (`:1596-1621`): gate after `parseJson`, **before** ownership check and mint. Non-Windows → 403, no token issued. (Malformed JSON still returns 400 first — harmless.)
- **Start** (`:1651-1671`): gate is the first statement in `try`, before `techCheckService.start` — a rejected call cannot set `__swiftjobStartedAt` or consume/move the 10-minute deadline.
- **Download** (`:1703-1795`): browser-only gate before token-validity and before any R2 read — checker UA alone cannot fetch the bundle (403), no bundle bytes leak on rejection, and hash-pinned ZIP construction (`:1722-1788`) is untouched.
- **Report** (`:1805-1939`): gate before body parse and before `consumeWithReport` (`:1873`) — a rejected UA does not consume the one-time token.
- **Checker contract**: generated batch sets `-UserAgent 'SwiftJobWindowsChecker/1.0'` on **both** start (`techcheckPackage.ts:247`, inside the 3-attempt retry) and submit (`:264`), exactly matching the server's exact-string comparison. No other batch step calls a gated route (`collect` is local CIM only).
- **Ungated reads unchanged** (by design, C9-TC-10): `application-status` (`:1673`), `status/:token` (`:1941`), `upload` (`:1972`) have no Windows gate. The 409-completed fix (§5) depends on `application-status` staying readable.

Coverage caveat (not a code defect): the regression suite contains **zero** negative gate assertions — no macOS-UA, mobile-hint, missing-UA, or checker-UA-on-download requests, and no assertion that the batch carries `-UserAgent 'SwiftJobWindowsChecker/1.0'` (batch check at `techcheck-regression.mjs:144-161` asserts URL/method/timeout/retries only). Helpers remain unexported with no unit tests. The gates are proven by source trace + the positive-path run, not by rejection tests. Fix in FIXABLE_NOW #1.

## 2. macOS download rejection — PASS

- Server: `GET /download/:token?platform=macos` → `windowsPcRequiredResponse` (403) at `index.ts:1717-1719`, reached only after the browser gate (`:1705`) and token validity (`:1707-1716`). Any non-`macos` value (`windows`, empty, garbage) falls through to the Windows ZIP — safe default. The macOS `.command` branch and `buildMacTool` import were removed in `e48aca5`; no caller of `buildMacTool` remains in `workers-api/src` (grep: definition only).
- Client: `downloadTool` refuses non-Windows before minting (`PreChecks.tsx:230-235`), download button renders only for `platform === "windows"` (`:652-685`), and macOS/other copy now states the Windows-PC requirement (`:648-650,680-684`).
- Residual (unchanged from C9-TC-07): the dead `buildMacTool` export + stale “or macOS .command” header comment survive at `techcheck.ts:6-8,342-373`, and token-response `platform` (`index.ts:1618`, via `detectToolPlatform:1528-1530`) can now only ever be `"windows"`. Dead today; removal still fixable (FIXABLE_NOW #5) — do not re-wire.

## 3. Report Windows-OS requirement — PASS

- `index.ts:1866-1872`: after the allow-list + `isUsableTechCheckReport` check (`:1859-1865`, requires non-empty `os` plus `cpu`/`ramGB>0` per `techcheck.ts:81-96`), the route rejects with **400** unless `/windows/i.test(specs.os)`. This runs **before** `consumeWithReport` (`:1873`), so a non-Windows report is neither stored nor does it burn the token — a corrected retry within the window still works. Regression report fixture `os:"Synthetic Windows 11"` satisfies it (suite passes, §4).
- Caveats (minor, pre-existing design): (a) the check exists only in the route, not in `isUsableTechCheckReport`/`consumeWithReport` — service-level “completed” detection (`getApplicationStatus`, `techcheck.ts:126-138`) would still count a legacy pre-gate macOS report as completed; (b) substring match on self-asserted `os` is friction, not attestation (C9-TC-04, unchanged — `{"os":"Windows 11",…}` with a spoofed UA still completes); (c) error shape differs from the header gate (400 `{error}` without `code:"windows_pc_required"`/`ok:false`) — the batch submit path (`techcheckPackage.ts:264`) treats any non-2xx as failure generically, so behaviour is safe, but the shape inconsistency is worth one line (FIXABLE_NOW #4).

## 4. `harness.mjs` default UA / CI regression — PASS (execution-verified)

- `harness.mjs:49` now defaults every harness request to a Windows Chrome UA (`Mozilla/5.0 (Windows NT 10.0; Win64; x64) … Chrome/126.0 …`). Per-request `headers` still override it (`Object.assign` at `:60`), so negative-UA tests remain possible.
- Fresh local run of the exact CI command (`node AUDIT/runtime/techcheck-regression.mjs`, `ci-cd.yml:54`): **39/39 PASS**, including the previously-broken assertions — invalid package token returns 410 not 403 (`techcheck-regression.mjs:216-217`, gate passes then validity fails), token mint 200 (`:428-437`), mismatched-launcher download 503 (`:467-473`), start/report/start-idempotency/expiry paths (`:495-631`). This closes C9-TC-01's release-pipeline break; CI `deploy-worker`/`deploy-pages` remain gated on this job (`ci-cd.yml:62,88`).
- Note on evidence provenance: committed `AUDIT/evidence/techcheck-regression.json` is byte-identical to the fresh run's output (same 39 check names), so its content is now accurate again — but the file itself was last committed pre-gate (`45b57d4`, Sep 24); CI does not commit it back. Cite the run, not the commit date.
- **Masking caveat**: the default Windows *browser* UA satisfies start/report through the browser branch of `isWindowsCheckerRequest`, so the suite still never exercises the checker-UA branch, the mobile-hint branch, or any rejection (§1). The harness fix repairs CI without proving the new gates reject anything. Also assessed for the other harness consumers (auth/application/email/referral regressions, `ci-cd.yml:52-56`): the only other UA consumer is `detectDeviceType` (`index.ts:3994-…`), where empty UA and Windows UA both classify as `laptop` — no behavioural change expected there (not re-run; out of scope).

## 5. `PreChecks` 409-completed polling branch — PASS

Traced end-to-end against current source; the C9-TC-02 dead end is closed:

1. Server: completed usable report → `TechCheckAlreadyCompletedError` (`techcheck.ts:174-184`) → `409 {ok:false, completed:true}` (`index.ts:1630-1635`). No token is minted.
2. Client `issueToken` (`PreChecks.tsx:197-206`, before the `inProgress` branch at `:207-213`): on `409 && data.completed` it sets `token=null`, `downloaded=true`, `toolRunState="waiting"`, clears the error, and returns `null` — no throw, no mint attempt.
3. `downloadTool` (`:239-243`) sees `null`, closes the pre-opened popup, and returns cleanly.
4. Poll effect (`:256-332`) re-runs on `downloaded/token` change; with `token===null` it polls `POST /application-status` (`:267-281`), receives `status:"completed"` + specs, and hits the verified path (`:288-296`: `setToolVerified(true)`, specs stored) → auto-advance after 3.5 s (`:437-446`).
5. Edge cases hold: if already polling via resume (`downloaded=true`, `token=null`), all state sets are no-ops but the existing loop picks up completion on its next cycle (≤20 s in `waiting`); the download button is disabled while `running` (`:657`), so the branch cannot clobber a live run; `data.completed` is checked before the generic `!res.ok` throw (`:214-215`).

Coverage caveat: the suite's PreChecks source assertions (`techcheck-regression.mjs:383-408`) check `application-status`/`setToolVerified` strings but do **not** assert the `data.completed` branch — source-trace-verified only. Optional assertion in FIXABLE_NOW #1.

## 6. Early Windows-required notice — PARTIAL

Done (`1422a54`): `PreChecks` now renders a top-of-card alert on **every** stage including speed (`PreChecks.tsx:510-520`, `platform !== "windows"`): “This technical check must be downloaded and completed on a Windows PC. Please continue on a Windows computer — return to your applications for now.” (`role="alert"`, with portal exit link). A macOS/Linux candidate now sees the requirement immediately on entering the checks (previously only at the system stage, C9-TC-03), and is no longer trapped — the exit link is present on all stages, including the system stage whose own non-Windows alert (`:680-684`) still offers only mailto.

Not done (the C9 FIXABLE_NOW #3 remainder): nothing upstream of `PreChecks` states the requirement —

- `AssessmentPage` intro blurb: “…confirm that your connection, browser, and computer are ready. This usually takes 2–3 minutes.” (`AssessmentPage.tsx:720`); note still reads “**On Windows**, the checker runs first…” (`:837`), implying a non-Windows path; chip “Required next step” (`:823`).
- Portal panel: “Confirm the computer, connection, and browser you plan to use…” with no Windows mention (`CandidateApplications.tsx:520-523`).
- `PreChecks` lead paragraph itself (`PreChecks.tsx:505-508`) still omits Windows (the alert below it covers it).

Net journey: macOS candidate still clicks through intro + speed stage (incl. upload probes) before the system stage, but now sees the alert from the first `PreChecks` render instead of at the dead end. Fix in FIXABLE_NOW #2 (copy only).

## 7. Typing: early-finish + passage scroll + contrast

**7a. Early finish — PASS with minor edge.** Button “I’m finished — submit typing test” (`:866-873`) calls `finishTyping` (`:387-402`), which now scores over actual elapsed seconds (`clamp(elapsed,1,60)`) instead of always 60 when started; hint copy updated (`:861-864`). Timer auto-finish (`:360-369`) and the `typingDone` guard prevent double-completion; `completeTechnicalCheck` is ref-guarded (`:418-434`). Edge: the button is enabled before any keystroke — clicking it submits `{wpm:0, accuracyPct:0, seconds:60}` (the `typedStartedAt===null` fallback at `:389-394`) and completes the stage. Typing has no server floor (completion-only evidence), so impact is a possible accidental/skip submission, P3. Fix: `disabled={typed.length === 0}` (FIXABLE_NOW #3).

**7b. Passage scroll — PARTIAL.** Mechanism present: `passageRef` on the scroll container (`:351,797-811`, `maxHeight:120, overflow:auto`), `currentCharRef` on the `cur` span (`:352,824`), effect on `[typed]` sets `box.scrollTop = cur.offsetTop - box.clientHeight/2` (`:410-416`). Flaw: `offsetTop` is relative to the span's `offsetParent`, and no ancestor is positioned — the passage container has no `position` (`:799-810`), `.assessment-card` has none (`index.css:2928-2936`), `.assessment-shell` has none (`:2916-2923`) — so `cur.offsetTop` is measured from a higher ancestor (or document), not from the scroll box; the computed `scrollTop` overshoots by the container's offset within that ancestor and clamps to the maximum. In practice the passage (~340 chars) only overflows the 120px box by a small amount on narrow screens, so the clamp lands near the end and the current character is usually visible late in the test — but mid-passage centring is not reliably delivered, and on short viewports the box can jump to the bottom on the first keystroke. End-of-passage (`typed.length >= passage length`, no `cur` span) correctly no-ops. Fix in FIXABLE_NOW #3 (one-line `position:"relative"` on the container, or rect-delta arithmetic).

**7c. Contrast — PASS (measured).** Todo-character colour `#98a29a → #5f6e63` (`:833`) on passage bg `#fbfbf8`: **2.54:1 → 5.20:1** (passes WCAG AA 4.5:1 for normal text). Hint text `#8a948c → #5f6e63` (`:861`): 3.14:1 → 5.39:1. Current-char (`#1f2a24` on `#ffe9a8` ≈ 12.4:1) and bad-char (`#1f2a24` on `#ffd9d9` ≈ 11.4:1) states unchanged and pass. Ratios computed locally from the committed hex values.

---

## Residuals unchanged (verified in passing, not re-scored)

- Self-asserted report / spoofable headers: a caller with a Windows UA (or the published checker UA string) + invented `os:"Windows …"` report still completes — documented at `index.ts:1532-1539`, C9-TC-04. Token binding, ownership, one-use and expiry remain server-side.
- `buildMacTool` dead code, `detectToolPlatform` always-`"windows"`, submit-time `platform: /mac/i…` dead derivation (`index.ts:1287`) — C9-TC-07, still present.
- System-stage `<Row ok={true}>Internet speed test passed…` unconditional claim (`PreChecks.tsx:620`) — C9-TC-05, still present (out of this audit's fix list).
- Status/application-status/upload remain ungated (intentional cross-device resume posture, §1 — should be documented, C9 FIXABLE_NOW #9).

## FIXABLE_NOW

Exact, not-applied edits (code/copy/test only). Items needing checker redesign, signing, a migration, or a product decision stay excluded.

1. **Add negative-gate regression coverage (closes §1/§4/§5 caveats).** In `AUDIT/runtime/techcheck-regression.mjs` (harness per-request `headers` override already works, `harness.mjs:60`):
   - Define `const MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0 Safari/537.36'` and `const CHECKER_UA = 'SwiftJobWindowsChecker/1.0'` near the top.
   - After the existing token tests add checks: token POST with `user-agent: MAC_UA` → 403 + `code:"windows_pc_required"`; token POST with Windows UA + `sec-ch-ua-platform: '"Android"'` → 403; token POST with `user-agent: ''` → 403; download of a valid token with `user-agent: CHECKER_UA` → 403; download `?platform=macos` with Windows UA → 403.
   - Add a report check: started token + `user-agent: CHECKER_UA` + body `{...reportA, os:'macOS 15'}` → 400 and token **not** consumed (follow with a valid Windows report → 200). Also assert batch contains `-UserAgent 'SwiftJobWindowsChecker/1.0'` twice (extends the check at `:144-161`).
   - Add source assertion: PreChecks source matches `/data\.completed/` (guards §5 branch). Re-run; expect 39 + new checks PASS.
2. **State “Windows PC required” before `PreChecks` (completes §6 / C9-TC-03).** Copy-only:
   - `AssessmentPage.tsx:720` tech-pending blurb → append “This check must be downloaded and completed on a Windows PC — please open this page on a Windows computer to continue.”
   - `AssessmentPage.tsx:837` note → replace “On Windows, the checker runs first…” with “This check runs on a Windows PC: the checker runs first, then opens a separate installer for you to review. Your report is sent only after the installer completes.”
   - `CandidateApplications.tsx:521-523` panel copy → append “It must be completed on a Windows PC.”
   - `PreChecks.tsx:505-508` lead → “…ready for this role **on a Windows PC**. This step is mandatory…”
3. **Typing button guard + scroll origin (§7a/§7b).** In `PreChecks.tsx`: (a) add `disabled={typed.length === 0}` to the early-finish button (`:866-873`); (b) add `position: "relative"` to the passage container style (`:799-810`) so `cur.offsetTop` is relative to the scroll box — or replace the effect body (`:413-415`) with rect-delta math: `box.scrollTop += cur.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2;` (preferred; no layout change).
4. **Normalise the report Windows-OS error shape (§3c, optional).** At `index.ts:1866-1872`, return `{ ok:false, code:"windows_pc_required", error:"…" }` with the same 400 status (keep 400 so batch submit semantics are unchanged; only the body gains parity with `windowsPcRequiredResponse`).
5. **Delete dead macOS plumbing (§2 residual / C9 FIXABLE_NOW #6).** Remove `buildMacTool` + `TechPlatform` from `workers-api/src/services/techcheck.ts:342-373`, fix the header comment (`:6-8`) to Windows-only; in `index.ts` remove `type TechPlatform` import (`:39`) and `detectToolPlatform` (`:1528-1530`), hardcode `platform: "windows"` in the token response (`:1618-1619`), and set submit-time `platform: "windows"` (`:1287`). Verify `grep buildMacTool` returns only audit docs, then run both typechecks + the techcheck regression.

### Explicitly not fixable now

- **Cryptographic device/installer attestation** — signed/nonce-bound checker evidence; requires checker redesign/repackaging + key management (C9-TC-04).
- **MSI source + code-signing** — obtain MSI source, sign launcher+MSI, rotate pins together; never run/install to “test” without explicit instruction.
- **Speed-row honesty + download copy** (`PreChecks.tsx:620-623`, C9-TC-05) and **status/upload gate posture + download terminal-status re-check** (C9-TC-10) — diagnosed in C9, outside this cycle's fix list; still open.
- **Atomic mint** (partial unique index / advisory lock) — additive migration per AGENTS.md, applied outside development.
