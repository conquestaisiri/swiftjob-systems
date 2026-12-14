# C11-09 — Admin Applications: verification of claimed fixes (read-only)

Date: 2026-12-14 · Remit: verify the admin-applications fixes claimed landed —
detail-modal status confirm + busy disable + async prop chain, delete
guard/busy/refetch/page-step-back, row trash disabled+label, badge palettes
in BOTH `Applications.tsx` and `Overview.tsx` at AA, `?status=` seed,
`?search=<uuid>` server match, assessment summaries attached, room-link
round-trip, `button-outline`/`modal-delete` overrides — plus a fresh hunt on
moved rows lingering in filtered lists and the PATCH race double-email. No
code was edited; writes are limited to this report and the appended C11-09
section of `FIXABLE_NOW.md`. Companions: `C10_09_ADMIN_APPS.md` (the fix list
verified here), `C8_10_ADMIN_APPS.md`, `C9_10_ADMIN_APPS.md`. Current tree =
HEAD `edc473d`; the claimed fixes landed in `9eb6a61` ("cycle 10 residuals":
`Applications.tsx` +49/−?, `Overview.tsx` palette swap). That diff is the
unit under test — §9 lists what it did and did not contain.

Files audited:

- `artifacts/swiftjob-systems/src/pages/Admin/Applications.tsx` (1617 lines,
  read in full; current lines cited below)
- `artifacts/swiftjob-systems/src/pages/Admin/Overview.tsx` (285 lines)
- `artifacts/swiftjob-systems/src/index.css` — tail override block
  `:10501-10522`, competing strata `:701-719, 3977-3999, 4075-4082,
  4312-4320, 6081-6085, 7697-7703, 7957-7969, 10361-10370, 7463-7465`
- `artifacts/swiftjob-systems/src/App.tsx:287-296` (admin routes render
  `AdminLayout` directly — no `.site-shell` ancestor; decides §7)
- `workers-api/src/index.ts` — list `:2925-3005`, status PATCH
  `:3080-3205`, delete `:3235-3255`, `resolveApplicationNextStep
  :3490-3514`, `matchesFootprintFilter :4048-4081`, `isHttpUrl :4154-4156`
- `workers-api/src/services/applications.ts` (`updateStatus :121-215`,
  `deleteApplication :217-231`), `services/assessments.ts`
  (`listSummariesForApplications :215-232`), `repositories.ts`
  (`updateStatus :195-230`, `delete :232-239`)
- Contrast ratios recomputed this cycle from the exact hex values in the
  tree (Node WCAG relative-luminance script, §4). No login/build/live call
  was performed (read-only remit; a build would write `dist/`).

## Verdict

The `9eb6a61` batch is real but narrower than the C10-09 fix list it was
closing: it implemented the modal confirm, a *local* busy flag, the async
prop chain, the delete guard + row-trash busy + refetch/step-back, and both
badge palettes. It did not implement the shared-busy prop, modal-delete
busy state, filter coherence after PATCH, any CSS hardening, or the server
half of delete/PATCH coherence. Both fresh-hunt areas are confirmed open.

| # | Claimed fix | Verdict |
|---|---|---|
| 1 | Detail-modal status confirm | **PASS** (core) — confirm gates every non-Shortlisted change; wording weaker than the row guard, no Rejected special case (§1) |
| 2 | Detail-modal busy disable | **PARTIAL** — modal's own select disables via local `statusChanging`; parent `updatingStatus` is never passed down, footer Delete/Edit stay live, row Eye/Pencil/Trash stay live during a row PATCH (§1, §10) |
| 3 | Async prop chain | **PASS** for status — `void \| Promise<void>` + awaited parent (§1). Contrast: `onDelete` was left `() => void` (§2) |
| 4 | Delete guard | **PASS** — `if (deletingId) return` precedes the confirm (§2) |
| 5 | Delete busy | **PARTIAL** — row trash disables by id; modal Delete has no `disabled` at all, no spinner anywhere, other rows look enabled (§2) |
| 6 | Delete refetch | **PASS** — `refreshNonce` in the fetch deps; totals come back from the server (§2) |
| 7 | Delete page-step-back | **PASS** — last row of page N>1 steps back one page; otherwise same-page refetch backfills (§2) |
| 8 | Row trash disabled+label | **PASS** — `disabled={deletingId === app.id}` + `aria-label` with the candidate name; no `:disabled` CSS exists for `.action-btn`, hover cascade unchanged (§2) |
| 9 | Badge palettes in both files at AA | **PASS at rest, PARTIAL on row hover** — identical palettes, all five ≥4.73:1 on their tints; over the row-hover background 3/5 drop below 4.5:1 (§4) |
| 10 | `?status=` seed | **PASS** (seed-only, validated; carried from C10 §2) |
| 11 | `?search=<uuid>` server match | **PASS** (exact, trimmed, case-insensitive; carried from C10 §3) |
| 12 | Assessment summaries attached | **PASS** (page-scoped; grey-state contrast from C10-09-06 still open, §5) |
| 13 | Room-link round-trip | **PASS** end-to-end (carried from C10 §5; legacy-`meetLink` shadow + edit-mode email label retained, §6) |
| 14 | `button-outline`/`modal-delete` overrides | **PASS** (named pair, cascade §7); selector hardening + `button-sm` + row-danger hover from C10-09-03 not landed |
| 15 | Fresh hunt: moved rows lingering in filtered lists | **FAIL — still present verbatim** (§9) |
| 16 | Fresh hunt: PATCH race double-email | **FAIL — server has no atomic guard; frontend busy state is single-string and per-surface** (§10) |

Load-bearing points:

1. **The PATCH race is server-real, not just cosmetic.** `updateStatus`
   reads the row, decides `shouldNotify` from that snapshot, then updates
   unconditionally (`WHERE id` only) and emails based on the pre-read
   (`applications.ts:134-178`, `repositories.ts:208-229`). Two concurrent
   requests that both read before either writes both email — duplicate for
   the same target, contradictory for different targets. The frontend's
   new busy flags are per-surface and single-valued (`updatingStatus`
   string|null, `finally` clears unconditionally), so they narrow the
   window for one careful admin in one tab and do nothing for two admins,
   two tabs, or the cross-surface paths in §10.2.
2. **Moved rows still linger.** The success merge maps the returned row in
   place regardless of `statusFilter` (`Applications.tsx:334-343`), so a
   row moved out of a `?status=New` queue stays visible with its new badge
   and the header total stays stale until the next fetch the admin happens
   to trigger. C10-09-04 was not in the `9eb6a61` diff.
3. **Delete is coherent for the row entry, not the modal entry.** Guard,
   refetch and page-step-back landed; the modal Delete button (§2) has no
   `disabled` prop and its `onDelete` prop type is still `() => void`, so
   the modal entry is guarded only by the silent early-return. Errors are
   still flattened to the generic string at both layers.

## 1. Detail-modal status confirm + busy disable + async prop chain — PASS/PARTIAL

### 1.1 Confirm (PASS, wording residual)

`ApplicationModal`'s footer select (`Applications.tsx:1216-1244`) now
confirms before firing: `next === application.status` returns early
(`:1221`); non-Shortlisted selections require `window.confirm` naming the
candidate and target — "Change X's status to Y? The candidate may be
emailed about this change." (`:1222-1229`) — and cancel simply returns, with
the controlled `value={application.status}` (`:1217`) snapping the select
back. Shortlisted skips the confirm and routes to the ShortlistModal via
the parent (`:883-885`), parity with the row select kept. The one-click
live-email bypass from C8 §2.1 / C10 §7 is closed for this surface.

Residual wording gaps vs the row guard (`:676-697`): the modal copy does not
name the *from* status, does not special-case Rejected ("email them a
rejection notice", row `:688-691`), and says "may be emailed" for every
target — hedged enough to stay truthful for New (server suppresses New
emails, `applications.ts:150-151`), but less informative than the row
wording for the destructive case. The two confirms are now duplicated logic
with divergent copy; C10-09-01's shared `confirmStatusChange` helper was not
extracted.

### 1.2 Async prop chain (PASS)

- Prop type: `onStatusChange: (status: string) => void | Promise<void>`
  (`:922`) — was `=> void`.
- Parent wiring (`:882-888`): `async (status) => { … await
  handleStatusChange(selectedApp.id, status) }` for non-Shortlisted.
- Consumer (`:1230-1235`): `setStatusChanging(true); try { await
  onStatusChange(next); } finally { setStatusChanging(false); }`.
- `handleStatusChange` returns `true`/`false` (`:352,355`) and sets
  `updatingStatus` (`:267`) cleared in its own `finally` (`:356-358`), so the
  modal's busy window covers the real PATCH round-trip, including the
  email-result notice logic (`:310-333`). On failure the `alert` fires
  (`:354`) and the controlled select reverts to the unchanged
  `application.status` — truthful.

The Shortlisted branch is synchronous (`requestShortlist` just sets state,
`:361-363`): `statusChanging` clears immediately, but the ShortlistModal
(`:897-907`, later in DOM, paints above) covers the detail modal, so no
second change can be issued from underneath. Acceptable.

### 1.3 Busy disable (PARTIAL — local, not shared)

The disable that landed is the modal's *local* `statusChanging` state
(`:931`, `disabled={statusChanging}` `:1218`). What C10-09-01 specified —
passing the parent's `updatingStatus` into `ApplicationModal` — was not
done: grep over `Applications.tsx` shows `updatingStatus` at exactly four
sites (declare `:193`, set `:267`, clear `:357`, row-select disable `:699`)
and never as a prop. Consequences:

- **Modal opened during a row PATCH:** the row Eye button (`:660-666`) is
  not disabled while `updatingStatus === app.id`, so the modal can open
  with `statusChanging=false` and its select live while the row PATCH is
  in flight → second concurrent PATCH for the same application (§10.2).
- **Footer Delete / Edit-shortlist stay live during the modal's own
  PATCH:** neither button (`:1245-1258`) takes `disabled` from
  `statusChanging` (or anything). Delete can race the PATCH (§10.3); Edit
  opens the ShortlistModal whose submit fires a second `handleStatusChange`
  for the same id concurrently.
- **Row Pencil/Trash stay live during a row PATCH** (only the select
  disables, `:699`): Pencil (Shortlisted rows, `:667-675`) opens the
  ShortlistModal mid-PATCH with the same second-PATCH consequence.
- The email-outcome notice still renders page-level (`:439-453`) behind the
  open modal — sent/failed is invisible until the modal closes (unchanged
  from C10 §7; the ShortlistModal case self-heals because success closes
  that modal, `:901-905`).

## 2. Delete: guard / busy / refetch / page-step-back — PASS/PARTIAL

### 2.1 Guard (PASS)

`handleDelete` (`:365-400`) now opens with `if (deletingId) return;`
(`:366`) **before** the `window.confirm` (`:367-373`), and `setDeletingId`
is set immediately after the confirm (`:374`) and cleared in `finally`
(`:397-399`). A second click mid-DELETE — from either entry point, for any
row — returns silently instead of stacking a second confirm + DELETE +
404 alert. This is strictly the right placement.

### 2.2 Busy (PARTIAL — row yes, modal no)

- **Row trash** (`:708-716`): `disabled={deletingId === app.id}` (`:710`),
  `aria-label={\`Delete application from ${app.fullName}\`}` (`:713`) with
  `title` retained — the label fix C9-13-04 wanted, for this button. Claim
  #8 PASS. Caveats: no `.action-btn:disabled` rule exists anywhere in
  `index.css` (grep: none), so the disabled trash has no explicit dimming;
  only the matching row disables (other rows' trash stays visually enabled
  and silently no-ops via the §2.1 guard); the icon never swaps to a
  spinner (C10-09-02's Loader2 swap not implemented — `Trash2` at `:715`
  regardless of state). The red-hover cascade defect is also unchanged:
  `.action-btn-danger:hover` (`index.css:3995-3999`) vs the later
  equal-specificity `.action-btn:hover` (`:6081-6085`) — teal still wins on
  hover (§7).
- **Modal Delete** (`:1253-1258`): `button button-sm button-outline
  modal-delete` with **no `disabled` prop at all**. It is not wired to
  `deletingId` (never passed into `ApplicationModal`), renders fully
  enabled (no `.button:disabled` opacity/`cursor:wait` from
  `index.css:10361-10370`), and mid-DELETE clicks vanish into the guard.
  The prop chain here also was *not* upgraded: `onDelete: () => void`
  (`:924`), parent `onDelete={() => handleDelete(selectedApp)}` (`:892`) —
  the modal cannot await or reflect the delete. Claim #5 therefore holds
  for the row entry only.

### 2.3 Refetch + page-step-back (PASS)

On success (`:384-392`): the selected detail modal closes if it was the
deleted app (`:385`), then — last row of a later page
(`applications.length <= 1 && page > 1`, `:388`) — `setPage(p => max(1,
p-1))`, which re-runs the fetch effect via its `page` dep (`:253`);
otherwise `setRefreshNonce(n+1)` (`:391`), also a fetch dep, same page.
Totals/`totalPages` come from the server payload (`:242-243`, server
`index.ts:2980-2999`), so the header count (`:429`) and pager stop lying
after the refetch, and the same-page branch backfills the 20-row page.
The stranded-empty-page trap from C10 §8.1 (empty state replaces table
*and* unmounts the pager) is closed: stepping back re-fetches page N−1
instead of leaving `applications` empty on page N. Edge reasoning holds:
deleting the last row of the last page always makes page−1 the new last
page, and the `applications.length` read is the current render's page
contents (handler recreated each render; the guard prevents concurrent
deletes). During the refetch the table swaps to the loading spinner
(`:500-504`) — acceptable and self-evident.

### 2.4 Residuals (unchanged, not in the claimed four)

- **Errors still flattened twice:** frontend `throw new Error("Failed to
  delete application")` (`:384`) discards the JSON body (the status PATCH
  parses it, `:306-309` — delete does not); the route catch flattens the
  service's specific "retained for retry" message (`applications.ts:226`)
  to a generic 500 (`index.ts:3251-3254`). 404-already-gone vs
  500-storage-retained remain indistinguishable to the admin.
- **Confirm text unchanged:** name only (`:369`) — no email/position to
  disambiguate same-name candidates (C10-09-02 remainder).
- **No success notice:** deletion signal is the spinner→refetch (and modal
  close). The header total shows the stale count during the refetch
  window. Minor now that totals self-correct.
- **Server audit unchanged:** `logActivity` for deletions still carries
  bare `targetId`, no `targetEmail`/detail (`index.ts:3243-3248`); the
  service returns a bare boolean (`applications.ts:217-231`) so the route
  cannot log the email without a fetch. C10-09-03's server half not landed.

## 3. `?status=` seed and `?search=<uuid>` — PASS (carried, re-verified)

- **Seed:** `statusFilter` initializes from `?status=` validated against
  `STATUS_OPTIONS` (`Applications.tsx:181-187`), junk/lowercase → `""`;
  fetch sends it (`:224`); server exact-matches (`index.ts:2957-2959`).
  Overview links `?status=New|Reviewing|Shortlisted` when counts > 0
  (`Overview.tsx:259,265,271`). Seed-only (no URL sync-back); Rejected/
  Hired unlinked and by-status chips still non-clickable `<span>`s
  (`Overview.tsx:164-172`) — C10-09-07 remainder, §11.
- **UUID search:** SPA seeds both `searchInput` and `search` (`:175-180`)
  so the first fetch already carries `search=<uuid>` (`:225`); server
  trims/lowercases and exact-matches `a.id` first (`index.ts:2961-2977`).
  Whitespace-only search degenerates to `includes("")` = all rows,
  harmless. The predicate-extraction test (C10-09-09) still does not exist
  (`email.test.ts:62,164` assert only link generation).

## 4. Badge palettes in both files at AA — PASS at rest; hover caveat

Both files now ship the identical darkened palette — `Applications.tsx:31-37`
and `Overview.tsx:14-20`: New `#4338ca`, Reviewing `#935f07`, Shortlisted
`#047857`, Rejected `#b91c1c`, Hired `#147638` (the C10-09-05 values;
`9eb6a61` changed Reviewing `#b45309`→`#935f07` and Hired
`#15803d`→`#147638` in Applications, and the whole pale palette in
Overview). Recomputed this cycle (tint = colour at alpha `0x1a` over
white; badge construction `Applications.tsx:145-160`,
`Overview.tsx:224-233`):

| Status | Colour | Tint (on white) | Rest contrast | AA 4.5:1 @11px | On row-hover tint |
|---|---|---|---|---|---|
| New | `#4338ca` | `#ecebfa` | **6.71:1** | ✓ | 6.02:1 ✓ |
| Reviewing | `#935f07` | `#f4efe6` | **4.73:1** | ✓ | 4.24:1 ✗ |
| Shortlisted | `#047857` | `#e5f1ee` | **4.74:1** | ✓ | 4.27:1 ✗ |
| Rejected | `#b91c1c` | `#f8e8e8` | **5.45:1** | ✓ | 4.89:1 ✓ |
| Hired | `#147638` | `#e7f1eb` | **4.94:1** | ✓ | 4.44:1 ✗ (hairline) |

The claim as stated holds: both files, same palette, all five pass AA at
rest. The hover column is the precise caveat: the badge fill is a
translucent `${color}1a`, so over the admin-table row-hover background
`#f1f3ee` (`index.css:7463-7465`) the effective tint darkens and
Reviewing/Shortlisted/Hired dip under 4.5:1 while the row is hovered
(Overview's recent table is the same `.admin-table`, same hover rule).
The fix is mechanical — opaque tints (table above) instead of alpha —
queued as C11-09-05.

Residuals: Overview's recent-applications badge still has **no dot span**
(`Overview.tsx:224-233`; Applications' `StatusBadge` renders one,
`:156`, styled by `index.css:10507`) — C10-09-05's parity half. Unknown-
status fallback `#94a3b8` = 2.37:1 in both files, unreachable in practice
(server validates against `validStatuses`, `index.ts:3078,3106-3108`).
Dead `ASSESSMENT_STATUS_COLORS` (`Applications.tsx:39-43`) retained —
grep: exactly 1 occurrence (the definition).

## 5. Assessment summaries attached — PASS (grey states carried)

Server attaches summaries to the paginated page only:
`listSummariesForApplications(paginated.map(a => a.id))` →
`assessment: summaries.get(a.id) ?? null` (`index.ts:2983-2990`), backed by
one `ANY($1)` query (`assessments.ts:215-232`). Frontend renders the pill
from that field (`Applications.tsx:627-657`), and the status-PATCH merge
is safe against it: `data.application` carries no `assessment` key, so the
spread (`:334-343`) preserves the list summary. Carried contrast residuals
(recomputed): `.assessment-badge-new` `#6b7480` on `#eef0f3` = **4.15:1**,
`.assessment-badge-none` `#9aa1ab` on `#f4f5f7` = **2.39:1**
(`index.css:4312-4320`) — C10-09-06 not landed in `9eb6a61`.

## 6. Room-link round-trip — PASS (carried, re-verified)

Prefill `roomLink ?? meetLink` (`Applications.tsx:1434-1436`, fresh mount
per open via `:897`); client trim + scheme check (`:1459-1463`); submit
`roomLink: cleanRoomLink || null` (`:1467-1471`) → parent `onConfirm`
awaits `handleStatusChange(..., opts)` and closes only on success
(`:901-905`) → PATCH body includes `roomLink` when `!== undefined`
(`:289-291`) → server `validateNextStepUrl` (`index.ts:3147-3160`,
`isHttpUrl` `:4154-4156` is the same scheme-only regex) → service →
repository writes iff `!== undefined`, blank→NULL (`repositories.ts:
220-222`) → response merge into list + `selectedApp` (`:334-351`) →
candidate resolution `roomLink || meetLink || global.roomLink`
(`index.ts:3504-3509`). The round-trip closes both ways (set and clear).

Retained caveats (C10 §5, unchanged): clearing stores NULL but resolution
then falls back to a legacy stored `meetLink` before the global, so
"blank = app-wide default" (`:1554`) is false for legacy rows; and in edit
mode the notify checkbox defaults off (`:1433`, `!isEdit`) but checking it
labels the submit "Save & Email Candidate" (`:1603-1606`) while the server
suppresses same-status email (`applications.ts:150-151`) — the post-save
notice at least reports truthfully (`:318-322`). C10-09-08 remainder.

## 7. `button-outline` / `modal-delete` overrides — PASS (named pair)

Cascade re-verified against the current file. Admin routes render
`AdminLayout` (`.admin-shell`, `AdminLayout.tsx:190`) with no `.site-shell`
ancestor (`App.tsx:287-296`; `.site-shell` exists only in `SiteLayout.tsx:
174`, unused by admin), so:

- **Outline buttons** (pagination Prev/Next `:727-743`, ShortlistModal
  Cancel `:1585-1592`, detail Edit-shortlist `:1246-1252`, timeline
  Close/Reach-out `:860-871`): `.admin-shell .button-outline` (tail,
  `index.css:10503`, white bg / `#10251d` ink = 16.10:1 / `#c3d2c7` border,
  `!important`) vs `.admin-shell .button` (`:7697-7703`, dark fill,
  `!important`) — equal specificity (0,2,0), tail wins on source order.
  The higher-specificity `.site-shell .button.button-outline` (`:7962`)
  never matches admin. Secondary ≠ primary holds; the ShortlistModal
  submit (`button-blue` + `type=submit`) stays solid via `:7697-7698,
  :7740-7744`.
- **Modal Delete** (`:1253-1258`, `.button.button-sm.button-outline.
  modal-delete`): `.admin-shell .modal-delete` (`:10504`, later than
  `:10503` at equal specificity) wins color/border — `#b91c1c` on white =
  6.47:1, `#fecaca` border; `:hover` (`:10505`, 0,3,0) wash `#fef2f2`.
  The destructive control is red-outlined and distinct. ✓

Residuals (C10-09-03 CSS half, all still open): selectors were **not**
hardened to `.admin-shell .button.button-outline` / `.button.modal-delete`
(grep: no matches) — `.admin-shell button[type="submit"]` (`:7697-7698`,
0,2,1, `!important`) still outranks the outline rule, so adding
`type="submit"` to any outline button would silently re-darken it (no
current outline button carries it: pagination/Edit/Delete render no
`type`, Cancel/Close are `type="button"`). `.admin-shell .button-sm` is
still undefined (only `.site-shell` `:7957-7961` and `.cand-shell`
`:10510`), so admin "small" buttons render at base `.button` min-height
49px (`:706`). No `.admin-shell .action-btn-danger` rest/hover rules were
added — row-trash hover remains teal-by-cascade (`:6081` beats `:3995`).
Rules appended after the tail block in `9eb6a61` are landing-only
(`:10530+`), so the source-order win is undisturbed today.

## 9. Fresh hunt: moved rows lingering in filtered lists — FAIL (unchanged)

C10-09-04 proposed removing the row (or refetching) when the PATCH result
no longer matches `statusFilter`. The `9eb6a61` diff did not touch the
merge; current code (`Applications.tsx:334-351`) still maps in place:

```ts
setApplications((prev) => prev.map((a) => a.id === appId
  ? { ...a, ...(data.application || {}) } : a));
```

Consequences, all verified in current lines:

- Arrive via `?status=New` (Overview deep link), move a row to Reviewing:
  the row stays in the New-filtered list showing a Reviewing badge and a
  Reviewing-valued select (`value={app.status}` now truthful) until some
  unrelated fetch trigger fires (filter/page/search change, delete
  refetch). Indefinite linger — there is no timer or revalidation.
- Header `total` (`:429`) and `totalPages` are untouched by the merge, so
  the count overclaims by one per moved row and the pager can offer a
  phantom last page; the 20-row page is not backfilled from the next page
  either (the moved row's slot is occupied by the wrong-status row).
- The detail-modal path has the same list effect behind the modal
  (`selectedApp` merge `:344-351` at least keeps the modal itself
  truthful). The ShortlistModal path likewise (status becomes Shortlisted
  under e.g. a New filter).
- Scope check: the demonstrable case is `statusFilter`. A status change
  does not alter search fields (name/email/position immutable in PATCH)
  and `matchesFootprintFilter` reads visit/click/blocked counters
  (`index.ts:4048-4081`) that a status PATCH does not write (it records a
  `statusChanged` timeline event, `applications.ts:180-193`, which the
  predicate does not read) — so footprint/search-filtered lists are not
  affected by this merge. Severity is coherence, not corruption: the row's
  own status display is correct, the *list definition* is wrong.

## 10. Fresh hunt: PATCH race double-email — FAIL (two layers)

### 10.1 Server: read-decide-write-email with no atomic guard

`applicationService.updateStatus` (`applications.ts:134-178`):

1. `findById` snapshots the current status (`:134`).
2. `shouldNotify = notifyCandidate && status !== snapshot.status &&
   status !== "New"` (`:150-151`; `notifyCandidate` defaults `true`,
   `:144` — every UI path except ShortlistModal-with-checkbox-off relies
   on this default: row select passes no `notifyCandidate`
   (`Applications.tsx:696`), detail modal likewise (`:886`)).
3. `applicationRepository.updateStatus` unconditionally sets the new
   status `WHERE id = …` (`repositories.ts:208-229`) — no
   `AND status = <expected>`, no version column, no lock.
4. Email sent after the update, gated only by step 2's snapshot decision
   (`:168-178`); timeline event recorded against the snapshot (`:180-193`);
   row re-read for the response (`:205-214`).

Interleavings that email twice:

- **Same target, concurrent:** two requests both read `New`, both compute
  `shouldNotify=true` for `Rejected`, both UPDATE (second is a value
  no-op), **both send the rejection email**, both record timeline events.
  Window = the gap between the two `findById`s and the first UPDATE
  completing — widened by every await (DB/network) and trivially entered
  by two admins/tabs or the cross-surface paths in §10.2.
- **Different targets, concurrent:** both read `New`; e.g. `Reviewing` and
  `Rejected` both email (contradictory candidate mail), last UPDATE wins
  the DB, both timeline events persist, and each response's re-read can
  return the *other* request's status depending on timing.
- **Sequential same-target retry is the mitigant, and it works:** a second
  request that reads *after* the first UPDATE sees
  `status === snapshot.status` → `shouldNotify=false` → no second email.
  Simple double-clicks that serialize through the DB are safe; concurrent
  reads are not. There is no idempotency key, dedupe, or outbox anywhere
  in the path.

### 10.2 Frontend amplifiers (busy state is per-surface, single-valued)

- `handleStatusChange` (`:255-359`) has **no entry guard** — contrast
  `handleDelete`'s new `if (deletingId) return` (`:366`). It unconditionally
  `setUpdatingStatus(appId)` (`:267`).
- `updatingStatus` is `string | null` (`:193`) and its `finally` clears
  unconditionally (`:357`). Sequence: PATCH A starts (`updating=A`); row
  B's select is enabled (disables only on `=== B`, `:699`) and PATCH B
  starts (`updating=B`); A finishes and nulls the flag → B's select
  re-enables **while B is still in flight** → B can be changed again →
  second concurrent PATCH for B → §10.1 same-target window.
- **Cross-surface, same application:** row PATCH in flight → Eye
  (`:660-666`, not disabled) opens the detail modal (local
  `statusChanging=false`) → modal confirm → second PATCH concurrent with
  the first. Different-target variant emails twice with different copy
  (first typically still in its post-UPDATE email send when the second
  reads the new status and emails about *its* target). Pencil-from-row
  (`:667-675`) and Edit-shortlist-from-modal (`:1246-1252`, live during
  the modal's own PATCH, §1.3) reach the same place via the
  ShortlistModal, whose internal `submitting` guard (`:1446,1595`) only
  serializes within itself.
- Notice clobbering: each call nulls `statusNotice` at entry (`:268`) and
  writes its own outcome (`:313-333`); under a race the last finisher's
  email-sent/failed verdict overwrites the first's — the admin can be
  told "email could not be sent" (or success) for the wrong request.

### 10.3 Delete-vs-PATCH interaction (server reporting lies under race)

- PATCH between DELETE's storage-delete and row-delete: UPDATE affects 0
  rows → service returns `null` at `:165` → route 404
  (`index.ts:3175-3177`) — correct outcome, generic label.
- DELETE lands between PATCH's UPDATE+email (`:153-178`) and its re-read
  (`:205-206`): re-read `null` → service returns `null` → route 404
  **after the candidate was already emailed and the timeline event
  recorded**. The frontend alerts "Application not found" (`:307-309,
  354`) for a change whose email demonstrably went out. (No candidate
  double-email here; the harm is false reporting + a timeline event
  orphaned onto a deleted subject, cf. footprint orphans in C10 §8.2.)
- Frontend side: modal Delete live during a modal PATCH (§1.3) makes this
  reachable from one tab with two clicks, confirm notwithstanding.

The server fix is small and mechanical (compare-and-swap on the expected
status, §11 C11-09-02); the frontend guards are defense-in-depth only and
cannot fix the two-admin case.

## 11. What `9eb6a61` actually contained (scope note)

For the record, the cycle-10-residuals diff on these files was exactly:
palette swaps (Applications Reviewing/Hired; Overview all five);
`refreshNonce` + `deletingId` state and fetch dep; delete guard, row-trash
`disabled`+`aria-label`, success refetch/step-back replacing the local
filter; modal confirm + local `statusChanging` + async `onStatusChange`
chain. It did **not** contain: `updatingStatus` prop drilling, modal-delete
`disabled`, `handleStatusChange` entry guard or multi-id tracking, error-
body parsing on delete, confirm-text changes, filter-coherence merge,
Overview dot/chips links, dead-colour deletion, grey-badge CSS, selector
hardening, `.admin-shell .button-sm`, row-danger CSS, or any server change
to the PATCH/delete paths (its `workers-api` changes were the unrelated
public-activity endpoint). Claims 1–14 above should be read against that
scope: everything it touched works as traced; everything it didn't is
carried below.

## FIXABLE_NOW — exact edits (not applied; read-only cycle)

1. **Shared busy state + PATCH entry guard (frontend; §1.3, §10.2).** In
   `Applications.tsx`: replace `updatingStatus: string | null` (`:193`)
   with a `Set<string>` held in state/ref (add on entry, delete in
   `finally` by id — never unconditional clear); add an entry guard at the
   top of `handleStatusChange` (`:255-267`) `if (inFlightRef.current.has(appId))
   return false;`. Pass `busy={inFlight.has(application.id)}` into
   `ApplicationModal` (props `:912-926`, wiring `:878-895`) and disable its
   select (`disabled={statusChanging || busy}`, `:1218`), footer Delete
   (`:1253-1258`) and Edit-shortlist (`:1246-1252`) while busy; disable row
   Eye/Pencil/Trash while `inFlight.has(app.id)` (`:660-716`); disable the
   modal Delete likewise (also item 4). Extract the confirm copy into one
   `confirmStatusChange(app, next)` helper used by row (`:688-695`) and
   modal (`:1224-1226`) — modal gains from-status + Rejected wording; New
   copy must not promise an email (service suppresses it,
   `applications.ts:150-151`).
2. **Server compare-and-swap + truthful re-read (§10.1, §10.3).** In
   `services/applications.ts:134-165`: pass the snapshot status as
   `expectedStatus` into `applicationRepository.updateStatus`; in
   `repositories.ts:208-229` add `eq(applications.status, expectedStatus)`
   to the `WHERE` (via `and(...)`) when provided — the loser of a race
   updates 0 rows. Service: distinguish not-found (no row at `:134`, keep
   `null`) from conflict (row existed, CAS missed) — return a typed
   `{ conflict: true }`; route (`index.ts:3175-3177`) maps conflict → `409
   { error: "Status was just changed — reload and retry" }`. Frontend
   `handleStatusChange`: on 409 (parse before the generic throw,
   `:306-309`) set a warning `statusNotice` + `refreshNonce++` instead of
   `alert`. Also fix §10.3: have the repository `returning()` the full
   updated row (or return the snapshot merged with the write) so the
   service never re-reads-into-null after a successful update+email
   (`:205-206`); only the winner emails because only the winner's UPDATE
   lands. No product decision — closes the two-admin window the UI cannot.
3. **Filter coherence after PATCH (§9; C10-09-04 carried).** In the success
   merge (`Applications.tsx:334-343`): if `statusFilter` is set and
   `data.application?.status !== statusFilter`, filter the row out locally
   AND `setRefreshNonce(n => n+1)` (server totals/backfill authoritative;
   local decrement alone leaves a 19-row page). Keep the `selectedApp`
   merge (`:344-351`) so the open modal stays truthful.
4. **Delete busy completion + error fidelity (§2.2, §2.4).** Pass
   `deletingId` into `ApplicationModal`; modal Delete
   `disabled={deletingId === application.id}` with `Loader2` swap (mirror
   ShortlistModal `:1598-1602`); row trash `disabled={deletingId !== null}`
   (`:710`, so non-target rows don't look enabled) + `Loader2` swap;
   change `onDelete` type (`:924`) and wiring (`:892`) to
   `() => void | Promise<void>` and await in the modal. Parse the error
   body like the PATCH does (`:306-309`) instead of the generic throw
   (`:384`). Confirm text (`:369`) gains `app.email` + `app.position`.
5. **Badge hover-proof tints + Overview dot + dead/grey cleanup (§4, §5).**
   Replace the alpha fills (`${color}1a`, `Applications.tsx:151`,
   `Overview.tsx:227`) with opaque per-status tints — New `#ecebfa`,
   Reviewing `#f4efe6`, Shortlisted `#e5f1ee`, Rejected `#f8e8e8`, Hired
   `#e7f1eb` — so row-hover compositing (`index.css:7464-7465`) cannot
   drag Reviewing/Shortlisted/Hired under AA; rest ratios unchanged
   (6.71/4.73/4.74/5.45/4.94). Add the dot span to Overview's recent badge
   (`Overview.tsx:224-233`, mirroring `Applications.tsx:156`). Delete dead
   `ASSESSMENT_STATUS_COLORS` (`Applications.tsx:39-43`). Append the
   carried grey fixes: `.assessment-badge-new{color:#475569}`,
   `.assessment-badge-none{color:#5f6e82}` (`index.css:4312-4320`).
6. **CSS hardening carry-over (C10-09-03 tail; §2.2, §7).** At EOF of
   `index.css` (after `:10522` block): bump outline/delete selectors to
   `.admin-shell .button.button-outline` / `.admin-shell
   .button.modal-delete` (spec 0,3,0 beats `button[type="submit"]`
   0,2,1); add `.admin-shell .button.button-sm{min-height:36px;…}`
   (mirror `:7957-7961`); add `.admin-shell .action-btn-danger{color:
   #b91c1c;border-color:#fecaca}` + `:hover{background:#fef2f2}` (beats
   the `:6081` teal override) and `.action-btn:disabled{opacity:.45;
   cursor:wait}`.
7. **Server delete reporting/audit carry-over (§2.4).** Route
   (`index.ts:3235-3255`): fetch the application (or have
   `deleteApplication`, `applications.ts:217-231`, return
   `{id,email,position}`) so `logActivity` carries `targetEmail` +
   `detail:{position}`; surface the service's retained-for-retry message
   (`applications.ts:226`) in the 500 body instead of flattening
   (`index.ts:3251-3254`).
8. **ShortlistModal honesty + Overview chips + search test carry-overs
   (§3, §6).** Edit mode: render notify checkbox disabled/unchecked with
   helper "Email is sent only when the status changes" and force submit
   label "Save Changes" (`Applications.tsx:1433,1564-1580,1603-1609`) —
   backend never emails a no-op (`applications.ts:150-151`); help text
   `text-slate-400`→`text-slate-600` (`:1541,1557`). Overview by-status
   chips (`Overview.tsx:160-172`) → `<Link href={/admin/applications?
   status=\${status}}>` for all five statuses. Extract the search
   predicate (`index.ts:2961-2978`) as a pure helper + node test for
   exact/uppercase-UUID and name-substring matches (C10-09-09).

## Needs decision (not FIXABLE_NOW)

- **Two-admin email semantics beyond CAS.** Item 2's compare-and-swap
  makes exactly one writer email per status change. Whether a *deliberate
  sequential* second change (Reviewing then Rejected minutes apart) should
  email both times is current behaviour and a product call; a
  transactional-outbox dedupe would be a larger design.
- **Canonical meeting-field model.** `meetLink` vs `roomLink` (prefill and
  candidate resolution still fall back to `meetLink`, `Applications.tsx:
  1435`, `index.ts:3505-3506`) plus dead `backgroundUrl` — retire or define
  consumers before adding UI (carried from C10).
- **Resend on no-op edit** as a real feature (new room link included) —
  product feature, not the label fix in item 8.
- **URL state strategy.** Seed-only `?status=`/`?search=`; whether filters
  become fully URL-driven is still the deferred IA decision (carried).
- **Delete policy** (typed confirm, soft-delete/undo, `footprints` orphan
  cleanup) — product/legal, carried from C10.

## Method & limits

Static verification audit: every verdict traced to cited lines in the
current tree (`edc473d`); the `9eb6a61` diff read directly to scope what
the claimed fixes contain. Badge/hover contrast recomputed this cycle
with a Node WCAG luminance script over the exact hex/alpha values (tint =
colour at `0x1a` composited over white card, and separately over the
`#f1f3ee` row-hover background). Cascade claims settled by specificity +
source-order over the cited strata. Negative claims (`updatingStatus`
never a prop — 4 grep sites; `deletingId` sites `:194,366,374,398,710`
only; `ASSESSMENT_STATUS_COLORS` single occurrence; no
`.admin-shell .button.button-sm`, no `.button.button-outline` hardening,
no `.action-btn:disabled` in `index.css`) established by grep over the
cited files. Race analysis is interleaving reasoning over the await
points in `applications.ts:134-206` + `repositories.ts:208-229`; no live
concurrent requests were issued (read-only remit), and window sizes in
production depend on DB/network latency not measurable from the tree. The
pre-existing dirty/untracked files in the worktree (email previews,
screenshots, `README.md`) were present before this audit and untouched.
