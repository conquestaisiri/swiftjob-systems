# Cycle 4 · C4-02 — Re-verification: frontend build, routes, loading (READ-ONLY)

Date: 2026-12-12 · Scope: re-verify Cycle 3 (`CYCLE3_02_BUILD.md`) items in
`artifacts/swiftjob-systems`: encoding check, frontend typecheck, production
build, chunk sizes (entry/vendor/`ImportModal`/`CategoryLanding` lazy), route
count 31, bare-redirect `replace` behaviour for `/careers/category` +
`/careers/apply`, `RouteErrorBoundary` coverage of lazy-chunk failures inside
the admin nested boundary, `AdminLayout` eager-import status (F5), and a
stray-file scan.
Method: read `CYCLE3_02_BUILD.md`, full `src/App.tsx`,
`artifacts/swiftjob-systems/vite.config.ts`, `AdminLayout.tsx` (nested
`Suspense` outlet) and `main.tsx`; grepped every route/`Suspense`/boundary hit
in `src/`; inspected installed wouter 3.10.0 `Redirect`/`navigate` source; ran
the three commands below; measured `dist/` chunks, entry-bundle strings, and
file line-endings/BOMs on disk. No source code was edited. Side effects:
`dist/` regenerated (allowed), the build's `prebuild` rewrote
`public/sitemap.xml` (already `M` before this audit), and this file.

## Verdict

**PASS WITH RESIDUAL P2s.** Encoding, typecheck, and production build are all
green again. Exactly one Cycle 3 FIXABLE_NOW item was applied since Cycle 3
and is proven now: **C3-F6b — both bare redirects gained `replace`**
(`App.tsx:248,251`), so the back-button trap from Cycle 3 is closed. All
Cycle 3 "fixed" items hold unchanged: lazy `ImportModal`/`xlsx` (F3), nested
`Suspense` in `AdminLayout` (F4), bare category/apply redirects (F6), vendor
`manualChunks` split (F8 variant). The entry chunk is 485.04 kB — still under
the 500 kB warning threshold with **no** `chunkSizeWarningLimit` raise and no
chunk-size warning in this build. Source still defines exactly **31 Route
elements** (regex count `<Route[\s>]` = 31: 30 pathed + 1 catch-all), and the
green typecheck + build prove every lazy named export resolves, including the
lazy `CategoryLanding` chunk (10.93 kB, not preloaded). No P0, no P1 in this
scope. Still not applied: F5 (lazy `AdminLayout` — still eager at
`App.tsx:15`, proven in the entry bundle), F7 line-ending half, F9
`StrictMode`, F2b boundary logging/reset/local-containment.

| Check | Result |
|---|---|
| `node scripts/check-encoding.mjs` | ✅ PASS — "Encoding check passed: no mojibake or BOM found." |
| `pnpm --filter @workspace/swiftjob-systems run typecheck` | ✅ PASS — silent exit 0 (`tsc -p tsconfig.json --noEmit`) |
| `pnpm --filter @workspace/swiftjob-systems run build` | ✅ PASS — built in 23.32s, 2128 modules, 49 JS chunks + 1 CSS, **no >500 kB warning** |
| Entry chunk (`index-tQMmsVb2.js`) | ✅ 485.04 kB │ gzip 115.19 (Cycle 3: 484.63 │ 115.02) — still under threshold |
| Vendor chunk (`vendor-DU9ufTl8.js`) | ✅ Unchanged hash/size: 190.67 kB │ gzip 60.94 (`vite.config.ts:56-58`) |
| `ImportModal` chunk | ✅ Separate lazy chunk: 341.62 kB │ gzip 117.18 (unchanged size vs Cycle 3) |
| `CategoryLanding` chunk | ✅ Lazy separate chunk: 10.93 kB │ gzip 3.94, **not** in built `index.html` preloads |
| `ContactsAdmin` chunk | ✅ 11.14 kB │ gzip 3.79 (unchanged) |
| Bare redirects `replace` | ✅ **Fixed since Cycle 3 (C3-F6b applied)** — `<Redirect to="/careers" replace />` ×2 (`App.tsx:248,251`) |
| Nested `Suspense` in admin | ✅ Holds — `AdminLayout.tsx:275-284` wraps children; shell persists on load |
| `RouteErrorBoundary` covers admin lazy failures? | ✅ Yes — catches them (see dedicated section); app-level/coarse, unchanged |
| Routes resolve | ✅ 31/31 Route elements (30 pathed + catch-all); green typecheck proves every lazy named export |
| `AdminLayout` eager (F5) | ❌ Still eager — `App.tsx:15`; `admin-shell`/`admin-loading` strings present in entry bundle |
| Stray `.js` shadows in `shared/`/`src/` | ✅ Absent — 0 `.js`/`.jsx` in either tree; `shared/` holds only the same 5 `.ts` files |

## Command transcripts (summary)

### 1. Encoding — `node scripts/check-encoding.mjs`

```
Encoding check passed: no mojibake or BOM found.
EXIT:0
```

Independent byte check confirms no BOMs in the Cycle 2/3 set plus
`App.tsx`/`main.tsx` (`BOM=false` for all six probed files). Line endings were
**not** normalized (F7 still partial):

| File | Bytes (C4) | BOM | CRLF | LF-only | vs Cycle 3 |
|---|---|---|---|---|---|
| `src/pages/LandingPage.tsx` | 28,690 | False | 774 | 0 | was 26,475 B / 723 CRLF — grew with edits, still pure CRLF |
| `src/pages/CareersPage.tsx` | 22,346 | False | 606 | 27 (mixed) | identical to Cycle 3 |
| `src/index.css` | 223,482 | False | 10,450 | 0 | was 223,383 B / 10,449 CRLF (+99 B / +1 line) |
| `index.html` | 3,473 | False | 80 | 0 | identical to Cycle 3 |
| `src/App.tsx` | 12,170 | False | 0 | 320 (clean LF) | was 12,349 B / 325 LF — routes shifted up 5 lines |
| `src/main.tsx` | 223 | False | 0 | 10 (clean LF) | identical to Cycle 3 |

### 2. Typecheck — `pnpm --filter @workspace/swiftjob-systems run typecheck`

```
$ tsc -p tsconfig.json --noEmit
EXIT:0
```

Silent exit 0. Proves every `lazy().then(m => …)` named export in `App.tsx`
still exists — including `CategoryLandingPage` (`App.tsx:68-72`) and the lazy
`ImportModal` in `ContactsAdmin.tsx:16-18` — and all props contracts
(including the admin token render-prop pattern) match.

### 3. Production build — `pnpm --filter @workspace/swiftjob-systems run build`

```
$ node scripts/generate-sitemap.mjs
Sitemap: static mode (no API base configured); using src/data/jobs.ts only.
Generated sitemap with 108 URLs (5 core, 95 jobs, 8 categories)
$ vite build --config vite.config.ts
vite v7.3.6 building client environment for production...
src/components/ui/tooltip.tsx (2:0): Error when using sourcemap for reporting an error: Can't resolve original location of error.
✓ 2128 modules transformed.
dist/public/index.html                                        3.65 kB │ gzip:   0.96 kB
dist/public/assets/index-DEyAET9y.css                         249.95 kB │ gzip:  44.75 kB
… (lazy route chunks, mostly 1–32 kB) …
dist/public/assets/CategoryLanding-CAex4FL1.js                 10.93 kB │ gzip:   3.94 kB
dist/public/assets/ContactsAdmin-CL4JA1xZ.js                   11.14 kB │ gzip:   3.79 kB
dist/public/assets/vendor-DU9ufTl8.js                         190.67 kB │ gzip:  60.94 kB
dist/public/assets/ImportModal-CrU7hG3-.js                    341.62 kB │ gzip: 117.18 kB
dist/public/assets/index-tQMmsVb2.js                          485.04 kB │ gzip: 115.19 kB
✓ built in 23.32s
EXIT:0
```

`dist/public/assets` verified on disk: **49 JS + 1 CSS = 50 files** (same as
Cycle 3). Built `index.html` loads the entry as a module script and
`<link rel="modulepreload">`s only `vendor-DU9ufTl8.js` — neither
`ImportModal` nor `CategoryLanding` is preloaded (both
`html.includes(...)` = false), confirming they stay behind their lazy gates.
The string "failed to load" is present in the built entry chunk, confirming
`RouteErrorBoundary` shipped. Module count (2128) is unchanged from Cycles
1–3. Wall time (23.32s vs 11.88s in Cycle 3) is machine/load variance on an
otherwise identical module graph, not a regression signal.

**Chunk table vs Cycle 3 (the load-bearing numbers):**

| Chunk | Cycle 3 | Cycle 4 | Delta |
|---|---|---|---|
| Entry `index-*.js` | 484.63 kB │ gzip 115.02 (484,625 B) | **485.04 kB │ gzip 115.19** (485,041 B) | +0.41 kB raw (+416 B); **still no >500 kB warning** |
| `vendor-*.js` | 190.67 kB │ gzip 60.94 (190,665 B) | **190.67 kB │ gzip 60.94** (190,665 B, same hash `DU9ufTl8`) | unchanged |
| `ImportModal-*.js` | 341.62 kB │ gzip 117.18 (341,624 B) | **341.62 kB │ gzip 117.18** (341,624 B) | unchanged size |
| `CategoryLanding-*.js` | lazy (size not headlined) | **10.93 kB │ gzip 3.94** (10,926 B) | recorded this cycle; lazy, not preloaded |
| `ContactsAdmin-*.js` | 11.14 kB │ gzip 3.79 (11,136 B) | **11.14 kB │ gzip 3.79** (11,136 B) | unchanged |
| CSS `index-*.css` | 249.93 kB │ gzip 44.74 (249,9xx B) | 249.95 kB │ gzip 44.75 (249,950 B) | negligible drift |
| `index.html` | 3.65 kB │ gzip 0.96 | 3.65 kB │ gzip 0.96 | unchanged |

Caveats on reading this honestly (unchanged from Cycle 3, re-verified):

- **Entry+vendor combined ≈ 675.71 kB raw (gzip ≈176.13)** — essentially the
  Cycle 3 combined weight (675.30 │ 175.96). The split never reduced
  first-paint bytes (vendor is modulepreloaded); its benefit is cacheability.
  `vite.config.ts` still contains **no** `chunkSizeWarningLimit` (grepped:
  absent), so the absent warning is legitimate, not silenced.
- `ContactsAdmin` + `ImportModal` ≈ 352.76 kB raw, same as Cycle 3: weight
  stays moved behind the `importingOpen` gate (`ContactsAdmin.tsx:585-603`)
  instead of being saved.
- The entry grew only +416 B cycle-over-cycle (the two `replace` props plus
  ordinary eager-page working-tree drift). Remaining build noise is
  unchanged: the `tooltip.tsx` sourcemap line (vendored-shadcn quirk; build
  succeeds) and the static-mode sitemap prebuild — now **108 URLs**
  (5 core / 95 jobs / 8 categories, vs 100 in Cycle 3) from `src/data/jobs.ts`
  only. The count moved because the catalogue moved; it says nothing about
  the live sitemap.

## Route inventory — 31/31 resolving

`App.tsx:226-309` contains **31 Route elements: 30 pathed + 1 pathless
catch-all** — confirmed three ways this cycle: full read of `App.tsx`,
repo grep (no other route definitions in `src/`), and a regex count
(`<Route[\s>]` = 31). The green typecheck proves each lazy named export; the
green build emits a chunk for every lazy route. Line numbers shifted −5 vs
Cycle 3 (file is 320 lines now); paths, order, and components are identical.

| # | Path (App.tsx) | Component | Load |
|---|---|---|---|
| 1 | `/` (226) | `LandingPage` | eager |
| 2 | `/login` (227) | `CandidateLogin` | lazy |
| 3 | `/login/confirm` (228) | `CandidateVerify` | lazy |
| 4 | `/candidate/applications` (229-232) | `CandidateApplications` | lazy |
| 5 | `/candidate/profile` (233) | `CandidateProfile` | lazy |
| 6 | `/candidate/referrals` (234) | `CandidateReferrals` | lazy |
| 7 | `/careers/apply/success` (235-238) | `ApplicationSuccess` | lazy |
| 8 | `/assessment` (239) | `AssessmentPage` | lazy |
| 9 | `/privacy` (240) | `PrivacyPolicy` | lazy (shared `Legal` chunk) |
| 10 | `/terms` (241) | `TermsOfService` | lazy (shared `Legal` chunk) |
| 11 | `/for-employers` (242) | `ForEmployers` → `m.ForEmployersPage` | lazy |
| 12 | `/careers/category/:department` (243-246) | `CategoryLandingPage` | lazy — own 10.93 kB chunk |
| 13 | **`/careers/category` (247-249)** | **`<Redirect to="/careers" replace />`** | **C3-F6b applied this cycle** |
| 14 | **`/careers/apply` (250-252)** | **`<Redirect to="/careers" replace />`** | **C3-F6b applied this cycle** |
| 15 | `/careers/:slug` (253) | `JobPage` | eager |
| 16 | `/careers` (254) | `CareersPage` | eager |
| 17 | `/referral/:code` (255) | `ReferralPage` | lazy |
| 18 | `/r/:code` (256) | `CandidateReferralLanding` | lazy |
| 19 | `/campaign/:slug` (257) | `CampaignLanding` | lazy |
| 20 | `/admin/login` (258) | `AdminLogin` | lazy |
| 21 | `/admin` (259-263) | `Overview` in `AdminLayout view="overview"` | lazy page |
| 22 | `/admin/applications` (264-268) | `Applications` via `(token) => …` | lazy |
| 23 | `/admin/referrals` (269-273) | `ReferralsAdmin` via token | lazy |
| 24 | `/admin/candidate-referrals` (274-278) | `CandidateReferralRewardsAdmin` via token | lazy |
| 25 | `/admin/contacts` (279-283) | `ContactsAdmin` via token | lazy |
| 26 | `/admin/jobs` (284-288) | `JobsAdmin` via token | lazy |
| 27 | `/admin/mail` (289-293) | `MailAdmin` via token | lazy |
| 28 | `/admin/campaigns` (294-298) | `CampaignsAdmin` (static child) | lazy |
| 29 | `/admin/activity` (299-303) | `ActivityAdmin` via token | lazy |
| 30 | `/admin/settings` (304-308) | `Settings` (static child) | lazy |
| 31 | *(no path — catch-all)* (309) | `NotFound` | lazy default import |

Admin token contract unchanged and correct: `AdminLayoutProps.children` is
`ReactNode | ((token: string) => ReactNode)` (`AdminLayout.tsx:119-122`),
invoked at `:283`; the three no-token pages are static children, the seven
token pages render-props. `AdminLayout` is still **eagerly** imported
(`App.tsx:15`) — see F5 below.

## Bare redirects `/careers/category` + `/careers/apply` — `replace` now applied (C3-F6b: FIXED)

Verified source (`App.tsx:6` imports `Redirect` from wouter; `:247-252`):

```tsx
<Route path="/careers/category">
  <Redirect to="/careers" replace />
</Route>
<Route path="/careers/apply">
  <Redirect to="/careers" replace />
</Route>
```

Why this is correct, from the installed wouter 3.10.0 source
(`node_modules/.pnpm/wouter@3.10.0_react@19.1.0`), re-inspected this cycle:

1. **Placement unchanged and load-bearing.** Both bare routes sit *after*
   `/careers/category/:department` (`:243-246`) and *before* `/careers/:slug`
   (`:253`). Under `Switch` first-match semantics with `nest` undefined
   (exact match by default), an exact bare path wins before `:slug` can
   capture `category`/`apply` as a job slug; the department and
   apply-success neighbours are unaffected.
2. **`replace` now propagates.** `Redirect` (`src/index.js:357-361`) calls
   `navigate(to || href, props)` in a layout effect — `props` now carries
   `replace: true`. `navigate` (`src/use-browser-location.js:57-58`) is
   `history[replace ? "replaceState" : "pushState"](state, "", to)`, so both
   bare URLs are now **replaced** in history with `/careers` instead of
   pushed. The Cycle 3 back-button trap (Back → bare URL → immediate
   re-redirect forward) is closed: Back from `/careers` returns to wherever
   the visitor was before the bare URL, not to the bare URL itself.
3. **Residual caveats (unchanged, by design):** the target is the literal
   `"/careers"`, so any query/hash on the bare URL (e.g. `utm_*`) is still
   dropped; trailing-slash variants (e.g. `/careers/category/`) are not
   separately routed and fall to `:slug`/catch-all per exact matching, same
   as every other route here. Neither is a regression.
4. **Observation (outside C3-F6b scope, unchanged):** `AdminLayout`'s own
   unauthenticated `<Redirect to="/admin/login" />` (`AdminLayout.tsx:173,177`)
   still has no `replace` — the same push pattern, deliberately unchanged
   this cycle. Noted for completeness only; either behaviour is defensible
   there (login is a real destination, unlike the bare-path bounce).

This is a code-level verification (per brief: behaviour in code, from
installed wouter source + `App.tsx` order); no live click-through was run.

## Nested `Suspense` in `AdminLayout` — holds (F4, unchanged)

`AdminLayout.tsx` imports `Suspense` (`:2`) and wraps the content outlet
inside `<main id="admin-content">` (`:260-285`) with the styled
`.admin-loading` spinner fallback (`index.css`, present since Cycle 3).
Repo-wide `Suspense` hits in `src/` are exactly: `App.tsx:2,224,311`,
`AdminLayout.tsx:2,275,284`, `ContactsAdmin.tsx:1,585,603`, and the
`index.css:10185` comment — identical set to Cycle 3 (line numbers shifted
only where `App.tsx` shrank). On admin-to-admin lazy navigation the eager
shell (header, sidebar, `navOpen`/`isNarrow` state at
`AdminLayout.tsx:132-141`, token at `:125`) stays mounted and only `<main>`
swaps to the spinner. The outer boundary (`App.tsx:224`) remains the
fallback for public lazy routes and `/admin/login` (no shell).

## `RouteErrorBoundary` coverage of admin lazy-chunk failures — YES, app-level (unchanged)

The brief's specific question: does the boundary catch failures of lazy chunks
that suspend into the **admin nested** boundary? **Yes — re-verified this
cycle.** The tree (line numbers as of Cycle 4):

```
RouteErrorBoundary            App.tsx:223   (class, :142-164)
└─ Suspense (outer)           App.tsx:224
   └─ Switch                  App.tsx:225
      └─ Route /admin/contacts   App.tsx:279
         └─ AdminLayout (eager, App.tsx:15)
            └─ Suspense (inner)     AdminLayout.tsx:275
               └─ children(token) → <ContactsAdmin/> (lazy)
```

- **Pending chunk** ⇒ nearest `Suspense` (inner, `AdminLayout.tsx:275`)
  catches the thrown promise ⇒ spinner inside the persisting shell (F4
  working as designed).
- **Rejected chunk** ⇒ the lazy component throws the *error* on re-render;
  `Suspense` boundaries only consume thrown thenables and re-throw errors
  upward, so the nearest ancestor **error** boundary is
  `RouteErrorBoundary` (`App.tsx:142-164`, mounted at `:223`). The inner and
  outer `Suspense` wrappers in between do not intercept it. The boundary
  renders its `role="alert"` "Sorry - this page failed to load." + Reload
  panel instead of blanking `#root`. Same propagation covers every admin
  page chunk, errors from the `(token) => …` invocation itself
  (`AdminLayout.tsx:283`), and the `ImportModal` chunk. The "failed to load"
  string is present in the built entry chunk this cycle, confirming the
  boundary shipped.

Coverage limits (all unchanged from Cycle 3, re-confirmed by grep/read):

1. **Coarse blast radius.** No error boundary *inside* `AdminLayout`, so an
   admin chunk failure replaces the entire `Switch` — shell included — with
   the alert panel. Shell persistence (F4) protects *loading*, not *failure*.
2. **`ImportModal` failure takes the whole app UI.** Its local boundary is
   only `<Suspense fallback={null}>` (`ContactsAdmin.tsx:585-603`): pending
   is handled, rejection propagates ContactsAdmin → inner `Suspense` →
   outer `Suspense` → `RouteErrorBoundary`. Correct (no blank root),
   disproportionate. Optional local-boundary sketch in FIXABLE_NOW.
3. **Sticky + silent.** No `componentDidCatch` (grepped: absent —
   `s.includes('componentDidCatch')` = false) and no reset-on-navigation:
   once `failed` is true (`:146-149`) only the Reload button (`:155-160`)
   recovers; Back/forward or a link click will not clear it.
4. **Outside the boundary:** `PageViewTracker` (`App.tsx:222`) and `Toaster`
   (`:314`), plus the providers, sit outside — errors there still blank the
   root. None is lazy, so acceptable. Event-handler/async errors are caught
   by no React boundary, as always.

## `AdminLayout` eager import (F5) — STILL not applied

`App.tsx:15` is still `import { AdminLayout } from "@/pages/Admin/AdminLayout";`
(a static import, unlike every other admin surface which is `lazy()` at
`App.tsx:74-118`). Bundle evidence this cycle: the strings `admin-shell` and
`admin-loading` are present in the built **entry** chunk
(`index-tQMmsVb2.js`), proving the shell (and its lucide nav icons) still
ships to public visitors in first paint. The entry at 485.04 kB therefore
still contains admin shell code alongside the eager public funnel pages and
`@tanstack/react-query`. C3-F5's prescribed fix (delete line 15, add the
`lazy()` wrapper after the `JobPage` eager import at `:20`) remains safe —
the outer `Suspense` (`App.tsx:224`) wraps every admin route element — and
remains unapplied. Carried to FIXABLE_NOW as C4-F5.

## Stray `.js` shadow files — absent ✅

Recursive scans: `shared/` contains exactly five files, all TypeScript
(`application-questions.ts`, `application-questions.test.ts`,
`mail-recipients.test.ts`, `role-application-prompts.ts`, `role-content.ts`)
with **0 `.js`**; `artifacts/swiftjob-systems/src/` has **0 `.js`** and
**0 `.jsx`**. No compiled shadow sits next to any `.ts` source.
(`artifacts/swiftjob-systems/public/_worker.js` is the pre-existing hosting
worker, unchanged in kind, out of this check's scope; `dist/` regeneration
output is gitignored build product, likewise excluded.)

## Cycle 3 FIXABLE_NOW status

| # | Cycle 3 item | Status in Cycle 4 source/build |
|---|---|---|
| C3-F5 (= F5, P2-1) lazy `AdminLayout` | **STILL-BROKEN / not applied** — still eager at `App.tsx:15`; `admin-shell`/`admin-loading` in entry bundle |
| C3-F6b (P2-2) `replace` on bare redirects | **FIXED** — `App.tsx:248,251` now `<Redirect to="/careers" replace />` ×2; wouter `navigate` propagates `replace` → `replaceState` (`use-browser-location.js:57-58`); back-button trap closed |
| C3-F7 (= F7 remainder, P2-3) line endings | **PARTIAL (unchanged drift)** — BOMs clean, encoding guard passes; CRLF/mixed persists in `LandingPage.tsx` (774/0), `CareersPage.tsx` (606/27), `index.css` (10,450/0), `index.html` (80/0) |
| C3-F8b (optional perf) query `manualChunks` | **Not applied (optional)** — `vite.config.ts:56-58` still single `vendor` chunk; `chunkSizeWarningLimit` still absent (verified) |
| C3-F9 (= F9, P2-4) `StrictMode` decision | **STILL-BROKEN / not applied** — `main.tsx:10` still renders bare `<App />` |
| C3-F2b (= F2b/N1, optional) boundary logging/containment | **STILL-BROKEN / not applied** — no `componentDidCatch`, no local boundaries, no nav-reset in `App.tsx:142-164` |

## Findings

### P0 — none
No build/typecheck/encoding failure, no missing route or export, no shadowing
of a defined route, no blank-root on chunk failure (boundary proven to cover
the admin nested path).

### P1 — none remaining in this scope
Cycle 1's P1s (F1 analytics path, F2 route error boundary) remain fixed; no
new P1 introduced. The entry-chunk warning remains absent by legitimate
split, with the honest caveat that combined initial entry+vendor bytes are
unchanged (~675.71 kB raw) — cacheability improved, payload did not shrink.

### P2 (residuals, all carryovers)
- **P2-1 (residual of P2-3) · Eager `AdminLayout` still in entry**
  (`App.tsx:15`, F5/C4-F5). Public visitors download admin shell code.
  Fix: C4-F5.
- **P2-2 · CRLF/mixed line endings vs `eol=lf`** (F7 remainder; BOM half
  fixed and holding). `LandingPage.tsx` grew further into CRLF territory
  (723→774 CRLF) with ordinary edits. Fix: C4-F7.
- **P2-3 · No `<StrictMode>`** at `main.tsx:10` while
  `CandidateVerify.tsx`'s comment assumes double-invoke behaviour (ref
  guards exist either way). Fix: C4-F9 decision.
- **N1 · Boundary is app-level only:** no local containment in `AdminLayout`
  or around `ImportModal`, no logging, no nav-reset (see coverage section).
  Fix sketches: C4-F2b. (Cycle 3's P2-2 back-button trap is **resolved** —
  listed here only to record the closure.)

## FIXED / STILL-BROKEN summary (since Cycle 3)

- **FIXED since Cycle 3:** C3-F6b only (in this scope) — bare
  `/careers/category` + `/careers/apply` redirects now use `replace`
  (`App.tsx:248,251`); history no longer traps Back. All Cycle 3 fixes
  (F3/F4/F6/F8) verified still holding in source and build output.
- **STILL-BROKEN (not applied):** F5 lazy `AdminLayout` (eager at
  `App.tsx:15`, proven in entry bundle), F7 line-ending half (CRLF/mixed in
  4 files), F9 `StrictMode` decision (`main.tsx:10`), F2b boundary
  logging/local-containment/reset (`App.tsx:142-164` unchanged). C3-F8b
  (optional query chunk) also not applied — optional, no defect.

## FIXABLE_NOW — exact remaining edits (not applied; this audit is read-only)

**C4-F5 (= Cycle 1/2/3 F5, P2-1) — lazy-load `AdminLayout`, `src/App.tsx`.**
Delete line 15 (`import { AdminLayout } from "@/pages/Admin/AdminLayout";`)
and add after the eager imports (after line 20, `JobPage`):
```tsx
const AdminLayout = lazy(() =>
  import("@/pages/Admin/AdminLayout").then((m) => ({ default: m.AdminLayout })),
);
```
Safe because the outer `Suspense` (`App.tsx:224`) already wraps every admin
route element, and the inner boundary (`AdminLayout.tsx:275`) then handles
page-level suspensions. Expected effect: admin shell (+ lucide nav icons)
leaves the entry chunk (today proven present via `admin-shell`/`admin-loading`
strings in the entry bundle); `/admin/*` pays one extra small chunk on first
hit. Note: this is the only remaining FIXABLE item with measurable
first-paint-byte effect for public visitors.

**C4-F7 (= F7 remainder, P2-2) — normalize line endings (no content changes).**
Convert CRLF→LF in `src/pages/LandingPage.tsx`, `src/pages/CareersPage.tsx`
(mixed remainder), `src/index.css`, `index.html`, per `.gitattributes`.
Re-run `node scripts/check-encoding.mjs` + frontend typecheck afterwards.

**C4-F8b (optional perf, residual of F8) — extract query chunk,
`vite.config.ts:56-58`.** Add a second manual chunk alongside `vendor`:
```ts
manualChunks: {
  vendor: ["react", "react-dom", "react-dom/client", "wouter"],
  query: ["@tanstack/react-query"],
},
```
Only if further entry shrinkage is wanted; verify the emitted graph after
rebuilding. Do **not** raise `chunkSizeWarningLimit` (currently absent —
keep it that way; entry is 485.04 kB, under threshold unaided).

**C4-F9 (= F9, P2-3 decision) — `main.tsx:10`.** Either wrap the render in
`<StrictMode>` (existing ref guards tolerate double-effects; smoke-test
dev-only paths afterwards) or correct the StrictMode-assuming comment in
`CandidateVerify.tsx`. Pick one deliberately.

**C4-F2b (= F2b/N1, optional) — local containment + logging.**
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

**Already applied — do not reapply:** C3-F6b `replace` on the bare redirects
(`App.tsx:248,251`) is in place and verified against wouter 3.10.0 source.

## Not verified / limits

- No live browser click-through or forced chunk-failure injection: redirect
  `replace` behaviour rests on installed wouter 3.10.0 source
  (`src/index.js:357-361`, `src/use-browser-location.js:57-58`) + `App.tsx`
  order; error-boundary coverage of the admin nested boundary rests on React
  error-propagation semantics (thrown promise → nearest `Suspense`; thrown
  error → nearest error boundary, skipping `Suspense`) + typecheck + built
  bundle presence — not on a runtime stale-chunk simulation.
- The production build ran **locally in static sitemap mode** (no API base
  env; 108 URLs from `src/data/jobs.ts`). Per `AGENTS.md`, a successful local
  build does not mean database migration, email delivery, or deployment
  succeeded — none were attempted.
- Combined entry+vendor byte equivalence is arithmetic on the emitted chunk
  sizes above; per-chunk content attribution beyond bundle-string presence
  (e.g. exact `AdminLayout` bytes inside the entry) was not measured with a
  bundle analyser this cycle.

## Side effects of this audit's commands

- `artifacts/swiftjob-systems/dist/` was regenerated by the instructed build
  (explicitly allowed; `dist/` is gitignored — `git status` shows no dist
  entries).
- The build's `prebuild` (`scripts/generate-sitemap.mjs`) rewrote the tracked
  `artifacts/swiftjob-systems/public/sitemap.xml`; it shows as `M` in
  `git status`. It was already `M` before this audit (the heavily modified
  working tree predates C4-02; initial `git status` in this session already
  listed it). This audit did not hand-edit it. Parent should keep or discard
  the generated hunk deliberately.
- No other file was touched by the commands above; the only new file is this
  report.
