# C11-10 — Admin ops/settings fixes: verification (read-only)

Date: 2026-12-14 · Remit: verify the eleven named admin ops/settings fixes
in current source — `.admin-alert-ok` cascade, save-notice timer clearing,
echo merge, disabled-while-saving/before-loaded, gauge denominator +
progressbar aria, ContentEditor `seedReady` disable (seed-failure path),
MailAdmin Send-vs-checklist + comment accuracy, picker header/footer
visible-count honesty, JobsAdmin 401s, expired-job picker filters, and
contacts extended-field storage (display gap). No code was edited; writes
are limited to this report and the appended C11.10 section of
`FIXABLE_NOW.md`.

Basis: HEAD `edc473d` plus working tree at audit time. Among remit files,
only `MailAdmin.tsx:700` (skipped-aware result heading, C11-11 territory)
and an unrelated `index.css` activity-toast line were dirty vs HEAD;
`Settings.tsx`, `ReferralsAdmin.tsx`, `JobsAdmin.tsx`, `ContactsAdmin.tsx`,
`CampaignsAdmin.tsx`, `ImportModal.tsx` and the traced `workers-api` files
were clean vs HEAD. Cycle-10 fix commit `6386f4a` is where the newly
verified deltas landed (Settings aria/`!loaded`, Mail Send disable +
picker header, ContentEditor input disable).

Method: static client → API → repository trace, grep site counts, WCAG
contrast computed from exact hex, and `tsc -p artifacts/swiftjob-systems/tsconfig.json
--noEmit` (no diagnostics). No browser, live DB, or production build was
run (read-only remit). Note: the committed `C10_10_ADMIN_OPS.md` truncates
mid-sentence at its R7c section (literal truncation marker in file), so
every claim below was re-verified from source rather than from that tail.

Companions: `C10_10_ADMIN_OPS.md`, `C9_11_ADMIN_OPS.md`,
`C9_12_SETTINGS_ACTIVITY.md`; FIXABLE items C10-10-01…09 in
`FIXABLE_NOW.md` are the baseline for "landed vs remainder".

## Verdict

| # | Claimed fix | Verdict |
|---|---|---|
| 1 | `.admin-alert-ok` green wins cascade | **PASS** |
| 2 | Save-notice timer clearing | **PASS** (placement/role/cleanup residues) |
| 3 | Echo merge only unedited fields | **PASS** |
| 4 | Fields disabled while saving + before loaded | **PARTIAL** — disables complete; limit-refetch coupling still turns a good save into an error |
| 5 | Gauge denominator + progressbar aria | **PARTIAL** — aria landed; denominator still bound to Remaining; no threshold/unavailable states |
| 6 | ContentEditor inputs disabled until `seedReady` | **PARTIAL** — disable landed; seed-failure strands editor; no request-sequence guard |
| 7 | MailAdmin Send disabled on red checklist + comment | **PARTIAL** — behaviour PASS; comment overbroad re hard-coded rows |
| 8 | Picker header/footer visible-count honesty | **PARTIAL** — header now agrees with footer; hidden selections, dedupe shrink, loaded-vs-total remain |
| 9 | JobsAdmin 401s (save/delete/toggle/load) | **PASS** |
| 10 | Expired-job picker filters (Mail/Campaigns) | **PASS** (fetch-time; Mail server backstop; Campaign save validation absent) |
| 11 | Contacts extended fields stored (display gap?) | **PASS stored / FAIL displayed** — gap is not closed, and is not "ok" for verifiability |

No regressions vs C10 were found in these surfaces. Cycle 10 landed
exactly five of the C10-10 remainder items it touched: card-2 `!loaded`
disable (C10-10-05), ContentEditor input disable (C10-10-01 first half),
Mail Send checklist disable (C10-10-03), picker header visible count
(C10-10-04 first half), and gauge progressbar aria (C10-10-07 first half).

## 1 — `.admin-alert-ok` green actually wins cascade: PASS

- Element carries both classes (`Settings.tsx:265`
  `className="admin-alert admin-alert-ok"`).
- `.admin-alert` (`index.css:3770-3781`: `#fef2f2` bg, `#fecaca` border,
  `#b91c1c` text, plus flex/padding/radius) and `.admin-alert-ok`
  (`index.css:10501`: `#e9f6ee` bg, `#bfe3cd` border, `#14532d` text) are
  the only two `admin-alert` definitions in the stylesheet (grep-verified).
  Equal specificity (single class, 0-1-0); the ok rule is ~6,700 lines
  later, so it wins every property it declares, while layout properties
  (display/gap/padding/radius/font) correctly remain from `.admin-alert`.
- `CheckCircle2` (`Settings.tsx:266`) has no explicit colour, so Lucide's
  `currentColor` stroke inherits `#14532d` — icon renders green with text.
- Contrast text-on-background computes to **8.19:1** (AA pass; error
  palette 5.91:1 for comparison). Border-on-background is 1.25:1, but the
  border is not the sole indicator (tinted bg + icon + text all differ).
- Residues (nits, already queued C10-10-08): no `role="status"` on the
  banner (`:264-269`), and the rule sits in the EOF landing stratum at
  `:10501` among unrelated rules — works, but undiscoverable.

## 2 — Save-notice timer clearing: PASS

`flashSavedNotice` (`Settings.tsx:97-107`) calls
`window.clearTimeout(savedNoticeTimerRef.current)` before arming the new
2500 ms timer, so a second save (either card — the ref is shared) is no
longer dismissed early by the first save's timer. The stale ref after
firing is harmless (clearing a spent id is a no-op).

Residues: notice is still one page-top banner (`:264-269`) while the
card-2 Save (`:380-391`) sits below eight fields — confirmation can appear
off-screen; no `role="status"`; no unmount cleanup (grep: ref appears
only at `:97,100,101,103`, no effect cleanup — setState after unmount is
a harmless no-op under React 18, but the timer itself leaks). Placement /
role / cleanup half of C10-10-08 not landed.

## 3 — Echo merge only unedited fields: PASS

`saveContent` (`Settings.tsx:194-221`): snapshot `submittedContent =
{...content}` (`:200`), then functional `setContent` merges each
server-echo entry only when `prev[key] === submittedContent[key]`
(`:204-214`). Server normalisation (e.g. wait-time clamp) is adopted
where untouched; typing is never clobbered.

Precision notes:

- The snapshot line sits after the `await`, but `content` is the handler
  closure's bound object — `setContent` creates new objects, so the
  spread at `:200` still copies the submitted snapshot. Correct, though
  capturing before the `await` would be clearer against future refactors.
- Because card-2 fields are disabled while `savingContent` (§4), the
  guard is normally always-true — belt-and-braces, still the right logic
  if disabling is ever relaxed. Keys absent from the echo retain `prev`.
- No `res.ok` check is needed here: `adminFetch` throws on non-OK
  (`lib/adminApi.ts:40-46`) and on 401 after redirect (`:35-39`), so the
  merge + success notice (`:215`) are only reached on a real success.
  Edge: a malformed-200 body whose `.json()` throws lands in `catch`
  (`:216-218`) and reports failure for a possibly-saved PUT.

## 4 — Disabled while saving AND before loaded: PARTIAL

Disable attributes themselves are now complete:

- Daily limit: input `:309` and button `:317` —
  `disabled={savingLimit || !loaded}`.
- Card-2 fields: textarea `:349`, input `:362` —
  `disabled={savingContent || !loaded}` (**new in `6386f4a`**, closes
  C10-10-05); Save button `:382` same expression.
- Handlers independently guard `if (!loaded) return` (`:150, :181`).
- `loaded` is set true only on load success (`:133`); on failure it stays
  false, fields render disabled, and Retry shows (`error && !loaded`,
  `:253-261`). Initial load never renders fields at all (spinner
  `:223-230`). Failed-load editing-then-Retry-overwrite (C10 R7c) is
  closed: there is nothing editable to lose.

Remaining defect (C10-10-06, **not** fixed by Cycle 10): `saveLimit`'s
status refetch (`:166-170`) runs inside the save `try`. `adminFetch`
throws on non-OK/network failure, so a failed refetch after a successful
PUT propagates to `catch` (`:172-173`) — the admin sees "Failed to save
limit" (or the refetch error) for a limit that **was** saved, and
`flashSavedNotice` never fires. The `statusRes.ok` check at `:167` is
dead code under `adminFetch` semantics (it never returns a non-OK
response), as is `if (!res.ok)` at `:163`. Old gauge state is retained on
this path, which is the correct fallback — it just needs its own
try/catch so success is still reported. Minor cross-card hole: each
card disables only its own controls, so both saves can run concurrently
(shared timer clearing makes this mostly benign).

Related low edge: `load()` sets `loaded=true` (`:133`) even on a
malformed 200 with no `status`/`content` (blank content, empty limit
input). `saveLimit` is then blocked by numeric validation (`:153`), but
`saveContent` could PUT blanks over server defaults. Unreachable under
the current server contract; noted only.

## 5 — Gauge denominator + progressbar aria: PARTIAL

Landed (`6386f4a`):

- `role="progressbar"`, `aria-label="Daily referral sends used"`,
  `aria-valuemin={0}`, `aria-valuemax={100}`, `aria-valuenow={sentPercent}`
  (`Settings.tsx:287-294`). `sentPercent` (`:232-240`) is
  `sentToday / max(1, dailyLimit)` rounded and clamped to 100, matching
  the inner bar width (`:295-298`) — aria and visual agree on a percent
  scale.
- Hint copy now states the population accurately (`:277-278`): "Counts
  referral sends only — custom and transactional mail are not counted."
  Verified: server counts `referrals` with status Sent today (UTC)
  (`workers-api/src/repositories.ts:848-859`), and referral-mode Mail
  sends draw on the same budget (`workers-api/src/index.ts:4317-4329`).

Not landed (C10-10-07 remainder):

- **Denominator still bound to Remaining**: "Sent today: X · Remaining:
  Y of Z" (`:282-285`). The reword to "Sent today: X of Z · Remaining: Y"
  was not made. When `sentToday > dailyLimit` (admin lowers the limit
  mid-day), server `remaining = max(0, limit − sent)`
  (`services/referrals.ts:542`) yields e.g. "Sent today: 120 · Remaining:
  0 of 100" with the bar pinned at 100% and no explanatory state.
- No threshold/at-limit treatment: `.overview-progress-bar` has a single
  rule (`index.css:8502-8507`, `background: var(--blue)`); no amber/red
  step, no "Limit reached" text.
- `sendStatus === null` collapses the gauge silently (`:280`) with no
  "usage unavailable" line — unknown reads as absent, while the limit
  form beside it is fully enabled (loaded can be true with null status,
  `:127,133`).
- No `tabular-nums` on `.settings-gauge` (`index.css:8621-8632`).

## 6 — ContentEditor inputs disabled until `seedReady`: PARTIAL

Landed (`6386f4a`, C10-10-01 first half):

- Textarea (`ReferralsAdmin.tsx:375`) and input (`:388`) carry
  `disabled={!seedReady}`; Save is disabled `saving || !seedReady`
  (`:447`) with a `save()` guard (`:274`). Caller:
  `seedReady={contentOpen.type === "selected" ? editorSeed !== null : true}`
  (`:1659-1661`).
- The typing-before-seed flatten bug is closed: no edits are possible
  pre-seed, `dirty` stays false, so the sync effect (`:261-263`) replacing
  the global draft with the seed wholesale on arrival is now safe. (The
  per-field merge C10-10-01 suggested is unnecessary given the disable.)

Seed-failure path — **FAIL** (C10-10-02 not landed):

- `openContentEditor` (`:921-950`): on non-OK (`:939` only handles
  `res.ok`), malformed payload (`:941`), or network throw (`:945-947`),
  nothing sets `editorSeed` — it stays `null` forever, so `seedReady`
  stays false forever. The `catch` comment "fall back to the global
  defaults as the seed" is now false: there is no fallback assignment.
- Resulting state: inputs disabled **showing global values**
  (`content={editorSeed ?? content}`, `:1648`; draft initialised from it,
  `:250`), Save permanently on spinner + "Loading current content…"
  (`:453-459`), and no error, retry, or failed state anywhere (no
  `seedFailed` state exists in the file). The admin's only exits are
  Cancel/Close. Worse, the preview (`:395-418`) is not gated on
  `seedReady` and presents those global values as "Preview — what a
  referral sees" throughout loading and failure.
- 401 is the one failure branch that behaves (redirect, `:935-938`).

No request-sequence guard — **FAIL** (C10-10-01 second half not landed):
`openContentEditor` has no sequence token or cancellation (contrast the
`cancelled` flags in MailAdmin's picker, `MailAdmin.tsx:840,876-884`).
Two races follow:

1. Open selected A → close (`:1650-1653` nulls seed) → open selected B:
   A's late fetch calls `setEditorSeed(A)`, `seedReady` flips true for
   B's editor, and the parent save diff (`:985-990`, against
   `editorSeed`) writes B's overrides computed from A's baseline.
2. Open selected → close quickly → open global defaults (`:1193` sets
   `{type:"all"}` without nulling `editorSeed`): the late selected fetch
   re-populates `editorSeed`; global scope forces `seedReady=true`
   (`:1660`) with `content` = per-referral merged values (`:1648`), the
   draft syncs to them (`:262`), and a global Save PUTs them wholesale
   (`:961-975`), overwriting live defaults with one referral's merged
   content. Requires reopening within fetch latency — plausible on a
   slow connection.

Ungated while `!seedReady`: Reset button (`:426`, only
`resetting || saving`; `reset()` at `:288` has no seed check — C10 asked
for it to be gated; harm is low since reset needs no baseline, but it is
inconsistent with the "until seedReady" claim), scope checkbox
(`:347-351`), tabs (`:327-333`). Cancel/overlay-close staying live is
correct (they are the escape from the failure state above). While
*saving*, inputs are not disabled (only `!seedReady` gates them), so
typing during a save is silently discarded when the parent closes the
editor on success (`:1029`). Adjacent unlanded C10-10-02 items: preview
still omits the documented `{referredBy}` token (`interpolatePreview`
`:222-225` handles only name/position/code; hint at `:99` promises it),
and the Email tab still has no preview (`:395` gate).

## 7 — MailAdmin Send disabled on red + comment accuracy: PARTIAL

Behaviour **PASS** (`6386f4a`, C10-10-03): the checklist
(`MailAdmin.tsx:304-344`) mirrors every `handleSend` guard
(`:230-259`) — recipients count/validity (`:306-309`), referral role
(`:319`), custom subject/body (`:325,330`). Send (`:675-681`) is now
disabled on `sending || recipients === 0 || invalid > 0 || > 100 ||
checklist.some(i => !i.ok)`. Missing role/subject/body (red rows) block
the button instead of producing the old off-screen error; `handleSend`
guards remain as defence in depth.

Comment **PARTIAL**: the new comment (`:301-303`, "Summary of the checks
handleSend already enforces… Send is disabled while any check fails")
was updated from the old "display-only" wording, but it is overbroad:
the last two checklist rows are hard-coded `ok: true` (`:335-343`,
List-Unsubscribe attached; locale saved-on-device) and are enforced
nowhere — the locale is deliberately never sent (`:121-125, 495-499`).
They can never fail, so `checklist.some(...)` is functionally equivalent
today, but the comment invites a maintainer to trust them as validated
checks (e.g. making the locale row conditional would suddenly gate Send
on a preference that is not sent). C10-10-03's suggested form — derive
disabled from the enforced subset excluding hard-coded rows — was not
taken, though the predicates were correctly mirrored.

Residual hole in the "red" definition: referral `ok` is only
`Boolean(jobSlug)` (`:319`). A slug retained after its job expired
mid-session, was deactivated, or failed to reload (`availableJobs`
cleared at `:166` but `jobSlug` state kept) still shows green and an
enabled Send; the server then rejects with "That role is no longer
open" (`index.ts:4290-4295`) in the page-top banner (`:385-390`), far
from the button. No wrong send is possible (server backstop, §10) —
this is the fetch-time-filter residue from C10 R2, unchanged.

## 8 — Picker header/footer visible-count honesty: PARTIAL

Landed (`6386f4a`, C10-10-04 first half): header now reads the
**visible** selected count — `{filtered.filter(i => selected.has(i.id)).length}`
(`MailAdmin.tsx:962`) — identical to the footer expression used for
disabled state, `onAdd` payload, and label (`:1040-1045`), all over the
same `filtered` array (`:930-937`) in the same render. Header, button
label ("Add N"), and payload now agree; the C9 V-01 / C10 R4
contradiction ("5 selected" above "Add 3") is closed.

Remaining dishonesty in the same modal (all C10-10-04 remainder):

- **Hidden selections silently dropped**: `selected` persists across
  search edits, but Add passes only `filtered` (`:1041`) and the parent
  immediately unmounts the picker (`:763-777`), destroying hidden
  selections with no "M hidden by search" warning. The header now hides
  their existence entirely.
- **Dedupe silently shrinks the add**: parent `onAdd` filters out
  addresses already in the recipients box (`:764-769`) before appending,
  so "Add N" can append fewer than N lines; modal closes with no notice.
- **Loaded count presented as total**: "{items.length} with email"
  (`:962`) is the first 100-row page for contacts (`:846-847`) even
  while "Load more" (`:1013-1027`) exists; it never says loaded/showing.
  (Referrals are unpaginated, `:843-845`.)
- Empty state (`:991-995`) still conflates load-error (error banner also
  shown at `:980-985`), empty database, and search-no-match in one
  sentence, with no Clear search.

## 9 — JobsAdmin 401s: PASS

All four fetch sites check `isUnauthorized` → `handleAdminUnauthorized()`
(clears token, assigns `/admin/login`; `lib/adminAuth.ts:7-18`) and
return before parsing the body: `loadJobs` (`JobsAdmin.tsx:642-645`),
`saveJob` (`:674-677`), `deleteJob` (`:698-701`), `toggleActive`
(`:740-743`). Grep confirms no fifth fetch site exists in the file.
Non-401 failures surface `data.error` (`:679, 704, 745`; load uses a
generic message at `:646`). `busy` resets in `finally` for
delete/toggle (`:709-711, 751-753`), `loading` for load (`:651-653`).

The one theoretical residue is unchanged and benign: `saveJob` has no
local try/catch, so on 401 it resolves and the editor's
`handleSubmit` catch-only `setSaving(false)` (`:200-204`) never runs —
but `location.assign` navigates away immediately. On success `saveJob`
closes the editor (`:681`), so stuck-`saving` is unobservable.

## 10 — Expired-job picker filters: PASS

- Mail: `availableJobs` filters `job.isActive !== false &&
  !isExpiredJob(job.expiresAt)` (`MailAdmin.tsx:157-160`), rendered in
  the select at `:549-553`. Campaigns: identical filter in `loadJobs`
  (`CampaignsAdmin.tsx:474-478`), now with a malformed-envelope guard
  that correctly leaves `jobsLoaded` false (`:469-473`).
- Predicate triplicated but identical (`MailAdmin.tsx:21-28`,
  `CampaignsAdmin.tsx:17-24`, `JobsAdmin.tsx:43-52`): date-only expiry
  reads as end-of-day UTC, matching server storage and the public
  filter `expiresAt IS NULL OR expiresAt > now`
  (`workers-api/src/repositories.ts:269-271`).
- Server backstops verified in current source: Mail send resolves the
  slug publicly (`jobService.getBySlug` → `findBySlug(slug, false)`,
  `services/jobs.ts:412-415` → `repositories.ts:259-272`) and rejects
  inactive/expired with "That role is no longer open"
  (`index.ts:4290-4295`), so a stale picker selection cannot send.
  Campaign public reads drop an expired destination to `job: null`
  (`services/campaigns.ts:14-23`).

Residues (unchanged from C10, not regressions): filters are fetch-time
only — a job expiring while the page sits open stays selectable until
reload (Mail server rejects; Campaigns degrades to `job: null`). The
Campaign save path still accepts any `jobSlug` without validation
(`services/campaigns.ts:44-86`), and an existing campaign pointing at a
now-expired job shows the placeholder "hidden or removed role"
(`CampaignsAdmin.tsx:356`) — wrong cause for an expired (existing) job.

## 11 — Contacts extended fields stored; display gap: PASS stored / FAIL displayed

Storage chain re-verified end to end, unchanged from C10 R3:

1. **Parse**: `parseGrid` extracts all seven extended fields
   (`ImportModal.tsx:177-186`); `detectColumnMap` recognises their
   headers (`:64-110`).
2. **Send**: payload includes city/country/source/notes/referredBy/
   jobTitle/meetingUrl (`ImportModal.tsx:334-340`).
3. **Route**: `POST /api/admin/contacts/import` under a 2 MB cap
   (`workers-api/src/index.ts:5017-5028`).
4. **Store**: `importMany` trims all seven (`repositories.ts:1304-1310`),
   inserts them (`:1356-1362`), and fill-only-if-empty patches existing
   rows (`:1326-1332`).
5. **Schema**: migration `023_contacts_import_columns.sql:6-12` (additive,
   `IF NOT EXISTS`); Drizzle declares the columns
   (`schema.ts:318-324`); startup guard requires them
   (`services/schema.ts:78, 111`), so an unmigrated DB fails loudly at
   boot. Whether 023 is applied in production remains an ops fact this
   read-only pass cannot check.

Display gap — **not ok, merely known**: `ContactRow`
(`ContactsAdmin.tsx:23-34`) omits all seven fields and the table renders
only address/postalCode (`:473-478`), although the API spreads the full
row (`index.ts:4953-4956`), so the data arrives and is discarded by the
UI. The import preview shows only `jobTitle` (`ImportModal.tsx:485`,
first 8 rows). Nothing is lost and nothing in the UI falsely claims the
fields are shown — but the admin cannot verify city/country/source/
notes/referredBy/meetingUrl after import by any screen. The cheap
C10-10-09 step (declare fields; render city/country under the address
cell) was not taken in Cycle 10 (`ContactsAdmin.tsx` untouched).
Unchanged residuals: re-import never overwrites a non-empty value
(`:1326-1332`); a no-op row is counted "updated" (`:1340-1342`); the
paste path remains positional 5-field only (`ImportModal.tsx:207-213`).

## Summary

Cycle 10's admin-ops deltas are real and correctly wired — no fake
fixes among them. The five PASS items (cascade, timer, echo, JobsAdmin
401, expiry filters) hold exactly as claimed. The five PARTIAL items
each landed their headline half and strand a named remainder:
refetch-coupled save feedback (§4), gauge denominator/states (§5),
seed-failure + race guard (§6), checklist comment precision (§7),
picker hidden/dedupe/total honesty (§8). Contacts storage is complete;
its display gap (§11) is the only item whose "ok?" answer is no.
All remainders are itemised as C11-10-01…09 in `FIXABLE_NOW.md`.
