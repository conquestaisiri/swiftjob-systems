# C8.02 — CareersPage + JobPage (search, filters, saved jobs, sections, sticky apply, related, states, i18n)

**Verdict: CONDITIONAL PASS for anonymous browsing/apply; FAIL for the signed-in saved-jobs promise until CJ-01/CJ-02 are fixed.**
The happy path works by code: instant client-side search/filter over the full catalogue, a real
`#apply` anchor, guarded related-roles rendering, distinct empty-state copy, and a new i18n layer
whose section headings/buttons now switch same-tab. But the account sync behind the Save buttons
is unreliable in the exact flows it exists for (SPA sign-in, failed/unsave resurrections), the
pages' error states are effectively unreachable because the data layer masks failures, and on
mobile the only persistent Apply surface disappears below ~900px.

**Snapshot basis (read-only static audit, no build/browser/API/DB contacted):** HEAD `d359750`
plus the dirty working tree at audit time — `CareersPage.tsx`, `JobPage.tsx`, `lib/i18n.ts`
modified (448 insertions). The tree changed mid-audit (14:36, `job.hours/details/equal` keys and
headings added); findings below reflect the post-change tree, re-checked before writing.
Backend/deep-sync detail is owned by sibling `AUDIT/2026-12-14/C8_14_SAVEDJOBS.md`; the two
head-line sync defects (CJ-01, CJ-02) were reached independently here from the page side and
converge with C8_14.

Files read in full: `CareersPage.tsx` (639 lines), `JobPage.tsx` (1524), `lib/savedJobs.ts` (399),
`components/SavedJobsButton.tsx` (124), `lib/i18n.ts`, `lib/jobsApi.ts`; relevant ranges of
`lib/locale.ts`, `components/site/SiteLayout.tsx`, `LocaleSwitcher.tsx`, `lib/analyticsBridge.ts`,
`workers-api/src/index.ts` (jobs + saved-jobs routes), `repositories.ts`, `services/jobs.ts`,
migration `022_saved_jobs.sql`, and `index.css` (sticky/sidebar/card rules).

---

## 1. Careers search + filters

Working: query seeds from `?q=` (`CareersPage.tsx:139-141`, fed by LandingPage hero/popular-term
links), filters instantly in `useMemo` (`:187-216`), departments are derived dynamically from the
loaded catalogue (`:182-185`), selects are properly `<label htmlFor>`-bound (`:377-456`), the
clear-search button has an aria-label (`:345-353`), the Saved-only toggle exposes `aria-pressed`
(`:362-372`), and the debounced `job_search` event sends only query length + filter names, never
the query text (`:237-262` — good privacy posture). The grid renders **all** filtered jobs
(`:548-552`, no slice/load-more gate).

- **CJ-07 (Low-Med) — No URL/state persistence and thin search scope.** Typing never writes back
  to the URL (only the initial `?q=` read exists): refresh, share, and Back all drop query +
  all four dropdown filters + Saved-only. Search matches only title/department/summary
  (`:190-196`) — skills, tools, tags, and compensation are unsearchable, diacritics are not
  folded, and multi-word queries must appear verbatim in one field. The landing hero promises
  "Job title or keyword…", the careers field now just says "Search positions" (see §6).
- **CJ-07b (Low) — Filter a11y gaps.** The Filters toggle has no `aria-expanded`/`aria-controls`
  and the panel has no `id` (`:355-361,375`); active-filter indication is a bare dot span
  (`:360`) with no count or accessible name; the results count (`:484-496`) is not a live region,
  so filtering is silent to screen readers. The "Sorted by most recent" caption (`:495`) is true
  only because `GET /api/jobs` orders by `postedDate desc` (`repositories.ts:267-282`, no
  tie-breaker) — the page never sorts client-side, so the static-fallback path (`jobsApi.ts:19`)
  inherits raw array order behind the same caption.
- **CJ-07c (Low) — Analytics nuance:** with a landing `?q=`, `job_search` fires once when loading
  flips false even though the visitor typed nothing on this page (`:237-248`); harmless, but it
  inflates search counts from landing deep-links.

## 2. Save buttons, Saved-only, anon + signed-in sync

Surfaces: `SavedJobsButton` on every Careers card (`CareersPage.tsx:113-123`, sibling overlay —
correctly **outside** the card `<Link>`, so no invalid button-in-anchor nesting on this page) and
in the JobPage header (`JobPage.tsx:730`, the only save surface on that page). The button is a
native `<button type="button">` with `aria-pressed`, `data-saved`, and `stopPropagation` guard
(`SavedJobsButton.tsx:74-123`); state re-syncs same-tab and cross-tab via
`subscribeSavedJobs` (`savedJobs.ts:298-314`). Analytics is wired: toggle → `sj-job-saved` →
`analyticsBridge` → `job_save`/`job_unsave` (`App.tsx:198`). Anonymous storage is genuinely
robust: sanitize/dedupe/cap-200 (`savedJobs.ts:63-101`), corrupt/blocked storage degrades to an
in-memory copy instead of throwing (`:114-157`), and Saved-only re-filters on every change via
the page subscription (`CareersPage.tsx:148-158,203`).

Payload defects (page-visible consequences; mechanism detail in C8_14):

- **CJ-01 (High) — First signed-in sync is latched off.** `subscribeSavedJobs` sets
  `serverSyncStarted = true` on the first subscribe **even when anonymous**, then calls a sync
  that immediately returns for lack of a token (`savedJobs.ts:306-309,357-359`). Password login
  is an SPA navigation (`CandidateLogin.tsx:95-99`, `setLocation("/candidate")`, no reload), so a
  visitor who touched Careers/JobPage before signing in never gets the merge/migration until a
  full page reload: pre-login anonymous saves are not migrated up, and saves made on other
  devices do not appear — while the UI presents the local list as the account's. (Toggles made
  after login do sync individually via `syncToggleToServer`, which partially masks this.)
- **CJ-02 (High) — Server writes are fire-and-forget with no outcome check.** `syncToggleToServer`
  and the migration loop never inspect `res.ok` (`savedJobs.ts:333-355,374-387`): a failed unsave
  (offline/401/500) leaves the server row intact, so the next successful sync re-merges it and
  the job **magically resurrects**; a failed save survives only if a later reload re-runs the
  migration the CJ-01 latch may suppress. Rapid save→unsave toggles also race two unordered
  async POST/DELETE calls. The comment "a later sync will retry" (`:385`) is false within a
  session because of the latch.
- **CJ-03 (Med) — One unscoped local list across accounts/devices.** All accounts on a browser
  share `sj-saved-jobs-v1`; no logout/401 path clears it (`clearSavedJobs` has zero callers in
  `src/`; logout sites only remove `candidate_token`, JobPage's profile 401 at `:312-315`
  dispatches `candidate-session-change` for the nav but nothing resets saved-jobs state). On a
  shared machine the next account inherits the previous account's local saves as its own button
  states — and if CJ-01's latch ever lets a sync through, migrates them into the wrong account.
  An expired token is worse silently: sync returns on `!res.ok` (`:364`) and local saves keep
  presenting as synced account saves.
- **CJ-08 (Low) — Card overlay collision.** The card save button is inline-positioned
  `right:24; bottom:15` over the card's CTA line (`CareersPage.tsx:113-123`), while the CTA text
  and header arrow are `opacity:0` until hover (`index.css:2057-2065,2111-2125`). On hover the
  "View position" text runs underneath the pill; keyboard/touch users never see the CTA affordance
  at all (mitigated only by the link's aria-label, which is itself untranslated — §6). The
  200-item cap also drops the oldest save silently (`savedJobs.ts:209`).
- **CJ-09a (Low) — Saved-only empty-state edge.** The "no saved jobs yet" branch keys off
  `savedSlugs.size === 0` (`CareersPage.tsx:509`), i.e. raw stored slugs including orphans whose
  jobs are hidden/expired/deleted (the server accepts any slug, `index.ts:3529-3548`). If every
  saved job is unpublished or filtered out, the user lands in the generic branch instead of being
  told their saved roles are no longer listed. The empty-saved branch also ignores active
  query/dropdown filters — its "Show all positions" button clears only Saved-only (`:517-524`).

Stale-docs hazard (**CJ-14, Low**): `savedJobs.ts:1-26` still claims "Frontend-only… no
account/backend sync yet" and "`job_save` is not in CLIENT_EVENT_NAMES yet", and
`SavedJobsButton.tsx:11-55` claims frontend-only storage and a button inside an `<a>` — all three
statements are now false (sync at `savedJobs.ts:316-391`, sibling placement, bridge in
`analyticsBridge.ts`, names in `tracking.ts:272-273`). Maintainers will be misled in exactly the
files CJ-01/CJ-02 must be fixed in.

## 3. JobPage sections + sticky apply

Sections (left column, `:753-918`): About → Responsibilities → Required → Preferred → Skills →
Software & tools → What we offer → Working hours → Employment details → Hiring process → Related
→ Equal opportunity. Heading order/levels are sane (single `h1`, `h2` sections, sidebar `h3`).

- **CJ-10 (Low) — Unguarded empty sections; tripled meta.** Every list section maps without a
  length guard (unlike Related, which checks `length > 0` at `:887`): an admin-created role with
  empty `preferredQualifications`/`skills`/`softwareTools`/`benefits`/`hiringProcess` renders
  bare headings — possible by construction (`toList()` returns `[]`, `workers-api/.../jobs.ts:31-44,384-389`)
  and enrichment only substitutes boilerplate for overview/responsibilities/required
  (`shared/role-content.ts:311-321`). Employment type/arrangement/experience/compensation render
  three times (header meta `:707-721`, sidebar `:926-956`, details grid `:849-871`), and the
  referral reward three times (`:722-726,756-761,866-869`). Hiring steps print `0{i+1}` (`:879`),
  which degrades past step 9.
- **CJ-04 (Med) — Sticky apply vanishes on mobile.** Desktop gets a real sticky sidebar
  (`index.css:2404-2407`, `top:100px` under the fixed 64px nav). At ≤900px the sidebar becomes
  `position:static` (`index.css:3308-3314`) and — DOM order being detail-sections first, sidebar
  last — the Apply button sits **after** all ten sections on mobile. The shared
  `.sj-sticky-mobile-cta` bottom bar exists (`index.css:10391-10410`) but is only used by
  CampaignLanding, not here. The sticky card also has no Save button (save lives only in the
  scrolling header, `:730`), so the persistent surface can't save.
- **CJ-12 (Low) — Apply mechanics keep focus behind.** Both Apply anchors (`:731-733`, `:958-964`)
  smooth-scroll via `scrollToForm` (`:641-654`) — deep-linkable `#apply` with native fallback for
  modified clicks is genuinely good — but focus is never moved to the form heading/first field, so
  keyboard/screen-reader users scroll visually while Tab order restarts at the header button.
  There is also no `scroll-margin-top` for `#apply`; the only thing keeping the form heading clear
  of the fixed nav is the section's 60px top padding.

## 4. Related roles

Mechanism (`JobPage.tsx:268-295,886-903`): second full `fetchJobs()` (uncached — the page already
fetched the catalogue shape for one slug), same-department, exclude self, `slice(0,3)`, silently
hidden on any failure or when the department is a singleton. Heading is correctly
`aria-labelledby`-linked and now translated.

- **CJ-11 (Low) — Thin and attribution-losing.** "Related" is just API order (most-recent-first),
  not ranked by skill/level overlap; rows are bare title links with no department/compensation/
  posted meta to choose by and no Save button. Links drop the incoming `?ref=`/`?campaign=`
  attribution that the card links carefully preserve (`CareersPage.tsx:57-69` vs
  `JobPage.tsx:896`). Placement before the Equal-opportunity boilerplate buries discovery below
  nine sections.
- **CJ-13 (Low, needs product call) — Draft carries across related navigation.** Slug change
  resets only `roleAnswers` (`:243-245`); `form`, `resumeFile`, errors, and `submissionKeyRef`
  persist when a related-role click swaps JobPage→JobPage in the same mount. Server idempotency
  scoping for the reused key was not verified in this audit — flagged, not asserted.

## 5. Empty / error / loading states

Careers has three well-separated empties (`:498-545`: catalogue-empty, saved-empty, no-match) and
a loading branch; JobPage has loading (`:455-473`) and not-found (`:475-497`) with a thoughtful
soft-404 `noindex` effect (`:438-453`).

- **CJ-05 (Med) — The error states are unreachable; failures are masked as content.** `fetchJobs()`
  never rejects — every failure path returns the static `JOBS` fallback (`jobsApi.ts:10-21`) — so
  Careers' `loadError` branch (`:476-481`) is dead code, and a real API outage silently renders a
  possibly-stale catalogue (with the hero briefly showing "0 open positions" during load,
  `:286-288`). `fetchJobBySlug()` likewise never rejects (`jobsApi.ts:23-37`): its `catch` in
  JobPage is dead, the `loadError` string in the not-found copy (`:487`) essentially never
  surfaces, and an API-only (non-static) role during an outage resolves to `null` → "Position not
  found" **plus** the noindex treatment — a real, live role is presented as a dead link.
  Neither error surface offers a Retry; the not-found branch's only acti
...[truncated 8184 chars]