# C10-09 — Admin Applications: REGRESSION check (read-only)

Date: 2026-12-14 · Remit: regression-check the admin fixes claimed landed
(status-badge darkened colours + dot/border, `?status=` deep links from
Overview, `?search=<uuid>` server-side, assessment summaries populating the
column, ShortlistModal room-link round-trip, the C9-10 CSS overrides for
`button-outline`/`modal-delete` in admin), plus a fresh hunt on the
detail-modal status-change confirm bypass (C8-10) and delete-flow coherence.
No code was edited; writes are limited to this report and the appended
C10-09 section of `FIXABLE_NOW.md`. Companions: `C8_10_ADMIN_APPS.md`
(functional audit), `C9_10_ADMIN_APPS.md` (visual audit + 17-item
FIXABLE_NOW list). Current tree = HEAD `c58140f` (the fixes landed in
`5386aa7` "Cycle 8 audit fixes" and `1422a54` "Cycle 9 fixes").

Files audited:

- `artifacts/swiftjob-systems/src/pages/Admin/Applications.tsx` (1584 lines,
  read in full)
- `artifacts/swiftjob-systems/src/pages/Admin/Overview.tsx`
  (deep-link source `:258-275`, badge palette `:14-20,158-176,224-233`)
- `artifacts/swiftjob-systems/src/index.css` — tail override block
  `:10501-10522`, competing strata `:701-719, 3977-4012, 4075-4082,
  4291-4325, 5038-5046, 5124-5127, 6068-6085, 6201-6205, 7697-7710,
  7740-7744, 7957-7983, 10353-10379`
- `artifacts/swiftjob-systems/src/App.tsx:245-296` (admin routes are NOT
  inside `.site-shell` / `SiteLayout` — this decides the cascade in §6)
- `workers-api/src/index.ts` — list `:2896-2976`, status PATCH
  `:3049-3176`, resume `:3178-3204`, delete `:3206-3226`,
  `resolveApplicationNextStep :3461-3485`, `candidateApplicationView
  :2819-2846`, `isHttpUrl :4125-4127`, `logActivity :4195-4211`
- `workers-api/src/services/applications.ts` (`updateStatus :121-215`,
  `deleteApplication :217-231`), `services/assessments.ts`
  (`listSummariesForApplications :215-232`, `ROW_TO_RESULT :121-132`),
  `services/email.ts:806,1042` (HR deep links)
- `workers-api/src/repositories.ts:181-225` (status/delete writes),
  `workers-api/src/schema.ts:372-383,563-595` (footprints, assessments)
- Contrast ratios computed from the exact hex values in the tree (Node
  WCAG relative-luminance script, §1.1). No login/build/live call was
  performed (read-only remit; a build would write `dist/`).

## Verdict

Five of the six claimed fixes are genuinely wired end-to-end; one is
half-wired, and the two fresh-hunt areas are both still broken:

| # | Claimed fix | Verdict |
|---|---|---|
| 1 | Badge darkened colours + dot/border | **PARTIAL** — Applications: dot + 1px border now render, 3/5 colours pass AA, 2 fail narrowly; Overview palette never darkened |
| 2 | `?status=` deep links from Overview | **PASS** (seed-only; exact-case; 3 of 5 statuses linked) |
| 3 | `?search=<uuid>` finds the application | **PASS** server-side (exact, trimmed, case-insensitive id match) |
| 4 | Assessment summaries populate the column | **PASS** (wired for the paginated page only) — grey-state contrast from C9 §3 retained |
| 5 | ShortlistModal room-link field round-trips | **PASS** UI→PATCH→service→repo→DB→merge→reopen→candidate resolve; legacy-`meetLink` shadow + edit-mode email label retained |
| 6 | C9-10 CSS overrides (`button-outline`/`modal-delete`) | **PARTIAL** — the two named overrides work (cascade proof §6); `button-sm` sub-item and most of the 17-item C9 list did **not** land |
| 7 | Detail-modal status-change confirm (fresh hunt) | **FAIL — bypass still present verbatim** (§7) |
| 8 | Delete-flow coherence (fresh hunt) | **FAIL/PARTIAL** — modal Delete finally *looks* destructive; flow defects (no busy state, generic errors, stale totals/pager trap, bare-UUID audit) all retained (§8) |

Load-bearing points:

1. **The detail modal still emails candidates on one select change.**
   Row select confirms (`Applications.tsx:676-684`); the footer select
   (`:1201-1204` → `:868-873`) calls `handleStatusChange` immediately for
   every non-Shortlisted status, and the service defaults
   `notifyCandidate=true` (`applications.ts:144,150-151`) → live
   Rejected/Hired email. C8 FIXABLE #7 was not applied. The modal select
   also has no `disabled` busy state, so a second change can race the
   in-flight PATCH (§7).
2. **Delete is coherent-looking but not coherent.** No `deletingId`
   anywhere (grep: zero), both trash buttons live during the DELETE,
   errors flattened twice (service → route → frontend generic text),
   `total`/`totalPages` never adjusted, and deleting the last row of
   page N>1 still strands the admin on an empty state whose pager has
   unmounted (§8). Fresh cascade catch: the row trash's red hover is
   overridden by a later equal-specificity teal rule
   (`index.css:6081` beats `:3995`) — on hover the row Delete highlights
   teal like View (§8.3).
3. **Badge fix is Applications-only and two colours still fail AA.**
   Reviewing `#b45309` = 4.35:1 and Hired `#15803d` = 4.37:1 on their
   10% tints (computed §1.1) — C9's suggested `#935f07`/`#147638` reach
   4.73/4.94. Overview still ships the old pale palette
   (`Overview.tsx:14-20`) for its chips and recent-applications badges,
   so the same status reads dark on one admin page and washed-out on
   the other.

## 1. Status badge: darkened colours + dot/border — PARTIAL

`Applications.tsx:31-37` now maps New `#4338ca`, Reviewing `#b45309`,
Shortlisted `#047857`, Rejected `#b91c1c`, Hired `#15803d` (was
`#6366f1/#f59e0b/#10b981/#ef4444/#22c55e`). `StatusBadge` (`:145-160`)
uses the colour for text, for the dot (`:156`), for the 10% fill
(`:151`, `${color}1a`) and for the border colour at 25% alpha (`:153`,
`${color}40`). The tail block finally supplies what C9 found missing:

- `index.css:10506` `.status-badge{border:1px solid transparent;gap:6px}`
  — before this, `borderColor` inline had no width/style and rendered
  nothing; now the inline colour wins over the stylesheet's `transparent`
  and a 1px border shows.
- `index.css:10507` `.status-dot{display:inline-block;width:8px;height:8px;
  border-radius:999px;flex:none}` — the dot the markup always emitted
  now actually renders (base badge is `inline-flex` at `:4075-4082`, so
  `gap:6px` also applies).

### 1.1 Contrast (computed, tint = colour at 0x1a over white card)

| Status | Old text/tint | Old | New text/tint | New | AA 4.5:1 (11px) |
|---|---|---|---|---|---|
| New | `#6366f1`/`#efeffe` | 3.92:1 | `#4338ca`/`#ecebfa` | **6.71:1** | ✓ |
| Reviewing | `#f59e0b`/`#fef5e6` | 1.99:1 | `#b45309`/`#f7ede6` | **4.35:1** | ✗ (hairline) |
| Shortlisted | `#10b981`/`#e7f8f2` | 2.31:1 | `#047857`/`#e5f1ee` | **4.74:1** | ✓ |
| Rejected | `#ef4444`/`#fdecec` | 3.29:1 | `#b91c1c`/`#f8e8e8` | **5.45:1** | ✓ |
| Hired | `#22c55e`/`#e8f9ef` | 2.09:1 | `#15803d`/`#e7f2eb` | **4.37:1** | ✗ (hairline) |

C9 FIXABLE #2 proposed `#935f07` (Reviewing) and `#147638` (Hired);
computed on the same tints they are 4.73:1 and 4.94:1. The shipped pair
is one Tailwind step too pale. (Over the row-hover background
`#f1f3ee`, `:7464-7466`, ratios drop by ~0.1 — the two failures are
~4.25:1 in the hover state.) Unknown-status fallback `#94a3b8` (`:146`)
is 2.37:1 on its tint, but the five statuses are API-validated
(`index.ts:3049,3077-3079`), so the fallback is unreachable in practice.

### 1.2 Overview was missed

`Overview.tsx:14-20` still defines the old palette and uses it for the
by-status chips' dots (`:164-172`, background-only, text accompanies so
not colour-only) and the Recent-applications table badges
(`:224-233`, same inline `${color}1a`/`${color}40` construction, **no
dot**). Those badges now also gain the global 1px border/gap from
`:10506` (the rule is unscoped, not `.admin-shell`-only — it also
touches `status-live/pending/hidden` badges in Jobs/Referrals/
Campaigns/Activity, harmlessly: transparent 1px). Net effect: the
darkening is visible on `/admin/applications` and absent on `/admin`,
the page that links into it. `ASSESSMENT_STATUS_COLORS`
(`Applications.tsx:39-43`) is still defined and referenced nowhere
(grep: 1 occurrence) — dead code C9 flagged, retained.

## 2. `?status=` deep links from Overview — PASS (seed-only)

- Consumer: `Applications.tsx:181-187` initialises `statusFilter` from
  `URLSearchParams(window.location.search).get("status")`, validated
  against `STATUS_OPTIONS` (`:45`) — junk/lowercase values fall back to
  `""` (all) instead of crashing or filtering to empty. The fetch sends
  it as `status` (`:222`) and the server exact-matches
  `a.status === status` (`index.ts:2928-2930`). Works for all five
  statuses server-side.
- Producer: Overview "Needs attention" links
  `/admin/applications?status=New|Reviewing|Shortlisted`
  (`Overview.tsx:258-275`), each rendered only when its count > 0.
  Navigation remounts `Applications`, so the `useState` initializer
  sees the query (same pattern the pre-existing `?search=` seed at
  `:175-180` already proved).
- Caveats (retained, not regressions):
  - **Seed-only, no URL sync.** Changing the filter select never writes
    back to the URL; refresh keeps the seed, back/forward across
    same-route query edits while mounted won't re-seed (initializer
    runs once). C8 FIXABLE #2 explicitly scoped sync out.
  - **Rejected/Hired are not linked anywhere.** The by-status chips
    (`Overview.tsx:158-176`) are non-clickable `<span>`s for all five
    statuses; only the three "needs attention" statuses get links.
  - Exact-case only: `?status=new` silently means "all statuses" —
    acceptable, matches every link the app itself emits.

## 3. `?search=<uuid>` server-side — PASS

`workers-api/src/index.ts:2932-2949`: the term is trimmed
(`search.trim().toLowerCase()`, `:2933`) and the predicate now starts
with `a.id.toLowerCase() === s` (`:2938`, exact match — a UUID prefix
does not match, by design) ahead of the name/email/position substring
matches and the dash-insensitive `referenceCode` match (`:2944-2947`).
The HR/tech-check email buttons link
`/admin/applications?search=${encodeURIComponent(applicationId)}`
(`email.ts:806,1042`, unchanged) and now land on the row: the SPA seeds
both `searchInput` and `search` from the query (`Applications.tsx:175-180`),
so the first fetch already carries `search=<uuid>` (`:223`) — no
unfiltered flash, and the UUID sits visibly in the search box where it
can be cleared.

Residual notes: no test asserts the predicate (`email.test.ts:62,164`
only assert the link is generated, with a synthetic `app-123`); a
whitespace-only search degenerates to `includes("")` = all rows on the
server, harmless. The list is still a full-table in-memory scan
(`index.ts:2909`, `repositories.ts:176-179`) — the UUID fix rides on
that implementation, so the scale finding from C8 §9 stands untouched.

## 4. Assessment summaries populate the column — PASS

Server: after slicing the page (`index.ts:2953`), the handler calls
`assessmentRepository.listSummariesForApplications(paginated.map(a=>a.id))`
(`:2954-2957`) and maps `assessment: summaries.get(a.id) ?? null` onto
each row (`:2958-2961`) before responding. The repository
(`assessments.ts:215-232`) is a single `ANY($1)` query scoped to the
≤20 page ids — cheap, and `application_id` is unique-indexed
(`schema.ts:592`) so the Map building can't collide. Field mapping
(`ROW_TO_RESULT :121-132`) matches the frontend `AssessmentSummary`
type (`Applications.tsx:82-92`).

Frontend (`:615-645`): a present summary renders the pill —
completed `✓ {score}/{max}` (nullish-coalesced, so a genuine `0`
displays correctly), `in_progress` → "In progress", anything else →
"Not started" — plus the track label unless `track==="none"`. A null
summary renders the "—" pill (`:641-643`). So the column is populated
wherever an assessment row exists; "—" now correctly means *no row*.

Retained from C9 §5 (not regressions, just not fixed): the "—" pill is
still `#9aa1ab` on `#f4f5f7` = 2.39:1 and "Not started"
(`.assessment-badge-new`, `index.css:4312-4316`) is 4.15:1 — C9
FIXABLE #3's darker greys never landed (§6). The patch-merge path is
safe here: `data.application` from the status PATCH carries no
`assessment` key, so the spread merge (`Applications.tsx:332-349`)
preserves the list's summary.

## 5. ShortlistModal room-link field round-trips — PASS

Traced end-to-end:

1. **Prefill** — `useState(application.roomLink ?? application.meetLink ?? "")`
   (`Applications.tsx:1401-1403`). The modal is conditionally mounted
   (`:883-893`), so every open re-runs the initializer from the current
   snapshot — no stale-state trap.
2. **Submit** — trimmed, client-validated `/^https?:\/\//i`
   (`:1426-1430`), sent as `roomLink: cleanRoomLink || null`
   (`:1436`) through `onConfirm` → `handleStatusChange(..., opts)` →
   PATCH body includes `roomLink` whenever `!== undefined` (`:287-289`).
3. **Server** — destructured (`index.ts:3063`), run through
   `validateNextStepUrl` (`:3089-3096,3125`: null/`""`→null, trimmed,
   `isHttpUrl`), passed to the service (`:3141`) →
   `applicationRepository.updateStatus` writes it iff `!== undefined`
   (`repositories.ts:206-208`). Blank clears the override to NULL —
   the field is genuinely editable both ways.
4. **Response merge** — the service re-reads the row
   (`applications.ts:205-214`); the frontend merges
   `data.application` into both the list row and `selectedApp`
   (`Applications.tsx:332-349`), and the ShortlistModal closes only on
   success (`:888-890`), staying open with inputs intact on failure.
   Reopening (row pencil `:655-663` or detail-modal Edit `:1212-1219`)
   prefills the saved value — the round trip closes.
5. **Candidate side** — `resolveApplicationNextStep` resolves
   `roomLink || meetLink || global.roomLink` (`index.ts:3475-3480`) and
   the payload gates it to Shortlisted only (`:2838`). A no-op edit
   (same-status) still *saves* the link even though no email is sent
   (`applications.ts:150-151` suppresses notify only) — the portal
   picks it up live on next visit.

Coherence caveats (retained):

- **Legacy shadow:** prefill falls back to `meetLink`, and every save
  then writes that value into `roomLink`; clearing the field stores
  NULL but resolution falls back to the still-stored `meetLink` before
  the global — so "blank = app-wide default" (`:1521` placeholder) is
  false for rows with a legacy meetLink set via API. Two names, one
  slot (C8 §2.2, still undecided).
- **Edit-mode email label:** edit mode now defaults the checkbox *off*
  (`:1400`, `!isEdit`) — better than C9 found it. But manually checking
  it flips the button to "Save & Email Candidate" (`:1570-1573`) while
  the backend never emails a same-status save; the post-save notice
  honestly says no email was sent (`:316-320`). Label trap is narrower,
  not closed.
- **URL validation is the same weak regex on both sides**
  (client `:1427`, server `isHttpUrl :4125-4127`): `https://anything`
  passes client and server alike. Consistent, but neither validates a
  host. Also `type="url"` (`:1518`) lets the browser's native bubble
  pre-empt the custom error for some invalid values.

## 6. C9-10 CSS overrides — PARTIAL (named pair works; bulk did not land)

The tail block (`index.css:10501-10522`, added in `1422a54`/`c58140f`)
contains exactly these admin-relevant rules: `.admin-alert-ok` (used by
Settings, not Applications), `.admin-shell .button-outline`,
`.admin-shell .modal-delete` + `:hover`, `.status-badge` border/gap,
`.status-dot`, `.resume-info` wrap, `.info-item label` colour.

### 6.1 The named pair: cascade proof

Admin routes render inside `<div class="admin-shell">`
(`AdminLayout.tsx:190`) and **not** inside `.site-shell` (`App.tsx:245-296`
— no `SiteLayout` wrapper), so:

- **Pagination Prev/Next, ShortlistModal Cancel, detail-footer Edit,
  timeline Close/Reach-out** (all `button button-sm button-outline`):
  `.admin-shell .button-outline{...#fff/#10251d/#c3d2c7 !important}`
  (`:10503`) vs the dark fill `.admin-shell .button{...#10251d !important}`
  (`:7697-7703`). Specificity is **equal** (0,2,0 vs 0,2,0) — the new
  rule wins purely on source order (10503 ≫ 7697), which is safe today
  because the tail block is the last word in the file (10532 lines,
  nothing after `:10522` touches buttons). The `.site-shell
  .button.button-outline` rule (`:7962`, higher specificity) never
  matches admin. Result: white outline with ink text (16.10:1) —
  secondary ≠ primary, as intended. The ShortlistModal submit
  (`button-blue`, type=submit) stays solid `#10251d` via `:7697/:7740` —
  primary and Cancel are finally distinguishable.
- **Modal Delete** (`button button-sm button-outline modal-delete`,
  `Applications.tsx:1222`): `.admin-shell .modal-delete` (`:10504`,
  0,2,0, red `#b91c1c` text = 6.47:1 on white, `#fecaca` border) is
  later than both `.button-outline` (`:10503`) and the 7697 dark fill,
  so it wins on equal specificity + order; `:hover` (`:10505`, 0,3,0,
  `#fef2f2` bg) beats the base. The destructive button is now the only
  red-outlined control in the modal. ✓
- **Latent trap:** `.admin-shell button[type="submit"]` (`:7698`) is
  specificity (0,2,1) — *higher* than the new outline rule (0,2,0). No
  current outline button carries a `type` attribute (pagination/Edit/
  Delete render none; Cancel/Close are `type="button"`), so nothing
  breaks today, but adding `type="submit"` to any outline button would
  silently re-darken it. The proposed selector was
  `.admin-shell .button.button-outline` (0,3,0); the shipped one
  dropped a class. Worth hardening (Fixable C10-09-03).

### 6.2 What did not land (C9 FIXABLE inventory)

| C9 item | Status in current tree |
|---|---|
| 1 button-outline/modal-delete | ✓ (§6.1) — **except** the `button-sm` half: `.admin-shell .button-sm` has no rule (only `.site-shell` `:7957` and `.cand-shell` `:10510`), so admin "small" buttons still render at the base `.button` 49px min-height (`:706`) |
| 2 badge text + dot | ◐ dot/border ✓, text darkened but Reviewing/Hired < AA (§1); `ASSESSMENT_STATUS_COLORS` dead code retained |
| 3 grey-state contrast | ✗ `.assessment-badge-new/-none` unchanged (`:4312-4320`); "—" pill retained |
| 4 modal label contrast | ◐ `.info-item label{color:#5f6e82}` landed (`:10521`, 2.72→5.20:1) but size stays 10px (`:5040`); ShortlistModal help text still `text-slate-400` (`:1508,1524`) |
| 5 tabs fit phones | ✗ no `overflow-x`/wrap rule on `.modal-tabs`; no `role=tablist` |
| 6 coarse-pointer targets | ✗ `.action-btn` still 32px (`:3981`, duplicate `:6072`) |
| 7 resume card wraps | ◐ `flex-wrap` + `min-width:0` landed (`:10519-10520`); no mobile full-width button rule; leading-space spinner label retained (`:1157`) |
| 8 modal flex chain | ✗ no `.modal-body{flex/min-height}` or form-chain rule |
| 9 16px inputs + labels | ✗ tail 16px rule covers candidate forms only (`:10515`); no `id`/`htmlFor` in ShortlistModal (`:1491-1527`), row icon buttons still `title`-only (`:651,659,699`) |
| 10 dialog semantics/Escape | ✗ no `role="dialog"`/`aria-modal` on any modal (grep: none); still no Escape handler |
| 11 detail header status | ✗ header is name+position only (`:986-994`); `.hesitant-row` CSS exists but is unused here (grep: 0 in tsx) — the class C9 wanted applied was never wired |
| 12 status-coloured select | ✗ no `data-status` on either select |
| 13 empty/error recovery | ✗ error+empty still co-render (`:420-425` + `:493-498`); no Retry/Clear-filters |
| 14 delete busy state | ✗ visual half ✓ via §6.1, busy half ✗ (§8) |
| 15 footprint glyphs/dots | ✗ ✓/⚠/↓/🔒 spans retained (`:564,585,591`); timeline dot colours still only visit/click/proceed (`:4533-4537`) |
| 16 assessment option wrap | ✗ no wrap rule |
| 17 table scroll hint | ✗ no edge-shadow/fade rule |

So "bulk" overstates it: 2 rules fully landed, 3 landed partially
(items 2/4/7/14-visual), the rest are untouched. The CSS-strata problem
C9 §9.4 described is unchanged — the new block is well-placed (appended
at the tail, as C9 advised) but future strata appended after it would
beat the equal-specificity outline/delete rules (§6.1 trap).

## 7. Fresh hunt: detail-modal status-change confirm bypass — FAIL

Still present, byte-for-byte the C8 §2.1 shape:

- **Row select** (`:664-695`): Shortlisted → modal; otherwise a
  `window.confirm` naming candidate/from/to + email consequence, with
  stronger Rejected wording (`:676-679`); cancel restores
  `e.target.value` (`:681`). Deliberate guard.
- **Detail-modal footer select** (`:1201-1204`):
  `onChange={(e) => onStatusChange(e.target.value)}` — no confirm, no
  name, no from/to. The parent (`:868-873`) routes Shortlisted to the
  modal (parity kept there) and fires `handleStatusChange` immediately
  for everything else. The service then emails: `notifyCandidate`
  defaults true (`applications.ts:144`) and `shouldNotify` is true for
  any changed, non-New status (`:150-151`). One stray select in the
  modal = live Rejected/Hired/Reviewing email. This neutralizes the
  row guard completely — same application, same consequences, two
  different levels of care depending on which select the admin touched.
- **No busy state in the modal.** The select has no `disabled` prop
  (and `status-select-lg` still has no CSS rule), and `ApplicationModal`
  receives no `updatingStatus` prop — while the row select disables at
  `updatingStatus === app.id` (`:687`). During the modal's in-flight
  PATCH the (controlled) select snaps back to the old status and can be
  changed again, firing a second PATCH + a second candidate email; the
  two merges race. The email-outcome notice also lands in the
  page-level banner (`:427-441`) **behind** the still-open modal, so
  sent/failed is invisible until close — a failure reads as silence.
- **Wording mismatch both ways:** selecting **New** from the modal
  silently changes status with *no* email (service suppresses New),
  while the row confirm for New claims an email will be sent
  ("email them a status update", `:679`). Neither path tells the truth
  for New.
- **Race with Delete:** footer Delete and Edit-shortlist stay live
  during a modal status PATCH, and row Eye/Pencil/Trash stay live
  during a row PATCH (only the select disables). Delete-then-PATCH (or
  reverse) can email a deleted applicant or alert "not found" over a
  just-closed modal (§8).

Adjacent coherence bug made newly visible by fix #2: after a PATCH
succeeds, the row merges in place (`:332-349`) but is **not** removed
when `statusFilter` no longer matches — arriving via
`?status=New` and moving a row to Reviewing leaves a Reviewing badge
sitting in the New-filtered list (total also stale). C8 FIXABLE #11,
still open.

## 8. Fresh hunt: delete-flow coherence — FAIL/PARTIAL

### 8.1 Frontend (`Applications.tsx:363-388`, entries `:696-702`, `:1220-1225`)

- `window.confirm` names only `fullName` ("Delete the application from
  X?") — no email/position to disambiguate same-name candidates. The
  `Application` type here doesn't even carry `referenceCode`
  (grep: 0), though email+position are available for the asking.
- **No busy state anywhere** (grep `deleting`: 0). Both trash entries
  stay enabled mid-DELETE: double-click → second confirm → second
  DELETE → 404 → generic alert *after the row is already gone*. The
  modal Delete is now red (§6.1) and easy to hammer; nothing stops it.
- **Errors are generic twice over:** `throw new Error("Failed to delete
  application")` (`:380`) discards the server body, and the catch
  alerts that string (`:384-386`). 404 (already gone) vs 500
  (storage-retained, retryable) vs network are indistinguishable.
- **Success leaves the chrome lying:** row filtered locally and detail
  closed if it was the selected app (`:381-382`), but `total`/
  `totalPages` are never adjusted (header still shows the old count,
  `:417`), the 20-row page is not backfilled, and there is **no
  success notice at all** — the row's disappearance is the only signal.
  Worst case retained verbatim: delete the last row of page N>1 →
  `applications` empties → the empty state replaces the table **and**
  the pager (which lives inside the non-empty branch, `:711-731`)
  unmounts → admin is stranded until they change a filter (which
  resets `page` via `:209-211`). Deleting a non-last row leaves a
  19-row page and a possible phantom extra page whose fetch returns
  the empty state.

### 8.2 Server (`index.ts:3206-3226`, `applications.ts:217-231`)

- Storage object deleted **first**, then the row (`:221-230`). Storage
  failure throws a specific, honest message ("…retained for retry",
  `:226`) — which the route catch flattens to generic 500
  ("Failed to delete application", `:3222-3225`) and the frontend
  flattens again. If storage succeeds but the DB delete throws/returns
  false, the row survives minus its resume, and a `false` return is
  reported as 404 "Application not found" (`:3211-3212`) — wrong label
  for "row still exists, resume gone". No transaction can span R2+DB;
  the ordering/reporting is the only coherence available, and the
  reporting currently destroys the one useful signal.
- **Audit row has no targetEmail and no detail** (`:3214-3219`: bare
  `targetId` UUID only) — the Activity log's email filter cannot find
  deletions. The email is known inside `deleteApplication`
  (`applications.ts:218`) but the service returns a bare boolean, so
  the route can't log it without an extra fetch. (Durability itself is
  fixed: `logActivity` now registers `waitUntil`, `:4195-4211`.)
- **Orphaned footprints:** `footprints.subject_id` has no FK
  (`schema.ts:375`) and nothing deletes timeline rows on application
  delete — they accumulate referencing a gone subject. Assessments/
  tech-check tokens cascade (`:569,603`); footprints don't.

### 8.3 Visual residue

- Row trash (`.action-btn.action-btn-danger`, `:696-702`) is grey at
  rest, `title`-only, 32px — and its hover red is **overridden**:
  `.action-btn-danger:hover{red}` (`index.css:3995-3999`) and the later
  stratum `.action-btn:hover{teal}` (`:6081-6085`) have equal
  specificity (0,2,0); the later teal wins, so hovering the row Delete
  highlights it exactly like View. `.action-btn-edit:hover` (purple,
  `:6201-6205`, later still) shows the pattern the danger rule needed.
  C9 §7, based on `:3995` alone, reported "red on hover" — the cascade
  says otherwise at ≥6068. Touch has no hover at all.
- Modal Delete is fixed (§6.1) but still lifts on hover
  (`.button:not(:disabled):hover{transform:translateY(-2px)}`,
  `:10353-10356`) and sits in an unseparated row
  (`.modal-status-row{gap:10px}`, `:5119-5123`) beside Edit-shortlist —
  distinct by colour now, adjacent by layout.

## FIXABLE_NOW — exact edits (not applied; read-only cycle)

1. **Confirm parity + busy state for the detail-modal select (§7).**
   Extract the row confirm (`Applications.tsx:676-684`) into a helper
   `confirmStatusChange(app, next): boolean` (Rejected keeps its
   wording; New's wording must not promise an email the service won't
   send — "…(no email is sent for New)"). Call it in
   `ApplicationModal`'s select `onChange` (`:1201-1204`) before
   `onStatusChange`; on cancel the controlled `value={application.status}`
   already resets. Pass `updatingStatus` into `ApplicationModal`
   (prop at `:898-912`, wiring at `:864-881`) and set
   `disabled={updatingStatus === application.id}` on the select, and
   disable footer Delete/Edit while `updatingStatus === application.id`
   too. Mirror the same guard on row Eye/Pencil/Trash (`:648-702`:
   `disabled={updatingStatus === app.id}`). No product decision —
   identical copy to the existing row guard.
2. **Delete coherence, frontend (§8.1).** In `Applications.tsx`: add
   `deletingId` state (mirror `updatingStatus :192`); disable both
   trash entries (`:696-702`, `:1220-1225`) while `deletingId === app.id`
   with a `Loader2` swap on the clicked button; parse the JSON error
   body like the status PATCH does (`:304-307`) instead of the generic
   throw (`:380`). On success: `setTotal(t => Math.max(0, t - 1))`,
   recompute `totalPages`, and if the deleted row was the page's last
   (`applications.length === 1 && page > 1`) `setPage(page - 1)`
   (effect `:209-211` pattern) else bump a reload tick to backfill;
   `setStatusNotice({tone:"neutral", message:\`Deleted ${app.fullName}'s
   application.\`})`. Confirm text: include `app.email` + `app.position`
   for same-name disambiguation (`:364-367`).
3. **Delete coherence, server + CSS hardening (§8.2, §6.1).** Route
   (`index.ts:3206-3226`): return the service's retained-for-retry
   message instead of flattening (map the thrown message through, or
   have `deleteApplication` return a typed result); fetch the
   application before deletion (or return `{id,email}` from the
   service) so `logActivity` carries `targetEmail` + `detail:{position}`.
   CSS tail block: bump the shipped selectors to
   `.admin-shell .button.button-outline` / `.admin-shell
   .button.modal-delete` (beat `button[type="submit"]` (0,2,1) and any
   future stratum), add the missing `.admin-shell .button.button-sm`
   (C9 item 1 remainder), and add the row-danger rest/hover rules that
   `:6081` currently overrides:
   `.admin-shell .action-btn-danger{color:#b91c1c;border-color:#fecaca}
   .admin-shell .action-btn-danger:hover{background:#fef2f2}`.
4. **Filter coherence after PATCH (§7).** In the success merge
   (`Applications.tsx:332-349`): if `statusFilter` is set and the
   returned `data.application.status !== statusFilter`, remove the row
   locally and decrement `total` (same treatment for the `selectedApp`
   merge — modal select then shows the new status truthfully). Makes
   `?status=` arrivals (fix #2) behave when worked from.
5. **Badge completion (§1).** Replace Reviewing `#b45309`→`#935f07`
   and Hired `#15803d`→`#147638` in `Applications.tsx:31-37` (4.73:1 /
   4.94:1 computed); point `Overview.tsx:14-20` at the same palette
   (ideally one shared `STATUS_COLORS` export) and add the dot span to
   its recent-table badge (`:224-233`) for parity. Delete dead
   `ASSESSMENT_STATUS_COLORS` (`Applications.tsx:39-43`).
6. **Grey-state contrast (C9 item 3 remainder, §4/§6.2).** Append:
   `.assessment-badge-new{color:#475569}` (6.64:1 on `#eef0f3`) and
   `.assessment-badge-none{color:#5f6e82}` (4.77:1 on `#f4f5f7`);
   render the no-row state (`:641-643`) as plain "Not started" text
   instead of a pill `—`, reserving pills for real rows.
7. **Deep-link completion (§2).** Render the by-status chips
   (`Overview.tsx:158-176`) as `<Link href={/admin/applications?status=${status}}>`
   for all five statuses (server already accepts Rejected/Hired) —
   turns the counts into the navigation they look like. Frontend-only.
8. **ShortlistModal honesty remainder (§5).** Help text
   `text-slate-400`→`text-slate-600` (`:1508,1524`, 2.45:1→~5.9:1);
   in edit mode render the notify checkbox disabled/unchecked with
   helper "Email is sent only when the status changes" and force the
   submit label to "Save Changes" (`:1530-1547,1570-1576`) — the
   backend suppresses no-op email (`applications.ts:150-151`), so the
   "Save & Email Candidate" label must not be reachable.
9. **Test the search predicate (§3).** Extract the list predicate
   (`index.ts:2934-2948`) into a pure exported helper and add a node
   test (existing `email.test.ts` style) asserting `search=<uuid>`
   matches that application, uppercase UUIDs match, and name search
   still substring-matches. No behaviour change.

## Needs decision (not FIXABLE_NOW)

- **Delete policy.** Typed-name confirmation, soft-delete/retention,
  undo, and a cleanup job (or FK) for orphaned `footprints` are
  product/legal calls; items 2–3 only fix coherence. Storage-first
  ordering means a typed-confirm/undo design must decide what
  "deleted" guarantees when the second leg fails.
- **Canonical meeting-field model.** `meetLink` vs `roomLink` (two
  names, one resolution slot, UI now writes only `roomLink` while
  prefill/resolution still fall back to `meetLink`), plus dead
  `backgroundUrl` (resolved to `""` always, `:3474`). Retire or define
  consumers before adding more UI.
- **Resend on no-op edit.** A same-status save will never email
  (`applications.ts:150-151`). A real "resend next-step email" action
  (new room link included) is a product feature, not a label fix —
  item 8 only stops the UI promising it.
- **URL state strategy.** Seed-only `?status=`/`?search=` works;
  whether filters should be fully URL-driven (sync-back, shareable
  filtered views, back/forward correctness) is an IA decision C8
  deferred. Item 7 links more entry points without deciding it.
- **Mobile table / dialog a11y** (C9 Needs-decision list: card-table
  strategy, focus trap, dark mode). Unchanged by this cycle; the
  badge/button fixes do not alter their shape.

## Method & limits

Static regression audit: every verdict is traced to cited lines in the
current tree; the badge/delete/outline cascade claims were settled by
specificity + source-order analysis over the actual strata cited
(`index.css` grep for every competing selector), and contrast figures
from a WCAG luminance script over the exact hex/alpha values (tint =
colour at 0x1a composited over white; hover-state noted where it
differs). Negative claims (no `deletingId`, no `.admin-shell
.button-sm`, no `role="dialog"`, `ASSESSMENT_STATUS_COLORS` single
reference, no `referenceCode` in `Applications.tsx`) were established
by grep over `artifacts/swiftjob-systems/src`. No build, typecheck,
test run, login, or live API call was performed (read-only remit), so
runtime outcomes depending on real data (longest names, actual row
counts under the in-memory list) are reasoned from the code paths.
The pre-existing dirty file `AUDIT/email-previews/synthetic-1.html`
was present before this audit and untouched.
