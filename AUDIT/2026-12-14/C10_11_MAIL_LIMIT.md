# C10_11 — MAIL LIMIT audit (Resend free 100/day vs paid no-daily-limit framing)

Read-only, code-only audit, 2026-12-14. No edits (other than this file and the
`FIXABLE_NOW.md` append), no email sent, no live Resend/plan verification attempted —
the "Resend Free 100/day, paid no daily limit" premise is taken from the task and
checked only for how faithfully the code implements/documents it.

## Verdict in one paragraph

The daily-limit plumbing is now internally consistent at **default 100, ceiling
100,000**: repo fallback, Drizzle default, migration 024's target value, the service
clamp, and the Settings UI range all agree, and the PUT endpoint's activity log now
records requested/rounded/persisted values. Two things still mislead or cap:
(1) the Mail tab silently hides the server's budget trim — `POST /mail/send` returns
`skipped`, but `MailAdmin` doesn't declare or display it, so a partial send looks
complete; (2) the "daily limit" only counts and gates **referral** sends (custom
mail and all transactional mail are neither counted nor gated), while the Settings
hint and Overview label imply total sending volume. The one remaining hard 100 is
the per-request recipient cap on `/mail/send` (schema + 5 frontend literals) —
disclosed in the UI, tied to a Worker comment, but it is now the binding constraint
on the Mail path for paid plans while the Referrals path has no batch cap at all.

## 1. Trace matrix (requested items)

| # | Item | Location | Finding | Verdict |
|---|------|----------|---------|---------|
| 1a | Repo fallback default | `workers-api/src/repositories.ts:1053-1057` (`getSettings` insert + synthetic return) | Both literals `100` | ✅ |
| 1b | Drizzle default | `workers-api/src/schema.ts:294` | `.default(100)` | ✅ |
| 1c | Migration 024 | `workers-api/migrations/024_daily_send_limit_resend.sql:6-8` | `SET daily_send_limit=100 WHERE id=1 AND daily_send_limit=5` — factory-default rows only, custom admin values preserved; comment (`:1-4`) states the Free/paid premise | ✅ (see §2.5 for the column-default residue) |
| 1d | Historical 004 | `workers-api/migrations/004_referrals.sql:30,35` | Column `DEFAULT 5`, seed `5` — superseded only if/when 024 runs in order (runner applies all `migrations/*.sql` lexically, `migrate.mjs:35-42`) | ⚠️ dormant (§2.5) |
| 2 | Server clamp ceiling | `workers-api/src/services/referrals.ts:524-531` | `Math.max(1, Math.min(100000, limit))`, comment (`:525-527`) matches premise; silent clamp, no error; sole enforcer (repo setter `repositories.ts:1060-1069` stores verbatim; no DB `CHECK` beyond `id=1`, `004:29`) | ✅ with §2.4 caveats |
| 3a | Settings validation | `Settings.tsx:152-161` | Rejects non-finite / `<1` / `>100000` with matching message (`:154`); sends `Math.round(parsed)` | ✅ |
| 3b | Settings input | `Settings.tsx:296-306` | `type=number min=1 max=100000`, no `step` (fractions round-tripped via (3a) rounding) | ✅ |
| 3c | Settings hint | `Settings.tsx:273-278` | "Resend Free allows 100/day; paid Resend plans have no daily limit — set this to match your Resend plan." Premise-accurate; population scope is the problem (§2.2) | ⚠️ wording |
| 3d | Settings gauge | `Settings.tsx:232-240,279-292` | `remaining`/`dailyLimit` direct from status; percent clamped `min(100,…)` | ✅ math |
| 4a | PUT rounding | `workers-api/src/index.ts:4827-4832` | `Number(body?.limit)` → finite check → `Math.round` → service clamp | ⚠️ (§2.4) |
| 4b | PUT logging | `index.ts:4833-4837`, helper `:4195-4211` | `detail:{limit (rounded, pre-clamp), requested: rawLimit, persisted: settings}` — persisted row carries the clamped value, so the audit distinguishes all three. Fire-and-forget (`waitUntil`, failures only `console.error`) | ✅ (fixes C8_12 §2.4) |
| 5 | `getSendStatus` remaining | `services/referrals.ts:533-541`; `repositories.ts:821-832` | `remaining=max(0, limit−sentToday)`; `sentToday`=COUNT referrals `status='Sent' AND email_sent_at>=UTC-midnight` | ✅ math, ⚠️ population/clock (§2.2, §2.7) |
| 6a | mail/send budget trim | `index.ts:4288-4301` | Referral mode only: `remaining<=0`→429 no-send; else `toProcess=recipients.slice(0,remaining)`; per-recipient status check skipped (`:4315`) in favour of this pre-check + atomic claim | ✅ server |
| 6b | mail/send `skipped` | `index.ts:4402-4408` | Returns `skipped: recipients.length−toProcess.length` (numeric; 0 in custom mode / no trim) | ✅ server |
| 6c | Frontend display of `skipped` | `MailAdmin.tsx:44-49,281-286,695-747` | `SendResponse` has **no `skipped` field**; result panel shows sent/created/failed only | ❌ **§2.1** |
| 7a | `sendToReferrals` cap | `services/referrals.ts:543-551,639-640` | `requested=floor(count)` if finite>0 else `ids.length`; `cap=min(requested,remaining)`; slice. **No 100 cap.** No `skipped` in response | ✅ cap, ⚠️ reporting (§2.6) |
| 7b | Referrals tab client cap | `ReferralsAdmin.tsx:1064-1116,1277-1287` | Pre-truncates to `min(batchCount‖selected, status.remaining)`; confirm dialog + alert account for the remainder; batch input `max={status.remaining}` (dynamic, not 100) | ✅ mostly (§2.6 wording) |
| 8 | Per-batch 100 schema cap | `index.ts:4216-4231` (`.max(100)` `:4225`); `MailAdmin.tsx:239-242,307-309,429-432,678` | Hard 100/request, both modes, mirrored in 4 frontend sites; comment at `index.ts:4390-4391` ties it to Worker limits | ⚠️ **§2.3** — the only remaining hard-100 send cap |

## 2. Findings

### 2.1 (Medium) Mail tab drops `skipped` — a budget-trimmed batch presents as complete

`MailAdmin.tsx:44-49` declares `SendResponse {sent, created, failed, results}` —
no `skipped`. The server sends it (`index.ts:4405`); `handleSend` casts the JSON
through (`:281-286`) so the value arrives in the object but is never read (no
occurrence of `skipped`/`remaining`/`dailyLimit`/`referrals/status` anywhere in
`MailAdmin.tsx`). Consequences:

- Partial trim (e.g. remaining 80, submitted 100): result header keys off
  `result.failed.length===0` (`:698-711`), so with 0 failures it renders the plain
  check-icon "Delivery result"; summary (`:713-718`) reads "80 delivered · N created
  · 0 failed" — the 20 never-attempted recipients appear nowhere, the list shows
  only processed emails, and sent+failed visibly doesn't sum to what was submitted.
- No pre-send warning is possible: MailAdmin never fetches send status, and its
  checklist (`:303-343`) covers only recipient count/role/subject. The hard-stop
  case is fine — `remaining<=0` returns 429 whose `error` string is thrown and shown
  (`:282-285`) — but every partial trim is silent.
- Contrast `ReferralsAdmin.tsx:1078-1108`, which confirms *before* sending and
  reports the not-attempted remainder *after* — the pattern the Mail tab lacks.

Backend behaviour itself is correct (trim, 429, atomic per-recipient claim via
`markSent`); this is display-only. Fixable now, frontend-only (see FIXABLE_NOW).

### 2.2 (Medium) The limit's population is referral sends only — the copy implies total Resend volume

`countSentToday` (`repositories.ts:821-832`) counts rows in the *referrals* table.
Therefore:

- **Custom mode is ungated and uncounted.** The budget block in `/mail/send` runs
  only `if (mode === "referral")` (`index.ts:4288-4301`); custom sends process the
  whole (≤100) batch every time (`:4350-4370`) and never touch the gauge. Repeatable
  without limit beyond the per-batch schema cap and the global per-IP limiter
  (`index.ts:352-357`, 100 req/15 min — an isolate-local request limiter, not an
  email-day budget).
- **Transactional mail is uncounted** (magic links, confirmations, etc. never write
  a `Sent` referral row), and nothing in `getSendStatus` queries Resend quota.

So on a Free plan the app gauge can read "remaining: 40" while Resend's own 100/day
has already been consumed by custom/transactional sends (provider-side rejection,
not an app-side 429). The code comments are honest about the premise
(`services/referrals.ts:525-527`, `024:2-4`), and the Settings card is headed
"Referred-candidate emails" (`Settings.tsx:272`) with Overview's sublabel correctly
saying "referral emails left today" (`Overview.tsx:142-146`) — but Settings' hint
says the limit "protects your sending volume for the day" (`Settings.tsx:274-276`)
and Overview's card label is the unqualified "Daily email limit"
(`Overview.tsx:136`). Either the population should be named referral-only everywhere
(copy), or custom mode should be gated too (product decision — the same open
question as C8_11's custom-mode note). Not fixable-now beyond the label copy.

### 2.3 (Low) Per-batch 100 is now the binding cap on the Mail path for paid plans

With the daily limit raiseable to 100,000, `POST /mail/send` still accepts at most
100 recipients per request (both modes), so >100/day via the Mail composer means
repeated batches — while the Referrals-tab path (`POST /referrals/send` →
`sendToReferrals`, `index.ts:4789-4819`) has no batch cap at all and can attempt up
to `remaining` in one call. The schema cap is at least disclosed (frontend guard
`:239-242`, checklist "X of 100 recipients" `:309`, inline alert `:429-432`, disabled
Send `:678`) and the server comment gives the rationale — up to 100 recipients with
4-way concurrency already strains Worker wall-clock/subrequest budgets
(`index.ts:4390-4400`); referral mode does several DB ops per recipient. Raising it
is therefore a chunking/queueing/perf decision, not a literal bump: a naive
`.max(1000)` risks request timeouts (and the failure would surface as the generic
500). Via API directly, >100 collapses into the same generic 400 as a malformed
email (`index.ts:4243-4247`) — the batch reason is never stated server-side.
`PICKER_PAGE_SIZE=100` (`MailAdmin.tsx:776`) is pagination page size, **not** a send
cap — cleared.

### 2.4 (Low) PUT /limit silently clamps where the UI rejects; the service relies on its caller to round

- UI contract: reject outside 1–100,000 (`Settings.tsx:153-154`).
- API contract: any finite `Number(body.limit)` is rounded and clamped with 200 —
  `0`, `-5`, `null`, `[]` → 1; `999999999` → 100,000; `"500"` accepted
  (`index.ts:4827-4832` → `services/referrals.ts:528`). Only non-finite/absent
  yields 400 (`:4828-4830`).
- Mitigation is real: the activity detail records raw, rounded, and persisted
  values (`:4836`), and the response returns the persisted settings, so nothing is
  hidden from an auditor. But an API caller gets no `clamped` signal.
- The service itself does not round or guard NaN (`Math.min(100000, NaN)` → NaN
  propagates); it is safe only because the PUT handler rounds and finite-checks
  first. Defence-in-depth nit, not a live bug.
- Settings-side residue: after a fractional save (e.g. type `100.6` → stored 101),
  the gauge refetches correctly (`Settings.tsx:166-170`) but `limitInput` is never
  resynced, so the box keeps showing the pre-round value. Also `load()` seeds the
  input via a truthiness check (`:134-136`) — a (currently impossible via the clamp)
  stored `0` would render blank instead of `0`.

### 2.5 (Low) Postgres column default is still 5 — migration 024 fixes the row, not the default

Every *code* default is 100 (repo fallback ×2, Drizzle, 024's UPDATE target), and
fresh ordered migrations end at 100 because the seeded row is exactly the `= 5`
row 024 rewrites. But 024 never `ALTER`s the column default from 004
(`daily_send_limit integer NOT NULL DEFAULT 5`), so any future insert omitting the
column would get 5. Dormant today: the only inserts are `repositories.ts:1055`
(explicit 100) and `:1064` (explicit clamped limit). Worth a one-line additive
migration when next touching migrations; not a live inconsistency.

### 2.6 (Low) Referrals-tab accounting is honest pre-send but misattributes the reason, and the server reports no skipped

- `ReferralsAdmin.tsx:1079-1107` computes `notAttempted = ids.length − toSend.length`
  where `toSend` already folds in the admin's own optional "Send first N"
  (`batchCount`, `:1068`). If N (not the limit) caused the trim, the confirm still
  says "Daily limit allows only N of your M selected…" and the post-send alert
  still says "daily limit already reached" — wrong attribution in the
  self-capped case. (The server re-caps correctly regardless, using its own fresh
  `remaining`, `services/referrals.ts:544-550`.)
- `sendToReferrals` returns only `{sent, failed, status}` (`:639-640`) — no skipped
  count — so if a concurrent sender consumed slots between page load and POST, the
  extra server-side trim is invisible in the alert arithmetic (`sent + failed <
  attempted`, unexplained). Frontend-derivable (`attempted − sent − failed.length`)
  but currently not derived. Server-side `skipped` (parity with `/mail/send`) is the
  cleaner fix; that part is backend, not fixable-now.

### 2.7 (Info) Remaining math, clock, and race semantics — correct, with two undocumented properties

- `remaining = max(0, dailyLimit − sentToday)` (`services/referrals.ts:539`) floors
  correctly when sent exceeds a lowered limit. `sentToday` counts `status='Sent'`
  with `email_sent_at >=` UTC midnight (`repositories.ts:823-830`); failed sends
  roll back their claim (`services/referrals.ts:628-630,757-762`) and so don't count
  — correct.
- The reset clock is **UTC midnight**, but no UI surface says so: Settings gauge
  "Sent today" (`Settings.tsx:282`), Overview sublabel (`Overview.tsx:145`), and the
  Referrals strip (`ReferralsAdmin.tsx:1201-1202`) all say "today" unqualified.
  Copy-only fix available.
- The cap is enforced by pre-slicing against a snapshot, not an atomic counter;
  concurrent senders can overshoot, and in-flight claimed emails are deliberately
  still delivered (documented `:620-623`). `sentToday` can therefore exceed
  `dailyLimit` for the day; `remaining` floors at 0 and subsequent sends 429/no-op.
  Accepted-by-design per the comment; noted for completeness.

## 3. Cleared (searched, not mail-daily caps)

- All other `100`s in `workers-api/src`: string-length zod caps, pagination clamps
  (`index.ts:2904,4894`), repo `.limit(100)` defaults, percent maths
  (`Overview.tsx:112-120`, `Settings.tsx:232-240`), and the global API limiter
  (`index.ts:352-357`) — none bound daily email volume (the limiter bounds request
  *rate per IP per isolate*, listed in §2.2 only as the custom-mode backstop).
- No stale "default 5" or "max 100 daily" statements in app code/docs outside
  migration 004 (historical, §2.5) and pre-existing AUDIT reports (C8/C9 series,
  which describe the pre-change 1–100 clamp).
- `POST /referrals/send` route (`index.ts:4789-4819`): no ids/count cap of its own;
  `body.count` is passed unchecked but sanitised by the service (floor, finite,
  >0, then min with remaining). No 100 anywhere on this path.
- Single-recipient path `sendInvitationToRecipient` (`services/referrals.ts:643-771`)
  enforces the same `remaining<=0` gate unless the route pre-checked
  (`:710-720`) — consistent.

## 4. Test coverage gap (Info)

No test file covers the limit surface: `workers-api/src/**/*.test.ts` (7 files)
contains no referrals-service, `getSendStatus`, clamp, or `mailSendSchema` tests.
A regression suite worth adding when next in this code: clamp table for
`setDailySendLimit` (0/−1/1.5/100000/100001/NaN via the PUT handler), `remaining`
floor at 0, mail/send trim + `skipped` arithmetic at remaining < batch, and the
`.max(100)` rejection — all with a stubbed repository/provider, no real sends.
