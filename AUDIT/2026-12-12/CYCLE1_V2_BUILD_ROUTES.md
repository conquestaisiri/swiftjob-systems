# Cycle 1 V2 — Frontend build, routing, loading UX (READ-ONLY audit)

Date: 2026-12-12 · Scope: `artifacts/swiftjob-systems` frontend only (plus the one
analytics-ingest read needed to confirm a frontend finding end-to-end).
Method: read `AGENTS.md`, `src/App.tsx`, `src/main.tsx`; verified every named
export in source; ran the repo encoding guard + an independent UTF‑8 scan;
ran frontend typecheck and the production build. No source code was edited.
Build side effects: `dist/` output (allowed) and the build's own `prebuild`
sitemap regeneration (see "Side effects" at the end).

## Verdict

**PASS WITH FINDINGS.** Typecheck, encoding check, and production build are all
green; routing is correct (no shadowing of any defined route); the Suspense
fallback is genuinely styled. There are **no P0 findings**. Two P1s should be
fixed before the next production deploy (magic‑link token persisted in
analytics paths; no error boundary around lazy route chunks), plus P2 polish
(chunk sizes, single‑boundary shell flash, BOM/line‑ending hygiene).

| Check | Result |
|---|---|
| `node scripts/check-encoding.mjs` | ✅ PASS — "Encoding check passed: no mojibake found." |
| Independent UTF‑8 scan (121 files under `src/`) | ✅ 0 invalid UTF‑8, 0 NUL, 0 U+FFFD/mojibake hits (but 4 BOM files, see P2‑5) |
| `pnpm --filter @workspace/swiftjob-systems run typecheck` | ✅ PASS — silent exit 0 (`tsc -p tsconfig.json --noEmit`) |
| `pnpm --filter @workspace/swiftjob-systems run build` | ✅ PASS — built in 19.27s, 2128 modules transformed (warnings below) |
| Every `Route` component/export exists | ✅ 29/29 verified (table below) |
| Route shadowing | ✅ None for defined routes (order + wouter exact‑match semantics); two bare‑path edges are cosmetic P2s |
| Missing imports | ✅ None — proof is the green typecheck + 2128‑module transform |
| Suspense fallback styled | ✅ Yes — `index.css:10228‑10286` (skeleton + progress bar + reduced‑motion) |

## Command transcripts (summary)

### 1. Encoding — `node scripts/check-encoding.mjs`

```
Encoding check passed: no mojibake found.
```

The script (`scripts/check-encoding.mjs:16,29‑45`) scans
`artifacts/swiftjob-systems/src`, `index.html`, `workers-api/src`, `shared`
for U+FFFD and double‑encoded UTF‑8 sequences. Independent corroboration
(fatal‑decode scan of the 121 `.ts/.tsx/.css/.json/.html` files under
`src/`): **0 invalid UTF‑8, 0 NUL bytes, 0 mojibake/U+FFFD hits**. Key files:
`App.tsx` (10,187 bytes, no BOM, LF), `main.tsx` (223 bytes, no BOM, LF),
`index.html` (3,473 bytes, no BOM, CRLF), `AGENTS.md` (no BOM, LF).
Caveats are hygiene‑only — see P2‑5 (4 BOM files; CRLF vs the repo's
`eol=lf` declaration in `.gitattributes:2‑10`).

### 2. Typecheck — `pnpm --filter @workspace/swiftjob-systems run typecheck`

```
$ tsc -p tsconfig.json --noEmit
```
Exit 0, no diagnostics. This single result proves: every lazy `.then(m => …)`
named export in `App.tsx` exists with the expected name, every page's props
contract matches its usage (including the admin token render‑prop pattern),
and there are no missing/unresolvable imports in the typed graph.

### 3. Production build — `pnpm --filter @workspace/swiftjob-systems run build`

```
$ node scripts/generate-sitemap.mjs
Sitemap: static mode (no API base configured); using src/data/jobs.ts only.
Generated sitemap with 100 URLs
$ vite build --config vite.config.ts
vite v7.3.6 building client environment for production...
src/components/ui/tooltip.tsx (2:0): Error when using sourcemap for reporting an error: Can't resolve original location of error.
✓ 2128 modules transformed.
rendering chunks... computing gzip size...
dist/public/index.html                                        3.57 kB │ gzip:   0.94 kB
dist/public/assets/index-*.css                              249.54 kB │ gzip:  44.62 kB
… (47 JS chunks total; largest listed in findings) …
(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks …
✓ built in 19.27s
```

Warnings, noted verbatim:

1. **Chunk‑size warning (real):** `assets/index-*.js 675.34 kB │ gzip: 175.08 kB`
   exceeds Vite's default 500 kB warning limit. `vite.config.ts:51‑54` sets no
   `manualChunks` and no `chunkSizeWarningLimit`, so the warning is honest
   signal, not noise. See P2‑3.
2. **Sourcemap warning (noise):** `tooltip.tsx (2:0): Error when using
   sourcemap … Can't resolve original location of error.` Build still
   succeeds; this is a vendored‑shadcn sourcemap quirk. No action prescribed.
3. **Prebuild sitemap (informational):** ran in static/offline mode (no
   `SWIFTJOB_API_BASE`/`VITE_API_URL`, not a production env) and generated
   100 URLs from `src/data/jobs.ts` only — per the script's own comments
   (`scripts/generate-sitemap.mjs:4‑13`) a production build live‑merges DB
   slugs. Local build success therefore says nothing about the live sitemap.

Largest lazy chunks emitted (proof the lazy split is real, one chunk per
route family): `ContactsAdmin 351.94 kB (gzip 119.97)` ⚠️, `AssessmentPage
32.30`, `ReferralsAdmin 30.79`, `Applications 28.43`, `CandidateApplications
23.86`, `MailAdmin 19.43`, `JobsAdmin 17.13`, `Legal 15.32` (Privacy+Terms
shared), `CampaignsAdmin 11.89`, `Overview 10.22`, `ForEmployers 10.05`,
`CategoryLanding 8.77`, candidate pages 1.14–7.55, `not-found 1.52`.
`dist/public` contains `index.html`, 47 JS chunks, CSS, `sitemap.xml`
(100 URLs) and the static/public assets.

## Route inventory — all 29 `Route` elements verified

Source of truth: `src/App.tsx:14‑19` (eager), `20‑117` (lazy), `181‑262`
(`Suspense` + `Switch`). Export evidence is the defining line found by grep;
the green typecheck (above) additionally proves each `.then(m => ({default:
m.X}))` resolves. Wouter `Switch` returns the **first** matching child
(installed wouter 3.10.0, `node_modules/.pnpm/wouter@3.10.0…/src/index.js:335‑351`).

| # | Path (App.tsx) | Component | Load | Export evidence |
|---|---|---|---|---|
| 1 | `/` (183) | `LandingPage` | eager | `LandingPage.tsx:70 export function LandingPage` |
| 2 | `/login` (184) | `CandidateLogin` | lazy | `CandidateLogin.tsx:18` |
| 3 | `/login/confirm` (185) | `CandidateVerify` | lazy | `CandidateVerify.tsx:7` |
| 4 | `/candidate/applications` (186‑189) | `CandidateApplications` | lazy | `CandidateApplications.tsx:206` |
| 5 | `/candidate/profile` (190) | `CandidateProfile` | lazy | `CandidateProfile.tsx:23` |
| 6 | `/candidate/referrals` (191) | `CandidateReferrals` | lazy | `CandidateReferrals.tsx:19` |
| 7 | `/careers/apply/success` (192‑195) | `ApplicationSuccess` | lazy | `ApplicationSuccess.tsx:39` |
| 8 | `/assessment` (196) | `AssessmentPage` | lazy | `AssessmentPage.tsx:67` |
| 9 | `/privacy` (197) | `PrivacyPolicy` | lazy (shared `Legal` chunk) | `Legal.tsx:41` |
| 10 | `/terms` (198) | `TermsOfService` | lazy (shared `Legal` chunk) | `Legal.tsx:289` |
| 11 | `/for-employers` (199) | `ForEmployers` → `m.ForEmployersPage` | lazy | `ForEmployers.tsx:92` (name remap at `App.tsx:64‑66` is correct) |
| 12 | `/careers/category/:department` (200‑203) | `CategoryLandingPage` | lazy | `CategoryLanding.tsx:198` |
| 13 | `/careers/:slug` (204) | `JobPage` | eager | `JobPage.tsx:197` |
| 14 | `/careers` (205) | `CareersPage` | eager | `CareersPage.tsx:126` |
| 15 | `/referral/:code` (206) | `ReferralPage` | lazy | `ReferralPage.tsx:64` |
| 16 | `/r/:code` (207) | `CandidateReferralLanding` | lazy | `CandidateReferralLanding.tsx:7` |
| 17 | `/campaign/:slug` (208) | `CampaignLanding` | lazy | `CampaignLanding.tsx:14` |
| 18 | `/admin/login` (209) | `AdminLogin` | lazy | `Admin/AdminLogin.tsx:7` |
| 19 | `/admin` (210‑214) | `Overview` in `AdminLayout view="overview"` | lazy page, **eager layout** | `Admin/Overview.tsx:59 export function Overview()` (no props — static child correct) |
| 20 | `/admin/applications` (215‑219) | `Applications` via `(token) => …` | lazy | `Admin/Applications.tsx:171 ({token})` |
| 21 | `/admin/referrals` (220‑224) | `ReferralsAdmin` via token | lazy | `Admin/ReferralsAdmin.tsx:757 ({token})` |
| 22 | `/admin/candidate-referrals` (225‑229) | `CandidateReferralRewardsAdmin` via token | lazy | `Admin/CandidateReferralRewardsAdmin.tsx:21 ({token})` |
| 23 | `/admin/contacts` (230‑234) | `ContactsAdmin` via token | lazy | `Admin/ContactsAdmin.tsx:74 ({token})` |
| 24 | `/admin/jobs` (235‑239) | `JobsAdmin` via token | lazy | `Admin/JobsAdmin.tsx:529 ({token})` |
| 25 | `/admin/mail` (240‑244) | `MailAdmin` via token | lazy | `Admin/MailAdmin.tsx:101 ({token})` |
| 26 | `/admin/campaigns` (245‑249) | `CampaignsAdmin` (static child) | lazy | `Admin/CampaignsAdmin.tsx:420 export function CampaignsAdmin()` (no props — correct) |
| 27 | `/admin/activity` (250‑254) | `ActivityAdmin` via token | lazy | `Admin/ActivityAdmin.tsx:79 ({token})` |
| 28 | `/admin/settings` (255‑259) | `Settings` (static child) | lazy | `Admin/Settings.tsx:85 export function Settings()` (no props — correct) |
| 29 | *(no path — catch‑all)* (260) | `NotFound` | lazy `import("@/pages/not-found")` | `not-found.tsx:5 export default function NotFound` |

Admin token contract verified: `AdminLayoutProps.children` is
`ReactNode | ((token: string) => ReactNode)` (`AdminLayout.tsx:120`) invoked
at `AdminLayout.tsx:255`; the three no‑token pages are passed as static
children and the seven token pages as render‑props — exactly matching their
signatures. Two further page files are legitimately unrouted components:
`Admin/AnalyticsInsights.tsx:142` (used by `Overview.tsx:14,276`) and
`Admin/ImportModal.tsx:226` (used by `ContactsAdmin.tsx:16,583`).

## Shadowing analysis

**No defined route is shadowed.** Two independent protections hold:

1. **Order is specific‑before‑parameter where it matters:** `/careers/category/:department`
   (`App.tsx:200‑203`) precedes `/careers/:slug` (`204`); `/careers/apply/success`
   (`192‑195`) precedes `/careers/:slug`; `/admin/login` (`209`) precedes
   `/admin` (`210`); `/login/confirm` (`185`) follows `/login` (`184`) safely
   (see 2).
2. **Wouter matches exactly by default:** `Switch` calls
   `matchRoute(parser, path, location, element.props.nest)` with
   `nest` undefined → `regexparam` exact mode (wouter `src/index.js:89‑97,344‑349`).
   So `/admin` cannot capture `/admin/login`, `/careers/:slug` cannot capture
   `/careers/category/<dept>` (extra segment) or `/careers` (missing segment),
   and `/login` cannot capture `/login/confirm`. First‑match‑wins therefore
   never misfires on this table.

Residual edges (cosmetic, P2‑4): the *bare* paths `/careers/category` and
`/careers/apply` (no trailing segment) match `/careers/:slug` with
slug `category`/`apply` (`JobPage.tsx:199` derives slug by stripping
`/careers/`). `fetchJobBySlug` returns `null` on API 404 / static miss
(`src/lib/jobsApi.ts:23‑37`), and `JobPage` renders its own
"Position not found" shell (`JobPage.tsx:369‑391`) — a soft landing, not a
crash and not the catch‑all `NotFound`. Unknown multi‑segment paths (e.g.
`/careers/foo/bar`) fall through to the catch‑all at `App.tsx:260` as intended.

## Eager vs lazy split

Sane overall and honestly documented (`App.tsx:15‑16`): the three public‑funnel
pages (`LandingPage`, `CareersPage`, `JobPage`) are eager so first paint and
ad‑link landings never hit a loading state; everything candidate/admin/legal
is lazy (26 `lazy()` calls, each emitted as its own chunk — see sizes above).
Supporting details verified:

- `PrivacyPolicy`/`TermsOfService` are two lazy aliases of one module
  (`App.tsx:58‑63`) → single shared `Legal` chunk (15.32 kB). Correct, not a
  duplicate download.
- Idle prefetch of `CandidateLogin` + `CandidateApplications` at
  `App.tsx:161‑175` is properly failure‑safe (`.catch(() => undefined)`,
  `requestIdleCallback` with 2.5s timer fallback, cleanup cancels both).
- **Contradiction (P2‑3):** `AdminLayout` is imported eagerly (`App.tsx:14`),
  so admin shell code ships in the initial chunk to every public visitor,
  despite the comment claiming admin surfaces stay lazy. Impact is small
  (260‑line file, lucide icons + `adminApi` only — `AdminLayout.tsx:1‑18`) but
  it is part of why the entry chunk warns. Exact fix in FIXABLE_NOW F5.
- `main.tsx` is minimal and correct: `createRoot(…).render(<App />)` (`10`),
  CSS imported (`6`), `initTracking()` before render (`8`; itself guarded
  no‑op without `VITE_META_PIXEL_ID`, `tracking.ts:34‑48`). `index.html:77‑78`
  provides `#root` + the module script; `charset=UTF‑8` at `index.html:4`.
  One inconsistency: **no `<StrictMode>`** at `main.tsx:10`, yet
  `App.tsx:140` and `CandidateVerify.tsx:16‑17` comment as if StrictMode
  double‑effects occur. Both components already carry ref guards
  (`App.tsx:144,148`; `CandidateVerify.tsx:18,27‑30`), so this is a stale‑promise
  in comments, not a live bug (P2‑6).

## Loading UX

- **Fallback is styled, not a blank screen.** `RouteFallback`
  (`App.tsx:123‑137`): `role="status"`, `aria-label="Loading page"`, decorative
  skeleton `aria-hidden`, visible "Loading page" text. CSS at
  `index.css:10228‑10286`: page‑shaped skeleton, animated top progress bar
  (`10239‑10253`), shimmer (`10260‑10270`), and `prefers-reduced-motion`
  disables both animations (`10283‑10286`). Colours are hard‑coded light
  (`#f7f5f0` bg `:10237`, `#e9ebe4/#f4f6f0` skeleton `:10263`, `#49634b` bar
  `:10245`) — currently fine because no theme provider/.dark toggling is
  mounted in `App`/`main` (`.dark` rules exist at `index.css:5,215,345` but are
  dormant shadcn boilerplate; only `components/ui/sonner.tsx:3` references
  `next-themes`). Flagged as latent P2 only.
- **Single Suspense boundary wraps the whole `Switch`** (`App.tsx:181,262`).
  Because each page renders its own `SiteLayout`, a lazy navigation replaces
  the *entire* page — header/footer vanish behind the skeleton — and inside
  `/admin/*` the `AdminLayout` itself unmounts/remounts, resetting its
  `navOpen`/`isNarrow` state to breakpoint defaults (`AdminLayout.tsx:124‑140`;
  token is re‑read from storage at `:124,142‑144`, so auth survives — this is
  a flash/state‑loss annoyance, not a correctness bug). Chunks are small and
  cached after first load, which caps the impact (P2‑2, fix F4).
- **In‑page loading states are good where they exist:** `JobPage` shows a
  spinner + "Loading position…" (`349‑367`) and a proper not‑found state
  (`369‑391`); `CandidateVerify` has verifying/success/error states with
  `role="status"`/`aria-busy` (`CandidateVerify.tsx:69‑98`) and single‑redeem
  guarding (`:18,27‑30`) appropriate to its one‑use token (`:156`).
- **No error boundary anywhere in `src/`** (grep: zero
  `ErrorBoundary`/`componentDidCatch`/`getDerivedStateFromError` hits). A
  failed lazy chunk (the classic stale‑hash‑after‑redeploy failure) throws
  through the lone `Suspense` boundary to a blank `#root`. This is P1‑2.

## Findings

### P0 — none

No build failure, no missing route/export, no shadowing of a defined route,
no invalid encoding. Nothing here blocks a build.

### P1

**P1‑1 · One‑use magic‑link token is persisted into analytics (`path` includes the full query string).**
`PageViewTracker` builds the tracked path as `` `${location}?${search}` ``
verbatim (`App.tsx:147‑150`) and `trackClientEvent` POSTs it unsanitised
(`src/lib/tracking.ts:187‑194,215,222‑229`). Server‑side, `path` is only
trimmed/capped at 512 chars (`workers-api/src/index.ts:2000`, schema) and
inserted verbatim (`:2080` `path: data.path ?? null`). Result: visiting
`/login/confirm?token=<one‑use credential>` (`CandidateVerify.tsx:8‑9`; the
token stays in the URL until the post‑verify redirect at `:53‑55`) stores
that credential in `analytics_events.path`. The token is redeemed quickly and
expires in 15 minutes (`CandidateVerify.tsx:156`), which is why this is P1
and not P0 — but credential material should never be written to an analytics
table/logs. Fix: F1 (frontend denylist; worker‑side stripping is an optional
defence‑in‑depth companion outside this audit's frontend scope).

**P1‑2 · No error boundary around lazy routes — a failed chunk blanks the app.**
Single `Suspense` at `App.tsx:181` with `fallback={<RouteFallback />}` handles
*pending* chunks; a *rejected* dynamic import (network error, or a stale
hashed chunk requested after a redeploy) has no boundary to catch it
(zero error‑boundary code in `src/`). Symptom: empty `#root`, no recovery UI.
Fix: F2.

### P2

**P2‑1 · `ContactsAdmin` chunk is 351.94 kB (gzip 119.97) because `xlsx` is statically imported.**
`ContactsAdmin.tsx:16` statically imports `ImportModal`, whose line 2 is
`import * as XLSX from "xlsx"`. The modal only renders when
`importingOpen` is true (`ContactsAdmin.tsx:582‑600`), yet the whole library
loads with the admin contacts page. Admin‑only, hence P2 not P1. Fix: F3
(makes `xlsx` its own chunk loaded on‑demand).

**P2‑2 · One Suspense boundary for everything → header/shell flash on lazy navigation.**
Evidence and impact in "Loading UX" above (`App.tsx:181`; `AdminLayout.tsx:124‑140,255`).
Fix: F4 (nested boundary inside `AdminLayout`; optionally per‑route boundaries
for public pages later).

**P2‑3 · Entry chunk 675.34 kB (gzip 175.08) triggers Vite's >500 kB warning; eager `AdminLayout` contradicts the lazy‑admin intent.**
`vite.config.ts:51‑54` has no `manualChunks`; combined CSS is a single
249.54 kB file (gzip 44.62). Eager `LandingPage`/`CareersPage`/`JobPage` is a
documented, defensible trade‑off (`App.tsx:15‑16`) — the warning is the cost
made visible, not a defect per se. Raising `chunkSizeWarningLimit` alone
would hide the signal without improving anything; prefer F5/F8 or accepting
the warning explicitly. The `tooltip.tsx` sourcemap warning is unrelated noise.

**P2‑4 · Bare `/careers/category` and `/careers/apply` render JobPage's "Position not found" instead of redirecting.**
Mechanism and evidence in "Shadowing analysis" (`JobPage.tsx:199,369‑391`;
`jobsApi.ts:23‑37`). No data risk; a 2‑route redirect (F6) makes dead‑end
links land on `/careers`.

**P2‑5 · Encoding hygiene: 4 files carry a UTF‑8 BOM; several files are CRLF/mixed against the repo's `eol=lf` policy.**
BOM (`EF BB BF`) at byte 0 of: `src/pages/LandingPage.tsx`,
`src/pages/CampaignLanding.tsx`, `src/pages/CandidateVerify.tsx`,
`src/pages/Admin/ReferralsAdmin.tsx`. Line endings on disk: `LandingPage.tsx`
689/689 CRLF; `CareersPage.tsx` mixed (633 CRLF of 660 LF); `index.css`
all‑CRLF (10,470); `index.html` all‑CRLF (80) — versus `.gitattributes:2‑10`
declaring LF for `*.ts/tsx/css/html/…`. No runtime effect (esbuild/tsc strip
BOM; build green; git already warns it will normalize on next touch), but the
BOM files are exactly the kind that produce phantom first‑line diffs. Fix: F7.

**P2‑6 · Comments promise StrictMode behaviour that `main.tsx` never enables.**
`main.tsx:10` renders `<App />` bare; `App.tsx:140` and
`CandidateVerify.tsx:16‑17` describe StrictMode double‑effects. The ref
guards in both components make either choice safe today; decide deliberately
(add StrictMode and smoke‑test dev, or correct the comments). Exact option in F9.

## FIXABLE_NOW — exact edits (not applied; this audit is read‑only)

**F1 (P1‑1) — strip credential query params in `PageViewTracker`, `src/App.tsx:146‑151`.**
Replace:
```tsx
  useEffect(() => {
    const key = search ? `${location}?${search}` : location;
    if (lastKeyRef.current === key) return;
    lastKeyRef.current = key;
    trackClientEvent("page_view", { path: key });
  }, [location, search]);
```
with:
```tsx
  useEffect(() => {
    // Never persist credential-bearing query params (e.g. the one-use
    // magic-link token on /login/confirm) in analytics. Harmless marketing
    // params (ref/campaign/utm) are kept.
    const params = new URLSearchParams(search);
    for (const p of ["token", "access_token", "secret", "password", "key"]) {
      params.delete(p);
    }
    const clean = params.toString();
    const key = clean ? `${location}?${clean}` : location;
    if (lastKeyRef.current === key) return;
    lastKeyRef.current = key;
    trackClientEvent("page_view", { path: key });
  }, [location, search]);
```

**F2 (P1‑2) — add a route error boundary in `src/App.tsx`.**
Change line 2 from
`import { lazy, Suspense, useEffect, useRef } from "react";` to
`import { Component, lazy, Suspense, useEffect, useRef, type ReactNode } from "react";`
Insert after `RouteFallback` (after line 137):
```tsx
// A rejected lazy chunk (network error, stale hashed asset after a deploy)
// would otherwise blank the root. Offer a reload instead.
class RouteErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="page-loading" role="alert">
        <p>Sorry — this page failed to load.</p>
        <button
          className="button button-blue"
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      </div>
    );
  }
}
```
And wrap the boundary at line 181: `<Suspense fallback={<RouteFallback />}>`
→ `<RouteErrorBoundary><Suspense fallback={<RouteFallback />}>`, closing with
`</Suspense></RouteErrorBoundary>` at line 262.

**F3 (P2‑1) — lazy‑load `ImportModal`/`xlsx` in `src/pages/Admin/ContactsAdmin.tsx`.**
Line 1: `import { useState, useEffect, useCallback } from "react";` →
`import { useState, useEffect, useCallback, lazy, Suspense } from "react";`
Line 16: replace `import { ImportModal } from "@/pages/Admin/ImportModal";` with:
```tsx
const ImportModal = lazy(() =>
  import("@/pages/Admin/ImportModal").then((m) => ({ default: m.ImportModal })),
);
```
Lines 582‑600: wrap the modal in `<Suspense fallback={null}>…</Suspense>`
inside the existing `{importingOpen && ( … )}` block.

**F4 (P2‑2) — nested Suspense inside `AdminLayout`, `src/pages/Admin/AdminLayout.tsx`.**
Line 2: add `Suspense` to the react import. Line 255: replace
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
`App.tsx` remains as the public‑page fallback.

**F5 (P2‑3, optional) — lazy‑load `AdminLayout` in `src/App.tsx`.**
Delete line 14 (`import { AdminLayout } from "@/pages/Admin/AdminLayout";`)
and add after the eager imports (after line 19):
```tsx
const AdminLayout = lazy(() =>
  import("@/pages/Admin/AdminLayout").then((m) => ({ default: m.AdminLayout })),
);
```
Safe because the outer `Suspense` (`App.tsx:181`) already wraps every admin
route element that renders `<AdminLayout>`.

**F6 (P2‑4, optional) — redirect bare category/apply paths in `src/App.tsx`.**
Add `Redirect` to the wouter import (lines 5‑11), and insert immediately
before line 204 (`<Route path="/careers/:slug" …>`):
```tsx
<Route path="/careers/category">
  <Redirect to="/careers" />
</Route>
<Route path="/careers/apply">
  <Redirect to="/careers" />
</Route>
```

**F7 (P2‑5) — strip BOMs and normalize line endings (no content changes).**
Remove the first 3 bytes (`EF BB BF`) from `LandingPage.tsx`,
`CampaignLanding.tsx`, `CandidateVerify.tsx`, `Admin/ReferralsAdmin.tsx`.
Convert CRLF→LF in `LandingPage.tsx`, `CareersPage.tsx` (mixed remainder),
`src/index.css`, `index.html`, per `.gitattributes:4‑9`. Re‑run
`node scripts/check-encoding.mjs` and the frontend typecheck afterwards.

**F8 (P2‑3, optional perf) — vendor chunk split in `vite.config.ts:51‑54`.**
Extend the `build` block with:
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

**F9 (P2‑6, decision) — `main.tsx:10`.** Either wrap the render in
`<StrictMode>` (the existing ref guards at `App.tsx:144,148` and
`CandidateVerify.tsx:18,27‑30` already tolerate double‑effects; smoke‑test
dev‑only paths afterwards) or delete/adjust the StrictMode comments at
`App.tsx:139‑140` and `CandidateVerify.tsx:16‑17`. Pick one deliberately.

## Not verified / limits

- No live browser click‑through (read‑only brief; no deploy/preview run):
  route‑matching claims rest on the installed wouter 3.10.0 source
  (`Switch` first‑match, exact‑by‑default) plus source order, and on the
  green typecheck/build — not on runtime navigation. Trailing‑slash and
  deep‑link behaviour on the hosting platform (`dist/public/_worker.js`,
  `_headers`) were out of scope.
- Worker‑side analytics handling was read only far enough to confirm P1‑1
  end‑to‑end (`workers-api/src/index.ts:1962‑2091` + schema); no worker
  changes are proposed beyond the optional defence‑in‑depth note in F1.
- The production build ran **locally in static sitemap mode** (no API base
  env): per `AGENTS.md`, a successful local build does not mean migration,
  email delivery, or deployment succeeded — none were attempted.

## Side effects of this audit's commands

- `artifacts/swiftjob-systems/dist/` was generated by the instructed build
  (explicitly allowed).
- The build's `prebuild` (`scripts/generate-sitemap.mjs:190`) rewrites the
  tracked file `artifacts/swiftjob-systems/public/sitemap.xml` on every run,
  so that file shows as modified in `git status`. This audit did not
  hand‑edit it; the parent session should deliberately keep or discard that
  generated hunk. The working tree was already heavily modified before this
  audit (dozens of pre‑existing `M`/`??` entries across frontend and
  `workers-api`); no other file was touched by the commands above.
