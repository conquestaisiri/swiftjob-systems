# Cycle 1 — V10 Content / Copy Honesty + Encoding Sweep

- **Date:** 2026-12-12 · **Mode:** READ-ONLY (no source edits made; this file is the only output)
- **Standard:** `AGENTS.md:13` — *"Never invent compensation, client names, licences, benefits, or guarantees"*; `AGENTS.md:21` — email short, correctly bound, no device/system specs in email; brief: never invent pay / clients / benefits / licences / guarantees / testimonials.
- **Surfaces inspected:** `LandingPage.tsx`, `CareersPage.tsx`, `JobPage.tsx`, `index.html` meta, `Legal.tsx` (Privacy + Terms), `workers-api/src/services/email.ts` (subjects/footers/templates), `ForEmployers.tsx` pricing, `data/jobs.ts` (95 fallback roles, 5,862 lines), `README.md`, `replit.md`; plus red-flag grep across `artifacts/swiftjob-systems/src` and `workers-api/src` for `guaranteed|affiliated|BPO|staffing partner|thousands|clients trust|trusted by|vetted`, and supporting files `testimonials.ts`, `ClientMarquee.tsx`, `SiteFooter.tsx`, `SiteLayout.tsx`, `structuredData.ts`, `workers-api/src/services/referrals.ts` (live referral defaults).

## VERDICT: CONDITIONAL FAIL — 3 load-bearing offenders remain; everything else in FIXABLE_NOW is copy-only

The headline surfaces have been materially cleaned since the earlier PLAN/live-site findings: `index.html` meta, `LandingPage`, `CareersPage`, `ForEmployers`, `SiteFooter`, the email subjects/footer, `ClientMarquee`, and the (empty) testimonials module are now honest and hedged where they must be. **Do not publish as-is**, however, because:

1. **Legal + live referral default still claim “BPO”** — `Legal.tsx:45-46` and `referrals.ts:28` (detail §2.1). This is exactly the unverified outsourcing identity the brief forbids.
2. **The 95-role static fallback invents benefits, tools and pay bands at template scale** — `data/jobs.ts` (detail §2.3). Rendered verbatim by `JobPage.tsx` “What we offer” / “Software & tools” / compensation header, this violates `AGENTS.md:13` on every role page that falls back to it.
3. **One form privacy note contradicts the Privacy Policy** — `JobPage.tsx:1319-1323` vs `Legal.tsx:183-186` (detail §2.2).

Encoding itself is clean (mojibake check passes) but **4 source files carry a UTF-8 BOM**, including the landing page — and the encoding script does not detect BOMs (§1).

---

## 1. Encoding sweep

### 1a. `node scripts/check-encoding.mjs` — PASS

```
Encoding check passed: no mojibake found.   (exit 0)
```

Scope of the script (`scripts/check-encoding.mjs:9-17`): `artifacts/swiftjob-systems/src`, `index.html`, `workers-api/src`, `shared/`; flags U+FFFD and double-encoded UTF-8 sequences. **Gap:** it reads with `readFileSync(file,"utf8")` and never checks for a leading BOM, so BOM files pass silently (see 1b).

### 1b. BOM scan (EF BB BF) — 4 files, FAIL (fixable now)

Independent byte-level scan of 163 files across `…/src`, `workers-api/src`, `shared`, `index.html`, `scripts`:

| # | File | First bytes |
|---|------|-------------|
| 1 | `artifacts/swiftjob-systems/src/pages/LandingPage.tsx:1` | `EF BB BF` — **BOM present** |
| 2 | `artifacts/swiftjob-systems/src/pages/Admin/ReferralsAdmin.tsx:1` | `EF BB BF` — **BOM present** |
| 3 | `artifacts/swiftjob-systems/src/pages/CampaignLanding.tsx:1` | `EF BB BF` — **BOM present** |
| 4 | `artifacts/swiftjob-systems/src/pages/CandidateVerify.tsx:1` | `EF BB BF` — **BOM present** |

All other inspected files are BOM-free, including `CareersPage.tsx`, `JobPage.tsx`, `Legal.tsx`, `ForEmployers.tsx`, `index.html` (`3C 21 64` = `<!d`), `workers-api/src/services/email.ts`, `README.md`, `replit.md`.

**Fixable now:** re-save the 4 files as UTF-8 *without* BOM, and extend `check-encoding.mjs` to fail on `\uFEFF` — otherwise this regresses silently.

---

## 2. Offending strings (quoted, with file:line)

### 2.1 🔴 BPO / staffing-partner identity — still live in 2 places

> `artifacts/swiftjob-systems/src/pages/Legal.tsx:45-46`
> "SwiftJob is a remote-first staffing and business process outsourcing (BPO) company. We help businesses build remote teams, and we help candidates find remote work."

> `workers-api/src/services/referrals.ts:28` (live `DEFAULT_REFERRAL_CONTENT.companyBody`, rendered on referral briefings)
> "SwiftJob is a remote-first staffing and BPO partner helping businesses build and run remote teams. We connect people to real work they can do from a laptop anywhere, and pay them fairly."

These directly contradict the cleaned positioning everywhere else — `index.html:10`, `SiteLayout.tsx:33`, `SiteFooter.tsx:23`, `LandingPage.tsx:205-208` never claim BPO/outsourcing. A candidate reading the Privacy Policy meets a different company than the landing page described.

**Not an offender (legacy-only, do not “fix” blindly):**

> `workers-api/src/services/referrals.ts:65` — `"…you are being hired to do a defined job for fair, guaranteed pay…"`
> This string sits in `OLD_TO_NEW_CONTENT.aboutRoleBody.old[]` (`referrals.ts:59-68`): it is the *old* DB default that the migration logic compares against and replaces with the clean line-16 copy (`"This is a paid, fully remote {position} role with SwiftJob…"`). It is not the live default. Risk is only if a DB row was never upgraded. Recommend confirming no live rows still equal it, then deleting the literal from source so future greps stay clean. The other grep hit, `referrals.ts:595` ("guarantee the candidate gets two invitations"), is an internal code comment, not copy.

### 2.2 🟠 Contradictions and unverified specifics on live pages

**(a) Job-page privacy note contradicts the Privacy Policy**

> `artifacts/swiftjob-systems/src/pages/JobPage.tsx:1319-1323`
> "Your information is handled securely and used solely for recruitment purposes. We do not share your data with third parties without your consent."

vs.

> `artifacts/swiftjob-systems/src/pages/Legal.tsx:183-186`
> "We never sell your personal information to anyone, ever. Your details are shared only with the client company considering you for a role, and only at the relevant stage of hiring."

Sharing with the client company *is* sharing with a third party. The form note as written is false on its own terms; the Legal version is the honest one.

**(b) Geography: “Worldwide” vs “US, UK, Canada and Ireland” vs no region field at all**

> `artifacts/swiftjob-systems/src/pages/LandingPage.tsx:205-207`
> "Browse real remote roles in support, admin, tech and more — from employers in the US, UK, Canada and Ireland."

> `artifacts/swiftjob-systems/src/pages/CareersPage.tsx:294-296`
> "<strong>Worldwide</strong>" (hero stat, alongside "100% remote")

The `Job` type has no region/eligibility field (`data/jobs.ts:10-32`), so neither claim is verifiable per-role: “Worldwide” promises eligibility the listings never state; the four-country list implies employer locations that no field records. One of them is wrong on every page. (The “100% remote” stat *is* literally true of the fallback catalogue — 95/95 roles are `"Remote"` — but that says nothing about who may apply.)

**(c) Who is the employer? Ambiguous identity**

> `artifacts/swiftjob-systems/src/pages/CareersPage.tsx:263` (meta description)
> "Explore open remote positions at SwiftJob across customer support, virtual assistance, data, IT, finance, and marketing — with clear role details and transparent pay."

vs. `Legal.tsx:45-47` (“staffing and BPO company… help businesses build remote teams”), `ForEmployers.tsx:96` (“Post a remote role on SwiftJob… employers pay per post”), and `structuredData.ts:12-13` (“hiringOrganization is always SwiftJob - no client/employer field exists on Job, so none is claimed”). “Positions **at SwiftJob**” claims SwiftJob is the employer; the pricing page sells posting *to* employers. Pick one story. (“Transparent pay” in the same line is also weakened by §2.3: the fallback bands are templates, not verified role pay.)

**(d) Terms softens the required check**

> `artifacts/swiftjob-systems/src/pages/Legal.tsx:301-303` (Terms §1)
> "All current roles are fully remote; you are responsible for having a suitable computer and internet connection, which our **optional** setup checks help confirm."

vs. `Legal.tsx:67` (Privacy): "**Technology-check technical data (required stage):** for every application…" and `LandingPage.tsx:540-542`: "**Every application includes a compulsory technical check**…". Terms must not call a compulsory stage optional.

**(e) Stale legal dates**

> `Legal.tsx:43` — Privacy `<LegalShell title="Privacy Policy" updated="December 2026">`
> `Legal.tsx:291` — Terms `<LegalShell title="Terms of Service" updated="August 2026">`

Four months apart on the same page pair, in December 2026. At minimum the Terms date needs review alongside (d).

**(f) Soft promises worth softening further (not false, but unverifiable as written)**

- `LandingPage.tsx:413-415` — "Support that continues after the start date" (employer bullet; no defined service behind it).
- `CareersPage.tsx:617` — FAQ: "Everything else is provided and explained during onboarding." (equipment/tools provision is asserted, never specified).
- `CareersPage.tsx:613` — "Our team aims to review applications within 2–3 business days" — the word “aims” saves this; keep it, but it is a service-level promise that operations must actually staff.
- `LandingPage.tsx:411` — "A focused shortlist, not a stack of CVs" — marketing contrast, low risk.

### 2.3 🔴 `data/jobs.ts` — templated compensation, invented benefits, unverified tools (95 roles)

Header admits the nature of the file (`jobs.ts:1-2`): *"Static copy of live open positions, kept for build-time fallback and typing."* Fallback or not, `JobPage.tsx` renders these fields as fact (`JobPage.tsx:578` compensation header, `:672-695` “Software & tools” / “What we offer” from `job.softwareTools` / `job.benefits`). Measured across the file:

- **95 roles; only 3 compensation tiers cover 52 of them:** `$650–$950/month` ×19, `$3,000–$6,500/month` ×18, `$1,500–$2,600/month` ×15 (27 distinct bands total, the remaining 43 are near-identical permutations). Pay is assigned by seniority tier, not by role — e.g. Actuary, Fractional CEO, Fractional CTO, Clinical Research Associate, Cloud Architect, Corporate Counsel and Director of Engineering all carry the identical `"$3,000–$6,500/month"` (`jobs.ts:43`, `:384`, `:440`, `:496`, `:552`, `:608`, `:778`). Per `AGENTS.md:13` (“Never invent compensation”) these bands must be verified per live role or removed from the fallback; the API/DB values are the source of truth and the fallback must not launder template numbers into print.
- **Benefits are three copy-pasted blocks, and they invent entitlements.** Counts: `"Highly competitive compensation"` ×18, `"Budget for learning and conferences"` ×18, `"Clear equity-style growth paths"` ×18, `"Direct client and leadership exposure"` ×18 (senior block, e.g. `jobs.ts:76-82`); `"Dedicated People Partner for day-to-day support"` ×34, `"Structured onboarding and ongoing training"` ×34 (mid/entry blocks, e.g. `jobs.ts:133-139`, `:190-196`); `"Competitive monthly compensation"` ×65. Entire responsibility/qualification sets are likewise templated (`"Lead strategy and execution in your area of ownership"` ×18; `"Follow clear instructions and maintain a consistent quality standard"` ×19), so a reader cannot tell a real role from a filled form.
- **Tools are unverified and frequently wrong for the role.** Actuary (`jobs.ts:70-75`): `softwareTools: ["Git", "Cloud platforms", "Project management suites", "Communication tools"]`. Back-End Developer whose summary promises “Python, Node.js, Java” (`jobs.ts:158-159`) is listed with (`jobs.ts:183-189`): `["Figma", "Notion", "Jira", "Git", "Analytics tools"]` — no backend stack at all. Per `AGENTS.md:13` (“tools only when verified”) these lists must be per-role verified or dropped.
- **Freshness:** 52 roles share `postedDate: "2026-08-06"` and 29 share `"2026-08-01"` (`jobs.ts:44` etc.). Rendered in December 2026 these are ~4-month-old “open” roles; `CareersPage.tsx:37-54` honestly converts this to “4 months ago”, but a catalogue whose oldest block predates the current hiring round by a season undermines the “active listings” claim at `CareersPage.tsx:281-284`.
- **One superlative:** `jobs.ts:5287` — `"Fully remote role working with leading real estate professionals"` (plus `"Exposure to US, UK, and Australian property markets"`, `:5289`). “Leading” is an unverified superlative about unnamed clients; the underlying role (property coordinator) is otherwise properly specific (named tools Flexmls/Paragon/AppFolio at `:5280-5284` are the *right* pattern).
- **EEO boilerplate:** `JobPage.tsx:747-754` — "SwiftJob is an equal opportunity employer. We celebrate diversity and are committed to creating an inclusive environment for all employees and contractors." Generic but standard; risk is low. It asserts an employment relationship (“employees and contractors”) that §2.2(c) shows the site elsewhere disclaims by selling posts to employers. Align with whatever identity §2.2(c) resolves to.

### 2.4 🟡 Docs staleness

**`replit.md` — wholly stale template (lines 1-45).** Quoted evidence:

> `replit.md:1-3` — "# [Project name] / _Replace the heading above with the project's name…_"
> `replit.md:7` — "`pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)"
> `replit.md:16-21` — "API: Express 5 … Validation: Zod (`zod/v4`) … API codegen: Orval (from OpenAPI spec) … Build: esbuild (Cms bundle)" [sic: CJS]
> `replit.md:25,29,37,41` — "_Populate as you build…_" (×4, unpopulated boilerplate)

This describes the **retired** Express stack that `README.md:20-21` explicitly disowns ("The legacy Express backend in `artifacts/api-server` is **retired** — it is not deployed, not proxied"). Anyone following `replit.md` runs the wrong server on the wrong port. Delete or replace with a pointer to `README.md` (exact text in §4).

**`README.md` — current and accurate (pass, one verified figure).** Architecture (`:8-18`), retired-Express note (`:20-21`), migration contract (`:37-43`) and surfaces (`:57-64`) match the live Worker/Pages topology. The one numeric claim checks out against code:

> `README.md:61` — "account-owned links with role-based $40–$100 rewards"
> = `workers-api/src/services/jobs.ts:147-148` ("Referral reward must be a whole-dollar amount from $40 to $100"), clamped `4000…10000` cents at `workers-api/src/index.ts:2200-2201`.

Minor: `README.md:20-21` says the legacy backend is "only kept for reference" — if true, fine; worth a dated “retired since …” note, but not an honesty failure.

---

## 3. Surfaces that PASS (verified clean)

| Surface | Evidence |
|---|---|
| **`index.html` meta** | Title/description/OG/Twitter (`index.html:7-51`) claim only “Find remote jobs… Free for candidates: SwiftJob never asks candidates for money at any stage.” No BPO, no guarantee, no client names. JSON-LD Organization/WebSite (`:54-74`) invents nothing. **PASS.** |
| **`LandingPage` candidate copy** | “free to apply” / “Applying costs nothing, at any stage” (`:55-56`, `:197`, `:578-580`), portal steps accurately describe magic-link (15 min) + technical check + separate assessment (`:59-67`, `:530-544`). Only exceptions: geography (§2.2b) and employer soft promise (§2.2f). |
| **`CareersPage` FAQ** | “Yes. Applying, the technical check, any role assessment, and onboarding are free for candidates. SwiftJob is paid by the companies we staff. We will never ask you for money at any stage.” (`:601`) — matches `ForEmployers`. Data-safety answer (`:621`) matches Legal (“We never sell…”). Exceptions: §2.2(b)(c). |
| **`ForEmployers` pricing honesty** | Amounts are stated as fixed launch prices (`:11-16`: US $99 · UK £79 · CA $129 · IE €89 via `formatMoney`), and the page is exemplary at hedging what does not exist: “Online checkout is not live yet… we arrange payment with you directly and provide an employer invoice” (`:38`, `:61`, `:262-264`); Featured “is not available yet and is not on sale today” (`:74-77`, `:298-322`); refunds “handled case by case… we do not publish fixed refund terms” (`:69-72`); tax “shown on that invoice” (`:64-67`); “price… always confirmed with you before you pay” (`:326-330`). **The copy does not overclaim.** Residual risk is operational, not textual: someone must confirm the four amounts/VAT handling match actual invoicing before launch (owner check, §5) — the page itself is honest about the process. |
| **Email subjects** | All eight hard-coded subjects in `emailService` (`email.ts:909,923,947,957,972,988,1057` + pass-through at `:1000-1011,1032-1039`) are factual and correctly bound (role/status/name/reference interpolated): e.g. `Application Update: ${position} — ${status}` (`:947`), `Sign in to your SwiftJob candidate portal` (`:923`). No superlatives, no guarantees. Referral invitation subject/body/greeting are admin-supplied (`:994-1028`) with a neutral default fallback (`:844-846`). **PASS.** |
| **Email footer + templates** | Shared footer (`email.ts:449-454`): “SwiftJob / Remote opportunities with SwiftJob / SwiftJob website” + postal address **only if** `EMAIL_POSTAL_ADDRESS` is configured (`:290-301`) — nothing invented when unset. No template includes device/system specs: tech-check completion email carries only name/role/reference/ID (`:870-894`, “available only in the authorized application record”), magic-link/status/confirmation templates are short and status-accurate (`:654-678`, `:689-758`, `:804-826`). This satisfies `AGENTS.md:21`. **PASS.** |
| **Testimonials** | `testimonials.ts:7-43` ships 30 `null` slots with the instruction “a card only renders once a real quote is added here (quote/name/role from a client or candidate who gave permission)”. Grep confirms `TESTIMONIALS` is imported nowhere in `src` (only dead CSS remains at `index.css:1489+`). **No invented testimonials rendered. PASS — keep it that way.** |
| **`ClientMarquee`** | Despite the component name, it renders generic role categories, not clients: `ClientMarquee.tsx:1-16` (`SUPPORTED_ROLES`, comment: “it does not imply unverified client endorsements”). **PASS.** |
| **`SiteFooter` / `SiteLayout` default meta** | `SiteFooter.tsx:23` “Free for candidates - we never ask candidates for money.”; `SiteLayout.tsx:33` default description identical in substance to `index.html`. No BPO/guarantee/client claims. **PASS.** |
| **`structuredData.ts`** | Header contract (`:3-22`) is the honesty gold standard: “never invents an employer, address, salary, benefit, or expiry date”, `hiringOrganization` always SwiftJob, `baseSalary` only on parseable numeric ranges. **PASS** (note: it faithfully republishes whatever `jobs.ts` compensation strings contain — §2.3 is upstream of it). |
| **Red-flag grep (negative results)** | Across `artifacts/swiftjob-systems/src` + `workers-api/src`: **no** “affiliated”, **no** “thousands”, **no** “clients trust / trusted by”, **no** “staffing partner” in frontend (only `referrals.ts:28`), **no** “guaranteed” in candidate-facing copy (only internal comments at `deviceGuard.ts:54`, `index.css:10303`, `MailAdmin.tsx:364` — the last being an honest disclaimer about delivery counts). Remaining “guarantee” in `Legal.tsx:324` is the correct negated form: “An application, referral, or shortlisting is not a guarantee of work.” |

---

## 4. FIXABLE_NOW — exact replacement copy (copy-only, no behaviour change)

| # | Location | Replace with |
|---|----------|--------------|
| F1 | `Legal.tsx:45-46` | "SwiftJob is a remote-first hiring platform. We help businesses fill remote roles, and we help candidates find remote work. This policy explains what information we collect when you use swiftjob.online, why we collect it, and the choices you have." |
| F2 | `workers-api/src/services/referrals.ts:28` (live default) | "SwiftJob is a remote-first hiring platform helping businesses fill remote roles. We connect people to real work they can do from a laptop anywhere, and pay them fairly. You're not a number here; you'll have a real point of contact throughout." |
| F3 | `JobPage.tsx:1319-1323` | "Your information is used to assess your application for this role. It is shared only with the company considering you for the role, and only at the relevant stage of hiring. See our privacy policy for details." |
| F4 | `LandingPage.tsx:205-207` | "Browse real remote roles in support, admin, tech and more. Free for candidates: we never ask candidates for money at any stage." (drop the four-country employer claim until a region field exists) |
| F5 | `CareersPage.tsx:263` (meta) | "Explore open remote roles on SwiftJob across customer support, virtual assistance, data, IT, finance, and marketing — each listing states its hours, arrangement, and pay." (removes “at SwiftJob” employer claim + “transparent pay”) |
| F6 | `CareersPage.tsx:294-296` hero stat | Replace `<strong>Worldwide</strong>` with `<strong>Remote</strong>` — or delete the third stat. (Keep "100% remote" only while the catalogue filter guarantees it; it is true of the fallback today.) |
| F7 | `Legal.tsx:301-303` (Terms §1) | "All current roles are fully remote; you are responsible for having a suitable computer and internet connection, which our required technology check confirms before you start." |
| F8 | `Legal.tsx:291` | `updated="December 2026"` (align with Privacy; confirm no other Terms text changed in Aug→Dec that this would misdate — if Terms truly last changed in August, instead add the F7 change *and* bump the date, since F7 is itself a material correction.) |
| F9 | `LandingPage.tsx:413-415` | "Support during onboarding and beyond, while you're in the role" → safer: "Ongoing support after the start date, as agreed with your team" — or delete the bullet until the service is defined. |
| F10 | `jobs.ts` senior benefits block ×18 (`:76-82` pattern) | Delete `"Budget for learning and conferences"` and `"Clear equity-style growth paths"` unless each live role verifies them; replace `"Highly competitive compensation"` with the role's actual band (already shown in the header) or remove. Minimum honest block: `["Remote-first role", "Compensation as stated in this listing"]` plus only per-role-verified items. |
| F11 | `jobs.ts` mid/entry benefits ×34/×65 patterns (`:133-139`, `:190-196`) | Delete `"Dedicated People Partner for day-to-day support"` unless that role staffs one; replace `"Competitive monthly compensation"` with the stated band. Keep only verifiable items (remote arrangement, stated hours, stated pay). |
| F12 | `jobs.ts` `softwareTools` (all roles) | Per-role verification required. Immediate honest fallback: empty list → hide the “Software & tools” section (`JobPage.tsx:672-682`) when empty, rather than printing template tools (Figma-for-backend-developers, Git-for-actuaries). |
| F13 | `jobs.ts:5287,5289` | `"Fully remote role working with leading real estate professionals"` → `"Fully remote role supporting real estate clients"`; `"Exposure to US, UK, and Australian property markets"` → keep only if the live client footprint verifies it, else `"Aligned to client time zones (mainly US)"` (matches its own `:5292` workingHours). |
| F14 | 4 BOM files (§1b) | Re-save as UTF-8 without BOM: `pages/LandingPage.tsx`, `pages/Admin/ReferralsAdmin.tsx`, `pages/CampaignLanding.tsx`, `pages/CandidateVerify.tsx`. |
| F15 | `scripts/check-encoding.mjs:16-32` | Add BOM detection: fail if `text.charCodeAt(0) === 0xFEFF` (report separately from mojibake). |
| F16 | `replit.md:1-45` (whole file) | Replace entire contents with: "# SwiftJob\n\nLive architecture, run/deploy and migration instructions live in `README.md`. The legacy Express backend (`artifacts/api-server`) is retired and is not deployed. Do not run the `@workspace/api-server` commands from older revisions of this file." |

**Not fixable by copy alone (needs owner/data decision, §5):** the 95 fallback compensation bands, per-role benefits/tools truth, employer-identity story (§2.2c), geographic eligibility (§2.2b), and whether Aug-dated roles are still open.

---

## 5. Owner-confirm before publish (not copy fixes)

1. **Employer identity:** Is SwiftJob the employer of record, the poster-of-record for client employers, or both by role? The answer determines `CareersPage.tsx:263`, `structuredData.ts:12-13` (`hiringOrganization`), `JobPage.tsx:747-754` (EEO “employees and contractors”), and the Legal §2.1 replacement. Copy above assumes platform/poster; flip if wrong.
2. **Fallback catalogue truth:** For each of the 95 `jobs.ts` roles still shown when the API is empty: is the band, benefits list, tools list and `postedDate` (52× 2026-08-06, 29× 2026-08-01) still accurate in December 2026? If the live DB is the truth, consider shipping the fallback with compensation/benefits/tools *omitted* (sections hidden) rather than templated.
3. **Pricing operations:** Confirm $99 / £79 / CAD $129 / €89 (`ForEmployers.tsx:12-15`) and the VAT/GST/HST-on-invoice promise (`:66`) match how invoices are actually issued today, since the page correctly states there is no checkout.
4. **Legacy referral rows:** Confirm no live referral content rows still equal the `referrals.ts:65` “guaranteed pay” old-default (then delete that literal).
5. **Review SLA:** `CareersPage.tsx:613` / confirmation email `email.ts:666` (“aims to review… within 2–3 business days”) must be staffed or softened to “as soon as we can”.

## 6. Method / evidence notes

- Read in full: `AGENTS.md`, `LandingPage.tsx`, `CareersPage.tsx`, `JobPage.tsx`, `Legal.tsx`, `ForEmployers.tsx`, `index.html`, `email.ts`, `README.md`, `replit.md`, `testimonials.ts`, `ClientMarquee.tsx`, `SiteFooter.tsx`; `jobs.ts` sampled across senior/mid/entry templates (Actuary `:34-90`, Back-End `:148-204`, Chat Support `:319-375`, property role `:5280-5295`) plus whole-file counts via Node (95 compensations, 95 work arrangements = 95 Remote, benefits-phrase frequencies, postedDate distribution) — counts in §2.3 are measured, not estimated.
- Ran `node scripts/check-encoding.mjs` → exit 0, “no mojibake found”; ran an independent EF BB BF scan over 163 files → 4 BOMs (§1b). Temporary analysis scripts were written under `%TEMP%\opencode\`, outside the repo; no repo source was modified.
- Red-flag grep was case-insensitive over both source trees; hits in `AUDIT/`, `PLAN/`, `tools/`, and `pnpm-lock.yaml` were excluded as non-copy. (“leading” hits in `components/ui/*` are Tailwind `leading-*` classes, ignored.)
