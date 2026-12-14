# C8.12 — Admin Settings & Activity Log audit (read-only)

Date: 2026-12-14 · Scope: `artifacts/swiftjob-systems/src/pages/Admin/Settings.tsx`,
`…/Admin/ActivityAdmin.tsx`, and every mutating route in
`workers-api/src/index.ts` (4,868 lines) checked against `logActivity` /
`activityRepository.record` coverage. Static audit only — no live DB,
browser, or mail verification was performed. Line refs are current-tree.

## Verdict in one paragraph

Settings has exactly **12 real controls** (1 number field + 10 next-step
fields + their 2 save buttons — everything else on the page is static
text). 8 persist **and** take effect somewhere live. **2 persist to a dead
end** (`employedSoFarDisplay`, `countriesDisplay` — stored and echoed by
`/api/public-stats`, but no frontend code ever calls the fetcher). **6 of
the 10 next-step fields only affect the referral page, not candidates**,
contrary to the card copy ("shown to candidates and referral leads …
apply everywhere"); one of them (`roomNote`) also fails its own
"{hrEmail} supported" hint because the live renderer never interpolates
it. Activity coverage is strong but not complete: **24 of 25 admin
mutating routes write an `activities` row on success; the sole exception
is `PUT /api/admin/campaigns/:id`** (campaign edits are invisible in the
log). 3 emitted actions have **no label** in the Activity filter dropdown
(and are therefore unfilterable). The empty state does not distinguish
"nothing logged yet" from "filter matched nothing", and the log is a
hard-capped newest-200 window with no pagination.

---

## 1. Settings — every control traced to persistence

Load path (`Settings.tsx:115-141`): `GET /api/admin/referrals/status` +
`GET /api/admin/referrals/content` via `adminFetch`
(`artifacts/swiftjob-systems/src/lib/adminApi.ts:22-45`, which **throws
on non-OK and bounces on 401** — so there is no false-success on HTTP
error in either save handler; the earlier "missing `res.ok` check"
hypothesis is **cleared** for `saveContent :194-200` and `saveLimit`).

| # | Control (Settings.tsx) | Write route | Persisted to | Live consumer | Verdict |
|---|---|---|---|---|---|
| 1 | Daily send limit, number input + Save (`:268-291`, client range 1–100 `:151-154`) | `PUT /api/admin/referrals/limit` (`index.ts:4612`) → `referralService.setDailySendLimit` clamps 1–100 (`services/referrals.ts:524-528`) | `referral_settings.daily_send_limit` (singleton id=1, default 5) `repositories.ts:1054-1063`; schema `workers-api/src/schema.ts:292-298` | `getSendStatus` (`referrals.ts:530-538`) gates `POST …/referrals/send` (`:546`) and referral mode of `POST /api/admin/mail/send` (`index.ts:4115-4123`); gauge re-fetched after save (`Settings.tsx:164-168`) | ✅ **Real** |
| 2 | Default room link (`:44-48`) | `PUT /api/admin/referrals/content` (`index.ts:4355`) | `referral_content` key/value rows (`repositories.ts:933-944`) | Last fallback both paths — candidate: `app.roomLink \|\| meetLink \|\| global.roomLink` (`index.ts:3328-3333`); referral: `override \|\| meetingUrl \|\| global` (`referrals.ts:451-454`) | ✅ Real (validation caveat §2.5) |
| 3 | Wait time `nextStepDelay` (`:49-53`, client validates whole 5–300 or empty `:183-191`) | same PUT content | `referral_content.nextStepDelay` (string) | Both paths parse + clamp 5–300, fallback 12 (`index.ts:3324-3336`; `referrals.ts:444-462`) | ✅ Real |
| 4 | Waiting title `waitTitle` (`:54-58`) | same | same | Referral `NextStepFlow` via `flowCopy` (`ReferralPage.tsx:384-391` → `NextStepFlow.tsx:225-226`). **Candidate path sends no copy** (`index.ts:3314-3338` returns only `{backgroundUrl:"",roomLink,delaySeconds}`; `CandidateApplications.tsx:458-462` passes no `copy`) → hardcoded fallback | ⚠️ **Referral-only** (card copy at `:299-303` claims candidates + "apply everywhere") |
| 5 | Waiting message `waitBody` (`:59-64`) | same | same | Same split (`NextStepFlow.tsx:322-323` fallback) | ⚠️ Referral-only |
| 6 | Ready title `readyTitle` (`:65-69`) | same | same | Same split (`NextStepFlow.tsx:223`) | ⚠️ Referral-only |
| 7 | Ready message `readyBody` (`:70-75`) | same | same | Same split (`NextStepFlow.tsx:248-249`) | ⚠️ Referral-only |
| 8 | Open-room button label `openRoomLabel` (`:76-80`) | same | same | Same split (`NextStepFlow.tsx:259`) | ⚠️ Referral-only |
| 9 | Room footnote `roomNote`, hint "Supports {hrEmail}" (`:81-86`) | same | same | Referral-only **and** the placeholder is never interpolated: `flowCopy` is built from raw `content.*` (`ReferralPage.tsx:384-391`), `NextStepFlow` renders `copy.roomNote` verbatim (`:280-282`, `:312-314`); the page's `interpolate()` (`ReferralPage.tsx:55-68`) is applied to other sections (`:419,431,479,516,542`) but never to `flowCopy`. Default value contains `{hrEmail}` (`referrals.ts:43`) → leads see the literal token | ⚠️ **Hint false; literal placeholder ships** |
| 10 | "People employed so far" `employedSoFarDisplay` (`:87-91`) | same | `referral_content` (not in seed defaults `referrals.ts:11-49`; created on first save) | Echoed by `GET /api/public-stats` (`index.ts:1078`) into `employedSoFar`, typed in `campaignApi.ts:77`, fetched by `fetchPublicStats()` (`campaignApi.ts:81-89`) — **which has zero callers anywhere in `src`** (imported nowhere; `CampaignLanding.tsx:4-10` imports only sibling helpers) | ❌ **Dead control** — hint "Shown on the home page" is false |
| 11 | "Countries hired from" `countriesDisplay` (`:92-96`) | same | same | Same (`index.ts:1079`, `campaignApi.ts:78`), same zero callers | ❌ **Dead control** |
| 12 | Account card (`:356-364`) | — none — | — | Display only: email decoded from the JWT payload client-side (`:5-23`); copy honestly says the password is changed via hosting secrets (`ADMIN_PASSWORD`) | ✅ Honest non-control |
| 13 | Email streams card (`:366-376`) | — none — | — | Text only; explicitly "intentionally not editable here" + names the env vars | ✅ Honest non-control |
| 14 | Service card (`:378-388`) | — none — | — | Link `href="/"` labelled `swiftjob.online` (hardcoded text `:381-384` — goes stale if the domain changes, trivial) | ✅ Link only |

Save mechanics verified: `saveContent` sends **all ten keys every time**
(`:194-197`, state pre-filled from load `:128-132`) and merges the
server's full returned content map back (`:199`); the server returns
`referralService.getContent()` after write (`index.ts:4365-4371`), which
also re-seeds/upgrades defaults on read (`referrals.ts:486-493`). Both
saves write an activity row (`admin.content_saved`, `admin.daily_limit_updated`).

### Settings defects (beyond the dead/partial controls above)

2.1 **Failed load leaves a blank, saveable form (data-loss path).**
`load()` failure sets `error` but rendering continues with `content={}`
/ `limitInput=""` and both Save buttons enabled (`:136-141`, `:209-216`
only gates on `loading`). A transient 500 followed by "Save next step
defaults" PUTs ten empty strings over live rows (`repositories.ts:936-942`
upserts verbatim). Mitigated downstream (consumers fall back to hardcoded
defaults / 12s / no-link), so the outcome is silent loss of admin copy
rather than a broken page — but nothing warns the admin. The 401 case is
safe (`adminFetch` bounces to login).

2.2 **Labels not programmatically associated (a11y).** All ten fields
render `<label>` with no `htmlFor` and inputs/textareas with no `id`
(`Settings.tsx:307-335`). The daily-limit field does it correctly
(`:269-271`). Screen-reader users get unlabelled controls; hints are
plain `<p>` with no `aria-describedby` linkage.

2.3 **No server-side validation parity on `PUT …/referrals/content`.**
Handler accepts any object, any keys, any value types
(`index.ts:4361-4365`); `setContent` upserts verbatim
(`repositories.ts:933-944`). Consequences: (a) global `roomLink` is never
checked to be http(s) — unlike the per-application path's
`validateNextStepUrl` (`index.ts:2948-2955`) — yet it becomes an
`<a href>` for candidates/leads (`NextStepFlow.tsx:252-260`); only an
admin session can set it, so severity is low, but a malformed/pasted
value silently breaks every room link that falls back to it; (b) a
non-string JSON value hits a text column → 500 instead of 400; (c)
`nextStepDelay` is stored unchecked via API (consumers clamp/fallback,
so harmless). Note the endpoint is shared with the Referrals content
editor, so a whitelist must cover that editor's keys, not just these ten.

2.4 **Daily-limit activity detail can misstate the saved value.**
Route logs the raw requested `limit` (`index.ts:4626`) while the service
clamps to 1–100 without rounding (`referrals.ts:525`). Via the Settings
UI this is unreachable (client rounds + range-checks, `:150-161`); via
direct API, e.g. `555`, the log says 555 but 100 was saved. Same pattern
class as §4.3.

---

## 3. Activity — emitted actions vs filter labels

Distinct actions emitted anywhere in `workers-api/src` (grep `action: "`):
**27**. `ACTION_LABELS` (`ActivityAdmin.tsx:20-45`) has **24** entries.
The filter dropdown is generated from the labels map (`:157-161`), so the
label set *is* the filter set.

| Emitted action | Emitter (index.ts) | Label in UI? |
|---|---|---|
| `download.requested` | `:470-477` (direct record, anonymous) | ✅ "Meeting app download requested" |
| `admin.login` | `:2186-2188` (direct record) | ✅ |
| `application.status_changed` | `:3009-3020` | ✅ |
| `application.deleted` | `:3073-3078` | ✅ |
| `job.created` / `job.updated` / `job.deleted` | `:3120`, `:3148`, `:3172` | ✅ all |
| `admin.campaign_created` | `:3234-3239` | ❌ **missing** |
| `admin.campaign_deleted` | `:3296-3300` | ❌ **missing** |
| `mail.referral_sent` / `mail.custom_sent` | `:4159`, `:4186` (+ failure `:4201`) | ✅ |
| `admin.candidate_referral_updated` | `:4283-4288` | ❌ **missing** |
| `admin.content_saved` | `:4366-4370` | ✅ |
| `admin.content_applied_all` / `_selected` | `:4397`, `:4406` | ✅ |
| `admin.content_reset` | `:4433` | ✅ |
| `admin.referral_created` | `:4466-4472` | ✅ |
| `admin.referrals_imported` | `:4502-4509` | ✅ |
| `admin.referral_updated` | `:4567-4572` | ✅ |
| `admin.referrals_sent` | `:4593-4601` | ✅ |
| `admin.daily_limit_updated` | `:4623-4627` | ✅ |
| `admin.referral_deleted` | `:4641-4645` | ✅ |
| `admin.contact_deleted` | `:4733-4737` | ✅ |
| `admin.contacts_deleted` | `:4758-4762` | ✅ |
| `admin.contacts_imported` | `:4782-4790` | ✅ |
| `admin.referrals_cleared` | `:4813-4817` | ✅ |
| `admin.referrals_from_contacts` | `:4840-4848` | ✅ |

Missing-label consequences: those 3 actions render with the raw code as
their label (`actionLabel` fallback `:81-83`, raw code also shown under
it `:212`) and **cannot be filtered to** — they only appear under
"All actions". Payout-status changes (`admin.candidate_referral_updated`,
the money-touching one) are exactly the rows an admin would filter for.
**Dead labels: none** — all 24 label keys are emitted.

Also missing entirely (unlogged, §4): `admin.campaign_updated` does not
exist as an action at all.

---

## 4. `logActivity` coverage — admin mutating routes (25)

54 non-GET routes exist in `index.ts`; 25 are admin-area (incl. login).
`logActivity` (`index.ts:4030-4039`) stamps `actor` from the admin JWT
and fires `activityRepository.record(...).catch(console.error)` —
**fire-and-forget, without `c.executionCtx.waitUntil`** (contrast the
correct pattern already used in the same file at `:1764` and `:4014`).
On Workers the request may end before the insert lands; a lost row then
leaves no trace anywhere. This applies to every `logActivity` call site
below plus the floating `admin.login` record (`:2186`). The two direct
`await record` paths (mail send, download-events) do not have this risk.

| Route | Line | Activity on success | Verdict |
|---|---|---|---|
| `POST /api/admin/login` | 2141 | `admin.login` direct record `:2186` (floating, see above) | ⚠️ Success only. **Failed logins are never recorded** (`console.warn` `:2175` only) — no failed-attempt trail in the log |
| `PATCH …/applications/:id/status` | 2910 | `application.status_changed` `:3009` (incl. notify sent/requested) | ✅ |
| `DELETE …/applications/:id` | 3065 | `application.deleted` `:3073` | ✅ (no targetEmail retained — deleted row is gone) |
| `POST …/jobs` | 3113 | `job.created` `:3120` | ✅ |
| `PUT …/jobs/:id` | 3138 | `job.updated` `:3148` | ✅ |
| `DELETE …/jobs/:id` | 3166 | `job.deleted` `:3172` | ✅ |
| `POST …/campaigns` | 3215 | `admin.campaign_created` `:3234` | ✅ logged, ❌ unlabelled/unfilterable (§3) |
| **`PUT …/campaigns/:id`** | **3254** | **none** — handler `:3254-3288` updates and returns with no `logActivity` | ❌ **Only unlogged admin mutation.** Campaign edits (incl. disabling a live campaign) invisible in Activity |
| `DELETE …/campaigns/:id` | 3290 | `admin.campaign_deleted` `:3296` | ✅ logged, ❌ unlabelled |
| `POST …/mail/send` | 4061 | Per-recipient `mail.referral_sent` / `mail.custom_sent` awaited, incl. failures (`:4157-4208`) | ✅ Best-in-file. No batch-level row (count is derivable) |
| `PATCH …/candidate-referrals/:id` | 4277 | `admin.candidate_referral_updated` `:4283` | ✅ logged, ❌ unlabelled |
| `PUT …/referrals/content` | 4355 | `admin.content_saved` `:4366` (Settings save) | ✅ |
| `POST …/referrals/content/apply` | 4380 | `…_applied_all` `:4397` / `…_selected` `:4406` | ⚠️ `:4395` treats empty `ids` + no `applyToAll` as apply-to-all and logs `content_applied_all` while returning `applied:"none"` — log overstates a no-op-ish call |
| `POST …/referrals/content/reset` | 4420 | `admin.content_reset` `:4433` | ✅ (logs even when `ids` empty — harmless) |
| `POST …/referrals` | 4445 | `admin.referral_created` `:4466` | ✅ |
| `POST …/referrals/import` | 4486 | `admin.referrals_imported` `:4502` | ✅ |
| `PATCH …/referrals/:id` | 4520 | `admin.referral_updated` `:4567` | ✅ |
| `POST …/referrals/send` | 4580 | `admin.referrals_sent` summary `:4593` (sent/failed counts) | ⚠️ Summary only — contrast mail/send's per-recipient rows; which referrals were mailed is not in `activities` (derivable from `referrals.emailSentAt`) |
| `PUT …/referrals/limit` | 4612 | `admin.daily_limit_updated` `:4623` | ⚠️ Detail logs pre-clamp value (§2.4) |
| `DELETE …/referrals/:id` | 4635 | `admin.referral_deleted` `:4641` | ✅ |
| `DELETE …/contacts/:id` | 4727 | `admin.contact_deleted` `:4733` | ✅ |
| `POST …/contacts/delete-many` | 4745 | `admin.contacts_deleted` `:4758` | ✅ |
| `POST …/contacts/import` | 4770 | `admin.contacts_imported` `:4782` | ✅ |
| `DELETE …/referrals` (clear all) | 4800 | `admin.referrals_cleared` `:4813` | ✅ |
| `POST …/referrals/from-contacts` | 4826 | `admin.referrals_from_contacts` `:4840` | ✅ |

Validation failures / 404s on these routes write no row (mutation never
happened) — acceptable; `admin.login` failure is the exception worth
recording (§4 row 1).

---

## 5. `logActivity` coverage — non-admin mutating routes (29) + mutating GETs

By design the Activity Log is the *admin* audit trail; candidate/public
mutations record into their own tables. Every route below was checked —
none writes an `activities` row except the first. Verdicts state where
the mutation *is* recorded, so "no activity row" is not conflated with
"no record".

| Route | Line | Recorded where (not `activities`) |
|---|---|---|
| `POST /api/download-events` | 454 | **`activities` directly** (`download.requested`, actor `anonymous`, awaited `:470`) — anonymous rows mixed into the admin log by design; UI special-cases them (`ActivityAdmin.tsx:56-58,204-206`) |
| `POST /api/webhooks/resend` | 487 | Email-delivery events via `emailDeliveryService.processWebhook` (`:509`) — its own table/summary, not `activities` ✅ |
| `POST /api/email/unsubscribe` | 544 | `email_unsubscriptions` (`:558-561`) ✅ |
| `POST /api/applications` | 737 | `applications` row (+ resume object, idempotency key) `:941` ✅ |
| `POST /api/contact` | 1032 | ⚠️ **Email to HR only** (`sendContactNotification`, `services/email.ts`) + `console.log` (`:1045-1048`). No DB row anywhere — the submission does not appear in admin Contacts, and if the HR mailbox loses it there is no in-system copy. The one true no-record mutation besides the sink/retired rows below |
| `POST /api/assessments/:id` | 1195 | Assessment save + candidate footprint (`:1296`, `:1322`) ✅ |
| `POST …/assessments/:id/draft` | 1350 | Draft save + footprint (`:1412`, `:1437`) ✅ |
| `POST /api/tech-check/token` | 1480 | Token issued/persisted by `techCheckService.issueToken` (`:1499-1500`) ✅ |
| `POST …/tech-check/start/:token` | 1527 | Start consumption in tech-check service (`:1529`) ✅ |
| `POST …/tech-check/application-status` | 1548 | ⚠️ POST in name only — read-only status lookup (`:1566`); no write, correctly unlogged |
| `POST …/tech-check/report/:token` | 1688 | Report consumed/stored (`:1748`) + `techCheckCompleted` footprint via `waitUntil` (`:1775-1782`) ✅ |
| `POST …/tech-check/upload` | 1847 | Nothing — deliberate sink, drains and discards (`:1845-1859`, comment says so) ✅ by design |
| `POST /api/campaigns/:slug/visit` | 1892 | `campaign_visits` via `campaignService.recordVisit` (`:1899`) ✅ |
| `POST /api/auth/magic-link` | 1943 | Magic token persisted (`:1977`) + email sent ✅ |
| `POST /api/auth/register` | 2030 | Password account set, sessions revoked, new session (`:2051-2053`) ✅ (candidate-auth gated; misnamed "register" — it sets/changes own password) |
| `POST /api/auth/login-password` | 2072 | Session issued (`:2096`) ✅; failures unlogged (console only) |
| `POST /api/auth/logout` | 2113 | Session revoked (`:2118`) ✅ |
| `POST /api/analytics/events` | 2395 | `analytics_events` insert (`:2446-2463`) ✅ — this is the "Analytics insights" the empty state points to |
| `POST /api/candidate/saved-jobs` | 3534 | `saved_jobs` add (`:3538`) ✅ |
| `DELETE /api/candidate/saved-jobs/:slug` | 3550 | `saved_jobs` remove (`:3552`) ✅ |
| `PATCH /api/candidate/profile` | 3560 | Profile upsert (`:3564`) ✅ |
| `POST /api/candidate/referrals` | 3605 | Referral link created (`:3610`) ✅ |
| `DELETE /api/candidate/referrals/:code` | 3620 | Link deactivated (`:3622`) ✅ |
| `POST …/candidate/applications/:id/background` | 3658 | Retired — always `410`, no write ✅ |
| `POST /api/candidate/footprint` | 3701 | Footprints row (`:3734`) ✅ |
| `POST /api/referrals/:code/visit` | 3805 | Footprint `visit` (`referrals.ts:383-389`) ✅ |
| `POST /api/referrals/:code/click` | 3890 | Click record + footprint (`referrals.ts:364-371`) ✅ |
| `POST /api/referrals/:code/background` | 3965 | Retired — always `410` ✅ |
| `POST /api/referrals/:code/reveal` | 3971 | `roomRevealed` footprint via `waitUntil` (`:4014-4017`); `425` early responses write nothing ✅ |

**Mutating GETs** (for completeness): `GET /api/auth/verify` (`:1995`)
consumes the magic token and issues a session + cookie on GET — recorded
in sessions, no `activities` row; `GET /api/candidate/referrals` (`:3575`)
calls `ensureDefaultReferralLink` — a write (link creation) on a read.
`GET /api/tech-check/download/:token{,/msi}` (`:1578`, `:1680`) are
read-only (status check + generated bundle). Systemic write-on-read:
`referralService.getContent()` seeds/upgrades `referral_content` on
every call (`referrals.ts:490-492`), including from public GETs — not an
admin action and not activity-logged; noted for awareness only.

---

## 6. Activity Log mechanics & empty state

6.1 **Empty state conflates "no activity" with "filter matched nothing".**
One branch serves both (`ActivityAdmin.tsx:171-181`): with a filter
selected and zero matches it still says *"No admin activity recorded
yet"* plus guidance about sign-ins/status changes appearing there — while
the header count shows the *filtered* total (`:125`, server
`count({action})` `index.ts:4245`), i.e. "0 events" over a non-empty log.
There is no clear-filter affordance. An admin can reasonably conclude
the log was wiped.

6.2 **Error + empty render simultaneously.** Fetch failure sets `error`
(`:110`) but `events` stays `[]`, so the alert (`:141-146`) and the
"No admin activity recorded yet" empty state (`:171-181`) stack together
— contradictory ("failed to load" + "nothing recorded").

6.3 **Empty-state copy overpromises coverage.** *"Sign-ins, application
status changes, job edits and mail sends you perform will appear here"*
omits that campaign edits never appear (§4), failed admin sign-ins never
appear, and Settings/referral/contact actions (which do appear) go
unmentioned. *"Visitor events (page views, applications, logins) are in
the Analytics insights"* is loose: admin sign-in (`admin.login`) is in
*this* log, and server-side application creation writes the
`applications` table, not an analytics event (analytics rows come from
the client-fired `POST /api/analytics/events`).

6.4 **Hard newest-200 window, no pagination.** UI hardcodes `limit=200`
(`:96`); server clamps to 200 max (`index.ts:4238-4241`) and
`activityRepository.list` has no offset (`repositories.ts:1569-1587`).
Once `total > 200`, older rows are unreachable from the UI with no
indication of that. (Bonus latent API bug: `list` honours an `email`
filter `index.ts:4243` but `count` ignores it `:4245` — the UI never
sends `email`, so dormant.)

6.5 **Row rendering hides identifiers.** `targetId` is stored but never
displayed (no column; target cell shows `targetEmail` mailto or raw
`targetType` `:214-222`); `detail` is raw `JSON.stringify` for everything
except downloads (`:78`), e.g. `{"fields":[…10 keys]}` for a settings
save. The `pending` badge branch (`:228-230`) is dead — nothing emits
`pending` (default is `ok`, `repositories.ts:1562`; only `ok`/`failed`
occur). None of this loses data server-side; it limits verifiability
from the screen.

---

## FIXABLE_NOW

Code-only, in priority order. (Excluded: wiring a home-page stats
consumer is a product decision — item 2 gives both code paths.)

1. **Log campaign edits + label the unlabelled actions.** Add
   `logActivity(c,{action:"admin.campaign_updated",…})` to
   `PUT /api/admin/campaigns/:id` (`index.ts:3254`, mirroring create
   `:3234`), and add `ACTION_LABELS` entries in `ActivityAdmin.tsx:20-45`
   for `admin.campaign_created`, `admin.campaign_deleted`,
   `admin.campaign_updated`, `admin.candidate_referral_updated`. Closes
   the only admin-mutation blind spot and makes all 28 actions filterable.
2. **Dead home-page stats settings.** Either render `fetchPublicStats()`
   (`campaignApi.ts:81`, currently caller-less) on the home page so
   `employedSoFarDisplay`/`countriesDisplay` do what their Settings hints
   claim, or remove the two fields from `Settings.tsx:34-35,87-97` and
   the echo at `index.ts:1078-1079`. Leaving both in place is the only
   wrong option.
3. **Candidate copy parity + `roomNote` interpolation.** Ship the six
   copy fields in the candidate next-step payload (`resolveApplicationNextStep`
   `index.ts:3314-3338` + `candidateApplicationView :2691-2718`) and pass
   `copy` in `CandidateApplications.tsx:458-462`; interpolate `{hrEmail}`
   (and friends) when building `flowCopy` (`ReferralPage.tsx:384-391`,
   reuse its `interpolate :55-68`). Fallback if product intends
   referral-only copy: narrow the Settings card text (`Settings.tsx:299-303`)
   and the `roomNote` hint (`:84`). Also correct the apply route log:
   only emit `admin.content_applied_all` when `applyToAll` is true
   (`index.ts:4395-4402`).
4. **Don't let a failed Settings load be saved over live data.** Track
   load success in `Settings.tsx` and disable both Save buttons until it
   succeeds (or re-load on failure with an explicit retry), so the
   blank-form path in §2.1 can't PUT empty strings over `referral_content`.
5. **Make audit writes survive the response.** Route `logActivity`
   (`index.ts:4030-4039`) and the `admin.login` record (`:2186`) through
   `c.executionCtx.waitUntil(...)` — the pattern already used at `:1764`
   and `:4014` — instead of floating promises.
6. **Activity empty/filter states.** Distinct filtered-empty message with
   a "Clear filter" action (`ActivityAdmin.tsx:171-181`), suppress the
   empty state when `error` is set, and correct the copy to match actual
   coverage (§6.3). Follow-up: add offset pagination (route
   `index.ts:4236` + `repositories.ts:1569` + UI "load more") so `total`
   rows beyond 200 are reachable; fix `count({action,email})` parity
   (`index.ts:4245`) while there.
7. **Settings label association.** Add `id`/`htmlFor` (+ `aria-describedby`
   for hints) to the ten fields (`Settings.tsx:307-335`), mirroring the
   daily-limit field (`:269-271`).
8. **Server validation parity for the two Settings writes.** In
   `PUT …/referrals/content` (`index.ts:4355`) require string values with
   length caps and validate `roomLink` as empty-or-http(s) (reuse
   `validateNextStepUrl :2948`); in `PUT …/referrals/limit` round before
   clamping and log the persisted (clamped) value in the activity detail
   instead of the raw request (`index.ts:4622-4627`).
9. **Record failed admin sign-ins.** Write an `activities` row
   (`admin.login`, `status:"failed"`, actor = attempted identifier) on
   the credential-mismatch path (`index.ts:2174-2177`) so brute-force
   attempts are visible in the log, not only in console output.

## Verification performed

- Read `Settings.tsx` and `ActivityAdmin.tsx` in full; traced every
  control to its route, service, repository, table, and frontend consumer
  (incl. `NextStepFlow`, `ReferralPage`, `CandidateApplications`,
  `campaignApi`, `adminApi`).
- Enumerated all routes in `workers-api/src/index.ts` (54 non-GET via
  `Select-String app\.(post|put|patch|delete)\(`; 25 admin-area), read
  every admin mutating handler and the non-admin handlers listed in §5,
  and grep-verified every `action:"…"` emitter in `workers-api/src`
  (27 distinct) against the 24-entry `ACTION_LABELS` map.
- Verified persistence in `workers-api/src/repositories.ts` /
  `schema.ts` and consumption paths in `services/referrals.ts`.
- Cleared hypotheses: Settings saves do **not** falsely report success on
  HTTP errors (`adminFetch` throws, `adminApi.ts:40-43`); there are no
  dead filter labels; `fetchPublicStats` deadness was confirmed by
  repo-wide grep (definition only, no imports).
- Not performed (read-only scope): live DB inspection (row counts/values
  in `referral_content`/`activities`), browser rendering of either page,
  and any mutating test calls.
