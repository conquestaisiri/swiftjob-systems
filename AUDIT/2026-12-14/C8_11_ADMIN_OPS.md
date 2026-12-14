# C8-11 — Admin ops audit: Jobs / Mail / Campaigns / Contacts / Referrals / Rewards (2026-12-14)

Read-only static audit. No code edited except this file. Line references are to the
tree as audited 2026-12-14. No live API calls, mail sends, deploys, or DB writes
were performed. Scope per brief: frontend payload vs API whitelist, 401 handling,
hidden/expired jobs, mail results/errors, campaign UTM/copy, contacts import,
reward payout state machine.

Files traced end-to-end (frontend → `workers-api/src/index.ts` → service/repository):

- `artifacts/swiftjob-systems/src/pages/Admin/JobsAdmin.tsx`, `MailAdmin.tsx`,
  `CampaignsAdmin.tsx`, `ContactsAdmin.tsx`, `ImportModal.tsx`,
  `ReferralsAdmin.tsx`, `CandidateReferralRewardsAdmin.tsx`
- `artifacts/swiftjob-systems/src/lib/adminApi.ts`, `adminAuth.ts`, `mailRecipients.ts`
- `workers-api/src/index.ts` (admin routes), `services/jobs.ts`,
  `services/campaigns.ts`, `services/referrals.ts`, `repositories.ts`

## Verdict

**CONDITIONAL FAIL.** The happy paths are unusually well-instrumented (atomic
`markSent` claims, honest partial-failure copy in Mail, correct Live/Expired/Hidden
partitioning in Jobs, central 401 handling in `adminFetch`). But there is one
deterministic guard bypass (daily send limit in Mail referral mode), one whole
surface with missing 401 handling (Jobs mutations), expired roles still offered
as selectable destinations in two pickers, silent column loss in contacts import,
page-local counts presented as totals in Contacts, and a reward state machine
whose only server invariant is `paid ⇒ hired` — everything else, including
un-paying and hire→applied downgrades, is freely allowed with no confirmation,
no paid-at reference, and a misleading rounding display.

| # | Severity | Finding |
|---|----------|---------|
| C8-11-01 | **High** | Mail referral mode bypasses the daily send limit (deterministic, not a race) |
| C8-11-02 | **High** | JobsAdmin save/delete/toggle have no 401 handling; delete discards the server error |
| C8-11-03 | **High** | Expired jobs are offered as “open roles” in Mail + Campaign destination pickers |
| C8-11-04 | **High** | Contacts import silently drops detected columns (city/country/source/notes/referredBy/jobTitle/meetingUrl) |
| C8-11-05 | Medium | Contacts footprint chip counts are current-page counts labelled as totals |
| C8-11-06 | Medium | Reward payout: single-field PATCH + weak transitions + no paid audit + money rounding |
| C8-11-07 | Medium | Jobs payload is whitelist-by-omission both ways; server does not enforce the UI’s enums |
| C8-11-08 | Medium | Campaign `jobSlug`/`utmSource` unvalidated server-side; UTM attribution leaks at the CTA |
| C8-11-09 | Medium | Mail API collapses every schema failure into “valid recipient emails are required”; custom subject/body failures become per-recipient failures |
| C8-11-10 | Low | Assorted: dead `!res.ok` checks after `adminFetch`, stale-snapshot toggle PUT, picker truncation >5,000 referrals, import updated-count inflation, paste-split fragility |

---

## 1. Frontend payload vs API whitelist

### 1.1 Jobs (`JobsAdmin.tsx` ↔ `POST/PUT /api/admin/jobs` → `services/jobs.ts:normalizeInput`)

The API is **whitelist-by-omission**, not strict: `normalizeInput` reads named keys
and ignores everything else (`services/jobs.ts:227-403`). The frontend mostly
sends exactly the whitelisted set, with three oversend/undersend exceptions:

- **Oversend (editor + toggle):** `toForm(job)` stringifies *every* key on the
  API job object — including `id`, `createdAt`, `updatedAt` (and
  `companyId`/`employerId`, which have no editor field) — and `handleSubmit`
  sends all of them back (`JobsAdmin.tsx:79-96, 182-200`). Harmless today
  because the server ignores unknown keys, but it means the wire contract is
  “whatever the GET returned, echoed,” not an explicit DTO. Any future
  `.strict()` schema would break every edit/toggle at once.
- **Undersend is intentional and correct for structured fields:** absent key =
  preserve existing value on PUT; explicit `""`/`null` = clear
  (`services/jobs.ts:446-466`). The editor always sends the full form, so this
  only matters to partial API clients. Salary pairing is correctly re-validated
  post-merge with legacy-tuple grandfathering (`:468-486`).
- **Type coercion is stringly on the wire and strict on the server:**
  `salaryMinCents`/`salaryMaxCents`/`referralRewardCents` are sent as digit
  strings; the server’s `parseCentsToken` (`:137-157`) accepts only `/^\d+$/`
  strings or safe-integer numbers. Free-text salary inputs (`JobsAdmin.tsx:402-421`)
  have no client validation, so `3000.00` fails server-side with a clear 400 —
  acceptable, but the help text (“cents”) is the only guidance.
- **`referralRewardCents` whole-dollar rule is not actually enforced:**
  the server message says “whole-dollar amount from $40 to $100” (`:269-276`)
  but only range-checks 4000–10000. `$80.50` (8050) is accepted via the
  editor’s `Number(v)*100` conversion (`JobsAdmin.tsx:373`) despite
  `step="1"`. Downstream displays then round it (see §7).
- **Enum gap (server weaker than UI):** the UI restricts
  `employmentType ∈ {Full-time, Part-time, Contract}`, `workArrangement = Remote`
  only, `experienceLevel ∈ {Entry-Level, Mid-Level, Senior}` (`:54-57`), with the
  comment “SwiftJob is remote-only — admins cannot publish hybrid/on-site
  roles.” `normalizeInput` validates none of these — it only requires non-empty
  trimmed strings (`:231-236, 374-378`). A direct API caller can publish
  `Hybrid`/`On-site` today. The UI types (`data/jobs.ts:6-8`) declare the unions
  including `Hybrid`/`On-site`, so nothing type-checks either layer.
- **`applicationQuestions`:** editor joins prompts with `\n` and regenerates
  `id: custom-N, required: true` on submit (`:185-188`). Server enforces
  ≤6, 8–240 chars, no duplicates (`shared/application-questions.ts:164-205`);
  the UI label says “up to 6” but has no client-side count/length check — errors
  surface only via the save-error banner. Acceptable;(ids/required flags from a
  previous save are intentionally not preserved).
- **Default reward trap:** `EMPTY_FORM.referralRewardCents = "8000"`
  (`JobsAdmin.tsx:113`). Every new job created without touching the field —
  or forgetting it — silently gets an $80 referral reward. The field is not
  marked required and clearing it is possible, but the default is a silent
  financial commitment per role.
- **`expiresAt` time truncation on edit:** the picker displays
  `(form.expiresAt ?? "").slice(0, 10)` (`:448`). A job stored with a full
  datetime instant loses its time component on any editor save (date-only is
  re-expanded to 23:59:59.999Z server-side, `services/jobs.ts:337-344`).
  Behaviour is consistent, but an admin extending expiry by editing an
  unrelated field silently moves the deadline to end-of-day.

### 1.2 Campaigns (`CampaignsAdmin.tsx` ↔ `campaignSchema`, `index.ts:3189-3203`)

Frontend payload (`:218-228`) matches the zod schema field-for-field:
`name, slug (slugified), channel, utmSource|null, jobSlug|null, headline,
subheadline, ctaLabel, isEnabled`. Two whitelist holes are server-side:

- **`jobSlug` has no format or existence check** — `z.string().max(80)`
  only (`index.ts:3198`). Any string is stored; `campaignService.create/update`
  never calls `jobService` (`services/campaigns.ts:44-86`). A typo’d or deleted
  slug persists indefinitely and the public page silently falls back to
  `/careers` (`services/campaigns.ts:10-25`).
- **`utmSource` is stored raw** (max 80, no trim-to-slug). The UI derives a
  slugified/channel fallback only when *building the copy link*; the stored
  value goes to analytics verbatim (see §5).

Slug uniqueness is correctly pre-checked in both create and update with a
clean 409 (`services/campaigns.ts:55-57, 80-83`; route maps to 409,
`index.ts:3243-3245, 3279-3281`).

### 1.3 Mail (`MailAdmin.tsx` ↔ `mailSendSchema`, `index.ts:4044-4059`)

Payload (`MailAdmin.tsx:256-263`): `{recipients[{email,fullName?}], mode,
referredBy?, jobSlug?, subject?, body}`. The schema is `z.object` **without**
`.strict()`, so unknown keys are stripped — which the UI correctly exploits
for `locale`: the selector is device-local only and deliberately never sent
(`MailAdmin.tsx:110-114, 482-486`). That honesty is good; the checklist even
labels it “saved on this device only” (`:329`).

Two payload-contract problems (see also §4):

- Every zod failure — bad mode, >100 recipients, malformed email — collapses
  to the same 400: *“Invalid payload: valid recipient emails are required”*
  (`index.ts:4070-4076`). The frontend pre-validates all of these
  (`MailAdmin.tsx:217-247`), so UI users rarely see it, but any API caller (or
  future UI drift) gets a misleading diagnosis.
- In `custom` mode, missing subject/body is **not** a 400: the schema makes
  both optional, and the check throws inside `processRecipient` per recipient
  (`index.ts:4173-4176`), producing N identical failures in
  `failed[]`/`results[]` instead of one request-level error. The UI blocks
  this path (`MailAdmin.tsx:237-247`), so impact is API-contract only.

### 1.4 Contacts / Referrals / Rewards payloads

- **Contacts import payload is narrower than the parser** — see §6 (the
  headline finding of this section).
- **Referral content apply (`POST /api/admin/referrals/content/apply`):**
  frontend sends `{content: changedOnly, ids, applyToAll}`
  (`ReferralsAdmin.tsx:1009-1013`), a good diff-against-seed design. But the
  server treats `ids.length === 0` as **apply-to-all**
  (`index.ts:4395: if (applyToAll || ids.length === 0)` → `setContentOverridesAll`).
  The UI cannot reach that branch with an empty selection, but the API
  semantics are a footgun: `{ids: []}` silently writes global per-referral
  overrides to every referral. `applyToAll:false` + empty `ids` should be a 400.
- **Referral PATCH** (`index.ts:4526-4563`) is an explicit per-field whitelist
  with trim/lowercase — the cleanest payload handling in admin. Edit modal
  fields match exactly (`ReferralsAdmin.tsx:503-515`).
- **Rewards PATCH** — see §7.

---

## 2. 401 handling

Two mechanisms coexist:

- **Central:** `adminFetch` (`lib/adminApi.ts:22-45`) attaches the token, and on
  401 clears it, hard-redirects via `handleAdminUnauthorized`
  (`lib/adminAuth.ts:7-14`, `window.location.assign` to `/admin/login`), then
  throws `Session expired…`. On other errors it throws `data.error`, so callers
  must not re-check `res.ok`.
- **Manual:** raw `fetch` + `if (isUnauthorized(res)) { handleAdminUnauthorized(); return; }`
  per call site.

Coverage by surface:

| Surface | Mechanism | 401 coverage |
|---|---|---|
| CampaignsAdmin (all calls) | `adminFetch` | ✅ (with dead-code caveat below) |
| CandidateReferralRewardsAdmin | `adminFetch` | ✅ (same caveat) |
| MailAdmin delivery summary | `adminFetch` | ✅ — catch shows “Session expired…” flash before redirect lands |
| MailAdmin jobs / send / picker | manual | ✅ every call checks |
| ContactsAdmin (load/delete/delete-many/from-contacts) | manual | ✅ every call checks |
| ImportModal import | manual | ✅ checks; also resets `busy` before redirect |
| ReferralsAdmin (12 call sites) | manual | ✅ every call checks; editor finally-blocks reset spinners on the 401-resolves-soon path (`:282-301, 518-521`) — the most careful handling in admin |
| **JobsAdmin load** | manual | ✅ checks (`:642-645`) |
| **JobsAdmin save / delete / toggle** | raw `fetch`, **no check** | ❌ see C8-11-02 |

### C8-11-02 detail — JobsAdmin mutations (High)

`saveJob` (`JobsAdmin.tsx:661-678`), `deleteJob` (`:680-701`), and
`toggleActive` (`:703-739`) never check `res.status === 401`:

- An expired token mid-session: load still bounces correctly, but **save**
  shows the raw server message (“Unauthorized”-style `data.error` or a bare
  “Failed to save job”) in the editor with the modal stuck open; **delete**
  throws the hardcoded `"Failed to delete job"` (it never reads the body,
  `:694`) via `alert()`; **toggle** alerts `data.error`. The admin stays on a
  dead page believing the action failed for a content reason, and may retry
  against a session that no longer exists.
- Delete also loses *every* server error (400/404/500 all become
  “Failed to delete job”), unlike save/toggle which surface `data.error`.
- `saveJob`/`toggleActive` call `await res.json()` unguarded (`:674, 729`):
  a non-JSON error page (proxy 502 HTML) throws `SyntaxError`, whose message
  (“Unexpected token…”) is shown to the admin as if it were the failure reason.

Fix direction is mechanical: route all three through `adminFetch` (or add the
same three-line 401 check), and read `data?.error` on delete.

### Dead `!res.ok` checks after `adminFetch` (Low, maintenance trap)

`CampaignsAdmin.saveCampaign` (`:490-491`) and
`CandidateReferralRewardsAdmin.load/update` (`:33, 55`) do
`const data = await res.json(); if (!res.ok) throw …` after `adminFetch`,
which has already thrown on `!res.ok`. The checks are unreachable and, worse,
suggest a contract that doesn’t exist. Behaviour is still correct (401 →
redirect + throw → caller catch sets an error banner briefly), but the next
maintainer may “fix” `adminFetch` believing callers handle errors. Remove the
dead checks or document them. Related wart: `CampaignsAdmin.loadJobs`
catches the `adminFetch` 401-throw and sets `jobsError=true` (`:466-469`) —
the redirect still happens, so harm is limited to a flash of the
“destination unavailable” placeholder.

`AdminLayout` itself is sound: token read once on mount, `<Redirect>` to
login when absent (`AdminLayout.tsx:125-182`). Note the token is read from
`localStorage` only at layout mount — a token rotated/cleared in another tab
is not observed until navigation/remount (acceptable for an admin tool; the
401 paths cover expiry).

---

## 3. Hidden / expired jobs

Server truth (`repositories.ts:245-282`): public reads filter
`isActive = true AND (expiresAt IS NULL OR expiresAt > now)`; admin reads
(`includeInactive`) return everything. `jobService.getBySlug(slug)` (public
form) therefore returns `undefined` for hidden **and** expired jobs
(`services/jobs.ts:412-415`).

Frontend JobsAdmin mirrors this correctly and is the reference implementation:

- `isExpiredJob` handles both stored ISO datetimes and date-only picker values
  (EOD-UTC), matching the server’s write-side expansion (`JobsAdmin.tsx:43-52`).
- Live/Expired/Hidden form a true partition (`:596-602`); tabs, counts, and
  the header summary agree; the editor toggle shows “Expired” rather than
  “Live” for `isActive && expired` (`:225-226, 457-470`). **Verified correct.**
- Saving `isActive=true` with a past `expiresAt` is allowed server-side (it
  just stays publicly hidden). The editor warns only by relabelling the
  toggle “Expired” — no block or confirm. Acceptable, but worth a one-line
  hint; toggling “Expired” sets `isActive=false` (→ “Hidden”), and
  re-publishing re-expires instantly with no explanation.

### C8-11-03 detail — expired roles offered as destinations (High)

Both other pickers filter only `isActive !== false`:

- **MailAdmin:** `(data.jobs ?? []).filter(job => job.isActive !== false)`
  (`MailAdmin.tsx:147`), labelled “Select an open role” (`:534`), despite
  fetching the *admin* list (`/api/admin/jobs`, `:131`) which includes expired
  rows. Selecting one passes all frontend checks, then the server resolves it
  via public `getBySlug` and rejects the whole send:
  *“That role is no longer open. Choose another open role.”* (400,
  `index.ts:4089-4095`). No mail is sent, but the UI presented a dead role as
  open and the failure only appears after composing.
- **CampaignsAdmin:** same filter (`:464`). An expired job can be saved as a
  campaign destination; publicly, `getPublic` resolves `job=null` and the CTA
  silently goes to `/careers` (`CampaignLanding.tsx:119-120`). The editor’s
  placeholder logic (“hidden or removed role”, `:344-348`) only triggers when
  the slug is *absent* from the options — an expired-but-listed slug looks
  perfectly healthy. Campaign ads can thus point at a landing page whose
  deep-link role is already closed, with no admin-visible signal.

Fix: apply the same `isExpiredJob` predicate in both pickers (treat
expired like hidden for *new* selections; keep the existing placeholder for
already-saved destinations).

Residual notes:

- JobsAdmin search is title/slug only (`:617-623`) — fine, and honestly
  labelled. Sort is `postedDate` desc with title tie-break, re-applied
  client-side (`:626-632`). Good.
- Delete confirmation honestly warns campaigns lose their destination
  (`:684`). Verified: campaign rows keep the stale slug; public fallback is
  the careers page.

---

## 4. Mail results / errors

What’s good (verified):

- Per-recipient `results[]` + `failed[]` + `sent`/`created` totals
  (`index.ts:4224-4229`) are rendered faithfully (`MailAdmin.tsx:683-735`),
  including the `duplicateOnly` special case (“Already sent — duplicate
  invitation prevented”, `:282-286, 725-728`) and the partial-delivery heading.
- Suppressed/unsubscribed recipients fail per-recipient with the service
  error (`services/email.ts:426` throws; caught at `index.ts:4193-4209`) —
  visible in the result list rather than silently dropped. Outreach
  unsubscribe (header + link + one-click) is attached in both modes
  (`services/email.ts:428-442, 1196-1206`), matching the UI checklist claim.
- Frontend pre-validation is thorough: invalid-line blocking, 100-cap,
  duplicate detection, subject/body/job requirements, test-send-only-fills
  (`MailAdmin.tsx:201-280`). The JWT-claim test-prefill is display-only and
  well documented (`:67-92`).

Issues:

- **C8-11-01 (High) — daily-limit bypass in referral mode.** The route checks
  the budget once: `if (budget.remaining <= 0) return 429` (`index.ts:4115-4123`),
  then processes *all* recipients calling `sendInvitationToRecipient({…,
  skipStatusCheck: true})` (`:4132-4138`), which skips the per-recipient cap
  (`services/referrals.ts:707-717`). `markSent` claims atomically but has no
  cap condition (`repositories.ts:868-876`). Result: with `remaining = 5`, a
  100-recipient Mail-tab blast sends 100 that day. The Referrals tab does it
  correctly by slicing upfront (`services/referrals.ts:540-547`) and honestly
  confirming truncation (`ReferralsAdmin.tsx:1064-1116`); the Mail tab has no
  remaining-limit display at all, so the bypass is invisible. The concurrent-
  sender overage the code comments defend (`referrals.ts:617-621`) is a
  different, acceptable trade-off — this one is deterministic from a single
  request. Fix: slice `recipients` to `budget.remaining` before the pool
  (and surface `notAttempted` like the Referrals tab does), or drop
  `skipStatusCheck` and count per-recipient.
- **Created-count semantics:** `createdCount++` whenever the referral row was
  newly created, even if the subsequent send failed (`index.ts:4139-4156`).
  The header “X delivered · Y referrals created · Z failed” can therefore
  show `created > sent` with the same recipient in both `created` and
  `failed`. Technically true (a retryable row exists), but the UI never says
  so. Either label it “referrals created (some failed to send)” or count only
  created-and-sent.
- **Brittle string coupling:** `duplicateOnly` and the per-row label key off
  the exact server string `"Already sent"` (`MailAdmin.tsx:286, 725`). Any
  server rewording silently degrades the UX to the generic failure copy.
  A `code` field on results would remove the coupling.
- **Custom mode has no daily/volume guard** beyond the global API limiter —
  by design, presumably, but worth an explicit decision note since referral
  mode is capped.
- `useEffect` for jobs lists `[mode]` but not `token` (`MailAdmin.tsx:165`) —
  stale-token closure if the prop ever rotates mid-visit. Low.
- **Referrals picker truncation (Low):** the picker loads
  `GET /api/admin/referrals` unpaginated; the repository caps at 5000 rows
  (`repositories.ts:715`). Past 5,000 referrals the picker silently shows a
  prefix with no “showing first 5,000” notice. The contacts-picker pagination
  fix (server `totalPages`, `MailAdmin.tsx:772-796`) is correct and shows the
  pattern to copy.

---

## 5. Campaign UTM / copy

Verified good:

- `buildCampaignUrl` (`CampaignsAdmin.tsx:100-115`) is the single builder used
  by the table column, the copy button, and the editor preview — no drift.
  Medium mapping (Google Ads→`cpc`, Meta/TikTok/LinkedIn→`paid_social`,
  Email→`email`, etc., `:73-87`) and source derivation (explicit `utmSource`
  else slugified channel, `:91-98`) are documented in-field (`:309-334`).
- Clipboard has a textarea/`execCommand` fallback with an honest manual-copy
  alert (`:117-141, 516-526`). Conversion % is suppressed unless visits > 0
  (`:145-154`). Copy is plain-text React rendering (no HTML injection surface);
  headline/subheadline/CTA render verbatim on the landing page
  (`CampaignLanding.tsx:225-263`).

Issues:

- **C8-11-08a — attribution leaks at the CTA.** The copied ad URL carries
  `utm_source` (derived), `utm_medium`, `utm_campaign`. But
  `destinationUrl()` on the landing page forwards only the *stored*
  `utmSource` (if set) plus `campaign=<slug>` (`CampaignLanding.tsx:119-126`).
  Consequences: (a) `utm_medium`/`utm_campaign` are dropped on the way to
  `/careers/<job>`; (b) when `utmSource` is blank in the DB (the common
  “derive from channel” case), even `utm_source` is lost — the derived value
  exists only in the copied URL string, never stored. Analytics joining ad
  clicks to applications therefore cannot see medium at all and sees source
  only when an admin happened to type it. Fix options: persist the derived
  source/medium at save time, or forward inbound UTM params (and `campaign`)
  through `destinationUrl`.
- **C8-11-08b — copy origin is hardcoded-prod by fallback.** `VITE_FRONTEND_URL
  ?? "https://swiftjob.online"` (`CampaignsAdmin.tsx:107-110`, same pattern in
  `ReferralsAdmin.tsx:23-25`). In staging/preview builds without the env var,
  “Copy UTM link” silently produces production URLs. Meanwhile the table’s
  external-link icon uses a *relative* `/campaign/<slug>` href (`:666`), which
  is correct only when admin and public site share an origin — the two
  behaviours contradict each other on split-domain deploys.
- **Paused campaigns copy identically to live ones.** The copy button and UTM
  column are enabled for `isEnabled=false` rows (`:644-664`) with no
  “paused — link will 404” affordance. `findPublicBySlug` excludes paused
  campaigns, so a copied link to a paused campaign is dead on arrival.
  Disable/warn the copy affordance when paused.
- Channel is a free-text `<input list=…>` (`:303-320`); any value is accepted
  and slugified into `utm_medium`. That flexibility is documented, but the
  server stores channel up to 80…40 chars (`index.ts:3196` max 40) while the
  UI imposes no max-length — a >40-char channel passes the UI and 400s.

---

## 6. Contacts import

Frontend (`ImportModal.tsx`) is a capable spreadsheet reader: XLSX/CSV/TSV via
SheetJS, header auto-detection with badges (`:53-132, 272-319`), first+last
name synthesis, preview list. Server (`contactRepository.importMany`,
`repositories.ts:1237-1310`) accepts `{fullName, email, phone, address,
zipCode}` only, dedupes by lowercased email, fill-blank-only updates, splits
name into first/last.

### C8-11-04 — detected columns silently dropped (High)

`parseGrid` faithfully maps `referredBy, jobTitle, meetingUrl, city, country,
source, notes` (`ImportModal.tsx:71-131, 174-187`), and the preview even
renders `jobTitle` (`:478`). Then `importRows` **discards everything except
five fields**: `{fullName, email, phone, address, zipCode}` (`:328-334`) —
which exactly matches the server whitelist, so nothing errors. An admin
importing a rich lead sheet loses city/country/source/notes/referredBy/
jobTitle/meetingUrl with no warning; the detection badges (which only cover
the five surviving columns, `:429-435`) reinforce the impression that the
rest was handled. The referral-shaped fields were presumably intended for
`POST /api/admin/referrals/import` (`index.ts:4486`), which has **no frontend
caller** (grep: only `ContactsAdmin` mounts `ImportModal`, only
`/contacts/import` is posted). Decide per-column: either extend the contacts
import payload+schema, or strip the misleading detection/preview and route
referral columns to the referrals importer.

Related import findings:

- **Updated-count inflation (Medium):** when an existing contact needs no
  fill, the server still pushes it to `updated[]` (`repositories.ts:1286-1288`),
  and ContactsAdmin alerts “N existing contacts updated” (`ContactsAdmin.tsx:
  601-612`). Re-importing the same file reports every row as “updated.”
  Count only rows where `Object.keys(patch).length > 1`.
- **Email-less duplicates (Medium):** dedupe is email-only; rows without
  email always insert (`repositories.ts:1265-1304`). Re-importing an
  email-less sheet duplicates every row. (The referrals-from-contacts path
  has the name-based guard this lacks: `services/referrals.ts:304-314`.)
- **No email validation server-side:** malformed emails insert cleanly and
  later break the Mail picker/send assumptions (frontend `EMAIL_SHAPE`
  catches them at send time; the picker drops them silently). Validate or
  skip-with-reason at import.
- **Paste mode fragility (Low):** `parsePasted` splits on tabs or naive
  commas, stripping only surrounding quotes (`ImportModal.tsx:200-203`) —
  quoted-comma addresses (`"123 Main St, Apt 4"`) shift columns. Documented
  format is “tab- or comma-separated” (`:449-453`); CSV-quote handling would
  need a real parser.
- **Skipped reasons are counted, not shown (Low):** server returns rich
  `skipped: string[]` (`"unnamed row"`, `"Name - <error>"`); the alert shows
  only the count (`ContactsAdmin.tsx:608`). Surface the first few reasons.
- **Size cliff (Low):** no client-side file-size check before SheetJS parses
  in-browser; payloads over the server’s 2 MB cap return generic
  `400 Invalid request body` (`index.ts:4770-4776` via `parseJson` null).
  A pre-flight row/byte estimate + clearer message would help.
- Dead code residue: `applyRows` (`ImportModal.tsx:252-264`) is defined but
  never called (both paths assign `preview` directly). Also
  `ContactsAdmin`’s `onDone` counts skipped reasons into one number (above).
- Clipboard-paste preview and file preview dedupe differently (local
  `fullName|email` set in dead `applyRows` vs server email-only) — moot
  while `applyRows` is dead, but the preview can show rows the server will
  treat as updates.

### Contacts list issues adjacent to import

- **C8-11-05 (Medium) — footprint chip counts are page-local.**
  `ContactsAdmin.tsx:295-329` computes Visited/Hesitant/Blocked counts by
  filtering the *currently loaded page* (`contacts`, 25 rows) while “All”
  shows the server `total`. With 1,000 contacts, chips read e.g. “3 Visited”
  — and when a footprint filter is active the counts recompute over the
  filtered subset and shrink further. Either fetch per-filter totals from
  the server (countAll already accepts `footprint`) or label them
  “on this page.” (ReferralsAdmin has the same shape, `:1152-1181`, but its
  list is unpaginated-to-5000 so counts are approximately global except
  under active search/status filters — still worth the same fix.)
- `addToReferrals` prompts for a free-text “Job title” (`ContactsAdmin.tsx:
  205-210`) whereas MailAdmin correctly resolves a *slug → DB title*. Free
  text here readily creates referrals whose `jobTitle` matches no real job;
  the referral email/page then advertise a phantom role. Prefer the job
  picker used elsewhere.
- Delete-many and from-contacts flows handle 401 correctly and confirm
  counts honestly (`:245-279`); the “All ignores search filters” warning
  (`:188-191`) is exemplary copy. Verified good.

---

## 7. Referral rewards payout state machine (`CandidateReferralRewardsAdmin.tsx`)

Server contract (`index.ts:4256-4296`, `repositories.ts:549-564`):

- Schema: `status ∈ {applied, hired, rejected}?`, `payoutStatus ∈
  {pending, paid}?`, at least one present.
- Single invariant, checked on the **merged** row:
  `payoutStatus == paid && status != hired → 400 "A referral must be marked
  hired before it can be paid."`
- Attach path clamps `rewardCents` to [4000, 10000] and starts
  `applied/pending` (`repositories.ts:566-594`); self-referrals and
  duplicate `(linkCode, referredEmail, jobSlug)` are excluded. Good.

Transition table (merged-state semantics — `✓` allowed, `✗400` rejected):

| From ↓ / To → | applied/pending | hired/pending | hired/paid | rejected/pending | applied·rejected/paid |
|---|---|---|---|---|---|
| applied/pending | — | ✓ | ✓ (two fields, one PATCH possible) | ✓ | ✗ (paid requires hired) |
| hired/pending | ✓ (downgrade!) | — | ✓ | ✓ | ✗ |
| hired/paid | ✗ (paid+applied) | ✓ (un-pay, no confirm) | — | ✗ (paid+rejected) | ✗ |
| rejected/pending | ✓ (re-open) | ✓ | ✓ | — | ✗ |

Findings:

- **C8-11-06a — the UI can propose the one forbidden transition.**
  The payout `<select>` is disabled unless `hired` (`:74`), but the status
  `<select>` is always enabled. On a `hired/paid` row, choosing “Rejected”
  sends `{status:"rejected"}` alone; the server correctly 400s, the catch
  sets a top banner error, and the controlled select snaps back. Safe, but
  confusing, and the error text (“must be marked hired before it can be
  paid”) reads backwards for this direction. Either disable status changes
  that would strand `paid`, or send/pay attention to both fields atomically
  with a tailored message.
- **C8-11-06b — no guards on the transitions that matter financially:**
  `paid → pending` (un-pay) and `hired → applied` (un-verify) succeed
  instantly with no confirmation, reason, paid-at timestamp, or payment
  reference stored. `updatedAt` is the only trace. For a payout ledger —
  even a small one — record `paidAt`/`paidRef` on the transition to `paid`
  and require confirmation on un-pay. (Schema change deliberately *not*
  prescribed in FIXABLE_NOW; flagged for owner decision.)
- **C8-11-06c — money display rounding.** `money = Math.round(cents/100)`
  (`:18`) per row and per total. Since the jobs API accepts non-whole-dollar
  rewards (§1.1), a $80.50 reward displays as **$81** and totals can drift
  from the sum of true cents. Format with
  `(cents/100).toFixed(2)` (or trim `.00`) everywhere money renders —
  same pattern in JobsAdmin’s Referral column (`JobsAdmin.tsx:894`).
- **C8-11-06d — two-step UX with a dead zone.** `applied → paid` requires
  two PATCHes (hire, then pay). That’s the safe order and the payout select
  enforces it client-side — fine — but there is no “verify & pay” affordance
  or bulk action; each row is two save round-trips with independent spinners.
  Acceptable at current volume; note only.
- GET enrichment resolves `jobTitle` via **public** `getBySlug`
  (`index.ts:4266-4269`), so a since-expired/hidden job’s title degrades to
  the raw slug (or “Any open position”). Display-only; use the admin read
  (`getById`/includeInactive slug lookup) for title hydration.
- `adminFetch` is used correctly for transport (401 handled); the dead
  `!response.ok` checks are noted in §2.
- Totals maths is correct given the invariant (`pending` = hired∧¬paid;
  `paid` = paid rows) (`:42-48`). Verified.

ReferralsAdmin (adjacent surface, brief): content-editor seeding/diffing,
bulk-send honesty, atomic claims, and per-row 401 care are all strong
(`ReferralsAdmin.tsx:919-1116`); `deleteSelected` loops single DELETEs and
reports the true deleted count including partial failure (`:865-896`) —
slow but honest. The one contract hazard is the server-side
`ids:[] ⇒ apply-to-all` default in §1.4. `sendSelected`’s
`data.failed` alert references “failures in the list” but the failed
referrals aren’t highlighted/filtered (`:1106-1108`) — minor.

---

## 8. Verified-good summary (no action)

- Jobs Live/Expired/Hidden partitioning, EOD expiry semantics, and public
  hiding of expired roles — consistent across repo, service, editor, badges.
- Salary pairing post-merge validation + legacy grandfathering; strict date
  and cents-token parsing with loud 400s.
- `adminFetch` central 401 + `ReferralsAdmin` manual-401 discipline;
  `AdminLayout` token gate.
- Mail: hashed-dedup recipient parsing, invalid-line blocking, per-recipient
  results, atomic `markSent` with rollback-on-email-failure, unsubscribe
  attachment both modes, honest delivery-summary copy (“accepted by mail
  server” ≠ inbox).
- Campaigns: single UTM builder, slug 409s, clipboard fallback, conversion
  suppression at zero visits.
- Contacts: server pagination totals, `from-contacts` dedupe (incl.
  email-less name guard), “Add all ignores filters” warning copy.
- Rewards attach path: self-referral exclusion, duplicate guard, cents clamp.

---

## FIXABLE_NOW — exact edits (not applied; read-only cycle)

Ordered by severity. Each is code-only unless stated; none requires a
migration, deploy, or data decision except **#9** (owner decision noted).

1. **Mail daily-limit bypass (C8-11-01).** In `POST /api/admin/mail/send`
   (`workers-api/src/index.ts:4115-4123`), slice before the worker pool:
   `const toProcess = recipients.slice(0, budget.remaining)` in referral
   mode, and include `notAttempted: recipients.length - toProcess.length`
   plus `dailyLimit`/`remaining` in the JSON response. In `MailAdmin.tsx`,
   show remaining sends in the referral-mode checklist and a
   “N not attempted — daily limit” line in the result panel (mirror
   `ReferralsAdmin.tsx:1078-1108`). Remove reliance on `skipStatusCheck`
   as the cap mechanism (keep the atomic claim).

2. **JobsAdmin 401 handling (C8-11-02).** Replace raw `fetch` in `saveJob`,
   `deleteJob`, `toggleActive` (`JobsAdmin.tsx:661-739`) with
   `adminFetch` (import from `@/lib/adminApi`), deleting the manual
   `res.json()`/`!res.ok` handling that `adminFetch` already performs.
   Delete must surface `data.error` instead of the hardcoded string.
   Guard JSON parsing (`await res.json().catch(() => null)`) so non-JSON
   error pages produce a sane message.

3. **Expired jobs in pickers (C8-11-03).** Export/replicate the
   `isExpiredJob` predicate (already in `JobsAdmin.tsx:43-52`) for
   `MailAdmin.tsx:147` and `CampaignsAdmin.tsx:464`: filter
   `job.isActive !== false && !isExpiredJob(job)` for *new* selections.
   Keep CampaignsAdmin’s existing-destination placeholder (`:343-348`) for
   saved campaigns whose job has since expired/hidden, relabelling it
   “expired or hidden role.”

4. **Contacts import column honesty (C8-11-04).** Short-term (copy-only):
   in `ImportModal.tsx`, remove `jobTitle` from the preview line (`:478`),
   drop `referredBy/jobTitle/meetingUrl/city/country/source/notes` from
   `detectColumnMap` badges, and add one hint line: “Only name, email,
   phone, address and postcode are imported into Contacts; role/referrer
   columns need the Referrals importer.” Proper fix (small): extend
   `contactRepository.importMany` + `ImportRow`/payload to carry
   `city, country, source, notes` into matching contact columns if the
   schema grows them, else keep the short-term honesty. Either way, delete
   dead `applyRows` (`:252-264`) or wire it consistently.

5. **Import counting/validation (C8-11-04 residues).**
   `repositories.ts:1286-1288` — push to `updated[]` only when a field was
   actually patched. Validate email shape in both `importMany` impls;
   skip malformed with the email in `skipped[]`. Surface first 3 `skipped`
   reasons in the `ContactsAdmin` completion alert (`:601-612`) instead of
   count-only. Client-side: warn before posting when serialized rows
   exceed ~1.8 MB.

6. **Contacts chip counts (C8-11-05).** Add per-filter counts to the
   contacts API response (reuse `countAll({footprint})`), or minimally
   relabel chips “on this page” (`ContactsAdmin.tsx:295-329`). Apply the
   same to ReferralsAdmin chips (`:1166-1181`) when a search/status filter
   is active.

7. **Payload contract tightening.**
   (a) Jobs: add server-side enum validation in `normalizeInput` for
   `employmentType`, `workArrangement` (Remote-only per product comment),
   `experienceLevel`; enforce `referralRewardCents % 100 === 0` to match
   the “whole-dollar” message; change `EMPTY_FORM.referralRewardCents`
   default from `"8000"` to `""` (`JobsAdmin.tsx:113`) so no silent $80
   commitment. Stop echoing `id/createdAt/updatedAt` in editor/toggle
   payloads — build the payload from an explicit field list.
   (b) Content-apply: `index.ts:4395` — require non-empty `ids` when
   `applyToAll !== true`; return 400 otherwise.
   (c) Campaigns: validate `jobSlug` against an active job (or at minimum
   slug regex) in create/update; slugify or reject `utmSource` with
   spaces/control chars.
   (d) Mail: return the first zod issue path/message instead of the
   blanket “valid recipient emails are required” (`index.ts:4071-4076`),
   and validate custom-mode subject/body at request level (400) before
   the per-recipient pool.

8. **Campaign UTM integrity (C8-11-08).** Persist derived
   `utm_source`/`utm_medium` at save time (or forward inbound UTM +
   `campaign` params in `CampaignLanding.destinationUrl`,
   `CampaignLanding.tsx:119-126`). Disable/warn copy affordances for
   paused campaigns (`CampaignsAdmin.tsx:653-664`). Make the table’s
   external link use the same public-origin base as `buildCampaignUrl`
   instead of a relative href (`:666`). Document that unset
   `VITE_FRONTEND_URL` falls back to production in non-prod builds.

9. **Reward payouts (C8-11-06) — code parts now, ledger fields by owner
   decision.** Code-only: format money from cents without rounding away
   the cents (`CandidateReferralRewardsAdmin.tsx:18`, `JobsAdmin.tsx:894`);
   disable/warn the status select options that would strand a `paid` row
   (or send combined `{status, payoutStatus}` updates with a tailored
   error); hydrate `jobTitle` via admin job reads (`index.ts:4267`).
   Owner-decision (needs migration, listed for completeness):
   `paidAt`/`paidRef` columns, confirmation on un-pay, and transition
   audit rows.

10. **Dead-code/consistency sweep (C8-11-10).** Remove unreachable
    `if (!res.ok)` checks after `adminFetch` in `CampaignsAdmin.tsx:490-491`
    and `CandidateReferralRewardsAdmin.tsx:33,55` (or add a comment stating
    `adminFetch` throws). Add `token` to MailAdmin jobs-effect deps
    (`MailAdmin.tsx:165`). Replace the `"Already sent"` string coupling
    with a stable `code` on mail results (`index.ts:4149-4156` ↔
    `MailAdmin.tsx:282-286`). Note the referrals-picker 5,000-row silent
    cap (`repositories.ts:715`) in the picker footer until server
    pagination lands.

*End of C8-11. No other files were modified.*
