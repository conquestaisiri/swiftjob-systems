# Cycle 3 (C3-04) — Admin Re-Verification After G4/G9/G11 + Coordinator Referrals Fix (READ-ONLY)

Date: 2026-12-12 · Scope: re-verify the eight admin bullets named for this cycle
against the current tree — MailAdmin `pickerHasMore` vs the contacts pagination
shape, ImportModal 401, CampaignsAdmin hidden-destination placeholder, Applications
shortlist modal flow, ReferralsAdmin delete 401, `services/referrals.ts`
`getContentForReferral` delegation + overrides upgrade, AdminLayout Suspense/Escape,
ContactsAdmin lazy ImportModal props — building on CYCLE2_04_ADMIN.md §2
(FIXABLE_NOW 1–5). Files inspected at the cited lines: `MailAdmin.tsx`,
`ImportModal.tsx`, `CampaignsAdmin.tsx`, `Applications.tsx`, `ReferralsAdmin.tsx`,
`AdminLayout.tsx`, `ContactsAdmin.tsx`, `workers-api/src/services/referrals.ts`,
`workers-api/src/index.ts` (contacts/campaigns/referrals handlers),
`workers-api/src/repositories.ts` (content seed/upgrade/overrides),
`src/lib/adminAuth.ts`, plus CYCLE2_02_BUILD.md and CYCLE2_09_A11Y.md for the
AdminLayout/ContactsAdmin prescriptions. No code edits, deploys, migrations, or
live API calls; the only file written is this report. All nine target files are
modified-uncommitted (`git diff --stat`), i.e. the completion batch is uncommitted.

## Verdict

**PASS with residues — all eight scoped bullets are FIXED.** Every item matches
its Cycle-2 prescription (in most cases verbatim). One adjacent same-class gap
was found outside the scoped delete item: ReferralsAdmin's non-delete writes
still lack 401 guards (§2 #1). The remaining residues are minor/optional and
listed exactly in §2 FIXABLE_NOW.

## 1. Per-item verification table

| # | Item | Current evidence | Verdict |
|---|---|---|---|
| 1 | MailAdmin `pickerHasMore` vs contacts API shape | Helper at MailAdmin.tsx:772–796: non-contacts → `false` (779); server page count first — `record.pagination?.totalPages ?? record.totalPages`, finite → `currentPage < parsed` (785–789); fallbacks compare **raw pre-email-filter** counts against `pagination.total` (790–794) then a full page (795). Both callers pass raw counts: initial `received = rows.length` before the email filter (843–845), `pickerHasMore(source, data, 1, received, received)` (854); load-more accumulates `nextReceived` (882, 894) and passes the new page `page + 1` (899). Server shape matches exactly: `GET /api/admin/contacts` returns `pagination: {page, limit, total, totalPages: Math.ceil(total/limit)}` (index.ts:4393–4400), `limit` clamped ≤100 (4360–4363) and the picker sends `limit=PICKER_PAGE_SIZE` = 100 (764, 827). Email-less contacts can no longer spin "Load more" forever in any branch. Referrals source stays honestly unpaginated: initial fetch sends no page/limit (827), helper gates it off (779), button renders only when `hasMore` (991); server endpoint still returns the full list with no pagination (index.ts:3979–3992). Dead referrals branch in `loadMore` (871–872) is unreachable, cosmetic only (§2 #5). | **FIXED** |
| 2 | ImportModal 401 | Helpers imported (ImportModal.tsx:12). The file's only fetch (grep: one hit) is the import POST (336–343); guard now sits before any body parse: `if (isUnauthorized(res)) { handleAdminUnauthorized(); setBusy(false); return; }` (344–348), then `res.json()` (349) and the `!res.ok` throw (350) — exactly the C2 prescription, plus the busy reset. `handleAdminUnauthorized` clears the token and assigns `/admin/login` (adminAuth.ts:7–14). | **FIXED** |
| 3 | CampaignsAdmin hidden placeholder save round-trip | Placeholder renders when the saved slug is absent from the active-jobs list: `<option value={form.jobSlug} disabled>{slug} (hidden role)</option>` (CampaignsAdmin.tsx:339–344), inside the controlled select (337). State round-trips untouched: seeded from `campaign.jobSlug` (174), sent verbatim as `jobSlug: form.jobSlug \|\| null` (219); the disabled option is display-only, so an untouched save preserves the hidden slug and re-activating the job later revives the destination (public resolver yields `job: null` while hidden, services/campaigns.ts:14–23). Server accepts it: `jobSlug` is a plain optional nullable string (index.ts:3006) with no existence/active validation on create (3036) or update (3075). Picker source still excludes hidden jobs (453). Cosmetic residue: the "(hidden role)" label also appears if `loadJobs` failed (catch keeps `[]`, 449–457) or the slug was deleted outright — value preserved either way (§2 #4). | **FIXED** |
| 4 | Applications modal flow | Core flow correct end-to-end. `handleStatusChange` returns `true` on success (Applications.tsx:344), `false` on 401 (294–297) and in catch (347), `finally` clears `updatingStatus` (348–350). Parent closes only on success: `if (await handleStatusChange(shortlistApp.id, "Shortlisted", opts)) setShortlistApp(null)` (881–885). Modal types `onConfirm` as `Promise<void>` (1364–1367), awaits it in try/finally resetting `setSubmitting(false)` (1391–1399), submit disabled while submitting (1499). A failed or 401 PATCH therefore leaves the modal mounted with entered delay/notify intact (401 additionally redirects via `handleAdminUnauthorized`). Residue: overlay/X/Cancel close handlers (1403, 1418, 1492) are not gated while `submitting`, so closing mid-flight on failure would lose the entered choices (§2 #2). | **FIXED** (minor residue) |
| 5 | ReferralsAdmin delete 401 | Single-row delete guarded: `isUnauthorized` → `handleAdminUnauthorized()` → return, before the `!res.ok` throw (ReferralsAdmin.tsx:846–850); row/total state updates only after (851–852). Bulk delete got the same guard inside its loop (874–877), with `finally` still resetting `deletingSelected` (886–888). Adjacent writes in the same file still lack guards — PATCH edit (891–901), content PUT (948–957), apply (988–1001), reset (1023–1032), send (1067–1076) all parse `res.json()` then throw `data.error`, so an expired token alerts the server string without clearing/redirecting. Outside the scoped delete item; §2 #1. | **FIXED (delete scope)**; adjacent writes STILL-BROKEN |
| 6 | `referrals.ts` `getContentForReferral` delegation + overrides upgrade | Delegation is the C2 one-liner verbatim: `const global = await this.getContent();` (referrals.ts:494), where `getContent()` seeds-if-absent then exact-match-upgrades before reading (483–485). `this` binding is safe: every caller invokes it method-style — public referral page (index.ts:3477), admin per-referral content (4028), internal email paths `this.getContentForReferral` (580, 717); grep finds no destructured extraction in `workers-api/src`. Overrides upgrade also landed: `upgradeLegacyContentValues` (140–152) maps a value to the current default only on exact match against `OLD_TO_NEW_CONTENT[key].old` (148–149), applied to `getContentOverrides` before the spread (495–498), so legacy per-referral defaults are served upgraded while admin-authored (and any non-string/empty) values pass through untouched; the admin editor seed (index.ts:4028) therefore seeds upgraded merged content. Global upgrade remains exact-match UPDATEs (repositories.ts:955–974) — admin copy can never be overwritten. Checked non-issue: `getNextStepForReferral` still reads the repository directly (434–436), but its keys (`nextStepDelay`, `roomLink`, `backgroundUrl`) are absent from `OLD_TO_NEW_CONTENT`, so no stale legacy copy can be served through it. Residues are efficiency/persistence only (§2 #6). | **FIXED** |
| 7a | AdminLayout Suspense | Inner boundary wraps the children expression inside `<main>` (AdminLayout.tsx:275–284), header/nav outside it (188–258), so the eager shell and `navOpen` state survive lazy admin-page chunk loads (pages lazy at App.tsx:77–115, routes at 264–313; outer boundary still serves public pages at 316). Fallback is an `admin-loading` spinner with `role="status"` (277–280) in place of C2-02's prescribed `page-loading` div — functionally equivalent. This is C2-02 F4 verbatim in placement. | **FIXED** |
| 7b | AdminLayout Escape | Effect registers only when narrow and open (158–170): `Escape` closes the nav and refocuses the toggle (163–165), listener cleaned up (169) — the SiteLayout pattern (SiteLayout.tsx:107–119) adapted with the `isNarrow` gate (nav is a stacked disclosure only ≤720px). Toggle carries the ref (196) plus `aria-expanded`/`aria-controls`/label (200–204). Residue: on desktop Escape is a no-op (gate at 159), and on narrow an open modal shares the global keydown — Escape would close the nav behind the modal and move focus to the toggle (§2 #3). Optional parity item from C2-09, now implemented for the narrow case. | **FIXED** (narrow scope) |
| 8 | ContactsAdmin lazy ImportModal props | Lazy wrapper maps the named export correctly (ContactsAdmin.tsx:16–18 → `export function ImportModal`, ImportModal.tsx:227), so `xlsx` (ImportModal.tsx:2) leaves the ContactsAdmin chunk. Render site gated on `importingOpen` inside `<Suspense fallback={null}>` (584–585) — C2-02 F3 verbatim. Props match the declared type exactly (ImportModal.tsx:233–236: `onClose`, `onDone(created, updated, skipped)`, `existingCount: number`, `token: string`): call site passes `token` (587), `existingCount={total}` (588; `total` state at 78, set from `pagination.total` at 128), `onClose` (589), and `onDone` consuming `(created, updated, skipped)` with `skipped.length` (590–601), closing and reloading after. Cosmetic residue: `fallback={null}` gives a blank flash on first chunk load (§2 #7). | **FIXED** |

## 2. FIXABLE_NOW — remaining exact edits (not applied; read-only cycle)

1. **ReferralsAdmin adjacent write 401 guards (small, the only correctness-adjacent residue).**
   Insert, in each of the five unguarded writes, immediately after the fetch and
   before `res.json()`:
   `if (isUnauthorized(res)) { handleAdminUnauthorized(); return; }`
   (`isUnauthorized`/`handleAdminUnauthorized` already imported at :20):
   `editReferral` PATCH (after :899, before :900), global content PUT `saveContent`
   (after :955, before :956), content apply (after :999, before :1000), content
   reset `revertSelectedToDefaults` (after :1030, before :1031 — inside its try,
   so `return` exits cleanly and the rethrowing catch is not triggered), and
   `sendSelected` (after :1074, before :1075 — its `finally` at :1086–1088 still
   resets `sending`). Mirrors the delete guard at :846–849 exactly.
2. **Applications: gate modal close while submitting (small).** In `ShortlistModal`,
   add `const handleClose = () => { if (!submitting) onClose(); };` and wire it to
   the overlay (:1403), X button (:1418), and Cancel (:1492) instead of raw
   `onClose`; optionally early-return in `handleSubmit` (:1377) when `submitting`.
   Prevents losing entered delay/notify if the admin closes during a PATCH that
   then fails.
3. **AdminLayout Escape vs open modals (optional, low).** In the keydown handler
   (AdminLayout.tsx:162–167), return early when the event target is inside an
   open modal — e.g. `if ((event.target as HTMLElement)?.closest?.(".modal-overlay")) return;`
   — so Escape neither closes the nav behind a modal nor moves focus to the
   topbar toggle under the overlay. Desktop-parity (dropping the `!isNarrow`
   gate at :159) is a separate product/a11y decision; the narrow-only gate
   matches the disclosure presentation and is not flagged as broken.
4. **CampaignsAdmin placeholder label accuracy (cosmetic, optional).** The
   `(hidden role)` text (:342) also shows when `loadJobs` failed (jobs still `[]`,
   :428, :454–456) or the slug no longer exists at all. Track a `jobsLoaded`
   flag set only on the successful path (:453) and label the placeholder
   `(current destination)` until loaded, or look the slug up in an unfiltered
   jobs list for the label. No payload change; round-trip already correct.
5. **MailAdmin dead referrals branch in `loadMore` (optional cleanup).** `loadMore`
   (:871–872) still builds `?page=…&limit=…` for referrals, unreachable because
   `pickerHasMore` gates referrals off (:779) and the button renders only when
   `hasMore` (:991). Add an early `if (source !== "contacts") return;` at the top
   of `loadMore` (:867) or delete the referrals ternary. No behaviour change.
6. **`referrals.ts` upgrade cost / override persistence (optional optimisation).**
   `getContentForReferral` now runs `getContent()` on every call (:494), i.e.
   seed + 21 exact-match UPDATE statements (`upgradeContentAll`, repositories.ts:959–972;
   13 keys / 21 variants in `OLD_TO_NEW_CONTENT`) per referral — including once
   per referral inside the send loops (:580, :717). Functionally correct; if send
   volume grows, memoise the seed+upgrade promise per isolate. Separately, the
   overrides upgrade is read-time only (:495–497): stored legacy override values
   stay legacy in the DB but are always served upgraded — persist-on-read only if
   DB hygiene is wanted.
7. **ContactsAdmin Suspense fallback (cosmetic, optional).** `fallback={null}` (:585)
   flashes nothing while the ImportModal/xlsx chunk loads on first open. Swap for
   a small spinner block (mirroring AdminLayout.tsx:277–281) if the flash is
   visible on slow connections.

## 3. Not fixable from the frontend alone (unchanged from C2 §3)

- **Referrals list pagination (server).** `GET /api/admin/referrals`
  (index.ts:3979–3992) still ignores `page`/`limit` and returns the full enriched
  table. The picker no longer promises pagination for referrals (item 1), so
  this is an unbounded-response server item, not a broken UI.

## 4. Method & limits

Static re-verification only: each scoped bullet traced to its current lines
(quoted above), including the full save round-trip for the CampaignsAdmin slug
(form seed :174 → submit :219 → `campaignSchema` index.ts:3006 → create/update
:3036/:3075 → service pass-through) and the `this`-binding of
`getContentForReferral` across all callers. Negative claims established by grep:
exactly one fetch in ImportModal.tsx; no destructured `getContentForReferral`
extraction in `workers-api/src`; `pickerHasMore` has exactly two call sites;
`Escape` appears in Admin/ only in AdminLayout.tsx. Runtime behaviour (browser
display of a selected disabled `<option>`, chunk-load flashes, actual 401
redirects) is inferred from handler/component code, not observed — no build,
typecheck, or live requests were run in this cycle per AGENTS.md constraints.
