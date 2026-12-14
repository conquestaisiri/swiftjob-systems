# C11_06 — Technical-check verification (Windows gates, token lifecycle, PreChecks)

**Date:** 2026-12-14 · **Mode:** read-only source audit · **Checker binary:** not run, not installed, not downloaded (no R2/production access) · **HEAD:** `edc473d`

## Scope and method

Verify, against current HEAD: Windows gates at token/download/start/report including checker-UA acceptance and macOS rejection; report Windows-OS check ordering vs consume; `harness.mjs` UA; `PreChecks` 409-completed branch, early Windows-required notice, typing early-finish guard, passage scroll rect math, and contrast; `buildMacTool` removal with no dangling imports; token lifecycle (30-minute download TTL, 10-minute start window, one-use, completed-final, terminal-status `Rejected`/`Hired` blocks at mint/start/report). Baseline: `C10_06_TECHCHECK.md` (post-`c58140f` changes re-diffed: `6386f4a`/`9eb6a61`).

Verification is source trace plus locally computed contrast ratios. The regression suite was **deliberately not re-run**: it rewrites `AUDIT/evidence/techcheck-regression.json` (`techcheck-regression.mjs:635`) and the generated worker bundle (`harness.mjs:17-22`), which conflicts with this audit's write-only constraint — and the checker binary must not be run in any case. The committed evidence JSON (39 PASS) is therefore cited only as stale-provenance corroboration (§4), not as execution proof for this cycle.

## Verdict summary

| # | Item | Verdict |
|---|---|---|
| 1 | Windows gate at token issuance | **PASS** |
| 2 | Windows gate at download (+ checker-UA rejection there) | **PASS** |
| 3 | Windows/checker gate at start + report (checker-UA acceptance) | **PASS** |
| 4 | macOS rejection (UA, client hints, `?platform=macos`) | **PASS** (ordering nuance §2) |
| 5 | Report Windows-OS check before consume | **PASS** |
| 6 | `harness.mjs` default UA | **PASS** source / **PARTIAL** coverage (not re-run, §4) |
| 7 | `PreChecks` 409-completed polling branch | **PASS** |
| 8 | Early Windows-required notice | **PARTIAL** (PreChecks + portal pass; desktop intro still conditional, §6) |
| 9 | Typing early-finish guard | **PASS** (fixed since C10) |
| 10 | Passage scroll rect math | **PASS** (fixed since C10; ~15–25px bias note, §7) |
| 11a | Typing contrast | **PASS** (measured) |
| 11b | Expiry-note contrast (`#8a948c`, PreChecks) | **FAIL** P3 (3.03:1, §7) |
| 12 | `buildMacTool` gone, no dangling imports | **PASS** function/imports; **PARTIAL** dead plumbing remains (§8) |
| 13 | Token lifecycle: 30m / 10m / one-use / completed-final | **PASS** (sequential flow; concurrency residual §9) |
| 14 | Terminal-status blocks at mint/start/report | **PASS** (download-route residual §9) |

No P0/P1 defect found in the scoped hardening. Everything in the C10 fix list that landed (`6386f4a`) verifies in current source: scroll rect math, empty-typing guard, `buildMacTool` body deletion, portal Windows copy. Remaining work is negative-path test coverage, one conditional intro copy, dead platform plumbing, one contrast one-liner, and the download-route terminal recheck — all in FIXABLE_NOW.

---

## 1. Windows gates at token/download/start/report — PASS

Helpers (`workers-api/src/index.ts:1569-1608`, source-traced):

- `WINDOWS_CHECKER_USER_AGENT = "SwiftJobWindowsChecker/1.0"` (`:1569`, exact-string compare).
- `hasMobileClientHint` (`:1573-1577`): rejects `sec-ch-ua-mobile: ?1`, or any present `sec-ch-ua-platform` not matching `/windows/i`.
- `isWindowsBrowserUserAgent` (`:1579-1582`): non-empty, no mobile UA token (`MOBILE_CLIENT_RE`, `:1570-1571`), must match `/Windows NT/i`.
- `isWindowsBrowserRequest` (`:1584-1589`) — browser-only — gates **token** (`:1634`) and **download** (`:1734`).
- `isWindowsCheckerRequest` (`:1591-1595`) = `!mobileHint && (UA === checker UA || Windows browser UA)` — gates **start** (`:1682`) and **report** (`:1836`).
- Uniform rejection `403 {ok:false, code:"windows_pc_required", …}` + `no-store` (`:1597-1608`). The spoofability disclaimer (`:1561-1568`) remains accurate: UA/hints are a strict client gate, not attestation; the application-bound one-time token is the authority.

Placement (no state mutation on rejection):

- **Token** (`:1625-1678`): gate at `:1634` before ownership verify (`:1638`) and mint (`:1645-1650`). The checker UA alone fails here (no `Windows NT`) — correct, the browser must mint.
- **Start** (`:1680-1700`): gate first (`:1682`), before `techCheckService.start` (`:1683`). A rejected call cannot set `__swiftjobStartedAt` or move the 10-minute deadline.
- **Download** (`:1732-1824`): browser gate first (`:1734`), before token validity (`:1735`) and any R2 read (`:1751`). Checker UA → 403, no bundle bytes served. Hash-pinned assembly untouched (`:1772-1817`).
- **Report** (`:1834-1968`): gate first (`:1836`), before body parse (`:1837`) and consume (`:1902`). A rejected UA does not burn the token.
- **Checker contract**: the generated batch sets `-UserAgent 'SwiftJobWindowsChecker/1.0'` on both start (`techcheckPackage.ts:247`) and submit (`:264`) — the only two `Invoke-RestMethod` calls in the batch (grep-verified); `collect` is local CIM. Exact match with the server comparison.
- **Ungated reads unchanged**: `application-status` (`:1702`) and `status/:token` (`:1970`, fields enumerated explicitly `:1978-1987`) have no Windows gate. The 409-completed fix (§5) depends on `application-status` staying readable; posture should be documented as intentional (carried residual).

## 2. macOS rejection — PASS

- macOS UA fails `isWindowsBrowserUserAgent` (no `Windows NT`) and the exact checker-UA compare, so all four gated routes return 403 before any mint/download/start/consume. Mobile client hints reject even a spoofed Windows/checker UA (`:1592`, `1573-1577`).
- `GET /download/:token?platform=macos` → `windowsPcRequiredResponse` 403 at `:1746-1748`, reached only after the browser gate and token validity (`valid && !used`, `:1736`) — so an *invalid/used* token with `?platform=macos` returns 410, not 403 (no information leak; ordering note only). Any other value (`windows`, empty, garbage, case variants) falls through to the Windows ZIP — safe because the browser-UA gate has already established a Windows browser.
- Client side: `downloadTool` refuses non-Windows before minting (`PreChecks.tsx:230-235`), the download button renders only for `platform === "windows"` (`:654-687`), and the client always sends `?platform=windows` (`:244-245`).

## 3. Report Windows-OS check before consume — PASS

Order in `POST /report/:token`: checker gate (`:1836`) → body parse (`:1837`) → allow-list + trim/length caps (`:1846-1887`) → `isUsableTechCheckReport` (`:1888-1894`; non-empty `os` plus `cpu` or `ramGB>0`, `techcheck.ts:81-96`) → **`/windows/i` test on `specs.os` (`:1895-1901`, 400)** → `consumeWithReport` (`:1902-1905`). A non-Windows `os` report is therefore neither stored nor does it consume the token — a corrected retry inside the window still works. Caveats (minor, carried): (a) the Windows-OS test lives only in the route, not in `isUsableTechCheckReport`/`consumeWithReport` — today the route is the sole caller of `consumeWithReport` (grep-verified), so the check is effective; legacy pre-gate macOS rows would still read as "completed" in `getApplicationStatus` (`techcheck.ts:126-138`); (b) substring on self-asserted `os` is friction, not attestation (documented `:1565-1568`); (c) error shape is plain `{error}` 400 without `code:"windows_pc_required"` — behaviour-safe for the batch submit path, parity fix queued (FIXABLE_NOW #5).

## 4. `harness.mjs` UA — PASS (source) / PARTIAL (coverage, not re-run)

- `AUDIT/runtime/harness.mjs:49` defaults every request to a Windows Chrome UA; per-request `headers` still override (`Object.assign`, `:60`). CI runs the suite at `.github/workflows/ci-cd.yml:54`.
- **Not re-run this cycle** (write constraint, see Scope). The committed `AUDIT/evidence/techcheck-regression.json` shows 39/39 PASS with check names matching the current script, but the file was last committed in `45b57d4` (pre-gate) — cite it as corroboration only. The relevant code paths it exercises (token mint, download 410/503, start idempotency, one-use, expiry) are unchanged in behaviour since C10's verified run except the three `6386f4a` edits traced in §7/§8, none of which the suite asserts.
- **Masking caveat (unchanged from C10):** the default *browser* UA satisfies start/report through the browser branch of `isWindowsCheckerRequest`, so the suite still never exercises the exact checker-UA branch (`:1594` first clause), any mobile-hint branch, or any rejection. Grep of `techcheck-regression.mjs` finds no `SwiftJobWindowsChecker`, `Macintosh`, `sec-ch-*`, or `windows_pc_required` assertion — the only `headers:` override is a cf-ip at `:540`. The harness fix keeps CI green without proving the gates reject anything. Fix in FIXABLE_NOW #1.

## 5. `PreChecks` 409-completed — PASS

End-to-end source trace, unchanged from C10 and still correct:

1. Server: completed usable report → `TechCheckAlreadyCompletedError` (`techcheck.ts:174-184`) → `409 {ok:false, completed:true}` (`index.ts:1659-1664`); no token minted.
2. Client `issueToken` (`PreChecks.tsx:197-206`, before the `inProgress` branch `:207-213`): `token=null`, `downloaded=true`, `toolRunState="waiting"`, error cleared, returns `null` — no throw.
3. `downloadTool` (`:239-243`) closes the pre-opened popup and returns cleanly.
4. Poll effect (`:256-332`) re-runs on `downloaded`/`token` change; with `token===null` it polls `POST /application-status` (`:267-281`), receives `status:"completed"` + specs, hits the verified path (`:288-296`) → auto-advance (`:439-448`).
5. `data.completed` is checked before the generic `!res.ok` throw (`:214-215`); the running-state button disable (`:659`) prevents clobbering a live run.

Coverage caveat: the suite's PreChecks source assertions (`techcheck-regression.mjs:383-408`) do not assert the `data.completed` branch — source-trace-verified only (FIXABLE_NOW #1).

## 6. Early Windows-required notice — PARTIAL

Done:

- `PreChecks` top-of-card alert on every stage (`PreChecks.tsx:512-522`, `platform !== "windows"`, `role="alert"`): “must be downloaded and completed on a Windows PC… return to your applications”. Platform classification (`:145-150`) treats macOS/other — including iPad desktop-UA — as non-Windows. Contrast of the alert text `#8a4a25` on card white (`index.css:2928-2936`) = **6.80:1** (§7 method).
- Portal next-step panel now opens “On your Windows PC, confirm…” (`CandidateApplications.tsx:526`).
- `AssessmentPage` non-desktop guard message (`:492`) and mobile intro branch (`:757`) state the Windows-PC requirement explicitly.

Not done (desktop intro path — the path a macOS desktop takes):

- Intro blurb (`AssessmentPage.tsx:725-726`): “…confirm that your connection, browser, and computer are ready…” — no Windows mention.
- Intro note (`:843`): “**On Windows**, the checker runs first…” — conditional phrasing implying a non-Windows path that does not exist.
- `PreChecks` lead (`PreChecks.tsx:507-510`) likewise omits Windows (covered by the alert below it).

Net: a macOS candidate sees the requirement at the portal panel, then not on the desktop intro, then again from the first `PreChecks` render. Copy-only fix queued (FIXABLE_NOW #2).

## 7. Typing: early-finish guard + scroll rect math + contrast

**7a. Early-finish guard — PASS (fixed since C10).** The button is now `disabled={!typedStartedAt || typed.trim().length === 0}` (`PreChecks.tsx:871`), closing the C10 empty-click edge (0 WPM / 0% / 60s fallback at `:389-394` is now unreachable from the button; the timer path at `:360-369` requires `typedStartedAt`). Scoring clamps elapsed to `[1,60]`s (`:387-402`); `typingDone` guards in `onType` (`:404-408`) and `finishTyping` (`:388`) plus the ref guard in `completeTechnicalCheck` (`:420-436`) prevent double-completion. Residual triviality: whitespace-only input keeps the button disabled but the 60s timer still auto-submits — acceptable, not a loophole.

**7b. Passage scroll — PASS (fixed since C10).** The effect (`:410-418`) now uses rect-delta math, exactly the preferred C10 prescription:

```ts
const boxRect = box.getBoundingClientRect();
const curRect = cur.getBoundingClientRect();
box.scrollTop += curRect.top - boxRect.top - box.clientHeight / 2;
```

This is origin-independent — no positioned ancestor is needed, removing the `offsetTop` flaw. Both rects are snapshotted before assignment, so the delta is consistent; the browser clamps out-of-range results; end-of-passage (no `cur` span, `:824`) correctly no-ops. Bias note: `boxRect.top` is the border-box top while `clientHeight` excludes the 1px border + 14px top padding (`:801-812`), and the formula centres the character's *top edge* rather than its centre — a combined ≲25px offset inside the 120px box. The current character stays visible; cosmetic only.

**7c. Contrast — typing PASS; one PreChecks residual FAIL.** Ratios computed locally (WCAG relative luminance) from committed hex values against their actual backgrounds (card `#fff`, `index.css:2928-2936`; passage/panel `#fbfbf8`, `PreChecks.tsx:635,806`):

| Pair | Ratio | AA (4.5:1) |
|---|---|---|
| Todo char `#5f6e63` on `#fbfbf8` (`:835`) | 5.20:1 | pass |
| Typing hint `#5f6e63` on `#fff` (`:863`) | 5.39:1 | pass |
| Current char `#1f2a24` on `#ffe9a8` (`:828-835`) | 12.35:1 | pass |
| Bad char `#1f2a24` on `#ffd9d9` (`:831-835`) | 11.43:1 | pass |
| Disclosure/status `#66706a` on `#fbfbf8` (`:646,704`) | 4.95:1 | pass |
| Windows-required alert `#8a4a25` on `#fff` (`:515,682,765`) | 6.80:1 | pass |
| Error text `#c43b3b` on `#fff` (`:759`) | 5.20:1 | pass |
| **Expiry note `#8a948c` on `#fbfbf8`, 11.5px (`:691`)** | **3.03:1** | **fail** |

The expiry note (“Start the checker by …” / installation-window countdown) carries deadline information at 11.5px in the one remaining `#8a948c` colour. One-line fix queued (FIXABLE_NOW #4).

## 8. `buildMacTool` / dead macOS plumbing — PASS (function) / PARTIAL (plumbing)

- **Function truly gone:** `git diff c58140f..HEAD` shows the 29-line `buildMacTool` export deleted from `workers-api/src/services/techcheck.ts`, replaced by the comment at `:344`. Grep for `buildMacTool` across `workers-api/src`, the frontend `src/`, and `AUDIT/runtime/`: **zero matches** (only historical audit markdowns mention it).
- **No dangling imports:** `index.ts` imports only the `TechPlatform` *type* from `./services/techcheck` (`:39`) and the Windows batch builders from `./services/techcheckPackage` (`:48-51`). Nothing references the deleted generator; the regression source check (`techcheck-regression.mjs:211`) still asserts no `buildWindowsTool(`.
- **Dead plumbing remains** (C9-TC-07 remainder): exported `TechPlatform = "windows" | "macos"` (`techcheck.ts:342`) used solely by `detectToolPlatform` (`index.ts:1557-1559`), whose `"macos"` branch is unreachable because the token gate (`:1634`) precedes both mint and the `platform` field computation (`:1647-1648`, always `"windows"` for issued tokens); submit-time derivation `platform: /mac/i.test(checkedOs) ? "macos" : "windows"` (`index.ts:1316`) can only label legacy pre-gate rows; stale header comment “embedded in the single-file Windows executable **or macOS .command**” (`techcheck.ts:6-8`). The frontend `platform: "windows" | "macos" | "other"` (`PreChecks.tsx:26,145-150`) is *live* client guard classification, not dead code — leave it. Cleanup queued (FIXABLE_NOW #3); do not re-wire a macOS path under it.

## 9. Token lifecycle — PASS (sequential flow)

Constants: `DOWNLOAD_TTL_MS = 30min` (`techcheck.ts:10`), `INSTALL_WINDOW_MS = 10min` (`:11`, exported).

- **30-minute download TTL:** `issueToken` inserts `expires_at = now + 30m` hashed (`:201-209`; `crypto.getRandomValues` 24-byte/48-hex tokens, `:14-18`, SHA-256 at rest `:19-27`). Download requires `valid && !used` (`index.ts:1736`, `getStatus` `techcheck.ts:282-289`) and does **not** consume — repeatable until used/expired by design.
- **10-minute start window:** first `start` atomically sets `__swiftjobStartedAt` and `expires_at = now + 10m` only when unset (`:236-256`); retries return the original timestamps unchanged (idempotent, deadline cannot be extended). Start after the 30m TTL (unstarted) or after the window finds no row → 410 (`index.ts:1684-1690`).
- **One-use:** `consumeWithReport` requires `used_at IS NULL AND startedAt IS NOT NULL AND expires_at > now()` in a single atomic `UPDATE … RETURNING` that sets `used_at` (`:319-331`). Report-before-start, duplicate, and late reports all return 410 at the route (`index.ts:1906-1912`) without storing specs. The stored `__swiftjobStartedAt` is stripped from every client-visible report (`publicSystemReport`, `:72-79`).
- **Completed-final:** mint is refused when any used row holds a usable report (`:174-184` → 409 `completed`, §5); a used token can never be re-consumed; `getApplicationStatus` searches *all* rows for a completed usable report before falling back to the latest row (`:126-148`), so an expired later token cannot mask the completed state.
- **Active-run guard:** mint refuses while an unexpired started-but-unused token exists (`:185-193` → 409 `inProgress`, `index.ts:1652-1658`; client handles at `PreChecks.tsx:207-213`). A new mint retires outstanding unused tokens (`:196-200`) — one live tool at a time, sequentially.
- **Terminal-status blocks (`Rejected`/`Hired`, set at `:60-63`):** mint fails closed on missing application or terminal status (`:159-171` → `TechCheckNotAvailableError` → 403, `index.ts:1666-1672`); `start` re-checks before its UPDATE (`:225-235` → null → 410); `consumeWithReport` re-checks before its UPDATE (`:308-318` → null → 410). **PASS at mint/start/report as scoped.**
- Residuals (pre-existing, not scoped failures): (a) the **download** route does not re-check terminal status — a token minted before a Rejection/Hiring can still fetch the bundle until expiry (start/report then 410, so no completion and no specs leak; bundle-only disclosure, C9-TC-10) — fix queued (FIXABLE_NOW #6); (b) mint is check-then-insert without a transaction/lock (`:174-208`), so simultaneous same-owner mint requests could in principle leave two live tokens whose reports race — needs an atomic-mint migration/lock, excluded below; (c) `status`/`application-status`/`upload` reads remain ungated by design (§1).

## FIXABLE_NOW

Exact, not-applied edits (code/copy/test only; no migration, no checker rebuild, no binary execution).

1. **Add negative-gate regression coverage (closes §1/§4/§5 caveats).** In `AUDIT/runtime/techcheck-regression.mjs` (per-request `headers` override already works, `harness.mjs:60`):
   - Define `MAC_UA`, `WINDOWS_BROWSER_UA`, and `CHECKER_UA = 'SwiftJobWindowsChecker/1.0'` near the top.
   - Token POST with `user-agent: MAC_UA` → 403 + `code:"windows_pc_required"`; with Windows UA + `sec-ch-ua-platform: '"Android"'` → 403; with `user-agent: ''` → 403.
   - Download of a valid token with `user-agent: CHECKER_UA` → 403; download `?platform=macos` with Windows UA → 403.
   - Start + report a fresh token with `user-agent: CHECKER_UA` → 200/200 (proves the exact checker-UA branch, not the browser fallback); started token + checker UA + body `{...reportA, os:'macOS 15'}` → 400 and token **not** consumed (follow with a valid Windows report → 200).
   - Assert the generated batch contains `-UserAgent 'SwiftJobWindowsChecker/1.0'` twice (extends `:144-161`); assert PreChecks source matches `/data\.completed/`, `/disabled=\{!typedStartedAt/`, and `/getBoundingClientRect/`.
   - Re-run from the main session (this audit did not, per its write constraint); expect 39 + new checks PASS.
2. **State “Windows PC required” on the desktop intro (completes §6).** Copy-only in `AssessmentPage.tsx`: tech-pending blurb (`:725-726`) append “This check must be downloaded and completed on a Windows PC — please open this page on a Windows computer to continue.”; note (`:843`) replace “On Windows, the checker runs first…” with “This check runs on a Windows PC: the checker runs first, then opens a separate installer for you to review. Your report is sent only after the installer completes.” Portal panel (`CandidateApplications.tsx:526`) and PreChecks alert already state it — do not duplicate there.
3. **Delete dead macOS plumbing remainder (§8).** In `workers-api/src/services/techcheck.ts`: remove `export type TechPlatform` (`:342`) and fix the header comment (`:6-8`) to Windows-only. In `workers-api/src/index.ts`: remove the `type TechPlatform` import (`:39`) and `detectToolPlatform` (`:1557-1559`); hardcode `platform: "windows"` in the token response (`:1647-1648`); set submit-time `platform: "windows"` (`:1316`). Verify `grep -r "buildMacTool\|TechPlatform\|detectToolPlatform" workers-api/src artifacts/swiftjob-systems/src AUDIT/runtime` returns nothing, then run both typechecks + the techcheck regression (main session).
4. **Expiry-note contrast (§7c).** `PreChecks.tsx:691`: `#8a948c` → `#5f6e63` (5.20:1 on `#fbfbf8`, matches the typing hint). One line.
5. **Normalise report Windows-OS error shape (§3c, optional).** At `index.ts:1895-1901` return `{ ok:false, code:"windows_pc_required", error:"…" }`, keeping status 400 so batch submit semantics are unchanged.
6. **Re-check terminal status on download (§9 residual a, low).** Extend `techCheckService.getStatus` to also return the row's `application_id` as an internal field (the status route enumerates fields explicitly at `index.ts:1978-1987`, so it is not leaked), then in the download route (`:1735-1745`) return the generic 410 when the application is `Rejected`/`Hired`/missing — matching start/consume without revealing status to the token holder. Bundle-disclosure-only today; no completion is possible either way.

### Explicitly not fixable now

- **Atomic mint** (transaction/advisory lock/partial unique index) — additive migration per AGENTS.md, applied outside development (§9 residual b).
- **Cryptographic device/installer attestation or checker signing/repackaging** — requires checker redesign + key management; the spoofable-UA posture is documented at `index.ts:1561-1568`. Never run/install the checker to “test” without explicit instruction.
- **Ungated status-read posture** (§1) — intentional cross-device polling; widening the gate to reads would break the 409-completed resume path. Document, don't widen.
- **Re-running the regression suite / refreshing committed evidence provenance** — main-session execution step (FIXABLE_NOW #1/#3); this audit was write-constrained to the two audit files.
