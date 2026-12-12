# Cycle 1 — V4 Admin UI ↔ API Contract Audit (READ-ONLY)

Date: 2026-12-12 · Scope: every file in `artifacts/swiftjob-systems/src/pages/Admin/`
(14 files), `artifacts/swiftjob-systems/src/lib/adminApi.ts` + `adminAuth.ts`, and all
43 `/api/admin/*` registrations in `workers-api/src/index.ts:1826–4249`, with payload
validation traced into `workers-api/src/services/jobs.ts` (`normalizeInput`),
`services/campaigns.ts`, `services/referrals.ts`, `services/emailDelivery.ts`,
`repositories.ts` (contact/referral import + footprint filters), and
`shared/application-questions.ts`. No code edits, deploys, migrations, or live API
calls in this cycle (the only file written is this report). The working tree is
dirty with many uncommitted changes; this audit describes the tree as-read.

## Verdict

**FAIL — one blocking contract bug, otherwise contract-compatible.**

Every frontend admin call targets an endpoint that exists, with the correct HTTP
method, and carries the `Authorization: Bearer …` header (directly, or via
`adminFetch`). All zod-validated payloads (`adminLoginSchema`, `campaignSchema`,
`mailSendSchema`, `candidateReferralUpdateSchema`) match field-for-field. The one
blocking defect is in **JobsAdmin's live/hide toggle**: it sends
`applicationQuestions` as a newline-joined string, which
`normalizeApplicationQuestionOverrides` rejects for any non-empty string, so the
toggle returns 400 for every job (§2.1). The editor's Save path converts correctly
and works.

Everything else is minor: a shortlist modal that closes before its PATCH settles,
a paste-import column mapping that silently drops phone/address/ZIP, a campaigns
destination picker that offers hidden jobs, a picker that assumes pagination the
referrals endpoint doesn't have, a server-side referral-list filter that drops
status/search when a footprint filter is present, and a dead "Device gate"
content tab whose keys no page consumes.

## 1. Per-screen contract table

| Screen (file) | Frontend calls → backend route | Auth | Payload / response check | Verdict |
|---|---|---|---|---|
| AdminLayout.tsx | none (token gate only: `getAdminToken()` → redirect `/admin/login`) | n/a | Server enforces `adminAuth` on every route regardless of this client gate | **OK** |
| AdminLogin.tsx | `POST /api/admin/login` → index.ts:1826 | none (correct — pre-token) | `{email,password,turnstileToken?}` = `adminLoginSchema` (1820–1824); `turnstileToken: undefined` is dropped by `JSON.stringify`; response `{token,user}` read correctly | **OK** |
| Overview.tsx | `GET /api/admin/stats` (2334), `GET /api/admin/referrals/status` (3715) via `adminFetch` | `adminFetch` Bearer (adminApi.ts:32) | Response shapes `{stats:{total,byStatus,byPosition,recentApplications[]}}` and `{status:{dailyLimit,sentToday,remaining}}` match the types read | **OK** |
| AnalyticsInsights.tsx (nested in Overview) | `GET /api/admin/analytics/summary` (2095) | `adminFetch` | Reads `{days,totalEvents,byEvent,byJob[{jobSlug,views,applies}],recent[]}` defensively; endpoint now exists (the "being built separately" comment at :7 is stale) | **OK** |
| Applications.tsx | `GET /api/admin/applications?page&limit&status&search&footprint` (2379); `PATCH …/:id/status` (2521); `DELETE …/:id` (2664); `GET …/:id/assessment` (2448); `GET …/:id/resume` (2636); `GET /api/admin/footprints?subjectType=candidate&subjectId=` (4052) | manual `Bearer ${token}` on all | List/meta, `{application,notification}`, `{assessment}`, `{events}` all match. `roleAnswers` rendered from the list row exists server-side (schema.ts:61 jsonb). Status PATCH body fields all accepted by handler (§2.2) | **ISSUE** (error handling, §2.2) |
| JobsAdmin.tsx | `GET/POST /api/admin/jobs`, `PUT/DELETE /api/admin/jobs/:id` (2683–2745) | manual Bearer on all | Editor payload matches `normalizeInput` required fields + structured fields (§2.1). **Toggle payload sends `applicationQuestions` as a string → always 400** | **ISSUE (blocking)** |
| CampaignsAdmin.tsx | `GET/POST /api/admin/campaigns`, `PUT/DELETE …/:id` (2778–2863); `GET /api/admin/jobs` for destination picker | `adminFetch` | Editor payload is exactly `campaignSchema` (2762–2776): slug is client-slugified to the regex, `isEnabled` boolean, nullables correct. **Picker includes hidden jobs** (§2.3) | **ISSUE** |
| MailAdmin.tsx | `POST /api/admin/mail/send` (3458); `GET /api/admin/email-delivery/summary` (2370); `GET /api/admin/jobs`; picker `GET /api/admin/{contacts\|referrals}?page&limit` (788, 830) | manual Bearer + `adminFetch` for summary | Send payload = `mailSendSchema` exactly (§2.4); delivery summary shape `{generatedAt,periodDays,events,suppressedRecipients}` matches `emailDelivery.summary()` | **ISSUE** (minor, picker §2.4) |
| ReferralsAdmin.tsx | `GET /api/admin/referrals?search&status&footprint` (3695); `GET …/status`, `…/content`, `…/:id/content`; `PUT …/content`; `POST …/content/apply`, `…/content/reset`, `…/send`; `PATCH/DELETE …/:id`; `GET /api/admin/footprints?subjectType=referral` | manual Bearer on all | PATCH payload = handler whitelist exactly (3916–3959); content apply/reset/send bodies match handlers. **Footprint+status/search combo broken server-side; Device-gate keys dead** (§2.5) | **ISSUE** |
| CandidateReferralRewardsAdmin.tsx | `GET /api/admin/candidate-referrals` (3660); `PATCH …/:id` (3674) | `adminFetch` | `{status,payoutStatus}` values are exactly the `candidateReferralUpdateSchema` enums (3653–3658); response `{referral}` spread keeps enriched `jobTitle`; server "must be hired before paid" 400 surfaces in the alert | **OK** |
| ContactsAdmin.tsx | `GET /api/admin/contacts?page&limit&search&footprint` (4072); `DELETE …/:id` (4123); `POST …/delete-many` (4141); `POST /api/admin/referrals/from-contacts` (4221) | manual Bearer on all | `{ids}`, `{ids?,referredBy?,jobTitle?}` match handlers; "add all" correctly omits `ids` (server converts all contacts); `{contacts,pagination}` shape matches | **OK** (minor: chip counts are page-local, §2.6) |
| ImportModal.tsx | `POST /api/admin/contacts/import` {rows} (4166) | manual Bearer | File path: rows `{fullName,email,phone,address,zipCode}` = `contactRepository.importMany` shape (repositories.ts:1224–1231), response `{created[],updated[],skipped[]}` read correctly. **Paste path maps columns 3–5 to referredBy/jobTitle/meetingUrl, which the payload then drops** (§2.7) | **ISSUE** |
| ActivityAdmin.tsx | `GET /api/admin/activities?limit=200&action=` (3633) | manual Bearer via token prop | Handler supports `limit` (clamped ≤200), `action`, `email`; returns `{events,total}` as read; 401 → `handleAdminUnauthorized()` | **OK** |
| Settings.tsx | `GET …/referrals/status`, `GET/PUT …/referrals/content`, `PUT …/referrals/limit` (3715, 3725, 3752, 4008) | `adminFetch` | `{limit:number}` (client also clamps 1–100, server clamps again); `PUT {content:{10 string keys}}` — handler/`setContent` has no whitelist, keys persist and are consumed (incl. `employedSoFarDisplay`/`countriesDisplay` at index.ts:848–849, `nextStepDelay` parsed at referrals.ts:422–439) | **OK** |

Auth-header sweep (scripted over all Admin files): every raw `fetch` to
`/api/admin/*` other than login carries `Authorization: Bearer ${token}` within
its options object; every `adminFetch` call gets the header from
`adminApi.ts:32` and the clear-token-and-redirect behaviour on 401
(`adminApi.ts:35–39`). The only unauthenticated admin call is
`POST /api/admin/login`, which is correct by design. No screen calls an `/api/admin/*`
path that does not exist, and no method disagrees with its registration
(GET/POST/PUT/PATCH/DELETE all match, including the easy-to-flip ones:
applications status = PATCH, jobs/campaigns content and limit = PUT,
candidate-referrals = PATCH, referrals send/apply/reset = POST).

Backend admin routes with **no UI caller** (coverage gaps, not mismatches):
`GET /api/admin/jobs/:id` (JobsAdmin edits from the list row),
`POST /api/admin/referrals` (single create, 3842),
`POST /api/admin/referrals/import` (3883), and
`DELETE /api/admin/referrals` clear-all (4195). ReferralsAdmin's empty state
directs admins to create referrals via Contacts → "add to referrals", which is
the only creation path the UI exposes.

## 2. Findings in detail

### 2.1 JobsAdmin — structured fields OK; hide/show toggle always 400 (BLOCKING)

Editor structured fields vs `normalizeInput` (services/jobs.ts:115–244) — all aligned:

- Required strings (title, department, employmentType, workArrangement,
  experienceLevel, experience, compensation, postedDate, summary, overview,
  workingHours) are all present in `EMPTY_FORM`/editor and marked `required`.
- `region` select values `US|GB|CA|IE|GLOBAL` (+ blank) match the whitelist at
  jobs.ts:164 (blank → `null` via `optionalText`).
- `salaryMinCents`/`salaryMaxCents` are sent as trimmed strings; server
  `optionalCents` (170–177) does `Number(...)`, integer ≥ 0, min ≤ max → 400 with a
  clear message, which the editor displays.
- `salaryCurrency` free text → server uppercases + `^[A-Z]{3}$` (188–194).
- `salaryPeriod` select `hour|day|week|month|year` matches jobs.ts:199.
- `expiresAt` date input (`yyyy-mm-dd`, sliced from ISO on edit at JobsAdmin:416)
  parses server-side (204–212).
- `referralRewardCents`: editor converts dollars→cents string (341); server
  requires integer 4000–10000 (144–151) — aligned.
- List fields are sent as arrays (editor) and accepted by `toList` (31–44);
  `applicationQuestions` editor sends `{id:"custom-N",prompt,required:true}`
  objects (159–163) accepted by `normalizeApplicationQuestionOverrides`
  (shared/application-questions.ts:164–205; ≤6 items, prompt 8–240 chars —
  verified by script that every built-in default/role prompt is ≤240 chars, so an
  untouched edit cannot fail on length).
- Extra keys in the editor payload (`id`, `createdAt`, `updatedAt`, carried in via
  `toForm`) are ignored by `normalizeInput`, which reads named fields only. Not an
  issue.

The toggle (`toggleActive`, JobsAdmin:641–672) rebuilds the payload from
`toForm(job)`. `toForm` joins `applicationQuestions` into a newline string
(69–70), and the toggle converts only `LIST_FIELDS` back to arrays — it never
converts `applicationQuestions`. Because `listAdmin()` runs every row through
`presentJob` (jobs.ts:57–69), `applicationQuestions` is always a non-empty array
of `{id,prompt,required}`, so the toggle always sends a non-empty string.
`normalizeApplicationQuestionOverrides` throws "Role-specific questions must be
provided as a list." for exactly that input (application-questions.ts:167–170),
surfacing as `400 {error}` → the admin sees an alert and the job never hides/shows.
The stringified structured fields in the same payload (salary cents, region,
expiresAt ISO) are fine — the server coerces them.

Related design note (not a contract break): the editor is seeded with the
*effective* questions (defaults merged in by `presentJob`), so saving an untouched
edit freezes those defaults as custom overrides with ids `custom-1…N`. The help
text says "Leave blank to use questions tailored to this role category" — clearing
the box does restore defaults (empty array → `applicationQuestionsForJob` falls
back, application-questions.ts:207–214), but a normal save silently converts
defaults into overrides, after which later default changes won't reach that role.
Fixing this properly needs the API to expose raw overrides separately (noted in
FIXABLE_NOW §3 as not frontend-only).

### 2.2 Applications — payloads match; shortlist modal and 401 handling don't

- `PATCH …/status` body `{status, meetLink?, interviewInstructions?,
  meetingKey?, roomLink?, nextStepDelay?, notifyCandidate?}` matches the handler
  destructure/validation (index.ts:2527–2601): status enum, `notifyCandidate`
  boolean check, delay clamped 5–300/null, URL validation for
  `backgroundUrl`/`roomLink`. The ShortlistModal sends only `nextStepDelay`
  (blank → `null` = clear override → app-wide default, matching its hint text) and
  `notifyCandidate`; the other accepted fields have no inputs anywhere in the UI
  (dead options, not a mismatch).
- **Modal closes before the request settles.** `ShortlistModal.handleSubmit`
  (Applications.tsx:1376–1380) calls `onConfirm` synchronously and the parent
  immediately `setShortlistApp(null)` (871–874) without awaiting
  `handleStatusChange`. On failure the admin gets a bare `alert()` and loses the
  entered delay/notify choices; the modal's `submitting` state is set true and
  never reset (it only "works" because the modal unmounts).
- **401 handling is inconsistent.** The list fetch, timeline, and assessment fetch
  check `res.status === 401` → `handleAdminUnauthorized()`. The status PATCH
  (294–296), DELETE (360–364), and resume download (941–947) do not: an expired
  session surfaces as a generic alert ("Invalid or expired token" / "Failed to
  download") while the dead token stays in localStorage.
- Everything else matches: pagination envelope `{applications,pagination{total,
  totalPages}}`, `{events}` for footprints, blob resume download with the
  server's `Content-Disposition`, and saved `roleAnswers` display.

### 2.3 CampaignsAdmin — payload exact; destination picker offers hidden jobs

The editor payload is a field-for-field match for `campaignSchema`
(name, slug slugified client-side to satisfy the regex at index.ts:2768, channel,
`utmSource` string|null, `jobSlug` string|null, headline, subheadline, ctaLabel,
`isEnabled` boolean), and the service layer (`campaigns.ts:44–86`) receives
exactly those fields. Duplicate-slug 409s and zod first-error messages surface in
the editor via `adminFetch`'s `data.error` throw.

Issue: `loadJobs` (443–451) stores `GET /api/admin/jobs` unfiltered.
`listAdmin` returns hidden jobs too, but the public campaign resolver
(`campaignService.getPublic` → `jobService.getBySlug`, which filters
`isActive=true`, repositories.ts:244–257) returns `job: null` for a hidden job —
so a campaign pointed at a hidden role silently falls back to no destination.
MailAdmin already filters `job.isActive !== false`; CampaignsAdmin should too.
Minor: after a successful save, `loadCampaigns()` failure would be reported by the
editor as a save failure even though the write landed.

### 2.4 MailAdmin — send payload exact vs `mailSendSchema`; picker assumptions

Send payload (MailAdmin:256–263) vs `mailSendSchema` (index.ts:3441–3456):
`recipients[]` is `{email, fullName?}` from `parseMailRecipients` (lowercased,
deduped, shape-checked — lib/mailRecipients.ts), capped at 100 both sides;
`mode` enum; `referredBy` string|undefined; `jobSlug` sent only in referral mode
(handler requires it there and ignores it in custom mode, 3478–3496);
`subject` trimmed-or-undefined and `body` raw (schema: optional strings; custom
mode blank subject/body is pre-validated client-side at 237–247 and would
otherwise fail per-recipient server-side, 3572–3573, landing in `failed[]` which
the result panel renders). No `locale` key is sent — correct, the schema has no
such field (zod would strip it anyway; the in-code comment at :110–113 is
accurate). Daily-limit 429 (`{error}`) is parsed and shown via `data.error`.

Picker issues (minor):

- The referrals source calls `GET /api/admin/referrals?page=1&limit=100`
  (788) but that handler ignores pagination entirely (3695–3713; service returns
  `{referrals,total}` with no `pagination`). Consequence: the whole referrals
  table loads in one response, and `hasMore` (810–812) is always false for
  referrals (the contacts source does paginate). "Load more" only ever works for
  contacts. Not broken, but the referrals fetch is unbounded.
- The picker's initial fetch checks 401 but not `res.ok` (791–797): a 500 renders
  as "No referrals/contacts with an email address found" instead of an error
  (`loadMore` has the same shape at 837ff, though its catch at least sets an error).
- The jobs effect depends on `[mode]` only (165), not `token` — harmless in
  practice (token is fixed per mount).

### 2.5 ReferralsAdmin — payloads match; two filter/content traps

- Edit payload (542–554) is exactly the PATCH whitelist (fullName, meetingUrl,
  jobTitle, referredBy, phone, city, country, address, zipCode, source, notes);
  `email` is accepted by the handler but has no field in the modal (gap, not a
  mismatch). Content global save `PUT {content}` (994), per-referral diff
  `POST …/content/apply {content:changed, ids, applyToAll}` (1034–1038) vs handler
  (3777–3808), `POST …/content/reset {ids}` (1069) vs handler (3817–3835), and
  `POST …/send {ids, count}` (1113) vs handler/service (3988; `sendToReferrals`
  returns `{sent,failed,status}` as the UI reads) all match. The per-referral
  editor correctly refuses to save until its seed fetch lands (`seedReady`,
  317/484/1670–1672).
- **Footprint + status/search combination silently drops the latter.**
  `referralService.list` (services/referrals.ts:318–323): when `footprint` is
  present it calls `listWithFootprint(opts.footprint)` **without** forwarding
  `status`/`search` — even though the repository function already accepts them
  (repositories.ts:730–747). The UI lets admins combine the status select and
  footprint chips freely (1253–1261, 1225–1227), so e.g. "Pending + Visited"
  returns all visited regardless of status. Server-side one-liner fix (§3).
- **"Device gate" content tab is dead.** The eight `gate*` fields
  (ReferralsAdmin:173–215) are persisted like any other content key (no whitelist
  in `setContent`, repositories.ts:920–931) but are read by nothing: not in
  `DEFAULT_REFERRAL_CONTENT` (referrals.ts:11–49), and `ReferralPage.tsx` has no
  device gate at all (all devices proceed, ReferralPage:249–261). Editing them
  appears to work and changes nothing on the public page.
- Single-row delete (886–890) has no 401 check (generic alert); bulk delete loops
  per-id DELETEs and reports only the success count. `loadStatusAndContent`
  swallows non-401 failures silently (831–833), so the send gauge/content can be
  stale-empty without any notice (the global editor's `seedReady` is `true` even
  then; a save upserts only edited keys, so it is not destructive).

### 2.6 ContactsAdmin — OK

All four calls match their handlers (see table). Footprint chip values
`visited|hesitant|blocked` are supported by the contacts repository filter
(repositories.ts:774–793). Two cosmetic notes: chip counts for visited/hesitant/
blocked are computed from the current page's rows (`contacts.filter…`, 299–312),
so they are page counts wearing total labels; and `load()` dereferences
`data.contacts`/`data.pagination` without fallbacks (125–127) — a malformed 200
would land in the catch as a generic error, which is acceptable.

### 2.7 ImportModal — file import OK; paste import drops columns 3–5

File upload maps headers correctly (`parseGrid`, 140–189) and the payload
`{rows:[{fullName,email,phone,address,zipCode}]}` matches
`contactRepository.importMany` (repositories.ts:1224–1237); the
`{created[],updated[],skipped[]}` response is counted correctly by both the modal
and ContactsAdmin's `onDone`.

Paste mode contradicts its own help text. The help promises
`Full Name, Email, Phone (optional), Address (optional), Zip code (optional)`
(444–447), but `parsePasted` (206–212) maps column 3 → `referredBy`, 4 →
`jobTitle`, 5 → `meetingUrl` — referral-shaped columns — and `importRows`
(327–333) then sends only `{fullName,email,phone,address,zipCode}`. Net effect:
pasted phone/address/ZIP are silently discarded (the preview even shows the
mis-mapped `jobTitle`). Fix is one mapping block (§3). Minor: no 401 handling on
the import POST (lines 343–344 throw with `data.error`, same inconsistency as
§2.2), and `applyRows` (251–263) is dead code.

### 2.8 Small screens — OK

- **ActivityAdmin**: `limit`/`action` params, `{events,total}` response, and the
  401 bounce all match (index.ts:3633–3648). The `total` counts by action only,
  which is all the UI sends.
- **Settings**: limit PUT is clamped client- and server-side; content PUT keys
  all persist (no server whitelist) and are consumed, including the two display
  keys that aren't in `DEFAULT_REFERRAL_CONTENT` (public-stats reads them,
  index.ts:848–849). `nextStepDelay` is validated 5–300 client-side and parsed/
  clamped again server-side (referrals.ts:422–439) — aligned.
- **CandidateReferralRewardsAdmin**: enums, methods, and response handling match;
  one workflow trap — changing a *paid* referral's status away from `hired` is
  rejected server-side (repositories.ts:541–543 → 400, shown in the alert), so
  the admin must set payout back to Pending first. The payout select is correctly
  disabled unless status is `hired` (CandidateReferralRewardsAdmin:74).
- **AdminLogin**: payload, Turnstile handling, and error surface all match
  `adminLoginSchema`/handler. Cosmetic: two `console.log`s of the POST URL and
  body length (45–46) — no secrets, just noise.
- **Overview / AnalyticsInsights**: shapes match; Overview blanks both panels if
  either fetch fails (acceptable, error replaces page). AnalyticsInsights'
  404-tolerant empty state still works now that the endpoint exists.

Cross-cutting error-state notes: screens using `adminFetch` get server `error`
strings for free. Raw-fetch screens vary: JobsAdmin's list/delete throw generic
"Failed to fetch/delete job" (584, 632) discarding the server message (its
save/toggle do read `data.error`); Applications/ReferralsAdmin alert raw messages
but skip the 401 bounce on some paths (§2.2, §2.5). None of these change request
correctness.

## 3. FIXABLE_NOW — exact edits

### F1 (blocking) JobsAdmin toggle: convert `applicationQuestions` like the editor does

In `toggleActive` (`JobsAdmin.tsx:644–652`), after the `LIST_FIELDS` loop and
before `payload.isActive = !job.isActive;`, add the same conversion used at
159–163:

```ts
payload.applicationQuestions = String(payload.applicationQuestions ?? "")
  .split(/\r?\n/)
  .map((prompt, index) => ({ id: `custom-${index + 1}`, prompt: prompt.trim(), required: true }))
  .filter((question) => question.prompt);
```

(Equivalently, assign `job.applicationQuestions` directly — the objects are
already in server shape.) This makes the PUT body pass
`normalizeApplicationQuestionOverrides`.

### F2 CampaignsAdmin: don't offer hidden jobs as destinations

In `loadJobs` (`CampaignsAdmin.tsx:443–451`), change
`setJobs(data.jobs ?? []);` to filter actives, mirroring MailAdmin:147:

```ts
setJobs((data.jobs ?? []).filter((j: { isActive?: boolean }) => j.isActive !== false));
```

(`AdminJobOption` has no `isActive` field; either add `isActive?: boolean` to the
interface at :34–38 or cast as above.)

### F3 ImportModal: align paste mapping with the documented columns

In `parsePasted` (`ImportModal.tsx:206–212`), replace the row push with the
contacts-shaped mapping the payload actually sends:

```ts
rows.push({
  fullName,
  email: email || undefined,
  phone: vals[2] || undefined,
  address: vals[3] || undefined,
  zipCode: vals[4] || undefined,
});
```

### F4 Applications: await the shortlist PATCH; close only on success; 401 checks

1. `handleStatusChange` (Applications.tsx:340–344): return `true` before the
   `finally` on success and `false` in the catch, instead of alerting-only.
2. Parent (867–875): `onConfirm={async (opts) => { if (await handleStatusChange(shortlistApp.id, "Shortlisted", opts)) setShortlistApp(null); }}`.
3. `ShortlistModal` (1349–1352, 1376–1380): type `onConfirm` as
   `(opts) => Promise<void>` (or `Promise<boolean>`), `await onConfirm(...)` in a
   `try/finally` that resets `setSubmitting(false)`.
4. Add the same 401 guard the list fetch uses (224–227) to the PATCH (before
   :294), DELETE (:360), and resume (:941) fetches:
   `if (res.status === 401) { handleAdminUnauthorized(); return; }`
   (import `isUnauthorized` alongside `handleAdminUnauthorized` at :27 if preferred).

### F5 MailAdmin PickerModal: surface non-OK initial load; note referrals pagination

In the initial picker fetch `.then` (791–797), after the 401 branch add:
`if (!res.ok) throw new Error("Failed to load list");` so a 500 doesn't render as
an empty list. (The referrals `page/limit` params are harmless no-ops server-side;
real referral pagination needs a backend change — see §4.)

### F6 Referrals list: forward status/search into the footprint query (server, one line)

In `workers-api/src/services/referrals.ts:319–321`, change:

```ts
const referrals = await referralRepository.listWithFootprint(
  opts.footprint,
);
```

to:

```ts
const referrals = await referralRepository.listWithFootprint(opts.footprint, {
  status: opts.status,
  search: opts.search,
});
```

The repository already implements both filters (repositories.ts:736–747).

### F7 ReferralsAdmin: 401 guard on single delete

In `deleteReferral` (886–890), after the fetch add
`if (isUnauthorized(res)) { handleAdminUnauthorized(); return; }` before the
`!res.ok` throw (the helper is already imported at :20).

### F8 ReferralsAdmin: remove the dead Device-gate tab (or wire it up — product call)

Frontend-only stopgap: delete the eight `gate*` entries from `CONTENT_FIELDS`
(173–215), remove `"Device gate"` from `TABS` (:258) and from the `group` union
(:86). The keys remain harmlessly in the DB if previously saved. Wiring them
into `ReferralPage` is a feature decision, not a fix.

## 4. Not fixable from the frontend alone

- **Jobs editor seeds effective (merged) questions, not raw overrides** (§2.1).
  Needs the API to return the stored override list (e.g. a separate
  `applicationQuestionOverrides` field on the admin job view) so "blank = use
  defaults" is distinguishable from "defaults saved as custom".
- **Referrals picker pagination**: `GET /api/admin/referrals` ignores
  `page`/`limit` and returns the full table; MailAdmin's picker assumes
  pagination. Needs a paginated referrals list (or a picker-specific endpoint)
  before the frontend promise can hold.
- **Unused admin endpoints** (`POST /api/admin/referrals`, `…/import`,
  `DELETE /api/admin/referrals`, `GET /api/admin/jobs/:id`): either build the
  missing UI (single-create/import/clear-all for referrals) or retire the routes;
  today they are reachable only by direct API calls.
- **Applications status PATCH accepts `meetLink`/`interviewInstructions`/
  `meetingKey`/`backgroundUrl`** but the admin UI exposes none of them; if
  per-candidate meeting details are still wanted, they need form fields.

## 5. Method & limits

Static contract verification only: every Admin file read in full (large files in
the sections that build requests), every `/api/admin/*` registration in
`workers-api/src/index.ts` inventoried by grep, and each payload traced to its
zod schema, handler whitelist, or service/repository consumer. Two claims were
executed rather than eyeballed: a scripted auth-header sweep over all Admin
fetches (only login is unauthenticated, by design) and a length check confirming
all built-in application-question prompts are ≤240 chars (so untouched job edits
can't fail the server's prompt-length rule). No live requests were made — there
is no local admin token in this cycle and AGENTS.md forbids real test email /
production changes — so runtime behaviour (actual 400/409/429 bodies) is verified
from handler code, not observed.
