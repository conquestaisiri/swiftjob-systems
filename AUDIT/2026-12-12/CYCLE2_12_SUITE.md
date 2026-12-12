# Cycle 2 — C2-12 Verification Suite (read-only runner)

- **Date:** 2026-12-12
- **Repo:** `C:\Users\USER\Desktop\SWIFT JOB-Systems`
- **Scope:** encoding check, frontend + worker typechecks, production build, CI test suites, git status + stray-file/BOM scan. No code edits (build-regenerated `dist/` and `sitemap.xml` only).
- **Environment:** Node `v24.14.1`, pnpm `11.18.0` (matches CI `NODE_VERSION: "24"`, `PNPM_VERSION: "11.18.0"` in `.github/workflows/ci-cd.yml`).
- **CI test command source:** `.github/workflows/ci-cd.yml:53` —
  `pnpm --filter @workspace/scripts exec tsx --test ../shared/mail-recipients.test.ts ../shared/application-questions.test.ts ../workers-api/src/services/assessmentAccess.test.ts ../workers-api/src/services/adminLogin.test.ts ../workers-api/src/services/email.test.ts ../workers-api/src/services/emailUnsubscribe.test.ts ../workers-api/src/services/emailDelivery.test.ts`

## Summary

| # | Step | Result | Exit | Duration |
|---|---|---|---|---|
| 1 | `node scripts/check-encoding.mjs` | **PASS** | 0 | 0.237 s |
| 2 | `pnpm --filter @workspace/swiftjob-systems run typecheck` | **PASS** | 0 | 7.408 s |
| 3 | `pnpm --filter swiftjob-workers-api run typecheck` | **PASS** | 0 | 12.448 s |
| 4 | `pnpm --filter @workspace/swiftjob-systems run build` | **PASS** (warnings, see §4) | 0 | 18.189 s (Vite: 13.99 s) |
| 5 | CI `tsx --test` suites (7 files, 37 tests) | **PASS** (37/37) | 0 | 3.569 s wall (runner: 2299.9741 ms) |
| 6 | `git status --short` + stray `.js` / BOM scan | **PASS** (informational; dirty tree pre-existing) | 0 | — |

**Failures requiring action: none.** `FIXABLE_NOW` entries are listed per step below (non-blocking warnings only).

---

## 1. Encoding check — PASS (0.237 s)

Command: `node scripts/check-encoding.mjs`

```text
Encoding check passed: no mojibake or BOM found.
EXIT=0 DURATION_MS=236 DURATION_S=0.237
```

Script scans `artifacts/swiftjob-systems/src`, `artifacts/swiftjob-systems/index.html`, `workers-api/src`, `workers-api/migrations`, `shared` for UTF-8 BOM (EF BB BF) and mojibake patterns (U+FFFD / double-encoded sequences).

- `FIXABLE_NOW`: none.

## 2. Frontend typecheck — PASS (7.408 s)

Command: `pnpm --filter @workspace/swiftjob-systems run typecheck`

```text
$ tsc -p tsconfig.json --noEmit
EXIT=0 DURATION_MS=7407 DURATION_S=7.408
```

No diagnostics emitted.

- `FIXABLE_NOW`: none.

## 3. Workers typecheck — PASS (12.448 s)

Command: `pnpm --filter swiftjob-workers-api run typecheck`

```text
$ tsc --noEmit
EXIT=0 DURATION_MS=12448 DURATION_S=12.448
```

No diagnostics emitted.

- `FIXABLE_NOW`: none.

## 4. Production build — PASS (18.189 s; Vite 13.99 s)

Command: `pnpm --filter @workspace/swiftjob-systems run build`

```text
$ node scripts/generate-sitemap.mjs
Sitemap: static mode (no API base configured); using src/data/jobs.ts only.
Generated sitemap with 100 URLs
$ vite build --config vite.config.ts
vite v7.3.6 building client environment for production...
transforming...
src/components/ui/tooltip.tsx (2:0): Error when using sourcemap for reporting an error: Can't resolve original location of error.
✓ 2128 modules transformed.
rendering chunks...
computing gzip size...
✓ built in 13.99s
EXIT=0 DURATION_MS=18189 DURATION_S=18.189
```

### Chunk sizes (as reported by Vite; kB / gzip kB)

| Asset | Raw | Gzip |
|---|---|---|
| `index.html` | 3.57 kB | 0.93 kB |
| `assets/index-Dd39Cjec.css` | 250.40 kB | 44.83 kB |
| `assets/index-B0p5FYCT.js` | **674.99 kB** | 175.83 kB |
| `assets/ContactsAdmin-V4OEZ-qG.js` | 351.93 kB | 119.97 kB |
| `assets/AssessmentPage-C-8aPyky.js` | 32.35 kB | 10.31 kB |
| `assets/ReferralsAdmin-BtT97tpL.js` | 30.11 kB | 8.38 kB |
| `assets/Applications-0uUe9900.js` | 28.59 kB | 7.85 kB |
| `assets/CandidateApplications-DW3YE5WM.js` | 23.86 kB | 6.35 kB |
| `assets/format-DcGUER13.js` | 20.26 kB | 5.90 kB |
| `assets/MailAdmin-DdQS0Ms0.js` | 19.59 kB | 6.08 kB |
| `assets/JobsAdmin-DtW2sU-P.js` | 17.29 kB | 4.90 kB |
| `assets/Legal-B4VZOlsG.js` | 15.34 kB | 5.39 kB |
| `assets/CampaignsAdmin--M6eQaXO.js` | 11.92 kB | 4.02 kB |
| `assets/CategoryLanding-Bd0gosuz.js` | 10.89 kB | 3.92 kB |
| `assets/Overview-D2xPeciT.js` | 10.22 kB | 3.11 kB |
| `assets/ForEmployers-WugO3jjy.js` | 10.05 kB | 3.17 kB |
| `assets/assessmentTracks-C2s9pvmy.js` | 8.76 kB | 3.77 kB |
| All remaining lazy/icon chunks | ≤ 7.55 kB each | ≤ 2.91 kB each |

Full remaining chunk list from build output: `CandidateProfile 7.55`, `CandidateLogin 7.51`, `ReferralPage 7.49`, `CandidateReferrals 7.25`, `Settings 6.54`, `ApplicationSuccess 5.97`, `ActivityAdmin 5.00`, `CampaignLanding 4.89`, `NextStepFlow 4.47`, `CandidateReferralRewardsAdmin 4.38`, `AdminLogin 3.91`, `deviceGuard 3.68`, `CandidateVerify 3.54`, `not-found 1.52`, `CandidateReferralLanding 1.14` kB, plus icon chunks ≤ 0.46 kB (lock, key-round, trash-2, rotate-ccw, save, shield-check, laptop, turnstile, pencil, eye, history, copy, download, mail, circle-check, plus, chevron-left).

On-disk cross-check (`dist/public/assets`, top sizes): `index-B0p5FYCT.js 659.17 KiB`, `ContactsAdmin-V4OEZ-qG.js 343.68 KiB`, `index-Dd39Cjec.css 244.53 KiB`, `AssessmentPage-C-8aPyky.js 31.59 KiB`, `ReferralsAdmin-BtT97tpL.js 29.40 KiB`. `dist/public`: 85 files, 11,421.6 KiB total.

Build warnings (non-failing):

1. `src/components/ui/tooltip.tsx (2:0): Error when using sourcemap for reporting an error: Can't resolve original location of error.` — sourcemap reporting warning only; build completed.
2. `(!) Some chunks are larger than 500 kB after minification.` — applies to `index-B0p5FYCT.js` (674.99 kB). Vite suggests dynamic `import()` code-splitting / `manualChunks` / raising `chunkSizeWarningLimit`.

- `FIXABLE_NOW`: none blocking. Optional follow-up (not a failure): investigate the `tooltip.tsx` sourcemap warning and the >500 kB main chunk (`index-B0p5FYCT.js`) if chunk budget matters.
- Sitemap regenerated by build: 100 URLs, 10,474 bytes (`artifacts/swiftjob-systems/public/sitemap.xml`, also copied to `dist/public/sitemap.xml`). `git diff --stat` for that file after build: 97 insertions / 97 deletions (working tree was already modified before this run; see §6).
- `dist/` is gitignored (`.gitignore:4: dist`), confirmed via `git check-ignore -v artifacts/swiftjob-systems/dist/public/index.html`.

## 5. CI test suites — PASS (37/37, 3.569 s wall)

Command (verbatim from `.github/workflows/ci-cd.yml:53`):

```text
pnpm --filter @workspace/scripts exec tsx --test ../shared/mail-recipients.test.ts ../shared/application-questions.test.ts ../workers-api/src/services/assessmentAccess.test.ts ../workers-api/src/services/adminLogin.test.ts ../workers-api/src/services/email.test.ts ../workers-api/src/services/emailUnsubscribe.test.ts ../workers-api/src/services/emailDelivery.test.ts
```

Transcript:

```text
✔ role families receive focused questions (5.1452ms)
✔ every currently published fallback role has its own opening application prompt (0.6953ms)
✔ custom question overrides are bounded, normalized, and unique (1.7854ms)
✔ answers are bound to current server prompts, not client-supplied labels (0.9998ms)
✔ required, duplicate, and unknown role answers are rejected (0.5789ms)
✔ job-description defaults replace only known boilerplate (0.5631ms)
✔ parses plain addresses and named recipients case-insensitively (3.6179ms)
✔ reports malformed entries and deduplicates without hiding the duplicate (0.6775ms)
✔ ignores empty lines and rejects invalid display-name addresses (0.3652ms)
✔ admin login accepts configured email or username, ignoring case and surrounding spaces (1.274ms)
✔ admin login rejects identifiers that are not configured (0.4317ms)
✔ admin password comparison requires the exact password, including letter casing (0.4553ms)
✔ admin password comparison rejects wrong-case variants of the configured password (0.4624ms)
✔ admin password comparison still requires the exact characters (0.8031ms)
✔ role assessment requires shortlist and completed technical check (1.1925ms)
✔ application notification is concise, escaped, and links to its own admin record (2.3077ms)
✔ applicant confirmation names the right role and states the real next-step order (1.9348ms)
✔ status emails use accurate concise copy for each supported transition (1.2435ms)
✔ magic link mail is short, one-time, expiring, and escapes its personalized greeting (1.16ms)
✔ referral invitation uses the selected role and escapes authored content (0.9655ms)
✔ technical-check notice points to the matching application and excludes report/email details (0.6571ms)
✔ referral click notice renders the lead, source, device, and timestamp (1.709ms)
✔ referral click notice does not label an unknown device as a laptop (0.5941ms)
✔ contact notification escapes form content and supports multiline messages (0.9542ms)
✔ administrator-authored messages retain the shared shell and escape subject/body (0.8184ms)
✔ optional outreach templates include a visible unsubscribe link; transactional mail does not (0.7549ms)
✔ email identity, reply-to, and public links are pinned to swiftjob.online (1.471ms)
✔ transactional and outreach senders fall back to EMAIL_FROM when stream-specific vars are unset (0.3544ms)
✔ stream-specific senders select transactional vs outreach From addresses (0.1858ms)
✔ invalid sender domains are rejected for EMAIL_FROM and both stream-specific vars (0.5166ms)
✔ postal address appears in the shared footer only when EMAIL_POSTAL_ADDRESS is configured (0.9963ms)
✔ accepts a correctly signed, fresh Resend event and normalizes recipient addresses (64.8346ms)
✔ rejects modified payloads and stale signatures (2.6079ms)
✔ unsubscribe tokens encrypt and normalize the recipient address (52.135ms)
✔ unsubscribe token authentication rejects tampering (4.6419ms)
✔ unsubscribe links always use the canonical .online domain (2.0092ms)
✔ invalid recipient addresses cannot receive unsubscribe tokens (0.9749ms)
ℹ tests 37
ℹ suites 0
ℹ pass 37
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2299.9741
EXIT=0 DURATION_MS=3569 DURATION_S=3.569
```

Note: the first 6 tests are `shared/application-questions.test.ts`, the next 3 are `shared/mail-recipients.test.ts` (runner output order is not file-alphabetical). All 7 requested files were included in the single CI invocation.

- `FIXABLE_NOW`: none.

## 6. Git status + stray-file / BOM scan — PASS (informational)

### 6a. `git status --short` summary (taken after the build in §4)

```text
TOTAL=90 MODIFIED=54 UNTRACKED_ENTRIES=36 DELETED=0
54 files changed, 5079 insertions(+), 1197 deletions(-)   [git diff --stat]
```

The working tree was already dirty before this run (54 modified tracked files + 36 untracked entries, including this audit directory). This runner made no source edits; only build outputs were regenerated (`dist/` gitignored, `sitemap.xml` rewritten by the build script).

Modified tracked files (54): `.gitattributes`, `.github/workflows/ci-cd.yml`, `README.md`, `artifacts/swiftjob-systems/index.html`, `artifacts/swiftjob-systems/public/_worker.js`, `artifacts/swiftjob-systems/public/llms.txt`, `artifacts/swiftjob-systems/public/robots.txt`, `artifacts/swiftjob-systems/public/sitemap.xml`, `artifacts/swiftjob-systems/scripts/generate-sitemap.mjs`, `artifacts/swiftjob-systems/src/App.tsx`, `artifacts/swiftjob-systems/src/components/site/ClientMarquee.tsx`, `artifacts/swiftjob-systems/src/components/site/SiteFooter.tsx`, `artifacts/swiftjob-systems/src/components/site/SiteLayout.tsx`, `artifacts/swiftjob-systems/src/data/jobs.ts`, `artifacts/swiftjob-systems/src/index.css`, `artifacts/swiftjob-systems/src/lib/campaignApi.ts`, `artifacts/swiftjob-systems/src/lib/contact.ts`, `artifacts/swiftjob-systems/src/lib/tracking.ts`, `artifacts/swiftjob-systems/src/pages/Admin/ActivityAdmin.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/AdminLayout.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/Applications.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/CampaignsAdmin.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/ImportModal.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/JobsAdmin.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/MailAdmin.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/Overview.tsx`, `artifacts/swiftjob-systems/src/pages/Admin/ReferralsAdmin.tsx`, `artifacts/swiftjob-systems/src/pages/ApplicationSuccess.tsx`, `artifacts/swiftjob-systems/src/pages/AssessmentPage.tsx`, `artifacts/swiftjob-systems/src/pages/CampaignLanding.tsx`, `artifacts/swiftjob-systems/src/pages/CandidateApplications.tsx`, `artifacts/swiftjob-systems/src/pages/CandidateLogin.tsx`, `artifacts/swiftjob-systems/src/pages/CandidateProfile.tsx`, `artifacts/swiftjob-systems/src/pages/CandidateReferrals.tsx`, `artifacts/swiftjob-systems/src/pages/CandidateVerify.tsx`, `artifacts/swiftjob-systems/src/pages/CareersPage.tsx`, `artifacts/swiftjob-systems/src/pages/JobPage.tsx`, `artifacts/swiftjob-systems/src/pages/LandingPage.tsx`, `artifacts/swiftjob-systems/src/pages/Legal.tsx`, `replit.md`, `workers-api/.dev.vars.example`, `workers-api/migrate.mjs`, `workers-api/migrations/009_assessments.sql`, `workers-api/src/env.ts`, `workers-api/src/index.ts`, `workers-api/src/repositories.ts`, `workers-api/src/schema.ts`, `workers-api/src/services/adminLogin.test.ts`, `workers-api/src/services/adminLogin.ts`, `workers-api/src/services/email.test.ts`, `workers-api/src/services/email.ts`, `workers-api/src/services/jobs.ts`, `workers-api/src/services/referrals.ts`, `workers-api/src/services/schema.ts`.

Untracked entries (36): `AUDIT/2026-12-12/`, `AUDIT/email-previews/contact-dark-pale-mint.png`, `AUDIT/email-previews/contact-dark.html`, `AUDIT/email-previews/contact-dark.png`, `AUDIT/email-previews/contact-light.html`, `AUDIT/email-previews/contact-light.png`, `AUDIT/email-previews/render-contact-preview.ts`, `AUDIT/qa-screenshots/`, `PLAN/`, `artifacts/swiftjob-systems/public/SwiftJob_ Find Talent, Build What’s Next.png`, `artifacts/swiftjob-systems/public/swiftjob-social-card.png`, `artifacts/swiftjob-systems/qa-screenshots/`, `artifacts/swiftjob-systems/scripts/neutralize-templated-jobs.mjs`, `artifacts/swiftjob-systems/src/components/SavedJobsButton.tsx`, `artifacts/swiftjob-systems/src/components/site/LocaleSwitcher.tsx`, `artifacts/swiftjob-systems/src/components/site/PerchAdSlot.tsx`, `artifacts/swiftjob-systems/src/lib/analyticsBridge.ts`, `artifacts/swiftjob-systems/src/lib/locale.ts`, `artifacts/swiftjob-systems/src/lib/savedJobs.ts`, `artifacts/swiftjob-systems/src/lib/structuredData.ts`, `artifacts/swiftjob-systems/src/pages/Admin/AnalyticsInsights.tsx`, `artifacts/swiftjob-systems/src/pages/CategoryLanding.tsx`, `artifacts/swiftjob-systems/src/pages/ForEmployers.tsx`, `audit-jobberman-hero.png`, `audit-live-desktop-full.png`, `audit-live-desktop-hero.png`, `deployments/`, `reports/`, `scripts/check-encoding.mjs`, `swiftjob-tracker-extension/`, `tools/`, `workers-api/migrations/019_analytics_events.sql`, `workers-api/migrations/020_companies_employers_billing.sql`, `workers-api/migrations/021_schema_hardening.sql`, `workers-api/src/services/meetingDownloadEvents.test.ts`, `workers-api/src/services/meetingDownloadEvents.ts`.

### 6b. Compiled `.js` shadows in `shared/src`

- `shared/src` **does not exist**. The `shared/` package is flat and contains only 5 files, all TypeScript:
  `application-questions.test.ts`, `application-questions.ts`, `mail-recipients.test.ts`, `role-application-prompts.ts`, `role-content.ts`.
- Recursive scan of `shared/` for `*.js`, `*.mjs`, `*.cjs`, `*.d.ts`: **none found**.
- Same-basename `.js` shadow scan across `shared/` and `workers-api/src/`: **none found**.

### 6c. Independent BOM scan

Standalone Node scan (first-bytes EF BB BF check) over `artifacts/swiftjob-systems/src`, `workers-api/src`, `workers-api/migrations`, `shared`, `scripts`, plus `artifacts/swiftjob-systems/index.html` (extensions `.ts/.tsx/.js/.mjs/.css/.html/.md/.json/.sql`):

```text
BOM_SCAN_FILES=182
BOM_FOUND=none
BOM_EXIT=0
```

Consistent with §1 (repo encoding script also passed over its overlapping roots).

- `FIXABLE_NOW`: none for stray/BOM items. The dirty tree (54 modified / 36 untracked) predates this run and is outside this runner's read-only remit; untracked screenshot/audit artifacts at repo root (`audit-*.png`, `deployments/`, `reports/`, `tools/`, `swiftjob-tracker-extension/`) are noted for the owning cycle, not actioned here.

---

## Overall verdict

**ALL STEPS PASS.** Encoding clean, both typechecks clean, production build succeeds (2128 modules, 100-URL sitemap), 37/37 CI tests pass, no `.js` shadows in `shared/` and no BOMs in the 182 scanned files. Only non-blocking items: Vite sourcemap warning for `tooltip.tsx`, >500 kB main-chunk warning (`index-B0p5FYCT.js`, 674.99 kB raw / 175.83 kB gzip), and the pre-existing dirty working tree recorded in §6a.
