# Cycle 2 — C2-10 Content Honesty Re-verification (vs CYCLE1_V10_CONTENT)

- **Date:** 2026-12-12 · **Mode:** READ-ONLY (no source edits; this file is the only output. Analysis script was kept outside the repo under `%TEMP%\opencode\`.)
- **Source audited:** `AUDIT/2026-12-12/CYCLE1_V10_CONTENT.md` (V10 §1–§5, FIXABLE_NOW F1–F16)
- **Standard:** `AGENTS.md:13` — never invent compensation, client names, licences, benefits, or guarantees; tools only when verified.

## VERDICT: MOSTLY FIXED — all 3 V10 load-bearing offenders are fixed at source; geography/employer-identity soft claims and unverified fallback pay remain

Fixed at source: Legal BPO claim, live referral-default BPO claim, JobPage privacy contradiction, Terms "optional" tech-check + stale date, templated jobs.ts benefit strings (exact V10 set = 0), F13 real-estate superlatives, BOMs + encoding guard, stale `replit.md`.
Still broken: unverified geography (`LandingPage`, `llms.txt`, Careers "Worldwide"), Careers meta employer/transparent-pay claim, two soft service promises, EEO/employer-identity ambiguity, fallback compensation bands (unchanged **by design**, owner-verify), generic templated tools kept by design, and a referral-migration trigger gap on the public path (below).

---

## 1. FIXED / STILL-BROKEN table

| V10 item | Status | Evidence (current file:line) |
|---|---|---|
| **F1 / §2.1 Legal BPO identity** | **FIXED** | `Legal.tsx:45-49` now: *"SwiftJob is a remote-first hiring platform for people looking for work. We help candidates find remote work, and we help businesses fill remote roles."* Scoped grep `BPO\|staffing\|outsourcing` in `Legal.tsx` = 0. |
| **F2 / §2.1 live referral default BPO** | **FIXED** | `workers-api/src/services/referrals.ts:28` (`DEFAULT_REFERRAL_CONTENT.companyBody`) now reads *"SwiftJob is a remote-first hiring platform helping businesses fill remote roles…"* — verbatim V10 F2. No BPO/"staffing partner" in the live default. |
| **§2.1 referrals `OLD_TO_NEW` "guaranteed pay" + BPO literals** | **STILL-BROKEN (conditional)** | The old strings remain as **exact-match purge keys**, not live defaults: `referrals.ts:65` (`…fair, guaranteed pay…`, `aboutRoleBody.old`) and `referrals.ts:78` (`…staffing and BPO partner…`, `companyBody.old`). Rule is sound — `repositories.ts:955-974` (`upgradeContentAll`) updates a row **only** where `key` + `body` exactly equal an old variant, replacing it with the clean `next` (`referrals.ts:52-82`); admin edits never match, so are untouched. **Gap:** `getContentForReferral` (`referrals.ts:479-483`) reads `referralRepository.getContent()` directly and never seeds/upgrades; the public briefing route (`workers-api/src/index.ts:3326`, also email sends at `referrals.ts:564,701`) uses it. It therefore relies on some earlier `referralService.getContent()` call (`referrals.ts:465-471`, e.g. admin content `index.ts:3846`, public-stats `index.ts:885`) having already mutated the DB rows. Per-referral **overrides** (`referrals.ts:481-482`, spread over global) are never upgraded at all. Cannot verify live/production rows from the repo. Do **not** delete the old literals until DB + overrides are confirmed clean — deleting them would break the purge. |
| **F3 / §2.2a JobPage privacy note vs Privacy Policy** | **FIXED** | `JobPage.tsx:1404-1408`: *"Your information is used to assess your application for this role. It is shared only with the company considering you for the role, and only at the relevant stage of hiring. See our privacy policy for details."* — verbatim V10 F3; aligns with `Legal.tsx:184-186` (*"shared only with the hiring company for the role you applied for, and only at the relevant stage"*). Old false string (*"used solely for recruitment… do not share your data with third parties"*) = 0 hits in `src` (survives only in the V10 audit doc). |
| **F7 + §2.2d Terms softens required check** | **FIXED** | `Legal.tsx:301-303` (Terms §1): *"…which our **required technology check** confirms before you start."* No "optional setup checks" anywhere in `Legal.tsx` (only "optional" hits are outreach-email copy at `:215,223`). |
| **Terms/Privacy tech-check alignment (re-verify)** | **FIXED** | Privacy: `Legal.tsx:67` *"Technology-check technical data (**required stage**): for every application…"*, `:63` "required technology-check results", `:189` "required one-time System Checker". Terms: `:294` "completing **required** checks", `:303` (above). Corroborated by `LandingPage.tsx:568` *"compulsory technical check"*, `CareersPage.tsx:610` / `CategoryLanding.tsx:186` "required technology check", `email.ts:667` "required technical check", `README.md:4`. All aligned; none call it optional. Roles assessment correctly kept separate in the same copy. |
| **F8 / §2.2e stale legal dates** | **FIXED** | Privacy `Legal.tsx:43` `updated="December 2026"`; Terms `Legal.tsx:291` `updated="December 2026"`. Aligned. |
| **F4 / §2.2b Landing geography (US/UK/CA/IE employers)** | **STILL-BROKEN** | `LandingPage.tsx:233-235` still: *"…from employers in the US, UK, Canada and Ireland."* The `Job` type now has optional migration-020 fields (`jobs.ts:33` `region?` etc.) but fallback rows do not populate them (`replit.md:93-96`), so the claim remains unverifiable per-role. |
| **§2.2b geography also in `llms.txt`** | **STILL-BROKEN** | `artifacts/swiftjob-systems/public/llms.txt:3`: *"…mainly for employers in the US, UK, Canada and Ireland…"* — same unverified claim, now also served to crawlers/LLMs. (No BPO/guaranteed/affiliated in `llms.txt`; scoped grep = 0.) |
| **F6 / §2.2b Careers hero "Worldwide"** | **STILL-BROKEN** | `CareersPage.tsx:296` still `<strong>Worldwide</strong>` alongside `100% remote` (`:292`). Contradicts the four-country claim on the same site; neither is per-role verifiable. |
| **F5 / §2.2c Careers meta employer claim** | **STILL-BROKEN** | `CareersPage.tsx:264` still: *"Explore open remote positions **at SwiftJob** … with clear role details and **transparent pay**."* Claims SwiftJob is the employer + verified pay transparency, while `ForEmployers`/Legal now sell a hiring platform. "Transparent pay" is further weakened by unverified fallback bands (below). |
| **§2.2c/§2.3 EEO employer identity** | **STILL-BROKEN (low risk, owner decision)** | `JobPage.tsx:831-833` still: *"SwiftJob is an equal opportunity employer… for all employees and contractors."* Unchanged since V10; only resolvable once the employer-of-record vs poster-of-record decision (§5.1) is made. |
| **F9 / §2.2f Landing "Support that continues after the start date"** | **STILL-BROKEN** | `LandingPage.tsx:442` unchanged (no defined service behind it). |
| **§2.2f Careers "Everything else is provided…"** | **STILL-BROKEN** | `CareersPage.tsx:618` unchanged: *"Everything else is provided and explained during onboarding."* Equipment/tools provision asserted, never specified. |
| **§2.2f "aims to review within 2–3 business days"** | **PASS (hedged, unchanged)** | Still hedged with "aims" at `CareersPage.tsx:614`, `CategoryLanding.tsx:182`, `ApplicationSuccess.tsx:231`, `CandidateApplications.tsx:701`, `email.ts:666`. Honest as written; staffing obligation remains operational (§5.5), not a copy fix. |
| **F10–F11 / §2.3 jobs.ts templated benefits (exact V10 strings)** | **FIXED** | See §2 below: all 10 exact flagged strings = **0** in `jobs.ts`; replacements present (`"Compensation as stated in this listing"` ×88, remote pair ×52). Residual: 3 bespoke near-variants of the People-Partner string remain — `jobs.ts:5137` *"Dedicated People Partner for support"*, `:5207` *"Dedicated People Partner support"*, `:5277` *"Dedicated People Partner and ongoing coaching"* — outside the script's exact-match templated scope; verify per role or remove. |
| **F12 / §2.3 jobs.ts `softwareTools`** | **PARTIAL → STILL-BROKEN (by conservative design)** | Script removes only explicit mismatches (`neutralize-templated-jobs.mjs:75-95`, 19 slugs): spot-checks pass — actuary no longer lists Git, back-end-developer no longer lists Figma, business-analyst neither Figma nor Git. Generic entries (Notion/Jira/Analytics/Communication/Project suites, Cloud platforms) are deliberately kept (`neutralize…mjs:66-74`), so per-role tool truth beyond those 19 removals is still unverified. |
| **§2.3 jobs.ts compensation bands** | **STILL-BROKEN (owner-verify, by design)** | 95 compensation lines, 27 distinct, unchanged: top tiers `$650–$950/month` ×19, `$3,000–$6,500/month` ×18, `$1,500–$2,600/month` ×15 (measured). Script explicitly never edits compensation (`neutralize…mjs:9-10`, hard assertion `:255-259`); `replit.md:90-92` honestly labels bands *"templated pay bands (owner-verify; the jobs API is the source of truth)"* — but the public fallback still prints them as fact. |
| **F13 / §2.3 real-estate superlatives** | **FIXED** | `jobs.ts:5203` *"Fully remote role supporting real estate clients"*, `:5205` *"Aligned to client time zones (mainly US)"* (consistent with `workingHours` at `:5209`, primarily US time zones). Original strings = 0. |
| **§1b/F14 BOM files + F15 encoding guard** | **FIXED** | `node scripts/check-encoding.mjs` → exit 0, *"Encoding check passed: no mojibake or BOM found."* Script now does a byte-level BOM check (`scripts/check-encoding.mjs:37-44`, EF BB BF at offset 0, reported separately) over `src`, `index.html`, `workers-api/src`, migrations, `shared`. The 4 V10 BOM files (`LandingPage.tsx`, `ReferralsAdmin.tsx`, `CampaignLanding.tsx`, `CandidateVerify.tsx`) are within the scanned tree and now pass. |
| **F16 / §2.4 `replit.md` stale template** | **FIXED** | Replaced: `replit.md:1-9` is now a SwiftJob pointer to `README.md`/`AGENTS.md` stating the legacy Express backend is retired; live architecture at `:11-32`, run/operate at `:34-60` (incl. neutralizer dry-run `:53-55`), honesty gotcha at `:88-96`. Scoped grep for BPO/guaranteed/affiliated = 0 ("guarantees" at `:89` is the prohibition rule itself). |
| **§2.4 `README.md`** | **PASS** | Scoped grep `BPO\|staffing partner\|guaranteed\|affiliated\|vetted\|trusted by` = 0. Architecture/retired-Express/migration content current; `$40–$100` referral rewards claim retained at `README.md:156`. |
| **`index.html` meta (V10 PASS, re-verify)** | **PASS** | `index.html:7-51`: title/description/OG/Twitter claim only *"Find remote jobs… Free for candidates: SwiftJob never asks candidates for money."* Scoped grep `BPO\|staffing partner\|guaranteed\|affiliated` = 0; JSON-LD (`:54-74`) is Organization/WebSite only, invents nothing. |
| **Emails (V10 PASS, re-verify)** | **PASS** | Scoped grep `BPO\|staffing partner\|guaranteed\|affiliated` in `workers-api/src/services/email.ts` = 0 (also `guarantee` = 0). No device/system specs introduced into templates. |
| **Red-flag grep, live copy paths** | **PASS with noted exceptions** | Across `artifacts/swiftjob-systems/src` + `workers-api/src`: **no** "affiliated", **no** "trusted by / clients trust", **no** "thousands of", **no** "vetted professionals". "Guarantee*" hits are all non-claims: negated Legal `Legal.tsx:324` (*"not a guarantee of work"*), admin disclaimer `MailAdmin.tsx:364` (*"not a spam-folder guarantee"*), internal comments (`referrals.ts:597`, `deviceGuard.ts:54`, `index.css:10303`), plus the two OLD_TO_NEW purge keys above. |

---

## 2. jobs.ts neutralization — executed verification

Command: `node artifacts/swiftjob-systems/scripts/neutralize-templated-jobs.mjs --dry-run` → **exit 0**

```
DRY-RUN (no write) …/artifacts/swiftjob-systems/src/data/jobs.ts
roles scanned: 95; templated (shared benefits): 52; bespoke: 43
benefits arrays changed: 0; roles changed: 0; total arrays changed: 0
  remote variants expanded (Remote roles): 0; kept (non-Remote): 0; duplicate items deduped: 0
softwareTools entries removed: 0
compensation lines: 95 (27 distinct; owner-verify, unchanged: PASS)
```

Interpretation: **0 changes expected and observed** — the neutralization has already been applied and the script is idempotent on the current file. It is not evidence the script was skipped: templated detection still finds 52 shared-benefit roles, and the replacement strings are present in the file (below).

Exact-string grep in `artifacts/swiftjob-systems/src/data/jobs.ts` (measured counts):

| Flagged string (V10 §2.3 / script sets) | Count now | Replacement present |
|---|---|---|
| `Highly competitive compensation` | **0** | `Compensation as stated in this listing` ×88 (covers this + next two) |
| `Competitive monthly compensation` | **0** | ↑ |
| `Highly competitive monthly compensation` (script-added variant) | **0** | ↑ |
| `Budget for learning and conferences` | **0** | removed (templated blocks) |
| `Clear equity-style growth paths` | **0** | removed |
| `Direct client and leadership exposure` | **0** | removed |
| `Dedicated People Partner for day-to-day support` | **0** | removed (exact); 3 bespoke variants remain — see table |
| `Structured onboarding and ongoing training` | **0** | removed |
| `Remote-first with flexible hours` / `Remote-friendly, flexible working schedule` | **0 / 0** | `Remote-first role` ×52 + `Flexible scheduling within agreed core hours` ×52 |
| `Fully remote role working with leading real estate professionals` | **0** | `…supporting real estate clients` ×1 (`jobs.ts:5203`) |
| `Exposure to US, UK, and Australian property markets` | **0** | `Aligned to client time zones (mainly US)` ×1 (`jobs.ts:5205`) |

Scope limits (by design, `neutralize-templated-jobs.mjs:5-18`): entitlement removals apply only in templated blocks (≥2 identical benefit arrays); compensation lines are never edited; tool removals are only the 19 explicit slug entries. The 0-grep result above is for the **templated set** as briefed — bespoke variants (People Partner ×3) and generic tools are outside it and remain owner-verify.

---

## 3. Red-flag grep in live copy paths (scoped)

Pattern: `BPO|staffing partner|guaranteed|affiliated` (case-insensitive), per live path:

| Path | Result |
|---|---|
| `artifacts/swiftjob-systems/src/pages/Legal.tsx` | 0 (only negated "not a guarantee of work", `:324`) |
| `artifacts/swiftjob-systems/src/pages/LandingPage.tsx` | 0 |
| `artifacts/swiftjob-systems/src/pages/CareersPage.tsx` / `JobPage.tsx` | 0 for BPO/guaranteed/affiliated (residual issues are geography/identity, §1) |
| `workers-api/src/services/referrals.ts` | Live default 0; **OLD purge keys**: BPO ×1 (`:78`), guaranteed ×1 (`:65`); internal comment "guarantee" ×1 (`:597`) |
| `workers-api/src/services/email.ts` | 0 |
| `artifacts/swiftjob-systems/index.html` | 0 |
| `artifacts/swiftjob-systems/public/llms.txt` | 0 for BPO/guaranteed/affiliated (geography claim at `:3` — §1) |
| `README.md` / `replit.md` | 0 |

Non-live hits excluded: `AUDIT/`, `PLAN/`, `tools/`, `attached_assets/`, `pnpm-lock.yaml`, `AUDIT/evidence/*` (historical captures).

---

## 4. FIXABLE_NOW — exact replacements (copy-only unless stated)

| # | Location | Replace with / action |
|---|---|---|
| C2-1 | `LandingPage.tsx:233-235` (V10 F4, still open) | Drop the four-country clause: *"Browse real remote roles in support, admin, tech and more. Free for candidates: we never ask candidates for money at any stage."* |
| C2-2 | `public/llms.txt:3` | Same fix for consistency: *"…real remote openings (support, admin, tech, data and more), apply free, and track their application in one place."* (delete `mainly for employers in the US, UK, Canada and Ireland`) |
| C2-3 | `CareersPage.tsx:264` (V10 F5, still open) | *"Explore open remote roles on SwiftJob across customer support, virtual assistance, data, IT, finance, and marketing — each listing states its hours, arrangement, and pay."* |
| C2-4 | `CareersPage.tsx:296` (V10 F6, still open) | Replace `<strong>Worldwide</strong>` with `<strong>Remote</strong>`, or delete the third stat. |
| C2-5 | `LandingPage.tsx:442` (V10 F9, still open) | *"Support that continues after the start date"* → *"Ongoing support after the start date, as agreed with your team"*, or delete the bullet until the service is defined. |
| C2-6 | `CareersPage.tsx:618` | *"Everything else is provided and explained during onboarding."* → *"Any additional tools or training for the role are confirmed before you start."* |
| C2-7 | Referral migration trigger (**code**, small) | Make `getContentForReferral` (`referrals.ts:479-483`) run the same seed+upgrade as `getContent()` (`referrals.ts:465-471`) before merging, so the public route (`index.ts:3326`) and referral emails can never render a pre-upgrade DB row; also exact-match-strip the two old literals (`:65`, `:78`) from per-referral overrides on read. Keep the OLD_TO_NEW literals themselves until live DB rows + overrides are confirmed clean. |
| C2-8 | `jobs.ts:5137,5207,5277` bespoke variants | Verify per role or delete *"Dedicated People Partner…"* variants (exact flagged string is already 0). |

**Not fixable by copy alone (owner/data decision, unchanged from V10 §5):** fallback compensation bands (95 roles, 27 distinct — verify per live role or omit from fallback; script intentionally never edits them); per-role generic `softwareTools` truth beyond the 19 explicit removals; employer-identity story (`CareersPage.tsx:264` pending C2-3, `JobPage.tsx:831-833` EEO, `structuredData.ts` hiringOrganization); geographic eligibility until a populated `region` exists on fallback/API roles; fallback role freshness (`postedDate` distribution, V10 §2.3); confirming no live referral DB rows/overrides still equal the `referrals.ts:65` / `:78` old defaults before deleting those purge-key literals.

## 5. Method

- Read in full: `CYCLE1_V10_CONTENT.md`, `Legal.tsx`, `referrals.ts:1-130,405-519,555-604,690-719`, `repositories.ts:924-1010`, `index.ts` referral-content call sites (`:885,3012,3036,3326,3846,3863`), `index.html`, `llms.txt`, `README.md`, `replit.md`, `check-encoding.mjs`, `neutralize-templated-jobs.mjs`; sampled `LandingPage.tsx`, `CareersPage.tsx`, `JobPage.tsx` at all V10-flagged lines.
- Ran `node artifacts/swiftjob-systems/scripts/neutralize-templated-jobs.mjs --dry-run` (exit 0, 0 changes — §2) and `node scripts/check-encoding.mjs` (exit 0). Measured `jobs.ts` string counts with a temporary Node script outside the repo (counts in §1–§2 are measured, not estimated). No source files were modified; the working tree was already dirty on arrival and was left as found.
