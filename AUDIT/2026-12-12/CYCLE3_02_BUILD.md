# Cycle 3 · C3-02 — Re-verification: frontend build, routes, loading (READ-ONLY)

Date: 2026-12-12 · Scope: re-verify Cycle 2 (`CYCLE2_02_BUILD.md`) items in
`artifacts/swiftjob-systems`: encoding check, frontend typecheck, production
build, chunk sizes (entry/vendor/`ImportModal`), route count, bare-redirect
behaviour for `/careers/category` + `/careers/apply` in code,
`RouteErrorBoundary` coverage of lazy-chunk failures inside the admin nested
boundary, and a stray-file scan.
Method: read `CYCLE2_02_BUILD.md`, full `src/App.tsx`,
`artifacts/swiftjob-systems/vite.config.ts`, and `AdminLayout.tsx` (nested
`Suspense`); grepped every route/`Suspense`/boundary hit in `src/`; inspected
installed wouter 3.10.0 `Switch`/`Redirect`/`navigate` source; ran the three
commands below; measured `dist/` chunks and file line-endings/BOMs on disk.
No source code was edited. Side effects: `dist/` regenerated (allowed), the
build's `prebuild` rewrote `public/sitemap.xml` (already `M` before this
audit), and this file.

## Verdict

**PASS WITH RESIDUAL P2s.** Encoding, typecheck, and production build are all
green. Four of Cycle 2's open FIXABLE_NOW items are now applied in source and
proven in the build output: lazy `ImportModal`/`xlsx` (F3), nested `Suspense`
in `AdminLayout` (F4), bare category/apply redirects (F6), and a vendor
`manualChunks` split (F8, variant form). The entry chunk dropped below the
500 kB warning threshold with **no** `chunkSizeWarningLimit` raise, and there
is no chunk-size warning at all in this build. Cycle 2's headline discrepancy
is resolved: the source now defines exactly **31 Route elements** (30 pathed,
including the 2 new redirects, + 1 catch-all), so "31 routes" is literally
true this cycle. No P0, no P1 in this scope.

| Check | Result |
|---|---|
| `node scripts/check-encoding.mjs` | ✅ PASS — "Encoding check passed: no mojibake or BOM found." |
| `pnpm --filter @workspace/swiftjob-systems run typecheck` | ✅ PASS — silent exit 0 (`tsc -p tsconfig.json --noEmit`) |
| `pnpm --filter @workspace/swiftjob-systems run build` | ✅ PASS — built in 11.88s, 2128 modules, 49 JS chunks + 1 CSS, **no >500 kB warning** |
| Entry chunk (`index-DBPiEKc6.js`) | ✅ 484.63 kB │ gzip 115.02 (Cycle 2: 674.99 │ 175.83) — now under threshold |
| Vendor chunk (`vendor-DU9ufTl8.js`) | ✅ New: 190.67 kB │ gzip 60.94 (`vite.config.ts:56-58`) |
| `ImportModal` chunk | ✅ New separate chunk: 341.62 kB │ gzip 117.18 (was inside `ContactsAdmin`) |
| `ContactsAdmin` chunk | ✅ 11.14 kB │ gzip 3.79 (Cycle 2: 351.93 │ 119.97) |
| Nested `Suspense` in admin | ✅ Fixed — `AdminLayout.tsx:275-284` wraps children; shell persists on load |
| `RouteErrorBoundary` covers admin lazy failures? | ✅ Yes — catches them (see dedicated section); coverage is app-level/coarse, not local |
| Routes resolve | ✅ 31/31 Route elements (30 pathed + catch-all); green typecheck proves every lazy named export |
| Bare `/careers/category`, `/careers/apply` | ✅ Fixed in code — both `Redirect to="/careers"` before `/careers/:slug` (`App.tsx:252-257`); minor no-`replace` caveat below |
| Shadowing | ✅ None for defined routes (order + wouter exact-match) |
| Stray `.js` shadows in `shared/`/`src/` | ✅ Absent — 0 `.js`/`.jsx`; `shared/` holds only the same 5 `.ts` files |

## Command transcripts (summary)

### 1. Encoding — `node scripts/check-encoding.mjs`

```
Encoding check passed: no mojibake or BOM found.
EXIT:0
```

Independent byte check confirms no BOMs in the Cycle 2 set plus
`App.tsx`/`main.tsx` (`BOM=False` for all six probed files). Line endings were
**not** normalized (F7 still partial):

| File | Bytes | BOM | CRLF | LF-only |
|---|---|---|---|---|
| `src/pages/LandingPage.tsx` | 26,475 | False | 723 | 0 |
| `src/pages/CareersPage.tsx` | 22,346 | False | 606 | 27 (mixed) |
| `src/index.css` | 223,383 | False | 10,449 | 0 |
| `index.html` | 3,473 | False | 80 | 0 |
| `src/App.tsx` | 12,349 | False | 0 | 325 (clean LF) |
| `src/main.tsx` | 223 | False | 0 | 10 (clean LF) |

Counts drifted slightly from Cycle 2 (LandingPage 716→723 CRLF, CareersPage
634→606, `index.css` 10,490→10,449) due to ordinary working-tree edits; the
hygiene issue itself is unchanged and the guard does not flag it.

### 2. Typecheck — `pnpm --filter @workspace/swiftjob-systems run typecheck`

```
$ tsc -p tsconfig.json --noEmit
EXIT:0
```

Silent exit 0. This proves every `lazy().then(m => …)` named export in
`App.tsx` still exists, the new lazy `ImportModal` in `ContactsAdmin.tsx`
resolves, and all props contracts (including the admin token render-prop
pattern) match.

### 3. Production build — `pnpm --filter @workspace/swiftjob-systems run build`

```
$ node scripts/generate-sitemap.mjs
Sitemap: static mode (no API base configured); using src/data/jobs.ts only.
Generated sitemap with 100 URLs
$ vite build --config vite.config.ts
vite v7.3.6 building client environment for production...
src/components/ui/tooltip.tsx (2:0): Error when using sourcemap for reporting an error: Can't resolve original location of error.
✓ 2128 modules transformed.
dist/public/index.html                                        3.65 kB │ gzip:   0.96 kB
dist/public/assets/index-B5Vxka1S.css                         249.93 kB │ gzip:  44.74 kB
… (lazy route chunks, mostly 1–32 kB) …
dist/public/assets/vendor-DU9ufTl8.js                         190.67 kB │ gzip:  60.94 kB
dist/public/assets/ImportModal-DqUhZZRK.js                    341.62 kB │ gzip: 117.18 kB
dist/public/assets/index-DBPiEKc6.js                          484.63 kB │ gzip: 115.02 kB
✓ built in 11.88s
EXIT:0
```

`dist/public/assets` verified on disk: **49 JS + 1 CSS = 50 files** (Cycle 2:
47 JS + 1 CSS; the +2 are exactly `vendor` and the split-out `ImportModal`).
Built `index.html` loads the entry as a module script and
`<link rel="modulepreload">`s `vendor-DU9ufTl8.js`, confirming the split
chunk graph is wired. The string "failed to load" is present in the built
entry chunk, confirming `RouteErrorBoundary` shipped. Module count (2128) is
unchanged from Cycles 1–2: the new splits repartition the existing graph, no
new modules.

**Chunk table vs Cycle 2 (the load-bearing numbers):**

| Chunk | Cycle 2 | Cycle 3 | Delta |
|---|---|---|---|
| Entry `index-*.js` | 674.99 kB │ gzip 175.83 | **484.63 kB │ gzip 115.02** (484,625 B) | −190.36 kB raw; **>500 kB warning gone** |
| `vendor-*.js` | — (none) | **190.67 kB │ gzip 60.94** (190,665 B) | new `manualChunks` output |
| `ImportModal-*.js` | — (inside ContactsAdmin) | **341.62 kB │ gzip 117.18** (341,624 B) | `xlsx` split on-demand |
| `ContactsAdmin-*.js` | 351.93 kB │ gzip 119.97 | **11.14 kB │ gzip 3.79** (11,136 B) | −340.79 kB (−97%) |
| CSS `index-*.css` | 250.40 kB │ gzip 44.83 | 249.93 kB │ gzip 44.74 | negligible drift |
| `index.html` | 3.57 kB │ gzip 0.93 | 3.65 kB │ gzip 0.96 | negligible (modulepreload link) |

Caveats on reading this honestly:

- **Entry+vendor combined ≈ 675.30 kB raw (gzip ≈175.96)** — essentially the
  Cycle 2 entry weight (674.99 │ 175.83). The split does not reduce first-paint
  bytes (vendor is modulepreloaded by `index.html`); its benefit is
  cacheability — `vendor` (react/react-dom/wouter) can stay cached across app
  deploys while the entry churns — plus the warning now reflects the entry
  alone. `vite.config.ts` contains **no** `chunkSizeWarningLimit` raise
  (grepped: absent), so the warning disappeared by legitimate repartitioning,
  not by silencing.
- `ContactsAdmin` + `ImportModal` ≈ 352.76 kB raw ≈ the old fused 351.93 kB:
  no size was saved, weight was moved behind the `importingOpen` gate
  (`ContactsAdmin.tsx:584-604`) so contacts-page visitors who never import a
  file no longer download `xlsx`.
- Remaining build noise is unchanged: the `tooltip.tsx` sourcemap line (build
  succeeds; vendored-shadcn quirk) and the static-mode sitemap prebuild
  (100 URLs from `src/data/jobs.ts` only — says nothing about the live
  sitemap).

## Route inventory — 31/31 (Cycle 2's "29, not 31" discrepancy resolved)

`App.tsx:231-314` now contains **31 Route elements: 30 pathed + 1 pathless
catch-all** (Cycle 2: 29 total). The +2 are precisely the F6 bare redirects
(rows 13–14). Repo-wide greps find no other route definitions (only the
`CategoryLanding.tsx:193` comment), and the green typecheck proves each lazy
named export. Installed wouter is still 3.10.0
(`node_modules/.pnpm/wouter@3.10.0_react@19.1.0`); `Switch` is first-match
with `matchRoute(parser, path, location, element.props.nest)`
(`src/index.js:344-349`), and `nest` is undefined on every route here ⇒ exact
match by default.

| # | Path (App.tsx) | Component | Load |
|---|---|---|---|
| 1 | `/` (231) | `LandingPage` | eager |
| 2 | `/login` (232) | `CandidateLogin` | lazy |
| 3 | `/login/confirm` (233) | `CandidateVerify` | lazy |
| 4 | `/candidate/applications` (234-237) | `CandidateApplications` | lazy |
| 5 | `/candidate/profile` (238) | `CandidateProfile` | lazy |
| 6 | `/candidate/referrals` (239) | `CandidateReferrals` | lazy |
| 7 | `/careers/apply/success` (240-243) | `ApplicationSuccess` | lazy |
| 8 | `/assessment` (244) | `AssessmentPage` | lazy |
| 9 | `/privacy` (245) | `PrivacyPolicy` | lazy (shared `Legal` chunk) |
| 10 | `/terms` (246) | `TermsOfService` | lazy (shared `Legal` chunk) |
| 11 | `/for-employers` (247) | `ForEmployers` → `m.ForEmployersPage` | lazy |
| 12 | `/careers/category/:department` (248-251) | `CategoryLandingPage` | lazy |
| 13 | **`/careers/category` (252-254)** | **`<Redirect to="/careers" />`** | **new — F6** |
| 14 | **`/careers/apply` (255-257)** | **`<Redirect to="/careers" />`** | **new — F6** |
| 15 | `/careers/:slug` (258) | `JobPage` | eager |
| 16 | `/careers` (259) | `CareersPage` | eager |
| 17 | `/referral/:code` (260) | `ReferralPage` | lazy |
| 18 | `/r/:code` (261) | `CandidateReferralLanding` | lazy |
| 19 | `/campaign/:slug` (262) | `CampaignLanding` | lazy |
| 20 | `/admin/login` (263) | `AdminLogin` | lazy |
| 21 | `/admin` (264-268) | `Overview` in `AdminLayout view="overview"` | lazy page |
| 22 | `/admin/applications` (269-273) | `Applications` via `(token) => …` | lazy |
| 23 | `/admin/referrals` (274-278) | `ReferralsAdmin` via token | lazy |
| 24 | `/admin/candidate-referrals` (279-283) | `CandidateReferralRewardsAdmin` via token | lazy |
| 25 | `/admin/contacts` (284-288) | `ContactsAdmin` via token | lazy |
| 26 | `/admin/jobs` (289-293) | `JobsAdmin` via token | lazy |
| 27 | `/admin/mail` (294-298) | `MailAdmin` via token | lazy |
| 28 | `/admin/campaigns` (299-303) | `CampaignsAdmin` (static child) | lazy |
| 29 | `/admin/activity` (304-308) | `ActivityAdmin` via token | lazy |
| 30 | `/admin/settings` (309-313) | `Settings` (static child) | lazy |
| 31 | *(no path — catch-all)* (314) | `NotFound` | lazy default import |

Admin token contract unchanged and correct: `AdminLayoutProps.children` is
`ReactNode | ((token: string) => ReactNode)` (`AdminLayout.tsx:119-122`),
invoked at `:283`; the three no-token pages are static children, the seven
token pages render-props. `AdminLayout` is still **eagerly** imported
(`App.tsx:15`), so admin shell code still ships in the entry chunk to public
visitors (F5 remains not applied — see FIXED/STILL-BROKEN).

## Bare redirects `/careers/category` + `/careers/apply` — behaviour in code (F6: FIXED)

Verified source (`App.tsx:6` imports `Redirect` from wouter; `:252-257`):

```tsx
<Route path="/careers/category">
  <Redirect to="/careers" />
</Route>
<Route path="/careers/apply">
  <Redirect to="/careers" />
</Route>
```

Why this works, from the installed wouter source rather than assumption:

1. **Placement is load-bearing and correct.** Both bare routes sit *after*
   `/careers/category/:department` (`:248-251`) and *before* `/careers/:slug`
   (`:258`). Under `Switch` first-match semantics
   (`node_modules/.pnpm/wouter@3.10.0…/src/index.js:335-351`), an exact bare
   path now wins before `:slug` can capture `category`/`apply` as a job slug
   and render `JobPage`'s "Position not found" soft-404 (the Cycle 1/2
   behaviour).
2. **Exact-by-default protects the neighbours.** With `nest` undefined,
   `/careers/category` (exact) cannot swallow `/careers/category/<dept>`,
   which still matches `:department` at `:248`; `/careers/apply` cannot
   swallow `/careers/apply/success`, which still matches its earlier route at
   `:240-243`; other single-segment slugs still reach `JobPage` at `:258`.
3. **Redirect mechanics.** `Redirect` (`wouter/src/index.js:357-373`) fires
   `navigate(to, props)` in a layout effect on mount and renders `null`;
   `navigate` (`use-browser-location.js:57-58`) defaults `replace = false`
   ⇒ `pushState`. Both bare paths therefore land on the eager `CareersPage`
   (`/careers`, `App.tsx:259`) with a client-side navigation — no reload, no
   `JobPage` render.
4. **Minor caveats (as-prescribed, not regressions):** (a) no `replace` prop
   ⇒ the bare URL stays in history, so Back returns to it and immediately
   re-redirects forward — a small back-button trap; (b) the target is the
   literal `"/careers"`, so any query/hash on the bare URL (e.g. `utm_*`) is
   dropped. The Cycle 2 C2-F6 snippet prescribed exactly this form, so this
   is the prescribed behaviour; adding `replace` is a one-word optional
   improvement (C3-F6b below). Trailing-slash variants (e.g.
   `/careers/category/`) are not separately routed and would fall to
   `:slug`/catch-all per exact matching — same as every other route here.

This is a code-level verification only (per brief: "behavior in code"); no
live click-through was run this cycle.

## Nested `Suspense` in `AdminLayout` — FIXED (F4)

`AdminLayout.tsx` now imports `Suspense` (`:2`) and wraps the content outlet
inside `<main id="admin-content">` (`:260-285`):

```tsx
<Suspense
  fallback={
    <div className="admin-loading" role="status" aria-label="Loading page">
      <Loader2 size={32} className="animate-spin" aria-hidden="true" />
      <p>Loading page</p>
    </div>
  }
>
  {typeof children === "function" ? children(token) : children}
</Suspense>
```

The fallback class differs from the Cycle 2 C2-F4 snippet (which sketched the
public `.page-loading` skeleton) but is genuinely styled: `.admin-loading` /
`.admin-loading svg` exist in `index.css:3868,3880`. Effect vs Cycle 2: on
admin-to-admin lazy navigation the eager shell — header, sidebar,
`navOpen`/`isNarrow` state (`AdminLayout.tsx:132-141`), token (`:125`, also
re-read from storage) — now stays mounted and only the `<main>` content swaps
to the spinner, instead of the whole `Switch` unmounting behind the outer
`RouteFallback`. The outer boundary (`App.tsx:229`) remains the fallback for
public lazy routes and `/admin/login` (no shell). Repo-wide `Suspense` hits in
`src/` are now exactly: `App.tsx:2,229,316`, `AdminLayout.tsx:2,275,284`,
`ContactsAdmin.tsx:1,585,603`, and the `index.css:10185` comment.

## `RouteErrorBoundary` coverage of admin lazy-chunk failures — YES, app-level

The brief's specific question: does the boundary catch failures of lazy chunks
that suspend into the **admin nested** boundary? **Yes.** The tree is:

```
RouteErrorBoundary            App.tsx:228   (class, :142-164)
└─ Suspense (outer)           App.tsx:229
   └─ Switch                  App.tsx:230
      └─ Route /admin/contacts   App.tsx:284
         └─ AdminLayout (eager, App.tsx:15)
            └─ Suspense (inner)     AdminLayout.tsx:275
               └─ children(token) → <ContactsAdmin/> (lazy)
```

React semantics make the coverage sound:

- **Pending chunk** ⇒ the lazy component throws a promise; the *nearest*
  `Suspense` catches it ⇒ the inner admin boundary (`AdminLayout.tsx:275`)
  shows its spinner while the shell persists. This is the F4 fix working.
- **Rejected chunk** (network error / stale hash after redeploy) ⇒ on
  re-render the lazy component throws the *error*. `Suspense` boundaries only
  consume thrown thenables; they re-throw errors upward. The nearest ancestor
  **error** boundary is `RouteErrorBoundary` (`App.tsx:142-164,228`) — the
  inner and outer `Suspense` wrappers in between do not intercept it. The
  boundary renders its `role="alert"` "Sorry - this page failed to load." +
  Reload panel instead of blanking `#root`. The same propagation covers every
  admin page chunk (Overview, Applications, …, Settings), errors thrown by
  the `(token) => …` render-prop invocation itself (`AdminLayout.tsx:283`),
  and — importantly — the new `ImportModal` chunk (below). The pattern is
  unchanged from Cycle 2 (`getDerivedStateFromError` at `:147-149`, children
  passthrough while healthy at `:151`), still present in the built entry.

Coverage limits (unchanged from Cycle 2, plus one new instance):

1. **Coarse blast radius.** There is no error boundary *inside* `AdminLayout`,
   so an admin chunk failure replaces the entire `Switch` — shell included —
   with the alert panel. Shell persistence (F4) protects the *loading* state,
   not the *failure* state. No blank root, but the admin chrome is lost until
   reload.
2. **`ImportModal` failure takes the whole app UI.** Its local boundary is
   only `<Suspense fallback={null}>` (`ContactsAdmin.tsx:585-603`), which
   handles pending, not rejection. A failed `xlsx`/modal chunk propagates
   ContactsAdmin → inner `Suspense` → outer `Suspense` →
   `RouteErrorBoundary`, i.e. a modal-load failure surfaces as the full-page
   "failed to load" panel rather than a contained modal error. Correct
   (no crash-blank), disproportionate. Optional local-boundary sketch in
   FIXABLE_NOW.
3. **Sticky + silent.** No `componentDidCatch` logging (grepped: absent) and
   no reset-on-navigation/`key` remount: once `failed` is true (`:146-149`)
   only the explicit Reload button (`:155-160`) recovers; Back/forward or a
   link click will not clear it.
4. **Outside the boundary:** `PageViewTracker` (`App.tsx:227`) and `Toaster`
   (`:319`), plus the providers, sit outside — errors there still blank the
   root. None is lazy, so acceptable (as Cycle 2). Event-handler/async errors
   are caught by no React boundary, as always.

## Stray `.js` shadow files — absent ✅

Recursive scans: `shared/` contains exactly five files, all TypeScript
(`application-questions.ts`, `application-questions.test.ts`,
`mail-recipients.test.ts`, `role-application-prompts.ts`, `role-content.ts`)
with **0 `.js`**; `artifacts/swiftjob-systems/src/` has **0 `.js`** and
**0 `.jsx`**. No compiled shadow sits next to any `.ts` source.
(`artifacts/swiftjob-systems/public/_worker.js` is the pre-existing hosting
worker, unchanged in kind, out of this check's scope; `dist/` regeneration
output is gitignored build product, likewise excluded.)

## Cycle 2 FIXABLE_NOW status (F1–F9 + F2b)

| # | Cycle 2 item | Status in Cycle 3 source/build |
|---|---|---|
| F1 (P1-1) token in analytics `path` | **FIXED (carried)** — pathname-only `page_view` at `App.tsx:174-182` unchanged; Cycle 3 additionally skips `/admin*` page-views (`:180`) |
| F2 (P1-2) route error boundary | **FIXED (carried)** — `App.tsx:142-164,228-317`, present in built entry; coverage of admin nested failures verified above |
| F3 (P2-1) lazy `ImportModal`/`xlsx` | **FIXED** — `ContactsAdmin.tsx:1` imports `lazy,Suspense`; `:16-18` lazy def; `:585-603` `<Suspense fallback={null}>` gate. Build: `ContactsAdmin` 351.93→11.14 kB, `ImportModal` separate 341.62 kB chunk |
| F4 (P2-2) nested `Suspense` in `AdminLayout` | **FIXED** — `AdminLayout.tsx:2,275-284`; fallback variant (`.admin-loading` spinner) functionally equivalent to prescribed snippet |
| F5 (P2-3 opt.) lazy `AdminLayout` | **STILL-BROKEN / not applied** — still eager at `App.tsx:15`; admin shell + icons ship in the entry chunk to public visitors |
| F6 (P2-4 opt.) bare category/apply redirects | **FIXED** — `App.tsx:252-257`, correctly ordered; prescribed form (no `replace` — see caveat/C3-F6b) |
| F7 (P2-5) BOM + line endings | **PARTIAL (unchanged)** — BOMs clean, encoding guard passes; CRLF/mixed persists in `LandingPage.tsx` (723/0), `CareersPage.tsx` (606/27), `index.css` (10,449/0), `index.html` (80/0) |
| F8 (P2-3 opt.) `manualChunks` vendor split | **APPLIED (variant)** — single `vendor: ["react","react-dom","react-dom/client","wouter"]` chunk (`vite.config.ts:54-60`) vs prescribed react/router/query trio; effect achieved (entry 484.63 kB <500, no warning, no limit raise). `@tanstack/react-query` not extracted — remains in entry (optional C3-F8b) |
| F9 (P2-6) `StrictMode` decision | **STILL-BROKEN / not applied** — `main.tsx:10` still renders bare `<App />`; only `StrictMode` hit in `src/` is the `CandidateVerify.tsx:17` comment |
| F2b (N1 opt.) boundary logging/reset | **STILL-BROKEN / not applied** — no `componentDidCatch`, no pathname-keyed reset in `App.tsx:142-164` |

## Findings

### P0 — none
No build/typecheck/encoding failure, no missing route or export, no shadowing
of a defined route, no blank-root on chunk failure (boundary proven to cover
the admin nested path).

### P1 — none remaining in this scope
Cycle 1's P1s (F1, F2) remain fixed; no new P1 introduced by the Cycle 3
changes. The entry-chunk warning is gone by legitimate split, with the
honest caveat that combined initial entry+vendor bytes are unchanged
(~675.30 kB raw) — cacheability improved, payload did not shrink.

### P2 (residuals, all carryovers or prescribed-form caveats)
- **P2-1 (residual of P2-3) · Eager `AdminLayout` still in entry**
  (`App.tsx:15`, F5). Public visitors download admin shell code; entry at
  484.63 kB still contains it alongside the eager public funnel pages and
  `@tanstack/react-query`. Fix: C3-F5.
- **P2-2 (new minor) · Bare redirects push, don't replace**
  (`App.tsx:253,256` via wouter `use-browser-location.js:57-58` default
  `replace=false`). Back-button trap + query-drop on bare URLs. Fix: C3-F6b
  (one word ×2, optional).
- **P2-3 · CRLF/mixed line endings vs `eol=lf`** (F7 remainder; BOM half
  fixed). Fix: C3-F7.
- **P2-4 · No `<StrictMode>`** at `main.tsx:10` while
  `CandidateVerify.tsx:17`'s comment assumes double-invoke behaviour (ref
  guards exist either way). Fix: C3-F9 decision.
- **N1 · Boundary is app-level only:** no local containment in `AdminLayout`
  or around `ImportModal`, no logging, no nav-reset (see coverage section).
  Fix sketches: C3-F2b.

## FIXED / STILL-BROKEN summary

- **FIXED since Cycle 2:** F3 lazy `ImportModal` (+343 kB chunk moved
  on-demand, `ContactsAdmin` 351.93→11.14 kB), F4 admin nested `Suspense`
  (shell persists on page load), F6 bare `/careers/category` +
  `/careers/apply` redirects (route count 29→31, no more `JobPage`
  soft-404s), F8 vendor split (entry 674.99→484.63 kB, warning eliminated
  without raising the limit).
- **STILL-BROKEN (not applied):** F5 lazy `AdminLayout` (eager at
  `App.tsx:15`), F7 line-ending half (CRLF/mixed in 4 files), F9 `StrictMode`
  decision (`main.tsx:10`), F2b boundary logging/reset/local-containment
  (`App.tsx:142-164` unchanged).

## FIXABLE_NOW — exact remaining edits (not applied; this audit is read-only)

**C3-F5 (= Cycle 1/2 F5, P2-1) — lazy-load `AdminLayout`, `src/App.tsx`.**
Delete line 15 (`import { AdminLayout } from "@/pages/Admin/AdminLayout";`)
and add after the eager imports (after line 20, `JobPage`):
```tsx
const AdminLayout = lazy(() =>
  import("@/pages/Admin/AdminLayout").then((m) => ({ default: m.AdminLayout })),
);
```
Safe because the outer `Suspense` (`App.tsx:229`) already wraps every admin
route element, and the new inner boundary (`AdminLayout.tsx:275`) then handles
page-level suspensions. Expected effect: admin shell (+ lucide nav icons)
leaves the entry chunk; `/admin/*` pays one extra small chunk on first hit.

**C3-F6b (new minor, P2-2) — `replace` on bare redirects, `src/App.tsx:253,256`.**
`<Redirect to="/careers" />` → `<Redirect to="/careers" replace />` (both).
Effect: bare URL is replaced in history (no Back trap); query-drop behaviour
unchanged.

**C3-F7 (= F7 remainder, P2-3) — normalize line endings (no content changes).**
Convert CRLF→LF in `src/pages/LandingPage.tsx`, `src/pages/CareersPage.tsx`
(mixed remainder), `src/index.css`, `index.html`, per `.gitattributes`.
Re-run `node scripts/check-encoding.mjs` + frontend typecheck afterwards.

**C3-F8b (optional perf, residual of F8) — extract query chunk,
`vite.config.ts:56-58`.** Add a second manual chunk alongside `vendor`:
```ts
manualChunks: {
  vendor: ["react", "react-dom", "react-dom/client", "wouter"],
  query: ["@tanstack/react-query"],
},
```
Only if further entry shrinkage is wanted; verify the emitted graph after
rebuilding. Do **not** raise `chunkSizeWarningLimit` (currently absent —
keep it that way).

**C3-F9 (= F9, P2-4 decision) — `main.tsx:10`.** Either wrap the render in
`<StrictMode>` (existing ref guards tolerate double-effects; smoke-test
dev-only paths afterwards) or correct the StrictMode-assuming comment at
`CandidateVerify.tsx:17`. Pick one deliberately.

**C3-F2b (= F2b/N1, optional) — local containment + logging.**
Minimal logging-only addition to `RouteErrorBoundary` (`App.tsx:142-164`),
after `getDerivedStateFromError`:
```tsx
  componentDidCatch(error: unknown) {
    console.error("Route failed to load", error);
  }
```
Containment for the two coarse cases, if desired: (a) wrap the admin outlet
in `AdminLayout.tsx:275-284` with a small local boundary so an admin page
chunk failure shows the panel *inside* the shell instead of replacing the
whole `Switch`; (b) likewise wrap `<ImportModal>` at
`ContactsAdmin.tsx:585-603` so an `xlsx` chunk failure disables the modal
instead of the app. Reset-on-navigation would additionally require remounting
the boundary per pathname (e.g. `<RouteErrorBoundary key={pathname}>` via a
small `useLocation` wrapper); only worth it if silent stickiness is observed
— the Reload button already covers recovery.

## Not verified / limits

- No live browser click-through or forced chunk-failure injection: redirect
  behaviour rests on installed wouter 3.10.0 source + `App.tsx` order;
  error-boundary coverage of the admin nested boundary rests on React
  error-propagation semantics (thrown promise → nearest `Suspense`; thrown
  error → nearest error boundary, skipping `Suspense`) + typecheck + built
  bundle presence — not on a runtime stale-chunk simulation.
- The production build ran **locally in static sitemap mode** (no API base
  env; 100 URLs from `src/data/jobs.ts`). Per `AGENTS.md`, a successful local
  build does not mean database migration, email delivery, or deployment
  succeeded — none were attempted.
- Combined entry+vendor byte equivalence is arithmetic on the emitted chunk
  sizes above; per-chunk content attribution (e.g. exact `AdminLayout` bytes
  inside the entry) was not measured with a bundle analyser this cycle.

## Side effects of this audit's commands

- `artifacts/swiftjob-systems/dist/` was regenerated by the instructed build
  (explicitly allowed; `dist/` is gitignored — `git status` shows no dist
  entries).
- The build's `prebuild` (`scripts/generate-sitemap.mjs`) rewrote the tracked
  `artifacts/swiftjob-systems/public/sitemap.xml`; it shows as `M` in
  `git status`. It was already `M` before this audit (heavily modified
  working tree predates C3-02); this audit did not hand-edit it. Parent should
  keep or discard the generated hunk deliberately.
- No other file was touched by the commands above; the only new file is this
  report.
