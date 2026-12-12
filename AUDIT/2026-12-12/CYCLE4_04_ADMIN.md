# Cycle 4 (C4-04) — Admin Re-Verification After Cycle 3 H4 (READ-ONLY)

Date: 2026-12-12 · Scope: re-verify the five admin bullets named for this
cycle against the current tree — ReferralsAdmin all-write 401 guards
(fetch-vs-guard counts), Applications ShortlistModal close gating and any
Escape leak, CampaignsAdmin `jobsLoaded` placeholder-label correctness when
`loadJobs` fails, MailAdmin `pickerHasMore`/`loadMore` dead branch, and
AdminLayout Escape desktop parity (H9) — building on
CYCLE3_04_ADMIN.md §2 FIXABLE_NOW 1–5. Files inspected at the cited lines:
`ReferralsAdmin.tsx`, `Applications.tsx`, `CampaignsAdmin.tsx`,
`MailAdmin.tsx`, `AdminLayout.tsx`, `src/lib/adminAuth.ts`,
`src/lib/adminApi.ts`, `SiteLayout.tsx` (Escape pattern source), plus
CYCLE3_04_ADMIN.md. No code edits, deploys, migrations, or live API calls;
the only file written is this report. All target files remain
modified-uncommitted (`git status --short`), i.e. the completion batch is
still uncommitted.

## Verdict

**PASS with one residue — items 1–4 are FIXED; item 5's desktop parity is
FIXED but the pre-existing modal-Escape leak (Cycle3 §2 #3) is still present
and now applies at every width.** Cycle3 FIXABLE_NOW #1, #2, #4, and #5 were
applied essentially verbatim; #3 was not. Remaining exact edits are listed
in §2 FIXABLE_NOW (only #1 there is substantive).

## 1. Per-item verification

| # | Item | Current evidence | Verdict |
|---|---|---|---|
| 1 | ReferralsAdmin all-write 401 guards | Counts (PowerShell `Select-String`): `fetch(` = **12**, `isUnauthorized(` = **12 calls in 11 blocks**, `handleAdminUnauthorized()` = **11**; no `adminFetch`/XHR/axios in the file. The one dual block (775, `isUnauthorized(sRes) \|\| isUnauthorized(cRes)`) covers the paired fetches at 768+771, so 12 fetches are covered by guards. All 7 writes guarded before any `res.json()`/error throw: DELETE single (842 → guard 846–849), DELETE bulk loop (870 → guard 874–877 inside the loop, `finally` 886–888 still resets `deletingSelected`), PATCH edit (892 → guard 900–903, before `res.json()` 904), global content PUT (952 → guard 960–963, before 964), content apply POST (996 → guard 1008–1011, before 1012), content reset POST (1035 → guard 1043–1046 inside try, before 1047; rethrowing catch 1051–1054 not triggered), send POST (1083 → guard 1091–1094 inside try, before 1095; `finally` 1106–1108 resets `sending`). This is exactly Cycle3 §2 #1's five writes (PATCH/PUT/apply/reset/send) plus the two deletes from Cycle3 item 5. All 5 reads are also guarded: list GET (746 → 749–752, `finally` 760–762 clears loading), status+content pair (768/771 → 775–778, before the `sRes.ok`/`cRes.ok` JSON reads 779–786), per-referral content seed (922 → 926–929, before `res.ok` JSON 930–934), timeline GET (1125 → 1129–1132, before 1133; `finally` 1138–1140). Minor note only: on the 401 path `editReferral`/`saveContent` **resolve** (return), so the caller editors' catch-only resets never run — `ContentEditor.save` (278→ catch 279–282) and `EditReferralModal.submit` (498 → catch 511–514) leave their local `saving` true and the editor mounted. Parent close-after-success calls (`setEditing(null)` :909, `setContentOpen(null)` :967/:1020) are correctly *not* reached, and `handleAdminUnauthorized` immediately assigns `/admin/login` (adminAuth.ts:13), so this is a transient cosmetic state, not a false-success. | **FIXED** |
| 2 | Applications modal close gating / Escape leak | `ShortlistModal` gating is Cycle3 §2 #2 verbatim: `handleClose = () => { if (!submitting) onClose(); }` (Applications.tsx:1377–1379) wired to overlay (1408), X (1422), and Cancel (1497); `handleSubmit` early-returns while submitting (1383), submit button `disabled={submitting}` (1504), `finally` resets `submitting` (1402–1404). Parent flow intact: `handleStatusChange` returns `false` on 401 (294–297) and in catch (345–347), `true` on success (344); closes only on success: `if (await handleStatusChange(...)) setShortlistApp(null)` (882–884). **No modal-owned Escape leak:** grep for `Escape\|keydown` in Applications.tsx = **0 hits**, and grep across `pages/Admin/` finds `Escape` only in AdminLayout.tsx (163) — no modal registers its own keydown, so Escape cannot dismiss the ShortlistModal mid-submit (or at all); entered delay/notify survive a failed PATCH exactly as Cycle3 item 4 required. The remaining Escape path is the *global* AdminLayout listener firing behind the modal — see item 5. Nits: X/Cancel (1422, 1495–1501) are handler-gated but not `disabled` while submitting (click is a no-op, still focusable/clickable affordance). `ApplicationModal` (detail view, overlay/X at 978/985) still uses raw `onClose` — unchanged and out of the Cycle3 #2 scope (it has no async-submit state to protect). | **FIXED** (modal-owned paths); cross-component Escape residue in item 5 |
| 3 | CampaignsAdmin placeholder label / `jobsLoaded` on failure | Flag added exactly as Cycle3 §2 #4 prescribed: `jobsLoaded` state init `false` (CampaignsAdmin.tsx:431), prop plumbed parent → editor at :694 → param/type :159/:165. Sole setter is :457 (`setJobsLoaded(true)`), executed only after `setJobs(...)` (:456) inside the try in `loadJobs` (452–461); the catch (:458–460) is a no-op that leaves the flag `false` and `jobs` as `[]`. Label ternary at :344: `jobsLoaded ? "hidden or removed role" : "current destination"` (placeholder condition :341–346 unchanged; seed :176 → submit `jobSlug: form.jobSlug \|\| null` :221 round-trip preserved). **Failure correctness verified against `adminFetch`** (adminApi.ts:35–43): 401 throws after redirect, any `!res.ok` throws, network rejection throws, and a `res.json()` parse throw (:455) also lands in catch — in every failure mode the flag stays `false`, so the label honestly reads "(current destination)" instead of falsely claiming hidden. On success the jobs list is filtered to active (`isActive !== false`, :456), so "hidden or removed role" is the accurate disjunction for a loaded-but-absent slug. Two limits, neither a correctness break: (a) failed and still-loading are indistinguishable (both "current destination"; `loadJobs` runs once on mount :468 with no retry) — conservative and correct, just inexpressive; (b) a hypothetical 200 with a malformed envelope (`data.jobs` undefined) would flip the flag with `[]` via `?? []` (:456) and mislabel — the server contract returns the array (verified Cycle3 item 3), so this is a theoretical nit only. | **FIXED** |
| 4 | MailAdmin `hasMore` / dead branch | `pickerHasMore` unchanged and still correct (MailAdmin.tsx:772–796): referrals gated off (:779), server `totalPages` compared first (:785–789), fallbacks compare raw pre-email-filter counts (:790–795); both callers pass raw counts (initial `received` :843–854, load-more `nextReceived` :896–901); button renders only when `hasMore` (:993). Dead branch removed exactly as Cycle3 §2 #5 prescribed: `loadMore` now opens with `if (source !== "contacts") return;` (:868–869), the request URL (:874) is therefore only ever built for contacts, and rows are read as `data.contacts` (:883) with no referrals ternary. The 401 guard inside `loadMore` (877–880) returns inside try so `finally` (:905–907) still resets `loadingMore`; the initial-fetch 401 guard (:833–836) is likewise intact. No behaviour change beyond deleting the unreachable path. | **FIXED** |
| 5 | AdminLayout Escape — desktop parity (H9) | Parity achieved: the effect (AdminLayout.tsx:158–170) now registers whenever `navOpen` is true, with **no `isNarrow` gate or early return** and deps `[navOpen]` only; `Escape` → `setNavOpen(false)` + refocus toggle (163–165), listener cleaned up (168–169). This is now the `SiteLayout.tsx:107–119` pattern verbatim (`mobileOpen` → `navOpen`). Desktop is covered by construction: `navOpen` defaults to `true` on non-narrow viewports (137–141), so the listener is live on desktop by default; toggle carries the ref (142/196) with `aria-expanded`/`aria-controls`/label (200–204). **Residue (Cycle3 §2 #3, not applied):** there is still no modal guard — no `closest(".modal-overlay")` check in the handler and no modal-owned Escape handler anywhere in `Admin/` (§2 above) to stop it. Escape pressed while *any* admin modal is open (ShortlistModal :1408, MailAdmin PickerModal :929, CampaignEditor :242, ApplicationModal :978, referral editors) therefore leaks through: the modal stays open (no handler closes it — safe for entered data, including mid-submit), but the nav collapses behind the overlay and focus is moved to the topbar toggle underneath it. Pre-H9 this leak was narrow-only; removing the gate widened it to all widths, which is parity working as prescribed with the modal exception still missing. The same handler also fires for Escape in non-modal filter inputs (collapses nav, steals focus) — a guard keyed on target-in-modal only fixes the modal case (§2 #1 note). | **FIXED (parity)**; modal leak STILL PRESENT |

## 2. FIXABLE_NOW — remaining exact edits (not applied; read-only cycle)

1. **AdminLayout Escape vs open modals (the only substantive residue;
   Cycle3 §2 #3).** In the keydown handler (AdminLayout.tsx:162–166), return
   early while a modal is open, before the Escape branch, e.g.:
   `if ((event.target as HTMLElement)?.closest?.(".modal-overlay")) return;`
   Stronger variant that also covers focus resting outside the modal
   (`<body>` target): `if (document.querySelector(".modal-overlay")) return;`
   Either form stops Escape from collapsing the nav behind a modal and
   moving focus to the toggle under the overlay, at all viewport widths.
   (Giving modals their own Escape-to-close, gated on `submitting` where
   applicable, is a separate product decision — not prescribed here.)
2. **Applications: disable X/Cancel while submitting (cosmetic).** Add
   `disabled={submitting}` to the X button (:1422) and Cancel button
   (:1495–1501). The click handler already no-ops via `handleClose`
   (:1377–1379); this only removes the misleading clickable affordance.
   No behaviour change.
3. **ReferralsAdmin caller editors: reset `saving` on the 401-resolve path
   (cosmetic, optional).** `ContentEditor.save` (ReferralsAdmin.tsx:273–283),
   `ContentEditor.reset` (:285–296), and `EditReferralModal.submit`
   (:493–515) reset their flags (`setSaving`/`setResetting`) only in
   `catch`, but the parent handlers resolve (return) on 401 after
   `handleAdminUnauthorized()` fires the redirect. Moving the resets into
   `finally` blocks would clear the spinner during the navigation hand-off.
   No data risk either way — on 401 nothing is closed as if saved
   (:909/:967/:1020 not reached).
4. **CampaignsAdmin: distinguish load-failed from still-loading, and guard
   the envelope (optional nit).** Optionally set a `jobsError` flag in the
   `loadJobs` catch (:458–460) so the placeholder (:344) can say
   "(destination unavailable — could not load roles)" instead of the
   generic "current destination", and/or require `Array.isArray(data.jobs)`
   before `setJobsLoaded(true)` (:456–457) so a malformed 200 cannot flip
   the flag. Payload/round-trip are already correct; label-only change.

No further edits are needed for items 1–4: ReferralsAdmin guards, ShortlistModal
gating, the `jobsLoaded` flag placement, and the MailAdmin dead-branch removal
all match their Cycle3 prescriptions at the cited lines.

## 3. Method & limits

Static re-verification only, per AGENTS.md constraints (no build, typecheck,
live API calls, mail, or deploys in this cycle). Positive claims are traced
to the lines quoted above; quantitative claims come from executed greps:
ReferralsAdmin `fetch(` = 12 vs `isUnauthorized(` = 12 calls / 11 blocks /
11 `handleAdminUnauthorized()` (one dual block covers two fetches);
`Escape|keydown` in Applications.tsx = 0 and in all of `pages/Admin/` only
AdminLayout.tsx:162–169; `setJobsLoaded` has exactly one setter call
(CampaignsAdmin.tsx:457); `jobsLoaded` failure behaviour was verified
against `adminFetch`'s throw-on-401/!ok contract (adminApi.ts:35–43), not
assumed. Runtime behaviour (focus landing under an overlay, disabled-button
affordances, redirect timing) is inferred from handler/component code, not
observed in a browser. Cycle3 §2 #6 (`referrals.ts` upgrade cost) and #7
(ContactsAdmin Suspense fallback) were outside this cycle's five named
bullets and were not re-inspected.
