# Cycle 1 V1 - Email Stream Split Re-verification

Date: 2026-12-12
Role: READ-ONLY verifier (Cycle1-V1). No code edits, deploys, sends, DNS or migrations were performed.
Repo: `C:\Users\USER\Desktop\SWIFT JOB-Systems`

## Verdict

**CONDITIONAL PASS**

- Wave1 Agent1 stream-split code in `workers-api/src/services/email.ts` is correct:
  all 9 Worker senders are classified correctly, fallback is fail-closed,
  domain/lookalike rejection works for the tested cases, postal footer
  escaping/order is correct, suppression/unsubscribe/retry/idempotency are
  intact, and the Resend payload is built explicitly so `stream` and other
  internal fields cannot leak to the provider.
- **No P0 findings.**
- **One P1 (ops/provisioning):** the CI deploy job does not provision
  `EMAIL_FROM_TRANSACTIONAL`, `EMAIL_FROM_OUTREACH`, `EMAIL_POSTAL_ADDRESS`
  or `SUPPORT_EMAIL` (`.github/workflows/ci-cd.yml:191-219`). Unless those
  values were set out-of-band in Cloudflare, a CI deploy falls back to the
  single `EMAIL_FROM` sender for both streams and renders no postal footer.
  Do not claim live reputation separation or a live postal footer in
  production until F1 below is done and the values are confirmed by the
  operator. Production values were not inspected in this audit.
- Remaining findings are P2 hardening/documentation/test-coverage items
  (exact fixes in FIXABLE_NOW).

## Evidence run

| Check | Command | Result |
|---|---|---|
| Email tests | `pnpm --filter @workspace/scripts exec tsx --test ../workers-api/src/services/email.test.ts` | 16/16 pass, 0 fail |
| Worker typecheck | `pnpm --filter swiftjob-workers-api exec tsc --noEmit` | exit 0, no output |
| Encoding | `node scripts/check-encoding.mjs` | passed: no mojibake found |
| Domain probe | replicated `addressDomain`/`isSwiftJobDomain` logic (`email.ts:53-59`, `email.ts:101-109`) in JS | results in "Domain validation" below |
| Sender inventory | grep `resend.emails.send` / `emailService.` in `workers-api/src` | exactly one provider send site: `email.ts:215` |

Files read in full: `AGENTS.md`, `workers-api/src/services/email.ts`,
`workers-api/src/services/email.test.ts`, `workers-api/src/env.ts`,
`workers-api/.dev.vars.example`, plus supporting
`emailDelivery.ts`, `emailUnsubscribe.ts`, `repositories.ts` (unsubscribe repo),
call sites in `applications.ts`, `referrals.ts`, `index.ts`, and
`.github/workflows/ci-cd.yml`.

Out of scope: retired legacy sender at
`artifacts/api-server/src/services/emailService.ts:27-45` (all mail from
`EMAIL_FROM`, no streams/suppression). It is not a live finding:
`README.md:20-21` states the Express backend is retired, not deployed and
not proxied. Do not revive it without porting the Worker protections.

## Classification of ALL senders (single send path)

Every sender funnels through the private `sendEmail` (`email.ts:189-254`),
which resolves From solely from `opts.stream` (`email.ts:197`,
`getFromAddressForStream` at `email.ts:149-153`). There is no other
`resend.emails.send` in `workers-api/src`.

Transactional (`email.ts:99`):

| Sender | Stream line | Recipient | Notes |
|---|---|---|---|
| `sendContactNotification` | `email.ts:906-913` | HR (`getHrEmail()`) | internal notification |
| `sendMagicLink` | `email.ts:920-930` | candidate | sign-in link |
| `sendStatusUpdate` | `email.ts:944-951` | candidate | only fired on real status change (`applications.ts:150-151`, `applications.ts:168-178`) |
| `sendApplicationNotification` | `email.ts:953-961` | HR | internal |
| `sendTechCheckCompletionNotification` | `email.ts:969-976` | HR | internal; body has no report/hardware detail (`email.ts:870-894`) |
| `sendApplicantConfirmation` | `email.ts:985-992` | candidate | application receipt |
| `sendReferralClickNotification` | `email.ts:1054-1068` | HR | internal click notice (call site `index.ts:3367-3383`) |

Outreach (`email.ts:99`, both call `prepareOutreach` first):

| Sender | Stream line | Recipient | Notes |
|---|---|---|---|
| `sendReferralInvitation` | `email.ts:1007-1027` | referred lead | call sites `referrals.ts:573`, `referrals.ts:708` |
| `sendCustomEmail` | `email.ts:1035-1044` | admin-entered recipients | call site `index.ts:3574-3578`; admin UI correctly states both modes are outreach with no transactional option (`MailAdmin.tsx:454-464`) |

No sender is misclassified. In particular, HR-bound notifications correctly
stay transactional, candidate status/confirmation/magic-link mail correctly
stays transactional, and the only candidate-facing optional/invitation mail
(referral invite, admin custom) correctly uses outreach with unsubscribe.

## Fallback logic - PASS

- Blank unset stream var falls back: `email.ts:133-136` (transactional) and
  `email.ts:143-146` (outreach) trim the specific var and call
  `getFromAddress()` (`email.ts:125-127`) when empty/whitespace. Covered by
  `email.test.ts:282-321`.
- Non-blank invalid stream var fails closed: `resolveFromAddress`
  (`email.ts:111-123`) throws for any sender whose domain is not
  swiftjob.online or a subdomain; there is no silent fallback to a valid
  `EMAIL_FROM`. Covered by `email.test.ts:372-424`, including the
  fallback-path cases at `email.test.ts:407-414`.
- Streams are independent: valid transactional-only config works while
  outreach still falls back, and vice versa, by construction at
  `email.ts:133-153`. Covered by `email.test.ts:323-370`.
- Typing/docs agree: optional vars in `env.ts:6-8`, `EMAIL_FROM` required at
  `env.ts:5`; documented at `.dev.vars.example:12-26`.

## Domain validation (incl. subdomains) - PASS with P2 hardening gaps

Passes:

- Apex and subdomains accepted, lookalikes rejected
  (`email.ts:101-109`): `evil-swiftjob.online` and
  `swiftjob.online.evil.com` fail both checks; tests at
  `email.test.ts:392-405`; probe confirmed.
- Verified-subdomain sender accepted: `hello@news.swiftjob.online`
  (`email.test.ts:351-366`); probe confirmed.
- Domain is lowercased before comparison (`email.ts:58`), so uppercase
  domains pass; probe confirmed `Careers <careers@SWIFTJOB.ONLINE>` passes.
- Trailing junk fails safe: probe showed `swiftjob.online.`,
  `swiftjob.online:25`, `<careers@swiftjob.online> trailing` and
  `careers@swiftjob.online>` all rejected.

## Postal footer escaping/order - PASS

- Getter trims only (`email.ts:159-161`); whitespace-only counts as unset
  (test `email.test.ts:441-444`).
- Footer render (`email.ts:290-301`): split on real newlines, trim, drop
  blanks, `esc()` each line, join with `<br>`. Escaping happens after
  splitting, so markup in the env value cannot inject tags or fake breaks
  (test `email.test.ts:478-486`).
- Order in shared layout (`email.ts:448-454`): `SwiftJob` title (450) ->
  postal block (451) -> `Remote opportunities with SwiftJob` tagline (452)
  -> website link (453). Asserted by index comparison in
  `email.test.ts:462-469`; also present in plain text (469) and in every
  template via the shared layout (471-476).

## Suppression / unsubscribe / retry / idempotency - PASS (intact)

- Suppression: common to all streams. `sendEmail` checks
  `emailDeliveryService.isSuppressed(opts.to)` before any Resend call and
  throws (`email.ts:198-200`); lookup normalizes trim/lowercase
  (`emailDelivery.ts:220-228`); suppressions are created only from verified
  webhook complaint/permanent-bounce events (`emailDelivery.ts:180-205`).
  Wave1 only added From resolution before this check (`email.ts:197`);
  either failure mode results in no send.
- Unsubscribe: outreach-only, as intended. `prepareOutreach`
  (`email.ts:256-271`) checks `isUnsubscribed` (repo normalizes
  trim/lowercase, `repositories.ts:1590-1599`), creates an encrypted-token
  link (`emailUnsubscribe.ts:92-98`), and sets `List-Unsubscribe` +
  one-click headers (266-269). Visible line rendered escaped in both
  outreach templates (`email.ts:273-280`, `email.ts:491`, `email.ts:859`).
  Transactional templates contain no unsubscribe (test
  `email.test.ts:223-244`), so magic-link/status mail is not blocked by an
  outreach opt-out - but it is still suppression-blocked. Correct split.
- Retry: max 3 attempts (`email.ts:201`), retryable provider errors only
  (`email.ts:206-210`, break logic at 226-244), transport exceptions always
  retried (237-243), bounded backoff 1s then 2s (`email.ts:246`).
  Missing `RESEND_API_KEY` throws before the loop (`email.ts:202`) - fail-fast, acceptable.
- Idempotency: one `crypto.randomUUID()` per `sendEmail` call
  (`email.ts:205`) reused on every retry attempt via the SDK options
  argument (`email.ts:225`). Verified against the installed `resend` SDK:
  the second argument becomes an `Idempotency-Key` header, not a body field.
  Cross-call residual risk is P2-6 below (pre-existing, not a Wave1 regression).

## Payload leakage to Resend - PASS

- The provider payload is enumerated explicitly (`email.ts:215-225`):
  `to`, `subject`, `html`, `headers`, `tags`, derived `text`, `from`,
  `replyTo`. The internal `stream` field (`email.ts:189-195`) is never
  spread into the payload (the pre-Wave1 `...opts` spread is gone).
- `headers` is only the outreach List-Unsubscribe pair, undefined for
  transactional mail; `tags` are static category strings per sender
  (`email.ts:911`, `email.ts:928`, `email.ts:949`, `email.ts:959`,
  `email.ts:974`, `email.ts:990`, `email.ts:1026`, `email.ts:1042`,
  `email.ts:1066`). No cc/bcc/attachments/variables/personalisation fields.
- Extra formatter inputs do not leak: e.g. `sendStatusUpdate` spreads
  `...data` including `email` into the formatter (`email.ts:948`) and
  confirmation passes `applicationId`/`email` (`email.ts:985-991`), but the
  formatters render only bound fields (`email.ts:712-758`,
  `email.ts:654-678`) and only the resulting HTML string is sent.
  `referredBy` is accepted by the referral formatter but never rendered
  (`email.ts:831-868`).
- Intended bound data only: HR subjects include that application's
  id/name/reference (`email.ts:957`, `email.ts:972`) for the HR recipient;
  candidate subjects carry only position/status. Tech-check mail contains
  no device/report detail (`email.ts:886`), consistent with `AGENTS.md:9,21`.
- Logging is clean: success/warn logs carry only provider id, attempt and
  error name (`email.ts:229-242`) - no recipient, subject or body.

## Findings

Severity guide: P0 = live breakage/security/data loss. P1 = intended
behaviour silently not delivered (here: ops/provisioning). P2 = hardening,
docs, or test-coverage gap with no current exploitable path.

### P0

None.

### P1

- **P1-1 CI does not provision the new stream/postal/support vars.**
  `.github/workflows/ci-cd.yml:191-219` sets secrets only for
  `DATABASE_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, `HR_EMAIL`, `JWT_SECRET`,
  `ADMIN_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`,
  `RESEND_WEBHOOK_SECRET`; conditional puts exist only for
  `ADMIN_USERNAME` and `RESEND_WEBHOOK_SECRET` (214-219).
  `workers-api/wrangler.toml:9-11` sets only `NODE_ENV`/`FRONTEND_URL`.
  `README.md:50-53` still lists the old secret set. Impact: after a normal
  CI deploy both streams use `EMAIL_FROM` (shared reputation - the thing
  Wave1 set out to separate) and the postal footer never renders, unless an
  operator set the values manually in Cloudflare. No breakage (fallback is
  correct), but the headline Wave1 benefit is not guaranteed live.

### P2

- **P2-1 Malformed subdomain labels pass sender validation.**
  `email.ts:53-59` + `email.ts:101-109`: probe confirmed these pass -
  `x@.swiftjob.online`, `x@..swiftjob.online`, `x@foo..swiftjob.online`,
  `x@-bad.swiftjob.online`, `x@bad-.swiftjob.online`, and the multi-address
  string `a@evil.com, b@swiftjob.online` (extraction takes the last `@`).
  Impact is limited: env values are operator-trusted, and Resend will reject
  a malformed From at send time (fail-closed, no spoofing/leak). Still,
  validation should reject empty/hyphen-edge labels and address lists.
- **P2-2 `getSupportEmail` is apex-only while senders allow subdomains.**
  `email.ts:62-70` requires `addressDomain(...) === "swiftjob.online"`, so
  `SUPPORT_EMAIL`/`HR_EMAIL` on a subdomain (e.g. `news.swiftjob.online`)
  is silently skipped for Reply-To (`email.ts:224`) in favour of the next
  candidate or `careers@swiftjob.online` (`email.ts:47`). Surprising
  inconsistency with `isSwiftJobDomain` at `email.ts:101-109`; either reuse
  the helper or document apex-only. `.dev.vars.example:29` currently says
  only "defaults to HR_EMAIL".
- **P2-3 Postal address length is unbounded.**
  `email.ts:159-161` only trims; `email.ts:290-301` renders every line into
  every email via the shared layout (`email.ts:451`). A misconfigured huge
  value bloats all mail and could hit provider payload limits.
- **P2-4 Stream-example docs blur the separation guidance.**
  `.dev.vars.example:14-22`: the transactional comment cites
  `news.swiftjob.online` as a subdomain example (that subdomain is the
  planned outreach stream), and neither comment states that a distinct
  subdomain - not merely a different local-part on the apex - is what
  separates reputation. Also `.dev.vars.example:25` ("Use real newlines")
  is ambiguous for `.dev.vars`: the footer splits only on real LF/CRLF
  (`email.ts:294`), so a literal backslash-n renders literally.
- **P2-5 No automated classification/payload regression test.**
  `email.test.ts:282-490` covers getters, formatter escaping and postal
  rendering, but `sendEmail` is private (`email.ts:189`) and no test asserts
  (a) each `emailService` method's stream, or (b) the exact Resend payload
  keys / absence of `stream`. Classification above was verified by source
  read; a future misclassification or reintroduced `...opts` spread would
  pass the current suite. The Resend client is cached at module level
  (`email.ts:85-96`), which makes mocking awkward without a small refactor.
- **P2-6 Idempotency is per-call only (pre-existing residual).**
  `email.ts:205` generates a fresh key per `sendEmail` invocation, reused
  across its 3 attempts (`email.ts:225`). If Resend accepted a send but all
  responses were lost, the call throws and a caller-level retry (e.g.
  referral claim undo at `referrals.ts:598-602`, or a re-run of
  `applications.ts:68-98`) sends with a new key - a duplicate is possible in
  that narrow window. Within-call dedup (the timeout case the code targets)
  works. Fixing properly needs stable logical-message ids plumbed through
  senders; treat as deferred design, not a Wave1 regression.

## FIXABLE_NOW

Exact file + change for the fix wave. F1-F5 are small and safe; F6 is
deliberately deferred (design, not a rush fix).

- **F1 (P1-1) Provision stream vars via CI.**
  File: `.github/workflows/ci-cd.yml`
  - In the "Set Worker secrets" step env block (lines 191-202) add:
    `EMAIL_FROM_TRANSACTIONAL: ${{ secrets.EMAIL_FROM_TRANSACTIONAL }}`,
    `EMAIL_FROM_OUTREACH: ${{ secrets.EMAIL_FROM_OUTREACH }}`,
    `EMAIL_POSTAL_ADDRESS: ${{ secrets.EMAIL_POSTAL_ADDRESS }}`,
    `SUPPORT_EMAIL: ${{ secrets.SUPPORT_EMAIL }}`.
  - In the `run:` script (lines 203-219) add conditional puts modelled on
    lines 214-219, one per new var:
    `if [ -n "${VAR:-}" ]; then printf '%s' "$VAR" | pnpm exec wrangler secret put VAR --name swiftjob-workers-api; fi`
    Do **not** add them to the required loop at line 205 - unset must keep
    the intentional `EMAIL_FROM` fallback.
  - File: `README.md:50-53` - extend the optional-secrets list with
    `EMAIL_FROM_TRANSACTIONAL`, `EMAIL_FROM_OUTREACH`,
    `EMAIL_POSTAL_ADDRESS`, `SUPPORT_EMAIL`.
  Operator must still create the GitHub secrets (and verify the outreach
  subdomain is verified in Resend) - this audit performed no deploy/DNS.
- **F2 (P2-1) Tighten domain-label validation.**
  File: `workers-api/src/services/email.ts`
  - Replace `isSwiftJobDomain` (101-109) with label validation, e.g.:
    accept `swiftjob.online`; otherwise require the
    `.swiftjob.online` suffix and that every subdomain label matches
    `/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/` (rejects empty labels, leading/
    trailing dots and hyphen-edge labels).
  - In `addressDomain` (53-59) or `resolveFromAddress` (111-123), reject a
    mailbox containing whitespace, `,`, `;`, `<` or `>` outside the single
    optional bracketed display form (rejects the multi-address probe case).
  - File: `workers-api/src/services/email.test.ts` - add invalid cases to
    the table at lines 374-415: `x@.swiftjob.online`,
    `x@foo..swiftjob.online`, `x@-bad.swiftjob.online`,
    `a@evil.com, b@swiftjob.online`; keep existing lookalike cases.
- **F3 (P2-2) Make support-address domain rule consistent.**
  File: `workers-api/src/services/email.ts:67`
  - Change `addressDomain(address) === "swiftjob.online"` to
    `isSwiftJobDomain(addressDomain(address))` (function declarations hoist;
    callable from line 62). Add a test beside `email.test.ts:246-264`:
    `SUPPORT_EMAIL: support@news.swiftjob.online` is returned by
    `getSupportEmail()`.
  - Alternative if apex-only is deliberate: keep the code and document
    "apex swiftjob.online only" at `.dev.vars.example:29`. Pick one; do not
    leave the silent inconsistency.
- **F4 (P2-3, P2-4) Cap postal footer and clarify docs.**
  - File: `workers-api/src/services/email.ts:293-298` - in the footer chain,
    after `.filter(Boolean)` add `.slice(0, 8)` and map each line with
    `esc(line.slice(0, 200))` before joining. Add a long-input assertion to
    the postal test (`email.test.ts:426-490`) verifying truncation.
  - File: `workers-api/.dev.vars.example:14-26` - reserve
    `news.swiftjob.online` wording for outreach; state a distinct verified
    subdomain separates reputation (different local-part alone does not);
    clarify the postal value must contain actual line breaks (quote it in
    `.dev.vars`), a literal `\n` renders literally per `email.ts:294`.
- **F5 (P2-5) Lock classification/payload with a pure builder test.**
  - File: `workers-api/src/services/email.ts` - extract the payload object
    from `sendEmail` (215-225) into an exported pure helper
    (e.g. `buildResendEmailPayload(opts, from, replyTo)`) used by
    `sendEmail`; no behaviour change.
  - File: `workers-api/src/services/email.test.ts` - assert the built
    payload's keys are exactly
    `to, subject, html, text, from, replyTo` (+ `headers`/`tags` when set),
    that `stream` is absent, and that each of the 9 `emailService` methods
    routes to its documented stream (via the builder/from-getters).
  Run the CI email command and Worker typecheck after F5.
- **F6 (P2-6) Deferred - do not rush.**
  Stable cross-call idempotency keys need a logical-message id per sender
  (referral id, application id + category, etc.) plumbed through
  `email.ts:189-205` and call sites (`referrals.ts:573,708`,
  `applications.ts:72,83,170`, `index.ts:813,1493,1684,3371,3574`), with
  care that legitimate later re-sends are not suppressed. Needs its own
  design + mocked-provider tests; not required for Wave1.

## Residual risks / limits of this audit

- Production values of `EMAIL_FROM_TRANSACTIONAL`, `EMAIL_FROM_OUTREACH`,
  `EMAIL_POSTAL_ADDRESS`, `SUPPORT_EMAIL` were not inspected (no
  dashboard/wrangler access used); P1-1 is a repo/CI provisioning gap, and
  live stream separation additionally depends on the outreach subdomain
  being verified at Resend/DNS level, which was out of scope (no DNS).
- No real email was sent; Resend-side acceptance of any configured sender
  is untested by design of this audit.
- Dark-mode rendering was not re-checked in mail clients (per
  `AGENTS.md:22`, universal rendering must not be claimed); postal footer
  colour is inline mint on the navy footer (`email.ts:300`, `email.ts:449`)
  and is readable in both modes by construction.
