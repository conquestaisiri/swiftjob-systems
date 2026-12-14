# C10_04 — Regression check of C9_04 auth fixes (read-only)

Date: 2026-12-14 · Scope: the seven C9-04 fix areas named in the brief —
Turnstile callback-ref remount across magic/password switches, Turnstile
compact-size path, mode-toggle semantics, CandidateVerify token strip /
timer cleanup / single destination, error `id`+`aria-describedby`,
AdminLogin title + signed-in redirect, mobile auth CSS ≤560px.
Baseline code: `1422a54` ("Cycle 9 fixes: auth turnstile remount, …"),
files `src/lib/turnstile.tsx`, `src/pages/CandidateLogin.tsx`,
`src/pages/CandidateVerify.tsx`, `src/pages/Admin/AdminLogin.tsx`,
`src/index.css`.
Method: code trace plus a local Vite preview (`127.0.0.1:5174`, preview
server stopped afterwards) driven in isolated browser contexts, with
`/api/auth/verify` and `/api/auth/magic-link` intercepted locally (no real
submissions, emails, or production traffic). No secret/env values were
read. Concurrent unrelated WIP in the working tree (other sessions) did
not touch the five files above during the run.

**Turnstile preview caveat (applies to §1–§2):** the widget renders only
when `VITE_TURNSTILE_SITE_KEY` is set (`turnstile.tsx:15-16,143`;
consumers mount the container only under `turnstile.enabled`,
`CandidateLogin.tsx:239`, `AdminLogin.tsx:180`). This preview had no site
key (no `.env`; `.env.example` carries an empty value), so measured widget
count was 0 on both login pages and the submit was enabled — exactly the
`enabled=false` path. §1–§2 are therefore **PASS-by-code, conditional on a
site key being configured**, and are not preview-verified with a live
widget.

## Verdict summary

| # | C9-04 fix area | Verdict | Evidence |
|---|---|---|---|
| 1 | Turnstile callback-ref remount (magic↔password) | **PASS-by-code, conditional** (site key required); stale-token residual | Code trace §1; preview inapplicable (`enabled=false`, 0 widgets) |
| 2 | Compact size path | **PASS-by-code, conditional**; no resize re-render | Code + width arithmetic §2 |
| 3 | Toggle buttons: `aria-pressed` / disabled-while-submitting / hidden-on-success | **PASS** | Preview: pressed flips, both disabled mid-submit, row `hidden`+`display:none` on success |
| 4 | Verify: token strip + timer cleanup + single `/candidate` | **REGRESSED** (strip breaks the success screen); timer cleanup + single destination themselves pass | Preview: success never renders; error state shows ~2s, then timer navigates (§4) |
| 5 | Error `id` / `aria-describedby` | **PARTIAL** — PASS on CandidateLogin, not done on AdminLogin; blanket-invalid residual | Preview (candidate) + code (admin) §5 |
| 6 | AdminLogin title + signed-in redirect | **PASS** (preview); `replace`/flash residuals | Preview §6 |
| 7 | Mobile auth CSS ≤560px | **PASS** for candidate auth (measured); admin card + `.auth-note` untouched | Preview measurements §7 |

Headline: five of seven fixes hold. Item 4 is a live regression introduced
by the fix itself — see §4 before shipping anything that depends on the
Verify success screen.

---

## 1. Turnstile callback-ref remount — PASS-by-code (conditional), stale-token residual

`src/lib/turnstile.tsx` (144 lines):

- Site key: `TURNSTILE_SITE_KEY` is the trimmed `VITE_TURNSTILE_SITE_KEY`
  or `""` (`:15-16`); `enabled: Boolean(TURNSTILE_SITE_KEY)` (`:143`).
  Consumers render the container only when enabled
  (`CandidateLogin.tsx:239-249`, `AdminLogin.tsx:180-190`); the script
  effect also early-returns without a key (`:90`).
- Script readiness is now state: one effect loads the script and sets
  `scriptReady`/`failed` (`:89-103`), independent of any container.
- The container is a **callback ref** with a stable identity
  (`useCallback((el) => setContainer(el), [])`, `:85-87`; interface type
  changed to `React.RefCallback<HTMLDivElement>`, `:68-70`).
- Rendering follows the element: effect deps `[scriptReady, container]`
  (`:105-130`) renders into `container` and cleans up with
  `turnstile.remove(id)` + `widgetId` nulling only if it still matches
  (`:120-129`).

Container lifecycle across a magic→password→magic round trip
(`CandidateLogin.tsx:239-249` mounts the div only in the magic form):

1. Magic mount: ref(el₁) → `container=el₁`; once `scriptReady`, effect
   renders widget₁ into el₁.
2. Switch to Password: the div unmounts → React calls ref(null) →
   `container=null` → effect cleanup calls `turnstile.remove(widget₁)`
   (try/catch, best-effort) and clears `widgetId`.
3. Switch back: ref(el₂) → `container=el₂` → effect re-runs (dep changed)
   → `scriptReady` is still true (state persists; the module-level
   `scriptPromise` cache at `:29-32` also persists) → renders widget₂ into
   the fresh div. The C9-04 V-01 dead-widget state (enabled, empty
   container, wedged submit) no longer occurs by construction.
4. Switching before the script finished loading also works: `container`
   is set while `scriptReady` is false; the effect re-runs when
   `scriptReady` flips true. On script failure neither effect renders
   (`failed=true`, `:97`) and containers attach harmlessly.
5. AdminLogin has no mode switch; the same hook simply renders once.

Residual (pre-existing shape, not introduced by the remount fix): `token`
state is **not cleared** when the container unmounts (`setToken(null)`
only in expired/error callbacks `:116-117` and `reset()` `:132-141`).
So solve → Password → Email link re-renders a *fresh unsolved* widget
while `token` still holds the first solve; the submit gating
(`CandidateLogin.tsx:254-257`: disabled only when `enabled && !token &&
!failed`) stays enabled and would send the stale (single-use, expiring)
token until the user solves widget₂. → FIXABLE_NOW #2.

Preview note: with no site key, both login pages measured 0
`.turnstile-widget` elements and an enabled submit in every mode — the
`enabled=false` path; the remount path above could not be exercised
live. Re-test requires a build with a (test) site key set.

## 2. Compact size path — PASS-by-code (conditional)

`turnstile.tsx:107-114`: at render time,
`compact = container.clientWidth > 0 ? container.clientWidth < 320 :
matchMedia("(max-width: 480px)").matches`, then
`size: compact ? "compact" : "normal"`.

Width arithmetic with the §7 CSS (≤560px: shell padding 16px/side, card
padding 20px/side → content ≈ viewport − 72px, minus borders/scrollbar):

| Viewport | Card content (preview-measured card − 40px) | Path |
|---|---|---|
| 320px | 278 − 40 = 238px | compact (<320) ✓ |
| 390px | 348 − 40 = 308px | compact (<320) ✓ |
| ≥~412px | ≥340px | normal 300px widget fits ✓ |
| 1280px | 520 − 40 = 440px | normal ✓ |

Residuals: the size is decided **once per mount** — there is no resize
listener / `ResizeObserver`, so rotating or resizing across the threshold
after mount keeps the original size until a remount (mode switch fixes
it). The `clientWidth === 0` fallback (480px matchMedia) is effectively
unreachable while the magic form is visible. Widget-internal rendering
on a real phone remains unverified (no site key in preview; see
Exclusions).

## 3. Toggle buttons `aria-pressed` / disabled / hidden-on-success — PASS (preview-verified)

`CandidateLogin.tsx:131-161`: the `tablist`/`tab` roles are gone; two
plain toggle buttons carry `aria-pressed={mode === …}` (`:137,150`) and
`disabled={state === "submitting"}` (`:138,151`); the row carries
`hidden={state === "success" && mode === "magic"}` (`:133`). The
forgot-password escape hatch now clears state like the toggles do
(`:364-368`, previously V-04 sub-item).

Preview (mocked delayed magic-link):

- Idle: Email link `aria-pressed="true"`, Password `"false"`, neither
  disabled, no `[role=tablist]`/`[role=tab]` in the DOM; 36px tall at
  desktop width.
- After clicking Password: pressed values flip; email/password fields
  become `#email-pw`/`#password`.
- Mid-submit (submit held 1.2s by the mock): **both** toggles
  `disabled=true`, pressed state preserved, submit shows
  "Sending your sign-in link…".
- On magic success: row `hidden=true`, computed `display:none`,
  height 0 (the hiding works via Tailwind preflight's `[hidden]` rule —
  `index.css` itself has no `[hidden]` rule and `.auth-mode-btn`'s
  container sets `display:flex` at `:9652-9654`, so this depends on
  preflight remaining loaded); Playwright could not click the Password
  toggle (not visible) — the C9 V-04 "tabs live above success" defect is
  fixed.
- Switching back to Email link clears the error (`#auth-error` gone,
  `aria-invalid`/`aria-describedby` null) — preview-verified.

Minor observation (outside the brief's seven items): the success `h2`
has `tabIndex={-1} autoFocus` (`CandidateLogin.tsx:168`) but in preview
`document.activeElement` remained `BODY` after success rendered — the
autoFocus did not take. Low priority; see FIXABLE_NOW #7.

## 4. CandidateVerify — REGRESSED by the token strip (P1)

Intended fixes, all present in `CandidateVerify.tsx`:

- Token strip: `window.history.replaceState(null, "", pathname)` after
  redemption (`:53-55`), before arming the timer (`:56-58`).
- Timer cleanup: `redirectTimerRef` (`:19`); cleared on unmount
  (`:72-78`) and on the success button's click (`:119-123`).
- Single destination: timer → `/candidate` (`:57`), button →
  `/candidate` (`:117`, label "Go to my candidate overview" `:125`),
  copy "Redirecting to your overview…" (`:51`) — consistent.

Preview (mocked `GET /api/auth/verify` → 200 `{token, email}`), polled
every ~120ms:

1. Verifying screen renders.
2. Request returns 200; `localStorage.candidate_token` is set (success
   path definitely executed); the URL `?token=…` is stripped
   (`location.search` becomes `""` at ~0.4s). **Strip works.**
3. The DOM then shows **`auth-error-state`** — heading "This sign-in
   link has expired or is invalid", message "Invalid or missing
   sign-in link. Please request a new one." — for the full ~2s window.
   The success screen and its button **never render**
   (`waitForSelector('.auth-success a')` times out; 100ms polls never
   observe `.auth-success`).
4. The timer still fires: URL becomes `/candidate` at ~2s while the
   error screen is up. The user lands signed-in in the portal after
   being told their link is invalid.

Mechanism (code): the verify effect depends on `[token]` (`:70`), where
`token` comes from wouter's `useSearchParams` (`:8-9`). On success the
code does `setState("success")` (`:49-52`) and immediately
`history.replaceState` (`:55`) in the same tick. Wouter observes the
replaced URL and re-renders with `token === null`; the effect re-runs
and the `if (!token)` branch (`:22-26`) — which sits **before** the
`attemptedTokenRef` guard (`:28-31`) — overwrites state with the
"Invalid or missing" error. The guard cannot protect this because the
null check runs first. (Whether the success tree commits for one frame
is immaterial: at 120ms polling it is never the rendered state.)

Sub-verdicts:

- **Token strip: mechanically PASS, net REGRESSION** — item 3 above.
- **Timer cleanup: PASS.** Unmount path preview-verified: clicking the
  error screen's "Request a new link" (SPA nav to `/login`) inside the
  2s window kept the browser on `/login` after the timer window elapsed
  — the unmount cleanup (`:72-78`) fired. The button-click clear
  (`:119-123`) is present in code but its button is currently
  unreachable (item 3).
- **Single `/candidate` destination: PASS** by code (timer `:57` =
  button `:117` = copy `:51`) and by preview for the timer path
  (auto-navigation lands on `/candidate`).

Net effect today: the destination race C9 V-05 complained about is gone
only because the success screen is unreachable; users see a false
"link expired/invalid" error for 2s, then land in the portal signed in.
This must be fixed before the button-click cleanup can even be tested.
→ FIXABLE_NOW #1.

## 5. Error `id` / `aria-describedby` — PARTIAL

CandidateLogin (both forms) — **PASS, preview-verified**:

- Magic form: error `<div id="auth-error" role="alert">`
  (`CandidateLogin.tsx:198-207`, id at `:199`); email input
  `aria-invalid={state==="error"||undefined}` +
  `aria-describedby={state==="error" ? "auth-error" : undefined}`
  (`:229-232`).
- Password form: id at `:287`; `#email-pw` (`:310-313`) and `#password`
  (`:332-335`) carry the same pair.
- Preview: password empty-submit → both inputs `aria-invalid="true"`,
  `aria-describedby="auth-error"`, resolving to the alert text "Enter
  your email and password."; magic invalid-email → same association
  with "Please enter a valid email address." Only one form is mounted
  at a time, so the duplicate id never coexists in the DOM; switching
  modes clears both attributes (preview-verified, §3).
- Residual (C9 item 6 only half-done): association is blanket, not
  per-field — **any** error (Turnstile, network, 401) marks every field
  `aria-invalid` + `.has-error`. The preview could not distinguish this
  because the triggered errors were field errors; the code ties
  invalidity solely to `state==="error"`. → FIXABLE_NOW #3 (candidate
  half).

AdminLogin — **NOT DONE** (code): the error box has no `id`
(`AdminLogin.tsx:111-135`) and neither input has `aria-invalid` or
`aria-describedby` (`:142-156,162-178`); preview measured both
attributes `null`. Note the admin form has no `noValidate`, so an empty
submit is stopped by native validation and never reaches the React
error — server/credential errors (the reachable path) still render a
completely unassociated alert. → FIXABLE_NOW #3 (admin half).

## 6. AdminLogin title + signed-in redirect — PASS (preview-verified)

`AdminLogin.tsx:15-24`: on mount, saves the previous title, sets
`document.title = "Admin sign in — SwiftJob"` (`:17`), redirects via
`navigate("/admin")` when `getAdminToken()` exists (`:18-20`; presence
check on `localStorage.admin_token`, `adminApi.ts:6-8`), and restores
the previous title on unmount (`:21-23`).

Preview:

- No token: title is "Admin sign in — SwiftJob" on `/admin/login`
  (previously the generic index title — fixed).
- Fake `admin_token` present: navigation lands on `/admin` (dashboard
  shell renders; AdminLayout's own token presence gate at
  `AdminLayout.tsx:125,176-182` agrees), and the title is restored to
  the previous generic title by the unmount cleanup — correct scoping.

Residuals: the mount redirect (`:19`) lacks `{ replace: true }` unlike
the success path (`:83`), so Back from `/admin` returns to
`/admin/login` and is immediately bounced forward again (history trap
of one entry). The form also paints before the effect redirects (no
early return), so a signed-in admin sees a one-frame login flash.
Neither was in C9's acceptance text; both are one-line-class fixes →
FIXABLE_NOW #4.

## 7. Mobile auth CSS ≤560px — PASS for candidate auth (measured); partial scope

`index.css:10502` (single line, late in the cascade, so it wins over the
base auth blocks `:5568-5584,5633-5644,5677-5689` and the ≤720px block
`:6303-6305` at equal specificity):

```
@media (max-width:560px){.auth-shell{padding:40px 16px 48px}
.auth-card{padding:28px 20px}.input-wrapper input{font-size:16px}
.turnstile-row{flex-direction:column;align-items:flex-start}
.auth-mode-btn{min-height:44px}
.auth-footer .text-link{display:inline-flex;align-items:center;min-height:44px}}
```

Preview measurements (computed styles / boxes):

| Viewport | `.auth-shell` padding | `.auth-card` padding | Input font | Mode btn h | Back h | Card w | scrollW |
|---|---|---|---|---|---|---|---|
| 320px | 40px 16px 48px | 28px 20px | 16px | 44px | 44px | 278px | 310 |
| 390px | 40px 16px 48px | 28px 20px | 16px | 44px | 44px | 348px | 380 |
| 1280px | 78px 24px 80px | 48px 40px | 14px | 36px | 20px | 520px | 1270 |

All ≤560px targets hit their values (16px input ⇒ no iOS focus zoom;
44px toggle/Back targets); no horizontal overflow at 320/390; desktop
unchanged. The `.turnstile-row` column direction is in the block but
could not be measured — the row only renders when the widget is enabled
(§1 caveat).

Scope residuals (not regressions): the block does not touch
`.admin-login-card`/`.admin-login-page` (`index.css:8421-8436` —
padding 24px page / 34px 30px card unchanged; content ≈212px at 320px,
which the new compact widget fits, but the C9 item-8 admin reduction was
not applied), nor `.auth-note` (still 11px, `:5702-5708`). Between
561–720px the ≤720px card padding applies but inputs return to 14px —
outside the ≤560px brief, noted for completeness. → FIXABLE_NOW #6.

---

## FIXABLE_NOW

Code-only frontend fixes, in priority order. Not applied — this audit is
read-only. (Mirror into the shared `FIXABLE_NOW.md` by the parent session
if desired; this file is the only artifact written by this audit.)

1. **Verify: stop the token strip from clobbering success (regression,
   §4).** In `CandidateVerify.tsx`, make the missing-token branch
   unreachable after a redemption attempt: check/move the guard so that
   `if (!token && !attemptedTokenRef.current)` (or a dedicated
   `completedRef`) is required before setting the "Invalid or missing"
   error (`:22-31,55`), or defer the `replaceState` to an effect that
   runs after the success state commits. Keep the existing timer
   cleanup (`:72-78,119-123`) and single `/candidate` destination.
   Re-test with a mocked 200 verify: success screen + button render and
   stay for 2s, URL has no `?token=`, button click clears the timer,
   timer-alone lands on `/candidate`, and a genuinely missing token
   still shows the error.
2. **Turnstile: clear `token` when the container unmounts/remounts**
   (`turnstile.tsx:85-87,105-130`): `setToken(null)` in the ref callback
   on `null` (or at the start of the render effect) so a remounted
   widget cannot submit a stale single-use token while unsolved.
   Re-test with a site-key build: solve → Password → Email link ⇒ submit
   disabled until widget₂ is solved; unsolved round trip stays gated.
3. **Error association completion (§5).** AdminLogin: give the alert an
   `id` (`AdminLogin.tsx:111-135`) and point both inputs'
   `aria-describedby` at it with `aria-invalid` on error (`:142-178`).
   CandidateLogin: restrict `aria-invalid`/`.has-error` to genuinely
   invalid fields instead of any `state==="error"` (`:229-234,310-315,332-337`)
   so Turnstile/network errors stop painting every field red.
4. **AdminLogin redirect hygiene (§6):** `navigate("/admin",
   { replace: true })` at `:19` to match `:83`, and optionally render
   nothing while the token check is pending to remove the login flash.
5. **Turnstile compact size on resize (§2, optional polish):** re-render
   on breakpoint change (matchMedia listener keyed to the same
   thresholds used at `:107-110`, or `ResizeObserver` on the container)
   so a rotation/resize across ~392px swaps compact↔normal without a
   mode switch. Needs a site-key build to verify.
6. **Mobile leftovers (§7):** add the admin card to the ≤560px block
   (`.admin-login-page` padding 16px, `.admin-login-card` padding
   ~28px 20px, `index.css:8421-8436`) and raise `.auth-note` to ≥12px
   with padded inline links (`:5702-5715`). Re-measure at 320px.
7. **Success focus (§3, minor):** the magic-success `h2`
   (`CandidateLogin.tsx:168`) `autoFocus` left focus on `<body>` in
   preview; move focus explicitly (ref + effect on
   `state==="success"`) if keyboard landing on the confirmation is
   wanted. Verify `document.activeElement` after a mocked success.

Excluded from FIXABLE_NOW (need env/infra or device access, not just
code):

- **Production Turnstile cell** — whether `VITE_TURNSTILE_SITE_KEY` is
  set in the deployed frontend build and paired with the API secret.
  §1–§2 verdicts are conditional on it; this preview had no key.
- **Live widget verification** — widget rendering after remount,
  compact-widget legibility at 320/360/390px, and the `.turnstile-row`
  failed-note stacking need a build with a test site key (ideally a
  real phone); static arithmetic (§2, §7) is all that can be claimed
  today.
- **Admin token validity** — the signed-in redirect is presence-only
  (`adminApi.ts:6-8`), consistent with `AdminLayout` (`:125,176-182`);
  validating expiry server-side before redirecting is an auth-design
  decision, not a frontend fix.
