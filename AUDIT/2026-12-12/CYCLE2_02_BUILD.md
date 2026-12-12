# Cycle 2 · C2-02 — Re-verification: frontend build, routes, loading (READ-ONLY)

Date: 2026-12-12 · Scope: re-verify Cycle 1 (`CYCLE1_V2_BUILD_ROUTES.md`) fixes in
`artifacts/swiftjob-systems`: encoding check, frontend typecheck, production build,
`RouteErrorBoundary`, nested `Suspense`/shell behaviour, route resolution and
shadowing, chunk warnings, stray `.js` shadow files in `shared/`.
Method: read Cycle 1 report + `src/App.tsx` in full; grepped every route/export;
inspected installed wouter 3.10.0 `Switch` source; ran the three commands below.
No source code was edited. Side effects: `dist/` regenerated (allowed), the
build's `prebuild` rewrote `public/sitemap.xml` (see end), and this file.

## Verdict

**PASS WITH FINDINGS.** Encoding, typecheck, and production build are all green.
Both Cycle 1 P1s are fixed in source (P1-1 magic-link token no longer reaches
analytics — in fact stronger than prescribed; P1-2 `RouteErrorBoundary` present
and correctly placed around the lone `Suspense`). All routes that actually exist
in source resolve with no shadowing. No P0, no remaining P1 in this scope.

**Load-bearing discrepancy — "31 routes" is not corroborated.** The brief asked
to verify "all 31 routes resolve". The source defines **29** `Route` elements
(28 pathed + 1 catch-all) in `src/App.tsx:224-301`, and repo-wide greps find no
other routes (see "Route count" below). The verified statement is therefore
**29/29 resolve**, not 31. The most plausible arithmetic is 29 + the 2 bare
redirects prescribed as Cycle 1 F6 — but F6 was **not** applied (no `Redirect`
import, no bare `/careers/category` or `/careers/apply` routes), so those 2 do
not exist to resolve. Parent sign-off should use the 29 figure or first land F6.

| Check | Result |
|---|---|
| `node scripts/check-encoding.mjs` | ✅ PASS — "Encoding check passed: no mojibake or BOM found." (Cycle 1: BOMs present, message lacked "or BOM") |
| `pnpm --filter @workspace/swiftjob-systems run typecheck` | ✅ PASS — silent exit 0 (`tsc -p tsconfig.json --noEmit`) |
| `pnpm --filter @workspace/swiftjob-systems run build` | ✅ PASS — built in 14.73s, 2128 modules, 47 JS chunks + 1 CSS (warnings below) |
| `RouteErrorBoundary` present + correct | ✅ Yes — `App.tsx:2,140-162,221,304`; also present in built `index-*.js` |
| Nested `Suspense` / shell persistence | ❌ Not fixed — still exactly **one** `Suspense` (`App.tsx:222`); `AdminLayout.tsx:258` renders children bare. Cycle 1 P2-2/F4 remains open |
| Routes resolve | ✅ 29/29 defined routes (28 pathed + catch-all); every lazy named export verified. **Not 31 — see discrepancy above** |
| Shadowing | ✅ None for defined routes (order + wouter exact-match). Bare `/careers/category` + `/careers/apply` still hit `JobPage` soft-404 |
| Stray `.js` shadows in `shared/` | ✅ Absent — `shared/` holds only 5 `.ts` files, 0 `.js` (recursive); also 0 `.js` under `src/` |

## Command transcripts (summary)

### 1. Encoding — `node scripts/check-encoding.mjs`

```
Encoding check passed: no mojibake or BOM found.
EXIT:0
```

Exit 0. The message itself changed since Cycle 1 ("no mojibake found."), now
also asserting no BOM. Independent byte check confirms Cycle 1 P2-5's 4 BOM
files are all clean now: `LandingPage.tsx` (25,958 B), `CampaignLanding.tsx`
(7,371 B), `CandidateVerify.tsx` (5,743 B), `Admin/ReferralsAdmin.tsx`
(56,101 B) — `BOM=False` for all, plus `App.tsx` (11,747 B) and `main.tsx`.
Line endings were **not** normalized (F7 partial): `LandingPage.tsx` 716 CRLF /
0 LF-only, `index.css` 10,490 CRLF / 0, `index.html` 80 CRLF / 0, `CareersPage.tsx`
mixed 634 CRLF / 27 LF-only — vs `.gitattributes` `eol=lf`. Hygiene only; the
guard does not flag it and the build is unaffected.

### 2. Typecheck — `pnpm --filter @workspace/swiftjob-systems run typecheck`

```
$ tsc -p tsconfig.json --noEmit
EXIT:0
```

Silent exit 0, identical to Cycle 1. This proves every `lazy().then(m => …)`
named export in `App.tsx` exists (independently re-grepped below), all page
props contracts match (incl. the admin token render-prop pattern), and there
are no missing imports in the typed graph.

### 3. Production build — `pnpm --filter @workspace/swiftjob-systems run build`

```
$ node scripts/generate-sitemap.mjs
Sitemap: static mode (no API base configured); using src/data/jobs.ts only.
Generated sitemap with 100 URLs
$ vite build --config vite.config.ts
vite v7.3.6 building client environment for production...
src/components/ui/tooltip.tsx (2:0): Error when using sourcemap for reporting an error: Can't resolve original location of error.
✓ 2128 modules transformed.
dist/public/index.html                                        3.57 kB │ gzip:   0.93 kB
dist/public/assets/index-Dd39Cjec.css                         250.40 kB │ gzip:  44.83 kB
dist/public/assets/index-B0p5FYCT.js                          674.99 kB │ gzip: 175.83 kB
dist/public/assets/ContactsAdmin-V4OEZ-qG.js                  351.93 kB │ gzip: 119.97 kB
… (47 JS chunks total) …
(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks …
✓ built in 14.73s
EXIT:0
```

(Cycle 1 comparison: 19.27s, same 2128 modules; timing diff is machine
variance. `dist/public/assets` verified on disk: 47 JS + 1 CSS = 48 files.)

**Chunk warnings — complete list (2 real, 1 noise, 1 unchanged heavyweight):**

1. **>500 kB entry chunk (real, unchanged signal):** `index-B0p5FYCT.js`
   674.99 kB │ gzip 175.83 kB (Cycle 1: 675.34 │ 175.08 — the added
   `RouteErrorBoundary` is negligible; drift is from other working-tree edits).
   `vite.config.ts:51-54` still has no `manualChunks` and no
   `chunkSizeWarningLimit` (F8 not applied; F5 lazy `AdminLayout` also not
   applied — `App.tsx:13` still eager).
2. **tooltip sourcemap (noise, identical to Cycle 1):**
   `tooltip.tsx (2:0): Error when using sourcemap … Can't resolve original
   location of error.` Build succeeds; vendored-shadcn quirk, no action.
3. **`ContactsAdmin` 351.93 kB │ gzip 119.97 kB — byte-identical problem to
   Cycle 1 (351.94 │ 119.97):** F3 was not applied. `ContactsAdmin.tsx:16`
   still statically imports `ImportModal`, whose `ImportModal.tsx:2` is
   `import * as XLSX from "xlsx"`, so `xlsx` still ships with the contacts page
   instead of loading on demand.
4. **Prebuild sitemap (informational, identical):** static/offline mode, 100
   URLs from `src/data/jobs.ts` only (verified `<loc>` count = 100 in
   `public/sitemap.xml`). Says nothing about the live sitemap.

Other chunk movements vs Cycle 1 are minor working-tree drift, none newsworthy:
CSS 250.40 │ 44.83 (was 249.54 │ 44.62); `CategoryLanding` grew 8.77 → 10.89 kB;
`Applications` 28.43 → 28.59; `ReferralsAdmin` 30.79 → 30.11; `JobsAdmin`
17.13 → 17.29; `MailAdmin` 19.43 → 19.59; `Legal` 15.32 → 15.34; `AssessmentPage`
32.30 → 32.35; `CandidateApplications` unchanged 23.86; `not-found` unchanged
1.52. Lazy split remains real (one chunk per route family) and `PrivacyPolicy`/
`TermsOfService` still share the single `Legal` chunk.

## RouteErrorBoundary — present and correct (Cycle 1 P1-2 / F2: FIXED)

Verified in `src/App.tsx`:

- **Import** (`:2`): `Component` and `type ReactNode` added to the react import,
  exactly as prescribed.
- **Class** (`:140-162`): `class RouteErrorBoundary extends Component<{children:
  ReactNode}, {failed: boolean}>` with `state = { failed: false }`,
  `static getDerivedStateFromError()` returning `{ failed: true }` (`:145-147` —
  correct static signature), and `render()` returning `props.children` while
  healthy, else a `role="alert"` panel: "Sorry - this page failed to load." plus
  a Reload button (`onClick={() => window.location.reload()}`, classes
  `button button-blue`). Both classes exist in CSS (`.button-blue` at
  `index.css:749` and later overrides; `.page-loading` at `:10230`), so the
  fallback is styled, not bare. The em-dash from the Cycle 1 snippet became an
  ASCII hyphen — harmless.
- **Placement** (`:221-304`): wraps the `Suspense` (`:222-303`) and therefore the
  whole `Switch` (`:223-302`), inside `WouterRouter` (`:219`) and the
  `QueryClientProvider`/`TooltipProvider`, so a rejected lazy chunk (network
  error / stale hash after redeploy) is caught during render instead of
  blanking `#root`. The string "failed to load" is present in the built
  `index-B0p5FYCT.js`, confirming it shipped.
- **Boundaries of coverage (minor caveats, not correctness defects):**
  `PageViewTracker` (`:220`) and `Toaster` (`:306`) sit *outside* the boundary,
  as do the providers — an error there still blanks the root (none is lazy, so
  acceptable). Event-handler/async errors are not caught by any React boundary.
  There is no `componentDidCatch` logging (failures are silent), and no
  reset-on-navigation: once `failed` is true the boundary stays mounted at `App`
  level, so browser back/forward or link clicks won't clear it without reload —
  mitigated by the explicit Reload button, which is the intended recovery. The
  wrapped block (`:222-303`) is also no longer indented relative to
  `:221/:304` — cosmetic only.

## Nested Suspense / shell behaviour — NOT fixed (Cycle 1 P2-2 / F4 still open)

Repo-wide `Suspense` search in `src/` returns exactly 4 hits: the import and
open/close tags in `App.tsx` (`:2,222,303`) and a CSS comment (`index.css:10228`).
`AdminLayout.tsx` does not import `Suspense` and renders children bare at `:258`
(`{typeof children === "function" ? children(token) : children}`). Consequence,
unchanged from Cycle 1: the single outer boundary still suspends the entire
`Switch`, so on any lazy navigation the page — including the eager `AdminLayout`
shell for `/admin/*` — unmounts behind the skeleton and remounts with
`navOpen`/`isNarrow` reset to breakpoint defaults (`AdminLayout.tsx:131-140`;
token survives because it is re-read from storage at `:124,142-144`). Public
pages likewise lose their per-page `SiteLayout` during chunk load. Chunks are
small and cached after first load, capping impact; this remains a P2 flash/
state-loss annoyance, not a correctness bug. The styled `RouteFallback`
(`App.tsx:122-136`, skeleton + progress bar + reduced-motion at
`index.css:10228-10286`) is unchanged and still genuinely styled.

## Route inventory — 29/29 resolve (brief's "31" refuted)

`grep "<Route"` over `src/` hits only `App.tsx` (plus one comment at
`CategoryLanding.tsx:193`); `grep "path="` hits only `App.tsx` route definitions
(plus an unrelated cookie string in `components/ui/sidebar.tsx:85`). There are
no routes defined anywhere else, so no hidden pair of routes exists to make 31.
Count in `App.tsx:224-301`: **28 pathed routes + 1 pathless catch-all = 29**
(Cycle 1 verified the same 29). All lazy named exports re-grepped and found;
the green typecheck additionally proves each `.then(m => ({default: m.X}))`
resolves. Installed wouter is still 3.10.0
(`node_modules/.pnpm/wouter@3.10.0_react@19.1.0`), `Switch` first-match with
`matchRoute(parser, path, location, element.props.nest)` (`src/index.js:331,
344-348`) — `nest` undefined on every route here ⇒ exact match by default.

| # | Path (App.tsx) | Component | Load | Export evidence |
|---|---|---|---|---|
| 1 | `/` (224) | `LandingPage` | eager | `LandingPage.tsx:72` |
| 2 | `/login` (225) | `CandidateLogin` | lazy | `CandidateLogin.tsx:18` |
| 3 | `/login/confirm` (226) | `CandidateVerify` | lazy | `CandidateVerify.tsx:7` |
| 4 | `/candidate/applications` (227-230) | `CandidateApplications` | lazy | `CandidateApplications.tsx:206` |
| 5 | `/candidate/profile` (231) | `CandidateProfile` | lazy | `CandidateProfile.tsx:23` |
| 6 | `/candidate/referrals` (232) | `CandidateReferrals` | lazy | `CandidateReferrals.tsx:19` |
| 7 | `/careers/apply/success` (233-236) | `ApplicationSuccess` | lazy | `ApplicationSuccess.tsx:39` |
| 8 | `/assessment` (237) | `AssessmentPage` | lazy | `AssessmentPage.tsx:67` |
| 9 | `/privacy` (238) | `PrivacyPolicy` | lazy (shared `Legal`) | `Legal.tsx:41` |
| 10 | `/terms` (239) | `TermsOfService` | lazy (shared `Legal`) | `Legal.tsx:289` |
| 11 | `/for-employers` (240) | `ForEmployers` → `m.ForEmployersPage` | lazy | `ForEmployers.tsx:92` |
| 12 | `/careers/category/:department` (241-244) | `CategoryLandingPage` | lazy | `CategoryLanding.tsx:202` |
| 13 | `/careers/:slug` (245) | `JobPage` | eager | `JobPage.tsx:197` |
| 14 | `/careers` (246) | `CareersPage` | eager | `CareersPage.tsx:127` |
| 15 | `/referral/:code` (247) | `ReferralPage` | lazy | `ReferralPage.tsx:64` |
| 16 | `/r/:code` (248) | `CandidateReferralLanding` | lazy | `CandidateReferralLanding.tsx:7` |
| 17 | `/campaign/:slug` (249) | `CampaignLanding` | lazy | `CampaignLanding.tsx:14` |
| 18 | `/admin/login` (250) | `AdminLogin` | lazy | `Admin/AdminLogin.tsx:7` |
| 19 | `/admin` (251-255) | `Overview` in eager `AdminLayout view="overview"` | lazy page | `Admin/Overview.tsx:59` (no props — static child correct) |
| 20 | `/admin/applications` (256-260) | `Applications` via `(token) => …` | lazy | `Admin/Applications.tsx:171 ({token})` |
| 21 | `/admin/referrals` (261-265) | `ReferralsAdmin` via token | lazy | `Admin/ReferralsAdmin.tsx:713 ({token})` |
| 22 | `/admin/candidate-referrals` (266-270) | `CandidateReferralRewardsAdmin` via token | lazy | `Admin/CandidateReferralRewardsAdmin.tsx:21 ({token})` |
| 23 | `/admin/contacts` (271-275) | `ContactsAdmin` via token | lazy | `Admin/ContactsAdmin.tsx:74 ({token})` |
| 24 | `/admin/jobs` (276-280) | `JobsAdmin` via token | lazy | `Admin/JobsAdmin.tsx:529 ({token})` |
| 25 | `/admin/mail` (281-285) | `MailAdmin` via token | lazy | `Admin/MailAdmin.tsx:101 ({token})` |
| 26 | `/admin/campaigns` (286-290) | `CampaignsAdmin` (static child) | lazy | `Admin/CampaignsAdmin.tsx:420` (no props — correct) |
| 27 | `/admin/activity` (291-295) | `ActivityAdmin` via token | lazy | `Admin/ActivityAdmin.tsx:79 ({token})` |
| 28 | `/admin/settings` (296-300) | `Settings` (static child) | lazy | `Admin/Settings.tsx:85` (no props — correct) |
| 29 | *(no path — catch-all)* (301) | `NotFound` | lazy default import | `not-found.tsx:5 export default function NotFound` |

(Line-number drift vs Cycle 1 — e.g. `LandingPage` 70→72, `ReferralsAdmin`
757→713, `CategoryLandingPage` 198→202 — is ordinary working-tree edit drift;
no export is missing.) Admin token contract unchanged and correct:
`AdminLayoutProps.children` is `ReactNode | ((token: string) => ReactNode)`
(`AdminLayout.tsx:118-121`), invoked at `:258`; the three no-token pages are
static children, the seven token pages render-props. `AdminLayout` itself is
still **eagerly** imported (`App.tsx:13`), so admin shell code still ships in
the entry chunk to public visitors (F5 not applied).

## Shadowing analysis

**No defined route is shadowed** — unchanged from Cycle 1, re-verified against
the installed wouter source:

1. **Order:** `/careers/category/:department` (`App.tsx:241-244`) precedes
   `/careers/:slug` (`:245`); `/careers/apply/success` (`:233-236`) precedes
   `:slug`; `/admin/login` (`:250`) precedes `/admin` (`:251`).
2. **Exact-by-default:** every route here leaves `nest` undefined, so wouter
   matches the full path exactly. `/admin` cannot capture `/admin/login`;
   `/careers/:slug` (single segment) cannot capture
   `/careers/category/<dept>` or bare `/careers`; `/login` cannot capture
   `/login/confirm`. First-match-wins therefore never misfires.

Residual edges unchanged (F6 not applied, no `Redirect` import at
`App.tsx:5-10`, and no compensating redirects in `public/_worker.js` — grepped,
zero hits): bare `/careers/category` and `/careers/apply` still match
`/careers/:slug` with slug `category`/`apply` and render `JobPage`'s "Position
not found" shell — a soft landing, not a crash, not a shadowed defined route.
Unknown multi-segment paths fall through to the catch-all (`:301`) as intended.

## Stray `.js` shadow files in `shared/` — absent ✅

`shared/` contains exactly five files, all TypeScript:
`application-questions.ts`, `application-questions.test.ts`,
`mail-recipients.test.ts`, `role-application-prompts.ts`, `role-content.ts`.
Recursive `*.js` search under `shared/`: **0 files** — no compiled shadow sits
next to any `.ts` source (in particular no `application-questions.js` /
`role-content.js` / `role-application-prompts.js` / `mail-recipients.js`).
For completeness, recursive `*.js` under `artifacts/swiftjob-systems/src/` is
also 0. (`artifacts/swiftjob-systems/public/_worker.js` is the pre-existing
hosting worker, not a `shared/` shadow, and is out of this check's scope.)

## Cycle 1 FIXABLE_NOW status (F1–F9)

| # | Cycle 1 item | Status in Cycle 2 source |
|---|---|---|
| F1 (P1-1) token in analytics `path` | **APPLIED, stronger than prescribed.** `PageViewTracker` (`App.tsx:168-180`) now sends pathname only: `location.split(/[?#]/)[0]` (`:173`), tracking `page_view` with `{ path: pathname }` (`:176`), deps `[location]` (`:177`). No query string — credential or otherwise — is persisted. Trade-off to note: harmless marketing params (`utm_*`/`ref`/campaign) are now also dropped from `page_view.path`; campaign attribution still exists via dedicated events (e.g. `campaignApi.ts:67`). Deliberate and documented at `App.tsx:164-167` |
| F2 (P1-2) route error boundary | **APPLIED** as prescribed (details above; minor caveats: no logging, no nav-reset) |
| F3 (P2-1) lazy `ImportModal`/`xlsx` | **NOT APPLIED** — `ContactsAdmin.tsx:16` static import; chunk unchanged at 351.93 kB |
| F4 (P2-2) nested `Suspense` in `AdminLayout` | **NOT APPLIED** — `:258` bare; single outer boundary only |
| F5 (P2-3) lazy `AdminLayout` | **NOT APPLIED** — still eager at `App.tsx:13` |
| F6 (P2-4) bare category/apply redirects | **NOT APPLIED** — no `Redirect` import; bare paths still soft-404 via `JobPage` |
| F7 (P2-5) BOM + line endings | **PARTIAL** — all 4 Cycle 1 BOMs stripped (encoding guard now asserts it); CRLF remains in `LandingPage.tsx`, `index.css`, `index.html`, and mixed in `CareersPage.tsx` |
| F8 (P2-3) `manualChunks` vendor split | **NOT APPLIED** — `vite.config.ts:51-54` unchanged (`outDir`/`emptyOutDir` only) |
| F9 (P2-6) `StrictMode` decision | **NOT APPLIED** — `main.tsx:10` still renders bare `<App />` |

## Findings

### P0 — none
No build/typecheck/encoding failure, no missing route or export, no shadowing
of a defined route, no credential-in-analytics path, no blank-root on chunk
failure (boundary present). Nothing here blocks a build.

### P1 — none remaining in this scope
Cycle 1's two P1s are both fixed and re-verified above (F1, F2).

### P2 (all carryovers from Cycle 1, re-confirmed with current evidence)

- **P2-1 · `ContactsAdmin`/`xlsx` chunk 351.93 kB (gzip 119.97).** Static import
  chain `ContactsAdmin.tsx:16` → `ImportModal.tsx:2`; modal renders only when
  `importingOpen` (`ContactsAdmin.tsx:582-600`). Fix: FIXABLE_NOW C2-F3.
- **P2-2 · Single `Suspense` boundary → shell flash on lazy navigation.**
  `App.tsx:222` only; `AdminLayout.tsx:258` bare. Fix: C2-F4.
- **P2-3 · Entry chunk 674.99 kB (gzip 175.83) >500 kB warning; eager
  `AdminLayout` contradicts lazy-admin intent.** `vite.config.ts:51-54` no
  `manualChunks`; `App.tsx:13` eager. Fix: C2-F5/C2-F8 (do not merely raise the
  warning limit).
- **P2-4 · Bare `/careers/category`, `/careers/apply` soft-404 via `JobPage`.**
  Fix: C2-F6 (which would also make the brief's "31 routes" literally true:
  29 + 2 redirects).
- **P2-5 · CRLF/mixed line endings against `eol=lf`** (BOM half of Cycle 1's
  P2-5 is fixed). Fix: C2-F7.
- **P2-6 · `main.tsx:10` still no `<StrictMode>`** while comments at
  `App.tsx:140`-era/`CandidateVerify.tsx` historically assumed it (ref guards
  exist either way). Fix: C2-F9 decision.

### New minor observations this cycle

- **N1 (P2, optional) · Boundary has no logging and no navigation reset.**
  `App.tsx:140-162` — failures are silent and sticky until reload. Acceptable
  given the Reload button; improvement sketched in C2-F2b if desired.
- **N2 (info) · F1's pathname-only fix also drops marketing query params from
  `page_view`.** Stronger than the prescribed denylist; correct for credential
  safety. Flagged only so the parent can consciously accept the attribution
  trade-off (dedicated campaign/CTA events still fire).
- **N3 (info, documentation) · Brief said 31 routes; source has 29.** Verified
  29/29 (table above). If F6 lands, recount becomes 31 (29 routes + 2 redirects).

## FIXABLE_NOW — exact remaining edits (not applied; this audit is read-only)

**C2-F3 (= Cycle 1 F3, P2-1) — lazy-load `ImportModal`/`xlsx`,
`src/pages/Admin/ContactsAdmin.tsx`.**
Line 1: `import { useState, useEffect, useCallback } from "react";` →
`import { useState, useEffect, useCallback, lazy, Suspense } from "react";`
Line 16: replace `import { ImportModal } from "@/pages/Admin/ImportModal";` with:
```tsx
const ImportModal = lazy(() =>
  import("@/pages/Admin/ImportModal").then((m) => ({ default: m.ImportModal })),
);
```
Lines 582-600: wrap the modal in `<Suspense fallback={null}>…</Suspense>` inside
the existing `{importingOpen && ( … )}` block. Expected effect: `xlsx` becomes
its own on-demand chunk; `ContactsAdmin` drops from ~352 kB to roughly its
non-modal weight.

**C2-F4 (= Cycle 1 F4, P2-2) — nested `Suspense` inside `AdminLayout`,
`src/pages/Admin/AdminLayout.tsx`.**
Line 2: add `Suspense` to the react import. Line 258: replace
`{typeof children === "function" ? children(token) : children}` with:
```tsx
<Suspense
  fallback={
    <div className="page-loading" role="status" aria-label="Loading page">
      <span className="page-loading-text">Loading page</span>
    </div>
  }
>
  {typeof children === "function" ? children(token) : children}
</Suspense>
```
Admin shell + `navOpen` state then survive chunk loads; the outer boundary in
`App.tsx` remains the public-page fallback.

**C2-F5 (= Cycle 1 F5, P2-3 optional) — lazy-load `AdminLayout` in `src/App.tsx`.**
Delete line 13 (`import { AdminLayout } from "@/pages/Admin/AdminLayout";`) and
add after the eager imports (after line 18):
```tsx
const AdminLayout = lazy(() =>
  import("@/pages/Admin/AdminLayout").then((m) => ({ default: m.AdminLayout })),
);
```
Safe because the outer `Suspense` (`App.tsx:222`) already wraps every admin
route element rendering `<AdminLayout>`.

**C2-F6 (= Cycle 1 F6, P2-4 optional) — redirect bare category/apply paths in
`src/App.tsx`.** Add `Redirect` to the wouter import (lines 5-10), and insert
immediately before line 245 (`<Route path="/careers/:slug" …>`):
```tsx
<Route path="/careers/category">
  <Redirect to="/careers" />
</Route>
<Route path="/careers/apply">
  <Redirect to="/careers" />
</Route>
```
(If landed, route count becomes 31 and should be re-stated as such.)

**C2-F7 (= Cycle 1 F7 remainder, P2-5) — normalize line endings (no content
changes).** Convert CRLF→LF in `src/pages/LandingPage.tsx`,
`src/pages/CareersPage.tsx` (mixed remainder), `src/index.css`, `index.html`,
per `.gitattributes`. BOM stripping (the other half of Cycle 1 F7) is already
done. Re-run `node scripts/check-encoding.mjs` + frontend typecheck afterwards.

**C2-F8 (= Cycle 1 F8, P2-3 optional perf) — vendor chunk split in
`vite.config.ts:51-54`.** Extend the `build` block with:
```ts
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom"],
          router: ["wouter"],
          query: ["@tanstack/react-query"],
        },
      },
    },
```
Verify the emitted chunk graph after rebuilding; do **not** merely raise
`chunkSizeWarningLimit` to silence the warning.

**C2-F9 (= Cycle 1 F9, P2-6 decision) — `main.tsx:10`.** Either wrap the render
in `<StrictMode>` (existing ref guards tolerate double-effects; smoke-test
dev-only paths afterwards) or correct the StrictMode-assuming comments. Pick
one deliberately.

**C2-F2b (new, optional N1) — boundary logging/reset, `src/App.tsx:140-162`.**
Minimal logging-only addition inside the class, after `getDerivedStateFromError`:
```tsx
  componentDidCatch(error: unknown) {
    console.error("Route failed to load", error);
  }
```
Reset-on-navigation would additionally require remounting the boundary per
pathname (e.g. a small `useLocation`-based wrapper rendering
`<RouteErrorBoundary key={pathname}>`); only worth it if silent stickiness is
observed in practice — the Reload button already covers recovery.

## Not verified / limits

- No live browser click-through and no forced chunk-failure injection: route
  matching rests on installed wouter 3.10.0 source semantics + `App.tsx` order,
  and `RouteErrorBoundary` correctness on source inspection + typecheck + its
  presence in the built bundle — not on a runtime stale-chunk simulation.
- The production build ran **locally in static sitemap mode** (no API base env;
  100 URLs from `src/data/jobs.ts`). Per `AGENTS.md`, a successful local build
  does not mean database migration, email delivery, or deployment succeeded —
  none were attempted.
- Worker-side analytics ingestion was not re-read this cycle; the F1 verdict
  rests on the frontend no longer sending any query string in `page_view.path`
  (`App.tsx:173-176`), which is sufficient regardless of worker handling.

## Side effects of this audit's commands

- `artifacts/swiftjob-systems/dist/` was regenerated by the instructed build
  (explicitly allowed; `dist/` is gitignored — `git status` shows no dist entries).
- The build's `prebuild` (`scripts/generate-sitemap.mjs`) rewrote the tracked
  `artifacts/swiftjob-systems/public/sitemap.xml`; it shows as `M` in
  `git status`. It was already `M` before this audit (heavily modified working
  tree predates C2-02); this audit did not hand-edit it. Parent should keep or
  discard the generated hunk deliberately.
- No other file was touched by the commands above; the only new file is this report.
