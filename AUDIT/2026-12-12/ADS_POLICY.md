# SwiftJob — advertising policy and slot hardening

Date: 2026-12-12 · Agent: Ads (1/1) · Scope: `PerchAdSlot` hardening + placement/consent policy.
Decision owner: D7 in `PLAN/2026-12-12/01_DECISIONS_AND_ACCESS.md`. No deployment made.
Files changed by this task only: `artifacts/swiftjob-systems/src/components/site/PerchAdSlot.tsx`
(this hardening) and this report. `LandingPage.tsx` and `index.html` were read, not edited.

---

## 1. Evidence: where ads currently appear

Grep evidence across the repo (`PerchAdSlot|AdSense|adsbygoogle|pagead2|googlesyndication|ca-pub-|perchads`):

| Item | Evidence | Finding |
|---|---|---|
| Perch slot component | `src/components/site/PerchAdSlot.tsx` — `PERCH_EMBED_URL=https://www.perchads.com/embed.js`, space `hwn9hvtqb8` | Only ad code in the repo |
| Perch usage site | `src/pages/LandingPage.tsx:20` (import), `:607` (`<PerchAdSlot />`) | **One placement only**, rendered after `</main>` and before `<SiteFooter />` — i.e. at the very bottom of the landing page, below the enquiry form |
| Perch styles | `src/index.css:6781–6800` (`.perch-ad-placement/-label/-slot`; slot `width:min(300px,100%)`, `min-height:250px`) | Space is reserved before the creative loads (CLS-friendly) |
| AdSense (`adsbygoogle`, `pagead2.googlesyndication.com`, `ca-pub-`) | **Zero code hits** in `src/` and `index.html` | The PLAN references (`00_MASTER_PLAN.md:48–49, 284, 325`; D7 "AdSense") describe AdSense as live, but no AdSense code exists in this repo. Either it was already removed, or it is injected outside the repo. **Owner/coordinator: confirm against the live site** before treating AdSense as present or absent |
| `index.html` | No ad scripts (module entry only) | Nothing to remove there |
| Routes | `src/App.tsx:175–248` | No `/guides`, `/blog`, or other editorial routes exist today |

Before this change the slot injected `embed.js` immediately on mount
(`script.async = true` was already set), on any hostname route it was placed
on, with only a hostname allowlist (`swiftjob.online`, `www.swiftjob.online`)
as a guard. On non-allowlisted hosts (localhost/preview) it still rendered
the labelled, empty 250px box.

## 2. What was hardened (this change)

In `PerchAdSlot.tsx` only; embed URL, space ID, class names, aria label and
cleanup semantics (`script.remove()` + `mount.replaceChildren()`) unchanged.

1. **Route guard — never render on funnel/trust surfaces.** The component now
   returns `null` (no label, no empty box, no script) when the hostname is
   not allowlisted **or** `window.location.pathname` matches:
   - `^/admin(?:/|$)` — all admin routes incl. `/admin/login`
   - `^/candidate(?:/|$)` — candidate portal
   - `^/login(?:/|$)` — incl. `/login/confirm`
   - `^/assessment(?:/|$)` — role assessment
   - `^/careers/.+` — every job-detail/apply context: `/careers/:slug`
     (`JobPage`, `App.tsx:192`), `/careers/apply`, `/careers/apply/success`
     (`App.tsx:184–187`). Segment boundaries mean lookalikes such as
     `/adminx` or `/login-help` are **not** blocked. The bare `/careers`
     list (`App.tsx:193`) is intentionally not matched by this guard —
     see §4.
   The check runs in render (before any DOM output) and again in the effect
   as defence in depth. Limitation, by design: it reads
   `window.location.pathname` at mount/render. The sole current usage
   (`LandingPage`) unmounts on route change, so this is safe today; if the
   slot is ever reused in a persistent layout (e.g. `SiteLayout`), switch to
   a wouter `useLocation` subscription so SPA navigation re-evaluates it.
2. **Lazy load (LCP/INP).** Script injection is deferred via
   `IntersectionObserver` with `rootMargin: "400px"`: the Perch script is
   fetched only when the slot is within 400px of the viewport, and the
   observer disconnects after the first injection. If
   `IntersectionObserver` is unavailable, injection falls back to immediate.
   A visitor who never scrolls near the bottom now costs zero ad requests.
3. **Cleanup** additionally calls `observer.disconnect()`; the existing
   `script.remove()` / `mount.replaceChildren()` cleanup is preserved
   (now `script?.remove()`, safe when nothing was injected yet).

Behaviour change to note: off-allowlist hosts (localhost, preview deploys)
no longer render the empty labelled slot at all.

## 3. Revenue / trust / performance tradeoff

- **Revenue:** unknown from the repo — there is no earnings, impression or
  RPM evidence in code. The single placement is a 300×250 box at the very
  bottom of the landing page (after the enquiry form), the lowest-viewability
  position on the page, so expected yield is minimal. Before deciding, the
  owner should check the Perch dashboard for actual net earnings per 1,000
  landing sessions and weigh that against the intended primary revenue model
  (D1: employer-paid job posts). Do not keep ads on speculated revenue.
- **Trust:** SwiftJob's funnel asks candidates to apply free and trust the
  platform with personal data and screening. Third-party creatives are
  outside the owner's control (quality, relevance, scammy adjacent ads) and
  sit directly under the enquiry form. This is why PLAN §8.3 and D7
  recommend no ads on funnel/trust pages. One labelled slot at the footer is
  a minor issue today; any expansion would compound it.
- **Performance:** PLAN §8.3 budget is LCP < 2.5s on Moto-class 4G,
  initial JS < 200KB gzip, CLS < 0.1. Before: script fetched on every
  landing mount regardless of scroll. After hardening: fetched only near
  viewport; the existing `min-height: 250px` reservation limits CLS when the
  creative arrives. Residual cost once near viewport (third-party JS,
  network, possible overflow of the reserved box, INP contention) remains
  until the slot is removed.

## 4. Recommended placement policy (D7 decision for owner)

**My recommendation: remove ads from all funnel pages now (D7 recommended
default), and permit ads only on future editorial/guide pages.** Two facts
shape this: (a) there are currently **no guide/editorial routes**, so
"guides only" means zero placements today; (b) the landing slot's yield is
likely negligible (§3). Keeping the landing slot is defensible only as an
explicit interim choice by the owner, with the hardened guard + lazy load
in place, to be revisited when guide pages exist.

| Surface | Policy |
|---|---|
| `/admin/*`, `/candidate/*`, `/login/*`, `/assessment`, `/careers/:slug`, `/careers/apply*` | **Never** — enforced by the hardened guard |
| `/` (landing), `/careers` (list), `/for-employers`, campaign/referral landings | **No ads** under the recommendation. Note: the guard blocks job-detail/apply contexts but not the bare `/careers` list; treat the list as funnel and keep it ad-free by placement decision |
| Future `/guides/*` editorial pages | Ads permitted **only** below editorial content, lazy-loaded, labelled "Advertisement", and consent-gated (§5) |
| `/r/:code`, `/campaign/:slug`, `/referral/:code` | Currently **not** in the guard's blocklist and not used as placements. `/r/*` is treated as private by `SiteLayout.tsx:66` (noindex). Recommended: add `/^\/r(?:\/|$)/` (and consider campaign/referral landings) to `BLOCKED_PATH_PATTERNS` as a one-line follow-up before any reuse |

Owner decision needed (D7 checkboxes): remove site-wide (recommended) /
keep only on guide pages / keep as-is. This task does not make that call.

## 5. Consent (UK PECR / GDPR ePrivacy) — finding, no banner built

- **Finding: there is no consent banner or consent-gating code in `src/`**
  (grep for `consent|cookie` finds only the `sj-locale` preference cookie
  logic in `src/lib/locale.ts` and Privacy copy in `src/pages/Legal.tsx`).
- Ad scripts such as Perch `embed.js` (and AdSense, if ever reintroduced)
  typically set advertising/identifier cookies and receive device/IP data
  by virtue of the request. Non-essential cookies require **prior opt-in
  consent** for UK/EEA visitors under PECR (reg. 6) / ePrivacy rules.
  The current slot loads (now: near-viewport) with no consent check, so
  keeping any ad for UK/EEA traffic has a compliance gap until a consent
  mechanism exists. This report is not legal advice; the owner should
  confirm current Perch/AdSense terms for UK/EEA (including any certified-CMP
  requirement for personalised ads) and Canada requirements (D11) before
  serving ads there.
- `Legal.tsx` (PrivacyPolicy) currently discloses first-party analytics,
  the `sj-locale` cookie ("not an advertising cookie", lines 167–178) and
  the Meta Pixel (lines 154–164; `tracking.ts:38–40` loads it only if
  `VITE_META_PIXEL_ID` is configured). It makes **no mention of Perch or
  advertising cookies**. If ads are kept anywhere, the Privacy page must
  disclose the ad partner, purposes, cookies and opt-out; if ads are
  removed, this gap closes for ads. (Meta Pixel consent-gating is an
  adjacent owner item, out of scope here.)
- Per instructions, **no banner was built**. Prerequisite before any
  future guide-page ads: a consent mechanism whose state the slot checks
  before injecting (e.g. extend `isAdAllowedHere()` with a consent flag).

## 6. Coordinator snippet: remove PerchAdSlot from LandingPage if owner chooses removal

Owner of `LandingPage.tsx` applies (this agent must not edit that file):

```diff
--- a/artifacts/swiftjob-systems/src/pages/LandingPage.tsx
+++ b/artifacts/swiftjob-systems/src/pages/LandingPage.tsx
@@
-import { PerchAdSlot } from "@/components/site/PerchAdSlot";
@@
       </main>
-      <PerchAdSlot />
       <SiteFooter />
```

Concretely: delete the import on line 20 and the `<PerchAdSlot />` element
on line 607. Follow-ups for the coordinator/owner after removal: grep again
for `PerchAdSlot` (today: only these two lines plus the component itself);
then either delete `PerchAdSlot.tsx` and the `.perch-ad-*` CSS
(`index.css:6781–6800`), or retain the hardened component unused if a
future consent-gated guides placement is planned. No `index.html` change
is needed (no ad scripts there).

## 7. Verification

- **Route-guard patterns:** a Node script extracted the actual regex
  literals from the shipped `PerchAdSlot.tsx` and tested 23 paths
  (blocked: `/admin`, `/admin/`, `/admin/jobs`, `/candidate/*`, `/login`,
  `/login/confirm`, `/assessment`, `/careers/apply`,
  `/careers/apply/success`, `/careers/<slug>`; allowed: `/`, `/careers`,
  `/privacy`, `/terms`, `/for-employers`, and lookalikes `/adminx`,
  `/login-help`, `/candidate-careers`, `/assessments`). **All 23 pass.**
  (An earlier inline-shell run appeared to fail 3 exact-path cases; that
  was PowerShell mangling `$` in the inline regexes — the extracted-pattern
  file test above is the reliable result.)
- **Typecheck:** isolated `tsc` on `PerchAdSlot.tsx` (`--jsx react-jsx`,
  DOM lib, `skipLibCheck`) **passes**. The full-project `pnpm typecheck`
  currently fails **only** in `src/pages/Admin/JobsAdmin.tsx`
  (TS17014/TS1005/TS1381, lines 695/906–908) — another agent's concurrent
  uncommitted work, untouched by this task. Re-run the full typecheck
  after that file is fixed; do not read the current red as caused by this
  change. Component signature is unchanged (no props), so `LandingPage`
  usage is unaffected.
- **Visual/live check:** not possible from localhost — the hostname
  allowlist correctly suppresses the slot off production hosts. A
  production-hostname browser check (slot absent on blocked routes,
  script absent from network tab until scroll within 400px) remains for
  whoever deploys, if the owner keeps the slot.
- **Encoding:** strict UTF-8 validation of both delivered files — see the
  closing line of the agent handoff for this task (both files checked
  after writing; no BOM assumed).
