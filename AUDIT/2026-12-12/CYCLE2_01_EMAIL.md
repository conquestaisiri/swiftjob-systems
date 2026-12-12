# Cycle 2 C2-01 - Email Re-verification After Cycle 1

Date: 2026-12-12
Role: READ-ONLY verifier (Cycle2-C2-01). No code edits, deploys, sends, DNS or migrations were performed. This report is the only file written.
Repo: `C:\Users\USER\Desktop\SWIFT JOB-Systems`
Baseline: `AUDIT/2026-12-12/CYCLE1_V1_EMAIL.md` (FIXABLE_NOW F1-F6)

## Verdict

**CONDITIONAL PASS on the Wave1 code; Cycle 1 fix wave (F1-F5) has NOT landed for email.**

- No regression: the Wave1 stream-split code in `workers-api/src/services/email.ts` is unchanged in behaviour from Cycle 1 — 7 transactional / 2 outreach senders, fail-closed fallback, lookalike rejection, postal escaping/order, suppression/unsubscribe/retry/idempotency and the explicit Resend payload all still hold (source + tests below).
- **0 of F1-F5 fully fixed.** The only partial progress is documentation: `README.md:104,107-114` now lists all four optional vars in an Environment section, but the governing CI provisioning (**P1-1 / F1**) is still absent (see New findings N-1 for the resulting README internal inconsistency).
- **P1-1 is still open:** `.github/workflows/ci-cd.yml` Set Worker secrets step (lines 193-223) still provisions none of `EMAIL_FROM_TRANSACTIONAL`, `EMAIL_FROM_OUTREACH`, `EMAIL_POSTAL_ADDRESS`, `SUPPORT_EMAIL` (grep: no matches in the workflow). After a normal CI deploy both streams still fall back to the single `EMAIL_FROM` and no postal footer renders, unless set out-of-band in Cloudflare (production values not inspected). Do not claim live reputation separation or a live postal footer until F1 below is done and confirmed by the operator.
- **No P0 findings. No new P1/P2 code findings beyond the still-open Cycle 1 items.**

## Evidence run

| Check | Command / method | Result |
|---|---|---|
| Email tests | `pnpm --filter @workspace/scripts exec tsx --test ../workers-api/src/services/email.test.ts` | 16/16 pass, 0 fail |
| Worker typecheck | `pnpm --filter swiftjob-workers-api exec tsc --noEmit` | exit 0, no output |
| CI secrets grep | grep `EMAIL_FROM_TRANSACTIONAL\|EMAIL_FROM_OUTREACH\|EMAIL_POSTAL_ADDRESS\|SUPPORT_EMAIL` in `.github/workflows/ci-cd.yml` | **No matches** |
| Sender inventory | grep `resend.emails.send` / `stream:` in `workers-api/src` | exactly one provider send site (`email.ts:215`); 7 transactional + 2 outreach stream lines (below) |
| Domain/support/postal probe | live getters via `tsx -e` + `initEnv` against actual `email.ts` | results in per-item table (F2/F3/F4) |
| Diff vs HEAD | `git diff` on `email.ts`, `email.test.ts`, `.dev.vars.example`, `ci-cd.yml`, `README.md` | working tree = Wave1 stream split (uncommitted); no F1-F5 hunks present |

Files read in full: `CYCLE1_V1_EMAIL.md`, `workers-api/src/services/email.ts` (1069 lines), `workers-api/src/services/email.test.ts` (490 lines), `workers-api/src/env.ts`, `workers-api/.dev.vars.example`, `.github/workflows/ci-cd.yml`, `README.md`.

## Per-item FIXED / STILL-BROKEN table (Cycle 1 FIXABLE list)

| Item (C1 ref) | Verdict | Evidence (current tree) |
|---|---|---|
| **P1-1 / F1-CI** — provision stream/postal/support vars via CI | **STILL-BROKEN** | `ci-cd.yml:193-223`: env block (195-206) sets only `DATABASE_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, `HR_EMAIL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `RESEND_WEBHOOK_SECRET`; required loop (209-217) and conditional puts (218-223, only `ADMIN_USERNAME` + `RESEND_WEBHOOK_SECRET`) unchanged. Grep for all four var names in the workflow: no matches. Impact identical to C1 P1-1. |
| **F1-README** — extend optional-secrets documentation | **PARTIALLY FIXED** (sub-item only; does not cure P1-1) | `README.md:104` lists `SUPPORT_EMAIL` optional; `README.md:107-114` lists `EMAIL_FROM_TRANSACTIONAL`, `EMAIL_FROM_OUTREACH`, `EMAIL_POSTAL_ADDRESS`. But deploy summary `README.md:139` still says CI sets required secrets "plus `ADMIN_USERNAME` / `RESEND_WEBHOOK_SECRET` when present" — omits the four vars. See N-1. |
| **P2-1 / F2** — tighten domain-label validation | **STILL-BROKEN** | `email.ts:53-59` still `lastIndexOf("@")`; `email.ts:101-109` still apex-or-`.swiftjob.online`-suffix only, no label regex. Probe (live getters): `x@.swiftjob.online`, `x@..swiftjob.online`, `x@foo..swiftjob.online`, `x@-bad.swiftjob.online`, `x@bad-.swiftjob.online`, and multi-address `a@evil.com, b@swiftjob.online` all **ACCEPTED**. No new invalid cases in `email.test.ts:374-415`. Lookalikes still correctly rejected (`x@evil-swiftjob.online` probe REJECTED; `swiftjob.online.evil.com` test passes). Impact unchanged: operator-trusted env; Resend expected to fail-closed at send (unverified live — no send performed). |
| **P2-2 / F3** — support-address domain consistency | **STILL-BROKEN** | `email.ts:67` still `addressDomain(address) === "swiftjob.online"` (apex-only) vs `isSwiftJobDomain` at 101-109 for senders. Probe: `SUPPORT_EMAIL=support@news.swiftjob.online` → `getSupportEmail()` returns fallback `careers@swiftjob.online` (subdomain silently skipped; test `HR_EMAIL=hiring@example.test` also skipped). No dedicated test (`email.test.ts:246-264` covers apex only). `.dev.vars.example:29` still only "defaults to HR_EMAIL" — neither alternative from C1 F3 taken. |
| **P2-3 / F4-code** — cap postal footer length | **STILL-BROKEN** | `email.ts:159-161` trims only; `email.ts:293-298` chain has no `.slice(0,8)` / line-length cap (grep: no `slice(0, 8)`/`slice(0, 200)` in `email.ts`). Probe: 20 lines × 300 chars all rendered (max X-run 300, sample HTML 19,805 bytes). No truncation test in `email.test.ts:426-490`. |
| **P2-4 / F4-docs** — clarify stream examples + postal newlines | **STILL-BROKEN** | `.dev.vars.example:17` still cites `news.swiftjob.online` under the *transactional* var; lines 14-22 still do not state a distinct verified subdomain (vs different local-part) separates reputation; line 25 "Use real newlines for multi-line" still ambiguous — code splits only on real LF/CRLF (`email.ts:294`), literal `\n` renders literally; no "quote it in `.dev.vars`" guidance. Unchanged from C1. |
| **P2-5 / F5** — classification/payload regression test | **STILL-BROKEN** | `sendEmail` still private (`email.ts:189`) with inline payload (`email.ts:215-225`); no exported `buildResendEmailPayload` (grep: no matches). `email.test.ts` still ends at the postal test (490 lines): no assertion of each method's stream or exact payload keys / absence of `stream`. Classification therefore still verified by source read only (grep: transactional `email.ts:907,921,945,955,970,986,1055`; outreach `email.ts:1009,1037`). |
| **P2-6 / F6** — cross-call idempotency | **STILL-BROKEN (DEFERRED by C1 design — not a fix-wave failure)** | `email.ts:205` still one `crypto.randomUUID()` per `sendEmail` call, reused across its 3 attempts (225). C1 F6 explicitly deferred this pending a logical-message-id design; unchanged. |

Summary count: **F1-CI, F2, F3, F4, F5 = STILL-BROKEN (5/5 fixable-now items not landed); F1-README env-list = PARTIALLY FIXED; F6 = deferred/unchanged.**

## Invariants re-verified — still PASS (no regression)

- Classification (single send path `email.ts:189-254`, From resolved solely from `opts.stream` at 197/149-153): contact/magic-link/status/application/tech-check/confirmation/referral-click transactional; referral invitation + custom email outreach via `prepareOutreach`. Same 9 senders as C1.
- Fallback: blank stream var → `EMAIL_FROM` (`email.ts:133-136,143-146`); non-blank invalid var fails closed (`email.ts:111-123`). Covered by passing tests `email.test.ts:282-370,372-424`.
- Postal escaping/order: split → trim → drop blanks → `esc()` → `<br>` join (`email.ts:290-301`); footer order SwiftJob → postal → tagline → website (`email.ts:448-454`). Passing test `email.test.ts:426-490` (escapes `<script>`, whitespace-only = unset).
- Suppression common to all streams (`email.ts:198-200` before Resend call); unsubscribe outreach-only with List-Unsubscribe headers (`email.ts:256-271`); retry max 3, retryable errors only, 1s/2s backoff (`email.ts:201-246`); per-call idempotency (`email.ts:205,225`).
- Payload leakage: explicit enumeration (`email.ts:215-225`: to/subject/html/headers/tags/text/from/replyTo); internal `stream` never spread (pre-Wave1 `...opts` spread remains gone). Logging carries only provider id/attempt/error name (`email.ts:229-242`).
- Typing: optional vars in `env.ts:6-8,10`, `EMAIL_FROM` required at `env.ts:5` — unchanged.
- Tests/typecheck: 16/16 email tests pass; Worker `tsc --noEmit` exit 0 (evidence table above). Passing tests do not cover F2/F3/F4-cap/F5 gaps — hence STILL-BROKEN above despite green suite.

## New findings

- **N-1 (P2, docs) — README now contradicts itself on CI provisioning.** Environment section (`README.md:104,107-114`) documents the four vars as supported provisionable secrets, but the Deploy summary (`README.md:139`) states the Worker deploy sets required secrets "plus `ADMIN_USERNAME` / `RESEND_WEBHOOK_SECRET` when present" only. An operator reading only the Deploy section would conclude streams/postal/support are not CI-provisioned — which, per F1-CI above, is currently true. Fix with F1 (update line 139 in the same change). No code impact.
- **No other new findings.** No new P0/P1/P2 email code defects found beyond the still-open C1 items: the F2/F3/F4 probe results reproduce exactly the C1 P2-1/P2-2/P2-3 behaviours with unchanged (limited, operator-trusted-env) impact, and no new send site, stream misclassification, payload leak, or suppression/unsubscribe/retry regression was found. (Incidental, non-email: `README.md:137` migration summary "017/018" vs `ci-cd.yml:175-184` ordered 001-021 loop — outside this audit's email scope, noted only to avoid silent reliance on line 139 either way.)

## FIXABLE_NOW

Exact fixes remain as in C1 F1-F5 (none landed; line numbers updated to current tree). F6 stays deferred.

- **F1 (P1-1) Provision stream vars via CI.** File: `.github/workflows/ci-cd.yml`
  - In "Set Worker secrets" env block (195-206) add: `EMAIL_FROM_TRANSACTIONAL: ${{ secrets.EMAIL_FROM_TRANSACTIONAL }}`, `EMAIL_FROM_OUTREACH: ${{ secrets.EMAIL_FROM_OUTREACH }}`, `EMAIL_POSTAL_ADDRESS: ${{ secrets.EMAIL_POSTAL_ADDRESS }}`, `SUPPORT_EMAIL: ${{ secrets.SUPPORT_EMAIL }}`.
  - In `run:` (207-223) add one conditional put per new var modelled on 218-223: `if [ -n "${VAR:-}" ]; then printf '%s' "$VAR" | pnpm exec wrangler secret put VAR --name swiftjob-workers-api; fi`. Do **not** add to the required loop (209) — unset must keep the intentional `EMAIL_FROM` fallback.
  - File: `README.md:139` — extend the deploy-summary parenthetical to include the four vars "when present" (cures N-1; env list at 102-114 already done).
  - Operator must still create the GitHub secrets and verify the outreach subdomain in Resend — this audit performed no deploy/DNS.
- **F2 (P2-1) Tighten domain-label validation.** File: `workers-api/src/services/email.ts`
  - Replace `isSwiftJobDomain` (101-109) with label validation: accept `swiftjob.online`; otherwise require `.swiftjob.online` suffix and every subdomain label matches `/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/`.
  - In `addressDomain` (53-59) or `resolveFromAddress` (111-123), reject mailboxes containing whitespace, `,`, `;`, `<` or `>` outside the single optional bracketed display form.
  - File: `workers-api/src/services/email.test.ts` — add to table at 374-415: `x@.swiftjob.online`, `x@foo..swiftjob.online`, `x@-bad.swiftjob.online`, `a@evil.com, b@swiftjob.online`; keep lookalike cases.
- **F3 (P2-2) Make support-address rule consistent.** File: `workers-api/src/services/email.ts:67` — change apex equality to `isSwiftJobDomain(addressDomain(address))`; add test beside `email.test.ts:246-264` (`SUPPORT_EMAIL: support@news.swiftjob.online` returned). Alternative: keep apex-only and document "apex swiftjob.online only" at `.dev.vars.example:29`. Pick one.
- **F4 (P2-3/P2-4) Cap postal footer + clarify docs.**
  - `workers-api/src/services/email.ts:293-298` — after `.filter(Boolean)` add `.slice(0, 8)` and `esc(line.slice(0, 200))`; add long-input truncation assertion to postal test (`email.test.ts:426-490`).
  - `workers-api/.dev.vars.example:14-26` — reserve `news.swiftjob.online` wording for outreach; state a distinct verified subdomain separates reputation (different local-part alone does not); clarify postal value needs actual line breaks (quoted in `.dev.vars`), literal `\n` renders literally per `email.ts:294`.
- **F5 (P2-5) Lock classification/payload with a pure builder test.**
  - `workers-api/src/services/email.ts` — extract payload from `sendEmail` (215-225) into exported pure `buildResendEmailPayload(opts, from, replyTo)`; no behaviour change.
  - `workers-api/src/services/email.test.ts` — assert payload keys exactly `to, subject, html, text, from, replyTo` (+ `headers`/`tags` when set), `stream` absent, and each of the 9 `emailService` methods routes to its documented stream. Re-run email tests + Worker typecheck after.
- **F6 (P2-6) Deferred — do not rush** (unchanged from C1): stable cross-call idempotency needs logical-message ids plumbed through senders/call sites with its own design + mocked-provider tests.

## Residual risks / limits

- Production values of the four vars were not inspected (no dashboard/wrangler access used); P1-1 remains a repo/CI provisioning gap, and live separation additionally depends on the outreach subdomain being verified at Resend/DNS (out of scope, no DNS performed).
- No real email was sent; Resend-side acceptance/rejection of any configured (or malformed) sender is untested by design of this audit.
- Dark-mode rendering was not re-checked in mail clients (per `AGENTS.md`, universal rendering must not be claimed).
