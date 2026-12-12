# Cycle 4 — C4-10 Content Re-verification (after Cycle3 coordinator + H10 fixes, vs CYCLE3_10_CONTENT C3-10-1..C3-10-4)

- **Date:** 2026-12-12 · **Mode:** READ-ONLY (no source edits; this file is the only output)
- **Source audited:** `AUDIT/2026-12-12/CYCLE3_10_CONTENT.md` §3 / FIXABLE_NOW C3-10-1..C3-10-4 (residuals of C2-2, C2-5, C2-8)
- **Standard:** `AGENTS.md` — never invent compensation, client names, licences, benefits, or guarantees; tools only when verified.

## VERDICT: PARTIALLY FIXED — 3 of 4 C3 items fully FIXED, 1 PARTIAL (live default fixed, DB purge entry missing)

FIXED: C3-10-1 `llms.txt` neutral geography, C3-10-2 Landing qualified promise, C3-10-3 `jobs.ts` People Partner variants.
PARTIAL: C3-10-4 referrals "work from anywhere" — gone from **live code defaults** in both files, but there is **no `OLD_TO_NEW_CONTENT` purge entry for the exact former `workTypeLabel` string**, so stored DB rows/overrides holding it are not exact-match-upgraded (see §1.4). This contradicts the brief's assumption that purge literals for that phrase remain; the only surviving "anywhere" token in `referrals.ts` is a different purge string at `:78`.

Neutralizer dry-run re-run: exit 0, **0 changes** (expected/idempotent, §2). Encoding check: **PASS** (exit 0).

---

## 1. FIXED / STILL-BROKEN table (C3-10-1..C3-10-4 + tooling)

| C3 item | Status | Evidence (current file:line) |
|---|---|---|
| **C3-10-1 `llms.txt` geography** (was C2-2) | **FIXED** | `artifacts/swiftjob-systems/public/llms.txt:3` now: *"…Candidates browse real remote openings (support, admin, tech, data and more, **across time zones**), apply free, and track their application in one place…"* — the four-country clause (*"mainly for employers in the US, UK, Canada and Ireland"*) is deleted. Scoped greps in `llms.txt`: `US, UK\|Canada\|Ireland` = 0 and `United States\|United Kingdom\|\bUS\b\|\bUK\b\|Canada\|Ireland\|Irish\|Canadian\|British` = 0; `BPO\|guaranteed\|affiliated\|staffing partner` (case-insensitive) = 0. Geography now matches the neutral Landing/Careers stance; `:15` still directs agents to the public pages as authoritative. |
| **C3-10-2 Landing post-start support** (was C2-5) | **FIXED** (line drift: not `:449`) | Old unqualified *"Support that continues after the start date"* = **0** in `LandingPage.tsx`. Qualified replacement present verbatim at **`LandingPage.tsx:499-500`**: *"Ongoing support after the start date, as agreed with your team"* (employer bullet list, C3-10-2 option 1). Note: brief cited `:449`; in the current file `:449` is a `style={{ display: "block", … }}` prop in the category-card block — lines shifted under interim edits, the qualified text itself is at `:499-500`. |
| **C3-10-3 `jobs.ts` People Partner variants** (was C2-8 residual) | **FIXED** | Scoped grep `People Partner` in `artifacts/swiftjob-systems/src/data/jobs.ts` = **0** (all variants, case-insensitive); also `Dedicated.*Partner\|SwiftJob People` = 0. The three C3 residuals (`Dedicated SwiftJob People Partner for ongoing support` ×2, `…for support and guidance`) are gone. Broader `Partner` (case-insensitive) in `jobs.ts` = 4 ordinary uses only (`:3232` "partner with engineers", `:4678` "partner closely with product and engineering", `:4878`/`:5016` "strategic partner") — not the named-support-role entitlement. Repo-wide, the exact literal survives only as a purge/removal key in `artifacts/swiftjob-systems/scripts/neutralize-templated-jobs.mjs:35` (`REMOVE_TEMPLATED`, not live copy) and in excluded `AUDIT/` evidence captures. |
| **C3-10-4 referrals "work from anywhere"** | **PARTIAL — live defaults FIXED, purge coverage STILL-BROKEN** | Live defaults: `workers-api/src/services/referrals.ts:30` `workTypeLabel: "100% remote"` and `artifacts/swiftjob-systems/src/pages/ReferralPage.tsx:436` fallback `{content.workTypeLabel \|\| "100% remote"}`. Exact phrase `work from anywhere` (case-insensitive) = **0** in both files — live defaults *and* purge map. The sole `anywhere` token in `referrals.ts` is `:78`, **inside `OLD_TO_NEW_CONTENT.companyBody.old[0]`** (*"…real work they can do from a laptop anywhere…"*, the staffing/BPO purge variant) — purge-only, not a live default (clean default at `:28` has no "anywhere"); C3's other purge literals also remain purge-only (`:65` "guaranteed pay", `:78` "staffing and BPO partner"). **Gap:** `OLD_TO_NEW_CONTENT.workTypeLabel` (`referrals.ts:83-86`) lists only `old: ["Any location · remote or in-person"]` → `next: "100% remote"`. It does **not** list the former live default `"100% remote · work from anywhere"`, and both upgrade paths are exact-match only (`repositories.ts:955-974` `WHERE key = ? AND body = <oldVariant>`; `referrals.ts:142-152` `mapping.old.includes(value)`, applied at `:479-499`). So any stored global row or per-referral override still holding that exact string survives the upgrade and renders via `ReferralPage.tsx:436` (`content.workTypeLabel` wins over the fallback). Live DB state is not verifiable from the repo. |
| **Neutralizer dry-run** | **PASS (idempotent)** | `node artifacts/swiftjob-systems/scripts/neutralize-templated-jobs.mjs --dry-run` → exit 0, **0 changes** (§2). Script scope unchanged (templated blocks + explicit tool removals; compensation never edited). |
| **Encoding check** | **PASS** | `node scripts/check-encoding.mjs` → exit 0, "no mojibake or BOM found" (§2). |

### Out-of-scope residual found by the `anywhere` sweep (not counted against C3-10-4)

- `artifacts/swiftjob-systems/src/data/jobs.ts:4654` (bespoke transcription-role benefits): *"Work from anywhere with a reliable connection"* still present. This is outside the brief's scoped files (`referrals.ts` / `ReferralPage.tsx`) and outside the neutralizer's templated-only scope, so the 0-change dry-run does not reach it — but it is the same eligibility-adjacent phrasing class; see FIXABLE_NOW C4-10-2.
- Old phrase also survives in excluded evidence captures only: `AUDIT/email-previews/{contact-dark,contact-light,synthetic-1}.html` ("100% remote roles · work from anywhere") — captures, not live defaults.

---

## 2. Neutralizer dry-run + encoding (executed)

```
$ node artifacts/swiftjob-systems/scripts/neutralize-templated-jobs.mjs --dry-run   → exit 0
DRY-RUN (no write) …/artifacts/swiftjob-systems/src/data/jobs.ts
roles scanned: 95; templated (shared benefits): 52; bespoke: 43
benefits arrays changed: 0; roles changed: 0; total arrays changed: 0
  remote variants expanded (Remote roles): 0; kept (non-Remote): 0; duplicate items deduped: 0
softwareTools entries removed: 0
compensation lines: 95 (27 distinct; owner-verify, unchanged: PASS)

$ node scripts/check-encoding.mjs   → exit 0
Encoding check passed: no mojibake or BOM found.
```

Interpretation: 0 changes remains the expected idempotent result and is **not** evidence of bespoke cleanliness — `jobs.ts:4654` (above) is bespoke (43 bespoke roles) and outside the script's templated-block scope. Compensation bands remain owner-verify by design (95 lines / 27 distinct, unchanged).

---

## 3. FIXABLE_NOW (Cycle 4 — copy/code-only unless stated)

| # | Location | Replace with / action |
|---|---|---|
| C4-10-1 | `workers-api/src/services/referrals.ts:83-86` (`workTypeLabel.old`) | Add `"100% remote · work from anywhere"` to the `old` array (`next` is already `DEFAULT_REFERRAL_CONTENT.workTypeLabel` = `"100% remote"`), so stored global rows (`upgradeContentAll`, `referrals.ts:484`) and per-referral overrides (`upgradeLegacyContentValues`, `:495-498`) exact-match-upgrade to the neutral label. Keep the `:65` / `:78` purge literals until live DB rows/overrides are confirmed clean. After deploy, verify no stored `workTypeLabel` still equals the old string (not verifiable from repo). |
| C4-10-2 | `artifacts/swiftjob-systems/src/data/jobs.ts:4654` (optional, low; outside C3 scope) | *"Work from anywhere with a reliable connection"* → neutral *"Remote work with a reliable connection"* (or verify per-role eligibility first) to match the Landing/Careers/llms stance. Note: neutralizer will not do this (bespoke block). |

**Not fixable by copy alone (unchanged from C3):** fallback compensation bands (95 roles / 27 distinct — verify per live role or omit from fallback; neutralizer never edits them); confirming live referral DB content/overrides (depends on C4-10-1 landing + a deploy-time check); populating per-role `region`/eligibility so any geographic claim becomes verifiable. Do **not** delete the `OLD_TO_NEW_CONTENT` purge literals (`referrals.ts:65`, `:78`) or the neutralizer's `REMOVE_TEMPLATED` literal (`neutralize-templated-jobs.mjs:35`) until stored rows are confirmed clean — deleting them now would break exact-match upgrades.

## 4. Method

- Read `CYCLE3_10_CONTENT.md` in full; grep-verified C3-10-1..C3-10-4 in the live paths (`public/llms.txt`, `src/pages/LandingPage.tsx`, `src/data/jobs.ts`, `workers-api/src/services/referrals.ts`, `workers-api/src/repositories.ts:955-974`, `src/pages/ReferralPage.tsx`, `scripts/neutralize-templated-jobs.mjs:35`), case-insensitive where noted, excluding `AUDIT/`/`PLAN/` evidence captures except where explicitly flagged.
- Ran `node artifacts/swiftjob-systems/scripts/neutralize-templated-jobs.mjs --dry-run` (exit 0, 0 changes; no write) and `node scripts/check-encoding.mjs` (exit 0). No source files modified.
