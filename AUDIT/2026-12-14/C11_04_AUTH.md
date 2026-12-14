# C11_04 — Re-verification of auth fixes (Turnstile / toggles / Verify / errors / AdminLogin / mobile CSS)

Date: 2026-12-14 · Scope: the seven fix areas in the brief — (1) Turnstile
callback-ref remount + token cleared on unmount + compact sizing, (2) toggle
buttons `aria-pressed`/disabled/hidden-on-success, (3) Verify guard ordering
(token strip must not flip success to error; effect deps incl.
`attemptedTokenRef`), (4) timer cleanup + single `/candidate` destination,
(5) error `aria-describedby` wiring, (6) AdminLogin title + signed-in
redirect, (7) mobile auth CSS.
Baseline code: HEAD `edc473d`. Method: **read-only code trace** (no preview
run this cycle, no edits, no env/secret values read). Prior-cycle evidence
threshold: the C10 audit (`C10_04_AUTH.md`, baseline `1422a54`) preview-verified
items 2, 6, 7 on the then-current code; `git diff 1422a54..HEAD` shows the
only auth-file changes since are the two Cycle-10 fixes in `6386f4a`
(Turnstile token-clear, `turnstile.tsx` +3 lines; Verify guard reorder,
`CandidateVerify.tsx`) — `CandidateLogin.tsx`, `AdminLogin.tsx`, and the
auth/markup CSS blocks are byte-identical to what C10 measured, so those
preview results carry over and are cited as such. Items 1 and 3–4 are
re-traced against current code.

**Turnstile caveat (applies to §1):** the widget renders only when
`VITE_TURNSTILE_SITE_KEY` is set (`turnstile.tsx:15-16,146`); both consumers
mount the container only under `turnstile.enabled`
(`CandidateLogin.tsx:239`, `AdminLogin.tsx:180`). §1 is therefore
**PASS-by-code, conditional on a site key**, not live-verified with a widget.

## Verdict summary

| # | Fix area | Verdict | Evidence |
|---|---|---|---|
| 1 | Turnstile callback-ref remount + token cleared on unmount + compact sizing | **PASS-by-code, conditional** (site key required); stale-token residual closed in `6386f4a`; no resize re-render | Code trace §1 |
| 2 | Toggle buttons: `aria-pressed` / disabled / hidden-on-success | **PASS** (code unchanged since C10 preview) | Code §2 + C10 preview |
| 3 | Verify guard ordering (strip must not flip success→error) | **PASS-by-code** — C10 regression closed in `6386f4a`; any-token guard is a P3 hardening residual | Code trace §3 (all interleavings) |
| 4 | Timer cleanup + single `/candidate` destination | **PASS-by-code**; button now reachable once §3 holds | Code trace §4 |
| 5 | Error `aria-describedby` wiring | **PARTIAL** — PASS on CandidateLogin, still NOT DONE on AdminLogin; blanket-invalid residual | Code §5 (unchanged since C10) |
| 6 | AdminLogin title + signed-in redirect | **PASS** (code unchanged since C10 preview); `replace`/flash residuals | Code §6 + C10 preview |
| 7 | Mobile auth CSS ≤560px | **PASS** for candidate auth (C10-measured, code unchanged); admin card + `.auth-note` still untouched | Code §7 |

Headline: the two Cycle-10 code fixes (`6386f4a`) close the two open
residuals they targeted — the Verify success-screen regression (§3) and the
stale Turnstile token (§1). Everything else is exactly as C10 left it: five
areas pass, error association (§5) remains half-done on AdminLogin.

---

## 1. Turnstile callback-ref remount + token cleared on unmount + compact sizing — PASS-by-code (conditional)

`src/lib/turnstile.tsx` (147 lines):

- Site key: trimmed `VITE_TURNSTILE_SITE_KEY` or `""` (`:15-16`);
  `enabled: Boolean(TURNSTILE_SITE_KEY)` (`:146`). Script effect early-returns
  without a key (`:92-93`); consumers render the container only when enabled.
- Script readiness is container-independent state (`:92-106`, `disposed`
  guard, `failed` on missing `window.turnstile`).
- **Callback ref, stable identity** (`useCallback(…, [])`, `:85-90`; type
  `React.RefCallback<HTMLDivElement>`, `:68-70`). Both consumers pass it
  directly (`CandidateLogin.tsx:241`, `AdminLogin.tsx:182`) — identity never
  changes between renders, so React does not spuriously null/re-attach the
  ref on ordinary re-renders (typing), and the token survives those.
- **Token cleared on unmount** (`6386f4a`, `:89`): the ref callback runs
  `if (!el) setToken(null)` after `setContainer(el)`. This closes the C10
  §1 residual (solve → Password → Email-link submitting a stale single-use
  token against a fresh unsolved widget).
- Rendering follows the element: effect deps `[scriptReady, container]`
  (`:108-133`), cleanup `turnstile.remove(id)` (try/catch) + `widgetId`
  nulled only if still matching (`:123-132`).

Trace, magic→password→magic (`CandidateLogin.tsx:239-249` mounts the div
only in the magic form):

1. Magic mount: ref(el₁) → `container=el₁`; effect renders widget₁ once
   `scriptReady` (`:114-121`); solve sets `token` via callback (`:118`).
2. Switch to Password: div unmounts → ref(null) → `container=null` **and
   `token=null`** (`:86-89`) → effect cleanup removes widget₁ and nulls
   `widgetId`. Submit gating (`CandidateLogin.tsx:254-257`: disabled while
   `enabled && !token && !failed`) now correctly re-disables.
3. Switch back: ref(el₂) → effect re-runs (dep changed; `scriptReady`
   persists) → renders widget₂ into the fresh div, unsolved, `token=null`.
   The C9 V-01 dead-widget state cannot occur by construction.
4. Switching before script load also works: container set while
   `scriptReady=false`; effect re-runs when it flips true. On script
   failure, `failed=true`, nothing renders, containers attach harmlessly;
   submit stays enabled (`!failed` clause) but `handleMagic` blocks with
   the failed-copy message (`CandidateLogin.tsx:40-48`) — intentional.
5. `reset()` (`:135-144`) clears token and resets only a live `widgetId`;
   after unmount `widgetId` is null, so reset is a safe no-op.

Compact sizing (`:110-117`): decided once per mount —
`compact = clientWidth > 0 ? clientWidth < 320 : matchMedia("(max-width:
480px)")`, then `size: compact ? "compact" : "normal"`. With the §7 CSS
(≤560px: shell 16px/side + card 20px/side ⇒ content ≈ viewport − 72px):
320px→~238px and 390px→~308px take compact ✓; ≥~412px takes normal (300px
widget fits) ✓; AdminLogin (page 24px + card 30px/side, `index.css:8427,8434`)
⇒ content ≈ viewport − 110px, compact below ~430px ✓. The
`.turnstile-widget iframe{max-width:100%}` rule (`index.css:5642-5644`)
further caps overflow if a stale "normal" survives.

Residuals: (a) size is mount-time only — no resize/`ResizeObserver`
listener, so rotating/resizing across ~392px keeps the original size until
a remount (mode switch fixes it); (b) the `clientWidth===0` fallback is
effectively unreachable while the magic form is visible; (c) live widget
behaviour still needs a site-key build (see Exclusions). In dev StrictMode
the ref null→el double-invoke would clear a just-solved token — dev-only,
pre-solve token is null anyway.

## 2. Toggle buttons `aria-pressed` / disabled / hidden-on-success — PASS

`CandidateLogin.tsx:131-161` (unchanged since C10's preview):

- No `tablist`/`tab` roles; two toggle buttons with
  `aria-pressed={mode === "magic"|"password"}` (`:137,150`) and
  `disabled={state === "submitting"}` (`:138,151`). Clicking either clears
  `state`/`message` (`:140-144,153-157`); the forgot-password escape hatch
  does the same (`:364-368`).
- Row carries `hidden={state === "success" && mode === "magic"}` (`:133`) —
  the only mode that can reach `success` (`handlePassword` navigates to
  `/candidate` instead, `:103`), so the condition is complete.
- CSS dependency (unchanged, C10 preview-measured `display:none`, height 0):
  `.auth-mode-row{display:flex}` (`index.css:9652-9654`) is unlayered author
  CSS, so hiding relies on Tailwind preflight's `[hidden]` rule
  (`index.css:1` import) winning — it demonstrably did in C10's preview, but
  it is an implicit dependency; see FIXABLE_NOW #7.

## 3. Verify guard ordering — PASS-by-code (C10 regression closed)

`CandidateVerify.tsx`, effect deps `[token]` (`:72`), `token` from wouter's
`useSearchParams` (`:8-9`). Current order (`:21-33`, changed in `6386f4a`):

```
if (attemptedTokenRef.current) return;   // :25-27  — FIRST
if (!token) { setState("error"); … return; }  // :28-32
attemptedTokenRef.current = token;       // :33  — before fetch starts
```

Trace of the C10 failure sequence, now safe under **every interleaving**:

1. Mount with token T: ref null → `!token` false → `ref = T` synchronously
   (`:33`), *before* `verify()` is invoked (`:71`). Fetch runs once;
   StrictMode's second effect invocation hits the guard and returns.
2. Success: `setState("success")` + message (`:51-53`), then
   `history.replaceState(null, "", pathname)` (`:57`) strips `?token=`.
   Whenever wouter re-renders with `token === null` and the effect re-runs,
   the **first** branch (`:25-27`) returns before the `!token` branch can
   set the error — the exact inversion of the C10 ordering bug (where the
   null check ran first and clobbered success with "Invalid or missing").
   Even if the effect re-ran *between* `setState("success")` and
   `replaceState`, token is still T and ref is T → same early return.
3. Genuinely missing token on a fresh mount: ref null, `!token` → error
   (`:28-31`) ✓. Fetch failure: ref already T, catch sets error state
   (`:61-68`), token unchanged in URL so no re-run; error screen with
   "Request a new link" (`:158-161`) ✓.
4. Token strip itself verified by trace: `replaceState` to bare `pathname`
   before the timer is armed (`:55-60`); Back from the success screen goes
   to the pre-email entry, not back onto a redeemable URL.

Residual (P3, introduced shape): the guard is now "any token ever
attempted" (`if (ref.current)`), not "same token" (the pre-C10
`ref === token` check was replaced). If a *different* token were ever
presented while this component instance stays mounted (route is not keyed,
`App.tsx:255`), it would be silently ignored and the stale
success/error state retained. Reachability is theoretical — entry is a
full-page email navigation, success auto-navigates in 2s, and the error
screen only links to `/login`/Back — so this is hardening, not a live bug
(FIXABLE_NOW #5). Not re-previewed this cycle (code trace per brief);
a mocked-200 verify run should confirm success screen + button render and
persist for 2s with a token-free URL (see Exclusions).

## 4. Timer cleanup + single `/candidate` destination — PASS-by-code

All in `CandidateVerify.tsx`, unchanged since C10 (whose preview verified
the unmount path live; §3's fix now makes the success button reachable):

- Timer: `redirectTimerRef` (`:19`) armed only on success — 2000ms →
  `window.location.href = "/candidate"` (`:58-60`).
- Unmount cleanup: dedicated `useEffect(…, [])` return clears the timer if
  set (`:74-80`). Covers SPA nav away and browser Back during the 2s window
  (timer cannot yank the user back).
- Button click: the success `Link` to `/candidate` (`:118-119`) clears the
  timer in `onClick` (`:121-125`) before navigating.
- Single destination: timer (`:59`) = button `href` (`:119`) = copy
  ("Redirecting to your overview…" `:53`; "Go to my candidate overview"
  `:127`). The old `/candidate/applications` race (C9 V-05) is gone.
  Minor asymmetry, not a destination defect: timer path is a full-page
  load (`location.href`), button path is SPA navigation.

## 5. Error `aria-describedby` wiring — PARTIAL

CandidateLogin — **PASS** (code unchanged since C10 preview):

- Magic form: alert `<div id="auth-error" role="alert">`
  (`CandidateLogin.tsx:197-207`, id `:199`); email input
  `aria-invalid` + `aria-describedby="auth-error"` gated on
  `state==="error"` (`:229-232`).
- Password form: id `:287`; `#email-pw` (`:310-313`) and `#password`
  (`:332-335`) carry the same pair. Only one form mounts at a time, so the
  duplicate id never coexists; mode switch clears state/message, dropping
  both attributes.
- Residual (blanket association): *any* error — Turnstile, network, 401 —
  marks every mounted field `aria-invalid` + `.has-error`; invalidity is
  tied solely to `state==="error"`, not to the offending field.

AdminLogin — **NOT DONE** (unchanged since C10): the error box
(`AdminLogin.tsx:111-135`) has `role="alert"` but no `id`, and neither
input (`:142-156`, `:162-178`) has `aria-invalid`/`aria-describedby`.
C10 preview measured both attributes `null`. The dismiss × also clears the
error without returning focus anywhere (out of brief scope, noted only).

## 6. AdminLogin title + signed-in redirect — PASS

`AdminLogin.tsx:15-24` (unchanged since C10 preview): on mount, saves
`document.title`, sets `"Admin sign in — SwiftJob"` (`:17`), redirects via
`navigate("/admin")` when `getAdminToken()` is present (`:18-20`;
presence-only check on `localStorage.admin_token`, `adminApi.ts:6-8`), and
restores the previous title on unmount (`:21-23`). C10 preview confirmed:
no-token → correct title on `/admin/login`; token present → lands on
`/admin` with title restored by the cleanup.

Residuals (unchanged): the mount redirect lacks `{ replace: true }`
(contrast the post-login path, `:83`), so Back from `/admin` re-enters
`/admin/login` and bounces forward (one-entry history trap); the form
paints one frame before the effect redirects (no early return). Token
validity is presence-only, consistent with `AdminLayout` — a design item,
not a frontend fix (C10 Exclusions carry over).

## 7. Mobile auth CSS ≤560px — PASS for candidate auth

`index.css:10502` (unchanged since C10's measurements):

```
@media (max-width:560px){.auth-shell{padding:40px 16px 48px}
.auth-card{padding:28px 20px}.input-wrapper input{font-size:16px}
.turnstile-row{flex-direction:column;align-items:flex-start}
.auth-mode-btn{min-height:44px}
.auth-footer .text-link{display:inline-flex;align-items:center;min-height:44px}}
```

Cascade: late in the file at equal specificity, so it beats the base blocks
(`.auth-shell` `index.css:5568-5575`, `.auth-card` `:5576-5584`,
`.turnstile-row` `:5633-5636`) and the ≤720px block under 560px. C10
preview measured at 320/390px: shell `40px 16px 48px`, card `28px 20px`,
input 16px (no iOS focus zoom), 44px toggle/Back targets, no horizontal
overflow; desktop unchanged. The `.turnstile-row` column rule could not be
measured then (no site key) and still cannot — code-only.

Scope residuals (unchanged, not regressions): the block does not touch
`.admin-login-page`/`.admin-login-card` (`index.css:8421-8436`, padding
24px / 34px 30px ⇒ content ≈212px at 320px viewport; the compact widget
fits, but the C9 admin reduction was never applied), nor `.auth-note`
(still 11px, `index.css:5702-5708`). Between 561–720px, inputs return to
14px (only the ≤720px block applies) — outside this brief.

---

## FIXABLE_NOW

Code-only frontend fixes, in priority order. Not applied — this audit wrote
only this file.

1. **AdminLogin error association (§5).** Give the alert an `id`
   (`AdminLogin.tsx:111-135`) and point both inputs' `aria-describedby` at
   it with `aria-invalid` while an error is shown (`:142-178`), mirroring
   CandidateLogin. (Candidate half of C10 FIXABLE_NOW #3, still open.)
2. **CandidateLogin per-field invalidity (§5).** Restrict
   `aria-invalid`/`.has-error` to genuinely invalid fields instead of any
   `state==="error"` (`CandidateLogin.tsx:229-234,310-315,332-337`), so
   Turnstile/network/401 errors stop painting every field red. (Other half
   of C10 #3.)
3. **AdminLogin redirect hygiene (§6).** `navigate("/admin", { replace: true })`
   at `:19` to match `:83`; optionally render nothing while the token check
   is pending to remove the one-frame login flash.
4. **Turnstile compact size on resize (§1, polish).** Re-render when the
   container crosses the 320px threshold (matchMedia listener on the same
   breakpoints used at `turnstile.tsx:110-113`, or `ResizeObserver` on the
   container) so rotation/resize swaps compact↔normal without a mode
   switch. Verify needs a site-key build.
5. **Verify guard: same-token semantics (§3, P3 hardening).** Make the
   early return equality-aware — return when `attemptedTokenRef.current`
   equals `token` **or** `token` is null (post-strip), but allow a
   *different* non-null token to re-attempt (resetting state to
   "verifying") instead of being silently ignored (`CandidateVerify.tsx:25-33`).
   Keep the guard ahead of the `!token` branch.
6. **Mobile leftovers (§7).** Add the admin card to the ≤560px block
   (`.admin-login-page` padding ~16px, `.admin-login-card` ~28px 20px,
   `index.css:8421-8436`) and raise `.auth-note` to ≥12px with padded inline
   links (`index.css:5702-5715`). Re-measure at 320px.
7. **Explicit `[hidden]` rule for the mode row (§2, hardening).**
   `.auth-mode-row[hidden]{display:none}` so hidden-on-success does not
   depend on Tailwind preflight's `[hidden]` rule beating the unlayered
   `display:flex` (`index.css:9652-9654`).
8. **Success-heading focus (§2, minor, carried from C10).** The magic-success
   `h2 tabIndex={-1} autoFocus` (`CandidateLogin.tsx:168`) left focus on
   `<body>` in C10's preview; move focus explicitly (ref + effect on
   `state==="success"`) if keyboard landing on the confirmation is wanted.

Excluded from FIXABLE_NOW (need env/infra, a site key, or a live run — not
just code):

- **Live Turnstile verification** — widget render after remount, token-clear
  on round trip, compact legibility at 320/360/390px, and the ≤560px
  `.turnstile-row` failed-note stacking all require a build with
  `VITE_TURNSTILE_SITE_KEY` set (ideally a real phone). §1 is code-trace
  only until then; likewise whether the deployed frontend build carries a
  site key paired with the API secret is a prod-env fact this audit did
  not read.
- **Mocked-verify browser retest of §3–§4** — a 200-mocked
  `/api/auth/verify` run confirming the success screen + button render and
  persist 2s with a stripped URL, button-click timer cancel, timer-alone
  landing on `/candidate`, and genuine missing-token error. Code trace is
  unambiguous, but C10 showed this exact flow needs an empirical check.
- **Admin token validity** — presence-only redirect (`adminApi.ts:6-8`) is
  consistent with `AdminLayout`; server-side expiry validation before
  redirecting is an auth-design decision, not a frontend fix.
