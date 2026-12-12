# Cycle 3 — C3-10 Content Re-verification (after G7/G10, vs CYCLE2_10_CONTENT C2-1..C2-8)

- **Date:** 2026-12-12 · **Mode:** READ-ONLY (no source edits; this file is the only output)
- **Source audited:** `AUDIT/2026-12-12/CYCLE2_10_CONTENT.md` §1 / FIXABLE_NOW C2-1..C2-8
- **Standard:** `AGENTS.md` — never invent compensation, client names, licences, benefits, or guarantees; tools only when verified.

## VERDICT: PARTIALLY FIXED — 5 of 8 C2 items FIXED, 2 STILL-BROKEN, 1 PARTIAL

FIXED: C2-1 Landing geography, C2-3 Careers meta, C2-4 Careers "Worldwide" stat, C2-6 Careers soft promise, C2-7 referral upgrade trigger/overrides (exact-match only). Bonus: JobPage EEO employer-identity copy (C2 §1 owner-decision item) is now platform-accurate.
STILL-BROKEN: C2-2 `llms.txt` four-country claim (now contradicts the neutral Landing/Careers wording), C2-5 Landing "Support that continues after the start date".
PARTIAL: C2-8 — the three exact C2 bespoke strings are gone from `jobs.ts` (literal `Dedicated People Partner` = 0), but 3 semantic variants remain as `Dedicated SwiftJob People Partner…` (`jobs.ts:4857,4929,5067`), which a literal grep for the C2 strings misses.

Neutralizer dry-run re-run: exit 0, **0 changes** (expected/idempotent, see §2). Encoding check: **PASS** (exit 0).

---

## 1. FIXED / STILL-BROKEN table (C2-1..C2-8)

| C2 item | Status | Evidence (current file:line) |
|---|---|---|
| **C2-1 Landing geography** | **FIXED** | `LandingPage.tsx:241-242` now verbatim the C2 replacement: *"Browse real remote roles in support, admin, tech and more. Free for candidates: we never ask candidates for money at any stage."* Scoped grep `Ireland\|Canada\|US, UK` in `LandingPage.tsx` = 0. |
| **C2-2 `llms.txt` geography** | **STILL-BROKEN** | `artifacts/swiftjob-systems/public/llms.txt:3` unchanged: *"…real remote openings (support, admin, tech, data and more, **mainly for employers in the US, UK, Canada and Ireland**), apply free…"*. This now **contradicts** the neutral Landing (`:241-242`) and Careers (`:289`) wording — the crawler/LLM-facing copy is the only place still asserting the four-country employer claim, and `llms.txt:13-15` directs agents to treat the public pages as authoritative. No BPO/guaranteed/affiliated in `llms.txt` (grep = 0). |
| **C2-3 CareersPage meta employer claim** | **FIXED** | `CareersPage.tsx:257` now verbatim the C2 replacement: *"Explore open remote roles on SwiftJob across customer support, virtual assistance, data, IT, finance, and marketing — each listing states its hours, arrangement, and pay."* Scoped grep for `positions at SwiftJob` / `transparent pay` in `src` = 0. |
| **C2-4 CareersPage "Worldwide" stat** | **FIXED** | `CareersPage.tsx:289` now `<strong>Remote</strong> across time zones` (third hero stat, alongside `100% remote` at `:285`). Scoped grep `Worldwide` in `artifacts/swiftjob-systems/src` = 0. Wording is neutral on eligibility (it describes arrangement, not who may apply). |
| **C2-5 Landing "Support that continues…"** | **STILL-BROKEN** | `LandingPage.tsx:449` unchanged: *"Support that continues after the start date"* (employer bullet list `:442-451`). No defined post-start service behind it; neither C2-5 replacement option ("…as agreed with your team" / delete) was applied. |
| **C2-6 CareersPage soft promise** | **FIXED** | `CareersPage.tsx:590` now verbatim the C2 replacement: *"A reliable laptop or desktop, a stable internet connection, and the ability to work the hours listed. **Any additional tools or training for the role are confirmed before you start.**"* Old string *"Everything else is provided and explained during onboarding"* = 0 in `src`. |
| **C2-7 Referral migration trigger + overrides** | **FIXED (code)** | `getContentForReferral` (`workers-api/src/services/referrals.ts:493-499`) now calls `this.getContent()` (`:479-486`), which runs `seedContentIfAbsent` + `upgradeContentAll(OLD_TO_NEW_CONTENT)` before reading — so the public route (`workers-api/src/index.ts:3477`, `GET /api/referrals/:code`) and email sends (`referrals.ts:580`, `:717`) can no longer render a pre-upgrade global row. Per-referral overrides are upgraded on read by `upgradeLegacyContentValues` (`referrals.ts:142-152`): `mapping.old.includes(value)` — **exact match only**, admin-authored values untouched, then spread over global (`:498`). Repository upgrade is likewise exact (`workers-api/src/repositories.ts:955-974`: `WHERE key = ? AND body = <oldVariant>`). Caveats: override upgrade is in-memory on read (not persisted back); OLD purge-key literals deliberately retained at `referrals.ts:65` ("guaranteed pay") and `:78` ("staffing and BPO partner") — not live defaults (clean default at `:28`). Do not delete those literals until live DB rows/overrides are confirmed clean (not verifiable from repo). |
| **C2-8 `jobs.ts` bespoke People Partner variants** | **PARTIAL — exact strings FIXED, semantic variants STILL-BROKEN** | Literal grep `Dedicated People Partner` in `jobs.ts` = **0**; the three C2-listed strings (`…for support`, `…support`, `…and ongoing coaching`) are removed (visible as deletions in `git diff`). **But** broader grep `People Partner` in `jobs.ts` = **3**: `:4857` *"Dedicated SwiftJob People Partner for ongoing support"*, `:4929` (same), `:5067` *"Dedicated SwiftJob People Partner for support and guidance"*. These pre-existing bespoke variants were missed by both C2's exact-match list and the brief's literal string — same unverified entitlement class (a named support role asserted per-role). Verify per role or delete. |

### Geography consistency (Landing / Careers / llms) — cross-page check

- **LandingPage:** neutral — no country list, no "Worldwide" (grep = 0, §C2-1). Category copy uses "across time zones" (`LandingPage.tsx:31`), arrangement language only.
- **CareersPage:** neutral — `Remote across time zones` (`:289`); scoped grep for country names = 0. FAQ `:578` *"…wherever the listing permits, with hours agreed before you start"* is eligibility-hedged correctly.
- **llms.txt:** outlier — still the four-country claim (`:3`). **This is now a between-pages contradiction**: two user pages say nothing geographic, the machine-readable summary asserts US/UK/Canada/Ireland employers.
- Per-role `workingHours` in `jobs.ts` still mention US/UK/EU *time-zone alignment* (e.g. `:4860,4931,5069`) — that is hours-overlap language, not eligibility, and does not contradict the neutral claims. The optional `region?` field (`jobs.ts:33`) remains unpopulated in fallback rows, so neutral wording remains the only honest option.
- Minor residual (not a C2 item): referral surfaces say *"work from anywhere"* — default `workTypeLabel` at `referrals.ts:30` and fallback at `ReferralPage.tsx:437`. Softer than a country list, but eligibility-adjacent and inconsistent with the now-neutral Landing/Careers stance; align to "100% remote" if tidying (see FIXABLE_NOW).

### Legal / JobPage / Rewards copy alignment (re-verify, no regression)

| Surface | Status | Evidence |
|---|---|---|
| Legal identity | **PASS** | `Legal.tsx:45-47` *"SwiftJob is a remote-first hiring platform…"*; scoped grep `BPO\|staffing partner\|guaranteed\|affiliated` in `Legal.tsx` = 0. |
| Tech-check required (Privacy/Terms) | **PASS** | Privacy `Legal.tsx:63` "required technology-check results", `:67` "**(required stage)**", `:189-190` "required one-time System Checker". Terms `:294` "completing required checks", `:303` "our **required** technology check confirms…". Dates aligned: Privacy `:43`, Terms `:291`, both `December 2026`. Corroborated by `LandingPage.tsx:575` "compulsory technical check", `CareersPage.tsx:582` / `CategoryLanding.tsx:186` "required technology check". |
| JobPage privacy note | **PASS** | `JobPage.tsx:1447-1450` *"shared only with the company considering you for the role, and only at the relevant stage of hiring"* — aligns verbatim with `Legal.tsx:184-186`. |
| JobPage EEO / employer identity (C2 owner-decision) | **FIXED** | Old *"SwiftJob is an equal opportunity employer… for all employees and contractors"* = 0. Now `JobPage.tsx:873-874`: *"SwiftJob is a hiring platform, **not the employer for every role** listed here. We support equal opportunity in the hiring process…"* — consistent with Legal + Careers meta fix. |
| Referral rewards | **PASS / aligned** | JobPage shows reward **only when the role carries one**: `JobPage.tsx:466-468` (`job.referralRewardCents` number → `$X`, else hidden; fallback `jobs.ts` carries only the type field `:31`, so fallback pages show none — honest), callout `:722-723` *"paid after the referred candidate is hired and verified"*. Candidate portal `CandidateReferrals.tsx:91` *"from $40 to $100"*, `:98` *"Rewards remain pending until SwiftJob verifies the hire"*, label fallback `4000/10000` cents (`:14-15`). Server enforces the same range: `workers-api/src/services/jobs.ts:190-191` (*"$40 to $100"* validation), `workers-api/src/index.ts:2426-2427` min/max constants. No unconditional/guaranteed reward claim found. |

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

Interpretation: 0 changes is expected — neutralization was already applied and the script is idempotent. It is **not** evidence the residual `Dedicated SwiftJob People Partner…` variants (C2-8) are clean: the script's scope is templated blocks (≥2 identical benefit arrays) plus 19 explicit tool removals, and it never edits compensation. Compensation bands remain owner-verify by design (95 lines / 27 distinct, unchanged).

---

## 3. FIXABLE_NOW (Cycle 3 — copy-only unless stated)

| # | Location | Replace with / action |
|---|---|---|
| C3-10-1 | `artifacts/swiftjob-systems/public/llms.txt:3` (C2-2, still open) | Delete the clause: *"…real remote openings (support, admin, tech, data and more), apply free, and track their application in one place."* — restores consistency with Landing/Careers neutral wording. |
| C3-10-2 | `LandingPage.tsx:449` (C2-5, still open) | *"Support that continues after the start date"* → *"Ongoing support after the start date, as agreed with your team"*, or delete the bullet until the service is defined. |
| C3-10-3 | `jobs.ts:4857,4929,5067` (C2-8 residual) | Verify per role or delete *"Dedicated SwiftJob People Partner…"* variants. Note for future greps: search `People Partner`, not only the literal `Dedicated People Partner`. |
| C3-10-4 | `referrals.ts:30` + `ReferralPage.tsx:437` (optional, low) | *"100% remote · work from anywhere"* → *"100% remote"* to match the neutral geography stance on Landing/Careers. (Configurable default — admin overrides unaffected.) |

**Not fixable by copy alone (unchanged from C2):** fallback compensation bands (95 roles / 27 distinct — verify per live role or omit from fallback; neutralizer never edits them); per-role generic `softwareTools` truth beyond the 19 explicit removals; populating per-role `region`/eligibility so any geographic claim becomes verifiable; confirming live referral DB rows + stored overrides no longer equal the `referrals.ts:65` / `:78` old defaults before deleting those purge-key literals (deleting them now would break the exact-match upgrade).

## 4. Method

- Read `CYCLE2_10_CONTENT.md` in full; grep-verified every C2-1..C2-8 string in the live paths (`LandingPage.tsx`, `CareersPage.tsx`, `public/llms.txt`, `src/data/jobs.ts`, `workers-api/src/services/referrals.ts`, `repositories.ts:955-974`, `Legal.tsx`, `JobPage.tsx`, `CandidateReferrals.tsx`, `workers-api/src/services/jobs.ts`), excluding `AUDIT/`/`PLAN/`/evidence captures.
- Ran `node artifacts/swiftjob-systems/scripts/neutralize-templated-jobs.mjs --dry-run` (exit 0, 0 changes) and `node scripts/check-encoding.mjs` (exit 0). Used `git diff` on `jobs.ts` only to confirm the C2-8 exact-string deletions vs the surviving `SwiftJob` variants. No source files modified.
