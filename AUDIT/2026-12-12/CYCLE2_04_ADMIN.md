# Cycle 2 (C2-04) — Admin Contracts Re-Verification After F9 Fixes (READ-ONLY)

Date: 2026-12-12 · Scope: re-verify CYCLE1_V4_ADMIN.md FIXABLE_NOW items F1–F8
against the current tree, plus the two service-layer items named for this cycle
(`services/referrals.ts` list forwarding — C1 F6 — and the `companyBody`
migration rule in `OLD_TO_NEW_CONTENT`). Files inspected in full sections:
`JobsAdmin.tsx`, `Applications.tsx`, `ImportModal.tsx`, `CampaignsAdmin.tsx`,
`MailAdmin.tsx`, `ReferralsAdmin.tsx`, `workers-api/src/services/referrals.ts`,
`workers-api/src/repositories.ts` (footprint + content-upgrade sections),
`workers-api/src/index.ts` (referrals/contacts endpoints, content callers),
`shared/application-questions.ts` (normalizer). No code edits, deploys,
migrations, or live API calls; the only file written is this report. All eight
target files show as modified in the dirty working tree (`git status`), i.e.
the F9 batch is uncommitted.

## Verdict

**PASS with residues — F1–F8 are all correctly applied; no regressions found.**
Every F-item matches the C1-prescribed edit (in two cases verbatim). Remaining
issues are small and were either already noted as out-of-scope in C1 §4
(server-side referrals pagination, Jobs editor seeding effective questions) or
are new minor residues of the fixes themselves (contacts `hasMore` counting,
a `companyBody` migration trigger gap, one unguarded 401 in ImportModal).
Exact remaining edits are in §2 FIXABLE_NOW.

## 1. Per-item verification table

| # | C1 item | Current evidence | Verdict |
|---|---|---|---|
| F1 | JobsAdmin toggle sends `applicationQuestions` as string → always 400 | `toggleActive` now converts after the `LIST_FIELDS` loop, before flipping `isActive`: `payload.applicationQuestions = String(...).split(/\r?\n/).map((prompt, i) => ({id:`custom-${i+1}`, prompt: prompt.trim(), required:true})).filter(q => q.prompt)` (JobsAdmin.tsx:653–656), identical to the editor conversion (159–163) and to the C1 prescription. `toForm` still joins prompts with `\n` (69–70), so the round-trip now yields the array-of-objects shape `normalizeApplicationQuestionOverrides` demands (application-questions.ts:168–204; ids match its regex, ≤6 items, 8–240 chars — effective prompts were already verified ≤240 in C1). Pre-existing design note unchanged: toggling freezes effective (merged-default) questions as `custom-*` overrides, same as an editor save; exposing raw overrides remains the §4 backend item. | **FIXED** |
| F2 | CampaignsAdmin destination picker offers hidden jobs | `loadJobs` filters actives: `setJobs((data.jobs ?? []).filter((j: { isActive?: boolean }) => j.isActive !== false))` (CampaignsAdmin.tsx:447) — the cast variant C1 allowed (`AdminJobOption` at 34–38 still has no `isActive` field; harmless). Minor residue: a campaign already saved against a now-hidden slug keeps `form.jobSlug` (seeded 174, sent 219) but the `<select>` (337–345) has no matching option, so it displays blank while silently preserving the hidden slug on save; the list Destination cell falls back to raw slug text (600–601). Display-only; see FIXABLE_NOW #4. | **FIXED** (cosmetic edge) |
| F3 | ImportModal paste maps cols 3–5 to referredBy/jobTitle/meetingUrl, dropped by payload | `parsePasted` now pushes `{fullName, email, phone: vals[2], address: vals[3], zipCode: vals[4]}` (ImportModal.tsx:206–212), and `importRows` sends exactly `{fullName,email,phone,address,zipCode}` (327–333) — C1 prescription verbatim. Residues (C1 §2.7 minors, not part of F3): import POST still has no 401 guard (343–344 throw generic `data.error`); `applyRows` dead code remains (251–263); preview still renders a `jobTitle` fragment (472) that paste rows never set (file-import rows can). | **FIXED** (minors remain, FIXABLE_NOW #3) |
| F4a | Shortlist modal closes before PATCH settles; `submitting` never reset | All three sub-edits present: `handleStatusChange` returns `true` on success (Applications.tsx:344), `false` in catch (347) and on 401 (296); parent `onConfirm` is async and closes only on success — `if (await handleStatusChange(...)) setShortlistApp(null)` (881–885); modal types `onConfirm` as returning `Promise<void>` (1364–1367), `await`s it in try/finally resetting `setSubmitting(false)` (1391–1399). Failed PATCH now leaves the modal open with the entered delay/notify intact. | **FIXED** |
| F4b | 401 handling missing on status PATCH / DELETE / resume download | Guards added at all three: PATCH `if (res.status === 401) { handleAdminUnauthorized(); return false; }` (294–297), DELETE (370–373), resume (958–961; `finally` still resets `downloading` at 972–974). Scripted sweep of all 6 fetches in the file (220 list, 262 PATCH, 366 DELETE, 389 timeline, 921 assessment, 952 resume): every one now checks 401. | **FIXED** |
| F5 | MailAdmin picker initial fetch ignores non-OK (500 renders as empty list) | `.then` now: 401 branch (798–801), then `if (!res.ok) throw new Error("Failed to load list")` (802), whose rejection lands in `.catch` → `setError("Failed to load list")` rendered as an alert (822–824, 922–927) instead of the empty state. `loadMore` likewise checks `res.ok` (845). Verbatim C1 one-liner. | **FIXED** |
| — | MailAdmin picker pagination assumption (referrals endpoint has none) | Frontend now stops pretending: initial referrals fetch sends no page/limit (MailAdmin.tsx:792, with explanatory comment 788–790) and `hasMore` is hard-gated to contacts in both initial-load (817–820) and load-more (861–864) paths; the "Load more" button renders only when `hasMore` (955), so the referrals `?page=` construction in `loadMore` (838) is unreachable dead code. Server side unchanged and correctly no longer promised by the UI: `GET /api/admin/referrals` reads only status/search/footprint (index.ts:3814–3819) and `referralService.list` returns the full table + `total`, no `pagination` key — still unbounded (C1 §4 backend item). New minor flaw in the contacts path: `hasMore` compares email-filtered `mapped.length`/`next.length` against `pagination.total`, but the server `total` is `countAll` over *all* contacts (index.ts:4202, 4230–4234) while the picker drops email-less rows (MailAdmin.tsx:809). If any contact lacks an email, `hasMore` stays true past the last page and "Load more" fetches empty pages forever. Server already returns `totalPages` (4234) — use it (FIXABLE_NOW #2). | **FIXED (UI honesty)**; server pagination still open (§3); contacts `hasMore` residue |
| F6 | Referral list drops status/search when footprint filter present | `referralService.list` now forwards both: `listWithFootprint(opts.footprint, { status: opts.status, search: opts.search })` (services/referrals.ts:320–323) — C1 one-liner verbatim. Repository applies them AND-combined with the footprint condition (repositories.ts:742–759, conditions built before the footprint switch at 785ff). Non-footprint path passes full `opts` plus `countAll(opts)` (326–328), so status/search/total stay consistent on both branches. | **FIXED** |
| F7 | ReferralsAdmin single-row delete has no 401 check | `deleteReferral` now checks `isUnauthorized(res)` → `handleAdminUnauthorized()` before the `!res.ok` throw (ReferralsAdmin.tsx:846–850), helper already imported (20). Bonus: bulk delete got the same guard (874–877) — C1 only required the single-row fix. | **FIXED** |
| F8 | Dead "Device gate" content tab (8 `gate*` fields consumed by nothing) | Removal complete in the admin UI: no `gate*` keys anywhere in `CONTENT_FIELDS` (91–213; grep for `gateTitle|gateBody|gateBlock` across the repo: no matches), `TABS = ["Page","CTA & Support","Email"]` (215), group union (86) no longer includes `"Device gate"`. Zero consumers of `device-gate`/`gate[A-Z]` classes in any page (grep over `src/pages`: no matches). Residues are cosmetic only: dead CSS `.device-gate-box/-laptop/-url` at index.css:6348–6389 (under a misleading comment at 6308), an unused `"Next step"` member left in the group union (86 — no field or tab uses it; type-only), and any previously saved `gate*` DB keys remain inert (consistent with C1 F8's own note). | **FIXED** (dead CSS residue, FIXABLE_NOW #5) |
| — | `companyBody` migration rule (`OLD_TO_NEW_CONTENT`, services/referrals.ts) | Rule is sound and exactly as designed: new default copy at referrals.ts:28; `companyBody` entry (76–82) lists two exact legacy variants → `next: DEFAULT_REFERRAL_CONTENT.companyBody`; `getContent()` (465–472) runs `seedContentIfAbsent` then `upgradeContentAll(OLD_TO_NEW_CONTENT)` then reads; repository upgrade is exact-match only — `UPDATE … WHERE key = ? AND body = <oldVariant>` per variant (repositories.ts:955–974) — so admin-authored copy can never be overwritten, and a whitespace-drifted stored value simply fails safe (stays as-is, no corruption). One trigger gap: `getContentForReferral` (479–483) reads `referralRepository.getContent()` directly, bypassing seed+upgrade. The public referral page (`GET /api/referrals/:code`, index.ts:3326) and referral emails (referrals.ts:564, 701) go through it, so legacy `companyBody` can be served/sent until some other path happens to call `getContent()` first (public-stats 885, admin content 3846 — in practice likely soon, but not guaranteed). Per-referral overrides still win via the spread at 482 either way. | **RULE CORRECT; trigger gap** (FIXABLE_NOW #1) |

## 2. FIXABLE_NOW — remaining exact edits (not applied; read-only cycle)

1. **`companyBody` migration trigger (one line, server).** In
   `workers-api/src/services/referrals.ts:480`, change
   `const global = await referralRepository.getContent();` inside
   `getContentForReferral` to `const global = await this.getContent();`
   (object-literal `this` is already used for `this.getSendStatus()` at :518).
   `getContent()` seeds-if-absent + runs the exact-match upgrade before
   reading, so the public page and emails can no longer serve legacy defaults
   merely because no admin/settings fetch happened first. Overrides merge
   unchanged (:482).
2. **MailAdmin contacts `hasMore` (frontend, small).** In both spots
   (MailAdmin.tsx:817–820 and 861–864) replace the length comparison with the
   server's page count: `source === "contacts" && page < Number(data.pagination?.totalPages ?? 1)`
   (initial load: page is 1; load-more: current `page + 1`). `totalPages` is
   already returned (index.ts:4234). Fixes the endless "Load more" when some
   contacts have no email. Optionally delete the now-dead referrals branch in
   `loadMore` (:838 always appends `?page=…` for a source that can never reach it).
3. **ImportModal import-POST 401 guard (frontend, small).** Still missing at
   ImportModal.tsx:343–344 (C1 §2.7 minor, outside F3's scope). Add
   `isUnauthorized`/`handleAdminUnauthorized` imports (mirroring
   ReferralsAdmin.tsx:20) and, after the fetch:
   `if (isUnauthorized(res)) { handleAdminUnauthorized(); return; }`
   before `const data = await res.json();` — note the current code parses
   `data` before checking `res.ok` (:343–344), so keep the guard ahead of both.
4. **CampaignsAdmin hidden-destination display (cosmetic, optional).** In the
   Destination `<select>` (CampaignsAdmin.tsx:337–345), when `form.jobSlug`
   is non-empty and not among `jobs`, render a disabled placeholder option
   (`<option value={form.jobSlug} disabled>{form.jobSlug} (hidden)</option>`)
   so the preserved value is visible instead of a blank select. Form state
   already round-trips the slug (174, 219); no payload change.
5. **Dead device-gate CSS (cosmetic).** Delete `.device-gate-box`,
   `.device-gate-box svg`, `.device-gate-laptop`, `.device-gate-laptop svg`,
   `.device-gate-url`, `.device-gate-url code` (index.css:6348–6389) and fix
   the section comment at :6308 (`/* Referral page: referred-by + device gate */`
   → drop "+ device gate"; `.referral-referred-by` at 6309 stays). Verified
   zero consumers under `src/pages`. Optionally also drop the unused
   `"Next step"` union member (ReferralsAdmin.tsx:86) — type-only, no runtime effect.

## 3. Not fixable from the frontend alone (unchanged from C1 §4)

- **Referrals list pagination (server).** `GET /api/admin/referrals`
  (index.ts:3814–3827) still ignores `page`/`limit` and returns the full
  table; the UI no longer promises pagination for referrals (F5-row above),
  but the unbounded response remains until the endpoint paginates.
- **Jobs editor seeds effective questions.** `presentJob` merges defaults, so
  editor saves and live/hide toggles freeze defaults as `custom-*` overrides.
  Needs the admin API to expose raw stored overrides (e.g. an
  `applicationQuestionOverrides` field) — F1 fixed the 400, not this.
- **Unused admin endpoints** (`POST /api/admin/referrals` index.ts:3961,
  `DELETE /api/admin/referrals` clear-all :4316, `GET /api/admin/jobs/:id`):
  still reachable only by direct API calls; build UI or retire routes.

## 4. Method & limits

Static re-verification only: each C1 F-item traced to its current lines in
the modified files (quoted above), negative claims (no `gate*` keys, no
`device-gate` page consumers, all-green 401 sweep in Applications) established
by grep over the relevant trees, and the `companyBody` rule read end-to-end
(default → old-variant map → service `getContent` → repository exact-match
UPDATE → all callers in index.ts). `git status --porcelain` confirms all eight
target files are modified-uncommitted, consistent with an applied-but-uncommitted
F9 batch. No build, typecheck, or live requests were run in this cycle (per
AGENTS.md constraints on production/data/email actions); runtime behaviour is
verified from handler/service code, not observed.
