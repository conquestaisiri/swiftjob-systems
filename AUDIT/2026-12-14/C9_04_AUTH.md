# C9_04 — CandidateLogin / CandidateVerify / AdminLogin visual + flow audit (read-only)

Date: 2026-12-14 · Scope: layout, mode tabs, Turnstile widget area, error/success
states, Back behaviour/placement, mobile layout, focus states, redirect targets.
Files: `artifacts/swiftjob-systems/src/pages/CandidateLogin.tsx` (367 lines),
`src/pages/CandidateVerify.tsx` (163), `src/pages/Admin/AdminLogin.tsx` (205),
`src/lib/turnstile.tsx`, `src/components/site/SiteLayout.tsx`,
`src/index.css` (auth/admin-login blocks), routes in `src/App.tsx:236-237,268`.

Method: static source audit only. No code edited, no live requests, no browser run,
no env values read. Whether a Turnstile widget is visible at all in production
depends on `VITE_TURNSTILE_SITE_KEY` (`turnstile.tsx:15-16`), which is not in the
repo, so widget-area findings are stated conditionally on `enabled=true`.

This cycle re-verifies the visual/flow angle of the items C8_04_AUTH raised as
F-06 (widget remount), F-07 (redirect race) and F-08 (`history.back` Back) — all
three are **still present in current source**, with live line numbers below —
and adds the layout/focus/mobile findings C8 did not cover.

## Verdict

The three pages look intentional at desktop width but are three different
mini-systems sharing one card stylesheet: candidate pages get the full site
header/footer via `SiteLayout`, AdminLogin is a bare centred `<div>` with
Tailwind classes and no landmark, title or skip link. The load-bearing visual
defects are (1) the Turnstile widget permanently disappears after a
magic→password→magic mode switch, (2) the normal-size (300px) widget cannot fit
the card content box on any phone ≤390px, (3) the "tabs" are labelled
`tablist`/`tab` but implement none of the tab keyboard/ARIA contract, and
(4) `CandidateVerify` success screen sends the user to two different
destinations at once (button → `/candidate/applications`, 2s timer →
`/candidate`). Back is deterministic only on AdminLogin (`Link href="/"`); on
both candidate pages it is `history.back()` guarded by `history.length > 1`,
which is true for almost every real arrival and therefore mostly means
"leave this site / go to whichever page preceded us", unnamed.

## Findings summary

| # | Finding | Severity | Where |
|---|---|---|---|
| V-01 | Turnstile widget never re-renders after magic→password→magic switch; submit wedged or invisibly pre-solved | **P1** (when widget enabled) | `CandidateLogin.tsx:226-236`, `turnstile.tsx:80-111` |
| V-02 | 300px normal widget overflows card content ≤412px viewport (76px at 320px) | **P1/P2** (when enabled) | `turnstile.tsx:93`, `index.css:5633-5644`, mobile paddings |
| V-03 | Failed/slow Turnstile: blank 65px slot up to 10s, then candidate submit looks enabled but always errors; admin submit never disabled for widget | P2 | `turnstile.tsx:51-55,86-88`, `CandidateLogin.tsx:40-48,238-245`, `AdminLogin.tsx:32-39,180-183` |
| V-04 | `role=tablist/tab` with no tabpanel, ids, roving tabindex or arrow-key nav; tabs stay live on the magic-success screen and mid-submit | P2 (a11y/flow) | `CandidateLogin.tsx:130-157,159-185` |
| V-05 | Verify success: timer → `/candidate` races button → `/candidate/applications`; timer never cleared on unmount | P2 | `CandidateVerify.tsx:53-55,105-110` |
| V-06 | Back = `history.back()` on both candidate pages, unnamed destination, inside card footer (login) / second button (verify error) | P2 | `CandidateLogin.tsx:348-362`, `CandidateVerify.tsx:144-156` |
| V-07 | No focus management on any state change (error, magic success, verify verifying→success/error); focus falls to `<body>`; no `autoFocus`, no `.focus()` in any of the three files | P2 (a11y) | all three files (grep: no matches) |
| V-08 | Error styling is colour-only: `has-error` on every field for every error, no `aria-invalid`/`aria-describedby`/error `id` | P2 (a11y) | `CandidateLogin.tsx:221,293,311`, `index.css:5694-5696` |
| V-09 | AdminLogin: no `<main>`, no skip link, no `document.title` (tab keeps generic index title), no already-signed-in guard | P2/P3 | `AdminLogin.tsx:84-204` (whole file), `index.html:7` |
| V-10 | Mobile: only card padding shrinks ≤720px; 14px inputs trigger iOS zoom; mode tabs ~36px, Back ~19px, legal links ~18px targets; 11px auth-note | P2/P3 | `index.css:6290-6306,9652-9677,5702-5715,5716-5723` |
| V-11 | Card style decided by three stacked overrides (radius 14 → 3 → 18, max-width 440 → 520); `.button-blue` actually renders ink `#10251d` | P3 (maintenance/visual drift) | `index.css:5576-5584,6354-6359,7434-7443,7740-7744` |
| V-12 | Magic-success header/subtitle stay in "enter email" mode copy; resend link drops `from=application`; mode switch during submitting can strand `state="success"` on password form | P3 | `CandidateLogin.tsx:114-127,159-185,175-184` |
| V-13 | AdminLogin debug `console.log` of endpoint+body length ships to prod; inputs stay editable while loading; dismiss × is a ~16px target | P3 | `AdminLogin.tsx:49-50,77,107-122,182-193` |
| V-14 | No return destination preserved: guards → bare `/login`; password+verify land on `/candidate` overview even when arriving `?from=application` for a specific application | P2 (flow) | `CandidateLogin.tsx:99-103`, `CandidateVerify.tsx:53-55`, `CandidateOverview.tsx:67-70` (representative guard) |
| V-15 | Already-signed-in candidate on `/login` sees the full login form (nav meanwhile says "My account"); presence-only token check in nav | P3 | `CandidateLogin.tsx` (no guard), `SiteLayout.tsx:143-154,206-215` |

Severities are relative within this audit. V-01/V-02 only bite when
`VITE_TURNSTILE_SITE_KEY` is set (widget rendered); if it is unset while the
server secret is set, the opposite defect appears — no widget and no visual
explanation, submit enabled, generic server error (C8_04 F-04 matrix).

---

## 1. Layout

**CandidateLogin / CandidateVerify** (`CandidateLogin.tsx:110-113`,
`CandidateVerify.tsx:69-73,93-97,120-123`): `SiteLayout` supplies fixed 64px
header (`index.css:578-590`), `<main id="main-content" tabIndex={-1}>` with
inline `paddingTop:64px` (`SiteLayout.tsx:269`), skip link (`:175-177`) and
footer. Inside, `.auth-shell` is `min-height:calc(100vh-64px)` with
`padding:78px 24px 80px` (`index.css:5568-5575`) — so shell + header already
exceed a short viewport before the footer; the card is centred in a taller-than-
screen flex box and the page scrolls on laptop heights. Verify remounts the
whole `SiteLayout` per state (verifying/success/error return separately), so
header/footer repaint on each transition; titles do change per state
(`CandidateVerify.tsx:71,95,121`), which is good.

Card: base block says `max-width:440px; padding:48px 40px; radius:14px`
(`index.css:5576-5584`), a later "final audience" block overrides to
`radius:3px; background:rgba(255,255,255,.86)` (`:6354-6359`), and a still later
block overrides again to `max-width:520px; radius:18px; background:var(--bp-ui-glass)`
(`:7434-7440`). Net rendered result today: 520px, 18px radius, glass. Any single
block read in isolation misdescribes the page (V-11). There is no in-card brand
on candidate pages — `.auth-brand`/`.auth-back` CSS exists (`index.css:5589-5614`)
but no page uses it (grep in `pages/`: no matches); identity comes only from the
site header, and on Verify's full-card states the header is the only brand cue.

**AdminLogin** (`AdminLogin.tsx:84-98`): no `SiteLayout`. Root is
`<div className="admin-login-page">` → Tailwind `w-full max-w-md` → custom
`.admin-login-card` (`index.css:8421-8436`: page bg `#efede6` — a different beige
from candidate `--bp-ui-paper` at `:7429-7433` — card `padding:34px 30px`,
radius 18). In-card brand row (logo `alt="SwiftJob"` immediately followed by
visible text "SwiftJob", so the accessible name duplicates) + `admin` pill +
centred `h1` + subtitle. No `<main>`, no skip link, no footer/header, and
nothing sets `document.title`, so a direct load keeps the generic
`index.html:7` title ("SwiftJob - Find remote jobs | Apply free") and the
`index,follow` robots meta at `:12` — the `noindex` private-route logic in
`SiteLayout.tsx:96-99` never runs on this route. Submit styling is Tailwind
`bg-blue-600` overridden by `!important` ink at `index.css:7746-7755`;
candidate `.button-blue` is likewise `!important` ink (`:7740-7744`), so the
class name misdescribes both buttons (V-11).

Positive: candidate pages do inherit skip-link + single `main` landmark;
Verify's three states each keep the same shell/card so layout does not jump
horizontally between states.

## 2. Mode tabs (CandidateLogin only)

Markup (`CandidateLogin.tsx:129-157`): `div[role=tablist]` containing two
`button[role=tab][aria-selected]` — "Email link" / "Password" — styled as a
centred pill switch (`index.css:9652-9677`: row `width:fit-content`, active pill
`#10251d`/white, inactive `#4b544e` on `#eef1ec`).

Defects (V-04):

- No `id`/`aria-controls` on tabs, no `role=tabpanel`/`aria-labelledby` on
  either form (`:187-192` magic, `:266-270` password), no `tabIndex` management.
  Both tabs are in the natural tab order (roving tabindex absent) and
  Left/Right/Home/End do nothing — activating a tab is just a click/Enter on a
  button. The `tablist` role promises a contract the widget does not implement;
  two plain toggle buttons (or a real tabs implementation) would be honest.
- Tabs render **above** the success panel too (`:130-157` is outside the
  `state==="success"` conditional at `:159`). After a magic link is sent,
  clicking "Password" replaces "Check your inbox" with the password form and
  clears the confirmation, even though a link is in flight to the inbox.
- Tabs are not disabled while `state==="submitting"`. Switching mid-flight:
  if the user switches magic→password during submit, the success branch
  (`state==="success" && mode==="magic"`, `:159`) is skipped, the password form
  renders with `state` stuck at `"success"` (submit label logic then only
  checks `"submitting"`, so it looks idle), and no confirmation is ever shown.
- Switching clears `state`/`message` (`:136-140,149-153`) but keeps `password`
  in state, so a typed password silently survives a round-trip through the
  magic tab and back.
- Visual target: padding `8px 16px`, 13.5px font ⇒ ~36px tall pill
  (`index.css:9661-9673`), below the 44px coarse-pointer expectation the rest
  of the stylesheet applies elsewhere (`index.css:10449-10450`).

The one in-form mode escape — "Forgot your password? Switch to Email link"
(`CandidateLogin.tsx:333-344`, `.auth-linklike` `index.css:9678-9687`) — calls
`setMode("magic")` directly without clearing error state, so an error alert
from password mode can carry visually into the magic form only until next
render logic… in practice `state` stays `"error"` and the magic form's error
block (`:193-198`) shows the password error message under the email field.
Minor but real: the tab buttons clear state, this link-button does not.

## 3. Turnstile widget area

Shared hook `useTurnstile` (`turnstile.tsx:74-125`): renders once on mount
(empty-deps effect, `:80-111`) into `ref` div with `theme:"light"`,
`size:"normal"` (`:90-97`); script loader resolves on error or after 10s
timeout so callers are not hung (`:51-55`).

**V-01 — widget dies on mode switch (still present, C8_04 F-06).** The widget
div exists only inside the magic form (`CandidateLogin.tsx:226-236`). Switching
to Password unmounts that div (and the Cloudflare iframe inside it) while the
hook's effect does not re-run. Switching back mounts a fresh empty div that
nothing renders into: `enabled` is still true, `token` is whatever it was.
Unsolved-before-switch ⇒ submit permanently `disabled`
(`CandidateLogin.tsx:241-244`) with no widget on screen to solve — recovery is
a full reload. Solved-before-switch ⇒ submit enabled and the stale token is
sent with no visible widget (works once, invisibly). AdminLogin has no mode
switch so is unaffected.

**V-02 — widget cannot fit phones.** `.turnstile-row` is a centred flex row and
`.turnstile-widget` only sets `min-height:65px` + iframe `max-width:100%`
(`index.css:5633-5644`); `size:"normal"` is a fixed 300×65 widget. Content-box
widths (executed arithmetic; shell padding 24px/side, candidate card padding
24px/side ≤720px `index.css:6303-6305`, admin page 24 + card 30/side
`index.css:8427,8434`):

| Viewport | Candidate content | Admin content | Shortfall vs 300px (cand/admin) |
|---|---|---|---|
| 320px | 224px | 212px | 76px / 88px |
| 360px | 264px | 252px | 36px / 48px |
| 390px | 294px | 282px | 6px / 18px |
| 412px | 316px | 304px | fits / fits |

`max-width:100%` on the iframe shrinks the element box but cannot shrink
Cloudflare's internal fixed-width content, so on ≤390px the checkbox/label is
expected to be clipped or squeezed — must be confirmed on a real device, but
no `size:"compact"` path exists in code (`turnstile.tsx:93` hardcodes normal)
and no ≤560px auth media query adjusts it.

**V-03 — loading/failed states.** While the script loads (up to 10s,
`turnstile.tsx:55`) the slot is a blank 65px-high gap with no label, spinner or
`aria-describedby` tying the disabled submit (`CandidateLogin.tsx:241-244`)
to its reason. On failure (`turnstile.tsx:86-88` sets `failed`):

- Candidate: note text renders under/beside the widget
  (`CandidateLogin.tsx:229-234`, inside the flex-row `.turnstile-row`, so on
  narrow screens the note squeezes inline next to the empty slot instead of
  stacking), and submit becomes *enabled* (`!turnstile.failed` exception,
  `:243`) — but clicking it always early-errors with "use password sign-in"
  (`:40-48`). An enabled primary button whose only outcome is an error is
  misleading; disabled-with-reason or auto-focus-switching to Password would
  be clearer.
- Admin: submit is never disabled for widget state (only `loading`,
  `AdminLogin.tsx:182`), so during the load window — and after failure — the
  button invites a click that errors with "complete the security check"
  (`:32-39`) when there is no solvable widget on screen. Note copy renders in
  the same flex row (`:172-177`).
- Password mode has no widget at all (by design server-side; C8_04 F-03) —
  visually the security check simply vanishes between tabs with no explanation.

Also fixed `theme:"light"` (`turnstile.tsx:92`): if a `.dark` context is ever
applied to these routes the light widget will clash; today no dark toggle
touches these pages (grep: no `classList` dark toggling in `src`), so this is
latent only. The hardcoded light input/card colours on candidate pages
(`index.css:5677-5689`) and admin slate/white (`AdminLogin.tsx:143,165`) mean
neither login follows `.dark` tokens either.

## 4. Error and success states

**CandidateLogin errors.** Both forms render
`div.auth-error[role=alert][aria-live=assertive]` with icon+message
(`CandidateLogin.tsx:193-198,272-277`; style `index.css:5645-5655` — contrast
of `#b91c1c` on `#fef2f2` is fine). Magic mode adds a second hint paragraph
below the alert (`:199-205`); password mode has no hint. `has-error` is applied
to **both** fields on **any** error (`:221` email-magic; `:293,311`
email+password), including Turnstile/network/server errors that are not field
errors — every input gets the red border (`index.css:5694-5696`, border-colour
only, no ring). There is no `aria-invalid`, no `aria-describedby`, and the
error `<div>` has no `id` for fields to reference (V-08). Focus is not moved
to the alert or the invalid field; after a failed submit focus remains on the
submit button, and the alert is announced assertively but a sighted keyboard
user gets no positional cue beyond the red border (V-07).

**CandidateLogin magic success** (`:159-185`): centred check icon (72px,
`index.css:5727-5737`), "Check your inbox", server message, expiry/spam hints
naming the address, and a "Request a new link" plain `<a>` (full reload by
design, comment `:176-177`). Good copy. Defects: header `h1`/subtitle above it
still describe entering an email (`:114-127` depends on `mode`, not `state`),
the mode tabs remain operable above the confirmation (V-04), the resend href
(`/login?email=…`, `:179`) drops `from=application`, so a resend from the
application journey flips the heading back to generic "Access your candidate
portal", and when the form unmounts the focused submit button disappears —
focus drops to `<body>`; the `role=status` region announces politely but
keyboard position is lost (V-07). The footer Back button remains below the
success panel (`:348-362`) — a correct escape hatch, but see §5.

**CandidateVerify states.** Verifying: spinner + copy in
`role=status[aria-busy]` (`CandidateVerify.tsx:74-86`; `.auth-verifying`
`index.css:5755-5772`) — but no progressbar role, and if `token` is missing the
effect sets error on first paint, so verifying may flash for one frame.
Success: `role=status`, email line uses class `auth-verified-email`
(`:103`) which has **no CSS rule** anywhere (grep: no match in `index.css`) —
it renders as plain `.auth-success p` text; dead class, harmless but misleading.
Error: whole-state `role=alert` (`:124`), heading chosen by regex on the
message text `/expired|invalid|missing/i` (`:118-132`) — any server message
containing "invalid" (e.g. security-check wording) is presented as an
expired/invalid link. Primary action column (`:140-157`, `.error-actions`
`index.css:5799-5814`) stacks full-width buttons — good on mobile. No Back
exists on verifying/success (acceptable for verifying; success has a CTA but
the timer race in §7 applies). Focus is never moved across any of the three
state transitions (V-07); each state is a separate returned tree, so the
previously focused element is destroyed each time.

**AdminLogin error** (`AdminLogin.tsx:100-124`): Tailwind red box above the
form (not field-associated), `role=alert`, optional dismiss "×" button with
fully inline styles (`:107-122`) — roughly a 16px hit target, no padding, no
min-size. Error clears on any keystroke in either field (`:136-140,158-162`),
which is forgiving but also means the message vanishes while the user is
still reading it mid-type. No field gets error styling (`aria-invalid`/
`has-error` absent), focus is not moved (V-07/V-08). Inputs are **not**
disabled while `loading` (only the button, `:182`), unlike candidate inputs
(`disabled={state==="submitting"}`) — the admin can edit credentials mid-flight;
the submitted snapshot is taken from FormData first (`:20-27`) so it is safe,
but visually inconsistent with the candidate pages. Leftover debug logging
ships to production: `console.log("[AdminLogin] Posting to:", …)` + body
length (`:49-50`) and `console.error` on failure (`:77`) (V-13).

**Submitting states** are otherwise consistent: candidate uses custom `.spin`
(`index.css:2753-2760`, 0.8s) + label swap + `aria-busy` on the form
(`CandidateLogin.tsx:191,270`); admin uses Tailwind `animate-spin` + label
swap (`AdminLogin.tsx:185-189`). Two spinner systems for the same gesture.

## 5. Back behaviour and placement

| Page | Control | Placement | Behaviour | Fallback |
|---|---|---|---|---|
| CandidateLogin | `<button class=text-link>` "← Back" (`CandidateLogin.tsx:349-361`) | `.auth-footer` inside card bottom, centred (`index.css:5716-5723`) | `history.back()` if `history.length>1` else wouter `/` (`:352-358`) | `/` (home) |
| CandidateVerify (error only) | `<button class="button button-outline">Back` (`CandidateVerify.tsx:144-156`) | `.error-actions`, second in column under primary CTA | same `history.back()` guard (`:147-153`) | `window.location.href="/"` (full reload) |
| CandidateVerify (verifying/success) | — none — | — | — | — |
| AdminLogin | `<Link href="/">← Back to site</Link>` (`AdminLogin.tsx:196-200`) | centred small paragraph below form, inside card | deterministic wouter link to `/` | n/a |

Issues (V-06, still C8_04 F-08):

- `history.length > 1` is true for virtually every real arrival: from an email
  client (previous entry = mail app/external), from `ApplicationSuccess`, from
  `/login?email=…` resend reload (`CandidateLogin.tsx:179`), or from
  `/login/confirm` itself. "Back" then leaves the site or bounces between
  auth pages, and the label never names the destination. The direct-landing
  fallback (`/`) is correct but is the rare case.
- CandidateLogin's Back is a `<button>` styled as `.text-link`
  (`index.css:888-899` + footer override `:5720-5723`): no `href` (not
  open-in-new-tab, not link-policeable), ~19px tall target (13px font, no
  padding/min-height) at the very bottom of the card — the least discoverable
  exit on the page, and below the fold on short screens given the 78/80px
  shell padding. Placement *inside* `.auth-card` also means it reads as part
  of the form rather than as page navigation.
- Verify error's Back is an outlined button whose colours are overridden
  inside `.site-shell` to transparent background + sage text/border
  (`index.css:7716-7720`) — the quietest element in the error column, next to a
  solid primary. Its fallback uses full-reload `window.location.href="/"`
  while CandidateLogin's fallback uses wouter `setLocation("/")` — same intent,
  two mechanisms.
- AdminLogin is the model the other two should follow: a real link, named
  destination ("Back to site"), deterministic target. Its only flaw is the
  small text target (`text-sm`, no padding) in the same centred-below-form
  position.

## 6. Focus states and keyboard flow

What exists: global `:focus-visible { outline:3px solid hsl(171 58% 32%);
outline-offset:4px }` (`index.css:427-430`), `.button:focus-visible`
(`:728-731`), and an appended `input/select/textarea:focus-visible` restatement
(`:10346-10351`). Candidate inputs additionally remove outline on `:focus` and
show border+soft shadow (`:5685,5690-5693` — `0 0 0 3px rgba(14,131,114,.12)`,
a 12%-alpha ring that is subtle against the `#f7f5f0` input fill); keyboard
focus gets outline *and* shadow (equal specificity, later rule wins for
outline), mouse focus gets shadow only. That actually works, but the soft ring
on its own is low-visibility, and `outline-offset:4px` on inputs inside
`.input-wrapper` can visually collide with the preceding label/icon.

Gaps (V-07):

- **No focus management anywhere.** Grep for `.focus(`, `autoFocus`, `tabIndex`
  across the three files: no matches. No initial focus (email field is not
  focused even when prefilled via `?email=`), no focus to error/success
  headings, no focus return after mode switch (focus correctly stays on the
  tab button, but the newly shown panel is not announced — no tabpanel, §2).
- Tab order on CandidateLogin is: site header (~8 stops: skip link, brand,
  nav×3, locale, sign-in, browse-jobs) → mode tabs → email → Turnstile widget
  (Cloudflare iframe) → submit → Terms/Privacy links → footer Back. The card's
  first actionable element is the mode switch, not the email field, and the
  disabled submit (widget unsolved) drops out of the order with no
  programmatic explanation linking it to the widget.
- `.auth-mode-btn`, `.text-link`, `.auth-linklike`, and AdminLogin's dismiss
  × have no component-level focus style; they inherit the global outline
  (offset 4px inside a 4px-padded pill container for the tabs). Acceptable
  today, fragile if the global rule is ever scoped away.
- Candidate inputs: `outline:none` at `index.css:5685` is the only outline
  reset among the three pages; AdminLogin inputs use Tailwind
  `focus:ring-2 focus:ring-blue-500 focus:border-transparent` (`:143,165`) —
  blue-500 ring (different hue from the teal system ring) *plus* the global
  focus-visible outline ⇒ double ring on keyboard focus, ring-only on mouse.
- `input[type=text]` for admin identifier (`AdminLogin.tsx:134`,
  `autocomplete=username`) is correct for email-or-username; candidate uses
  `type=email` (`CandidateLogin.tsx:214,286`). Candidate password relies on
  React `onChange` state only, while admin explicitly falls back to FormData
  for autofill that doesn't fire change events (`AdminLogin.tsx:19-27`,
  comment `:24-25`) — the same autofill-staleness risk applies to candidate
  password autofill and is unhandled there.

## 7. Redirect targets

| Trigger | Target | Mechanism | Issue |
|---|---|---|---|
| CandidateLogin password success | `/candidate` (overview) | wouter `setLocation` (`CandidateLogin.tsx:99-103`) | Loses intended destination (V-14); no `next` param exists anywhere |
| CandidateLogin magic success | stays on `/login`, success panel | state change (`:66-67`) | Header copy stale (V-12); resend drops `from=application` |
| CandidateVerify success (auto) | `/candidate` after 2000ms | `window.location.href` full reload (`CandidateVerify.tsx:53-55`) | **Races the button** (V-05); timer never cleared — clicking the button (wouter SPA nav) does not cancel it, timer then force-navigates to `/candidate` |
| CandidateVerify success (button) | `/candidate/applications` | wouter `<Link>` (`:105-110`) | Different destination from the auto-redirect the copy announces ("Redirecting to your overview…", `:50`) |
| CandidateVerify error primary | `/login` | `<Link>` (`:141`) | No email prefill (address the link was sent to is unknown on failure path) |
| CandidateVerify error Back / CandidateLogin Back | previous history entry, else `/` | `history.back()` (`CandidateVerify.tsx:147-153`, `CandidateLogin.tsx:352-358`) | V-06 |
| AdminLogin success | `/admin`, `replace:true` | wouter `navigate` (`AdminLogin.tsx:71-72`), token set first (`:71`) | Correct; replace prevents Back-to-login loop. No `next` preservation (admin deep links lost) |
| AdminLogin Back to site | `/` | `<Link>` (`:197`) | Correct/deterministic |
| Portal guards (no token) | `/login` bare | `window.location.href` (e.g. `CandidateOverview.tsx:67-70`) | Destination lost; after re-login user lands on overview, not the guarded page (V-14) |
| Already signed-in → `/login` | — nothing — | no guard in `CandidateLogin.tsx` | Form shown again; can mint extra sessions (V-15). SiteLayout nav meanwhile links "My account"→`/candidate` when a token string exists (`SiteLayout.tsx:206-215`), presence-only check (`:144-146`) |
| Already signed-in → `/admin/login` | — nothing — | no guard in `AdminLogin.tsx` (only `setAdminToken` imported, `:4`) | AdminLayout redirects *unauthenticated* → `/admin/login` (`AdminLayout.tsx:176-182`), but an authenticated admin opening `/admin/login` sees the form again |

Routes themselves exist (`App.tsx:238-242` `/candidate`,
`/candidate/applications`; `:269-273` `/admin`), so every target above resolves;
the defects are mismatch (V-05), loss (V-14) and absence (V-15), not 404s.
Related visual residue: after redemption the one-use token stays visible in
the address bar/history on `/login/confirm?token=…` during the 2s success
window (`CandidateVerify.tsx:9,53-55` — no `history.replaceState` scrub);
analytics strips query strings (`App.tsx:183-190`) so this is a shoulder-surf/
history issue, not an analytics leak.

## 8. Mobile layout

- Breakpoints: the only auth-specific mobile rule is `≤720px` card padding
  `32px 24px` (`index.css:6290-6306`). `.auth-shell` keeps `78px 24px 80px`
  padding at every width (`:5574`) and the h1 uses `clamp(1.8rem,4vw,2.4rem)`
  (`:5615-5621`), so on phones the card starts below a large empty band with
  the fixed header above and site footer below — long scroll for a one-field
  form. No `≤560px`/`≤400px` auth rules exist (checked all media queries;
  560px blocks at `:7681,7920,10323` are careers/footer/steps).
- Turnstile: see V-02 table — the worst mobile defect on these pages.
- Inputs: candidate `font-size:14px` (`index.css:5683`) < 16px ⇒ iOS Safari
  zooms on focus; admin inputs inherit 16px (no size class,
  `AdminLogin.tsx:143,165`) so admin does not zoom. Heights are fine
  (candidate ~46px with 13px vertical padding; admin `py-3`).
- Targets: mode pills ~36px (`index.css:9661-9673`), candidate Back ~19px
  (`:5720-5723`), inline Terms/Privacy links inside 11px `.auth-note`
  (`:5702-5715`, ~18px line-height), forgot-password linklike inside the same
  11px note (`CandidateLogin.tsx:333-344`), admin dismiss × ~16px
  (`AdminLogin.tsx:111-122`), admin "Back to site" `text-sm` no padding
  (`:196-200`). Submit buttons are the exception: candidate `min-height:52px`
  (`index.css:5697-5701`), admin `py-3` ≈48px. Success/error icon circles are
  72px (`:5727-5737,5776-5786`) and `.error-actions` stacks full-width
  (`:5799-5806`) — both good.
- Header interplay: `SiteLayout` mobile nav replaces desktop nav ≤900px
  (hamburger `SiteLayout.tsx:225-235`, panel `:238-266`); the fixed header
  stays 64px (`index.css:578-590`) so the inline `paddingTop:64px` main offset
  (`SiteLayout.tsx:269`) still aligns. The locale switcher + Sign-in + Browse
  jobs crowd the 64px bar on narrow screens — that is SiteLayout's budget,
  but on auth pages it pushes the card down further.
- AdminLogin mobile: page padding 24px, card 34/30 with **no** breakpoint
  reduction (no media query targets `.admin-login-card`), content 212px at
  320px viewport. Brand row + centred h1 stack fine; the turnstile row is the
  squeeze point (V-02).

## 9. Positive controls verified

- AdminLogin Back is a real, deterministic `Link` to `/` with a named label
  (`AdminLogin.tsx:196-200`); its success redirect uses `replace:true`
  (`:72`), so Back from `/admin` cannot return to the login form.
- Verify error primary CTA is a real link to `/login` (`CandidateVerify.tsx:141`)
  and the copy correctly states once-only/15-minute and spam-folder guidance
  (`:134-139`), matching the magic-success copy (`CandidateLogin.tsx:166-174`).
- Error alerts use `role=alert` on all three pages; verifying/success use
  `role=status` with `aria-busy` where appropriate
  (`CandidateLogin.tsx:160,194,273`, `CandidateVerify.tsx:76-78,98,124`,
  `AdminLogin.tsx:103`).
- Magic success names the recipient address and expiry (15 min, one use) and
  offers resend (`CandidateLogin.tsx:166-184`); Verify success displays the
  verified email (`CandidateVerify.tsx:103`, class notwithstanding).
- Candidate forms disable inputs while submitting and set `aria-busy`
  (`CandidateLogin.tsx:191,220,270,292,310`); submit buttons show spinner +
  verb copy and keep a 52px minimum height (`index.css:5697-5701`).
- Candidate pages get skip link, single `main` landmark, per-page `<title>`
  and `noindex` for `/login*` routes via `SiteLayout` (`SiteLayout.tsx:96-99,175-177,269`).
- Turnstile loader cannot hang the page: error/timeout resolve path exists
  (`turnstile.tsx:51-55`) and a `failed` note is rendered on both gated forms
  (`CandidateLogin.tsx:229-234`, `AdminLogin.tsx:172-177`).

---

## FIXABLE_NOW

Code-only frontend fixes (no schema, env, deploy or product decisions), in
priority order. Not applied — this audit is read-only.

1. **Fix the Turnstile remount (V-01).** In `lib/turnstile.tsx:80-111`, render
   into whatever `ref.current` is when the magic form (re)mounts — e.g. make
   the effect depend on a mount signal from `CandidateLogin`, or keep the
   widget container mounted (hidden) across modes in
   `CandidateLogin.tsx:226-236` so React never destroys the Cloudflare iframe
   node. Re-test: solve → Password → Email link (widget + token intact);
   unsolved → Password → Email link (widget present, submit still gated).
2. **Compact widget on phones (V-02).** Pass `size:"compact"` in
   `turnstile.tsx:93` when `window.matchMedia("(max-width:480px)").matches`
   (re-render on breakpoint change), and stack `.turnstile-row` vertically
   (`index.css:5633-5636` → `flex-direction:column` below 480px) so the
   failed-note sits under the widget, not beside it. Verify at 320/360/390px
   on a real device that the checkbox and label are fully visible.
3. **One Verify destination, no timer race (V-05, §7).** In
   `CandidateVerify.tsx:50-55,105-110`: pick `/candidate` *or*
   `/candidate/applications` (owner choice — see Exclusions for the decision
   itself; the code fix either way is interim): store the timeout id, clear it
   on unmount and on button click, and add
   `window.history.replaceState` to strip `?token=` after redemption
   (`:44`). Interim no-decision version: delete the timer and rely on the
   button, changing copy at `:50` accordingly.
4. **Deterministic, named Back (V-06).** Replace both `history.back()` handlers
   (`CandidateLogin.tsx:352-358`, `CandidateVerify.tsx:147-153`) with real
   wouter `<Link>`s: CandidateLogin → `/` labelled "Back to home" (or the
   `?from=application` origin when present — preserve `from=application` on
   the resend href at `CandidateLogin.tsx:179` while there), Verify error →
   `/login` as secondary beside the primary. Mirror AdminLogin's existing
   pattern (`AdminLogin.tsx:196-200`). Give the candidate footer/control a
   minimum 44px height (`index.css:5716-5723`).
5. **Make the tabs honest (V-04).** Either (a) complete the pattern: `id` +
   `aria-controls` on tabs (`CandidateLogin.tsx:131-156`), `role=tabpanel` +
   `aria-labelledby` + `tabIndex=0` on both forms, roving `tabIndex`, and
   ArrowLeft/Right/Home/End handling on the tablist; or (b) drop
   `tablist/tab` roles and keep two toggle buttons with `aria-pressed`.
   Either way: hide/disable the tab row on the magic-success panel
   (`:130-157` vs `:159-185`), disable tabs while `state==="submitting"`, and
   clear `state`/`message` in the forgot-password switcher (`:335-341`) to
   match the tab buttons. Raise pill height to ≥44px (`index.css:9661-9673`).
6. **Focus + error association (V-07, V-08).** Add refs and move focus:
   to the error alert (or first invalid field) on failed submit in
   `CandidateLogin.tsx`/`AdminLogin.tsx`; to the success `h2` (`tabIndex={-1}`)
   on magic-success (`:164`) and on Verify state changes
   (`CandidateVerify.tsx:81,102,128`). Give each error container an `id`,
   point `aria-describedby` at it, set `aria-invalid` only on the genuinely
   invalid field(s) instead of blanket `has-error` (`:221,293,311`), and stop
   applying `has-error` for Turnstile/network errors.
7. **Turnstile waiting/failed UX (V-03).** While the script loads, render a
   labelled placeholder in `.turnstile-widget` ("Security check loading…")
   and `aria-describedby` the candidate submit to it
   (`CandidateLogin.tsx:229-245`). Decide one failed-state behaviour and apply
   to both forms: candidate currently enables-then-errors (`:243` vs `:40-48`);
   admin never disables (`AdminLogin.tsx:182`). Recommended: keep submit
   disabled until solved, and on `failed` auto-switch candidate focus/copy to
   the Password tab (admin: show reload guidance, already copied at
   `AdminLogin.tsx:173-176`).
8. **Mobile auth pass (V-10).** Add a `≤560px` block: `.auth-shell` padding
   `40px 16px 48px` (`index.css:5574`), card padding `28px 20px`; raise
   candidate input font-size to 16px (`:5683`) to stop iOS zoom; `.auth-note`
   to ≥12px with padded inline links (`:5702-5715`); admin card padding
   reduction ≤480px (`index.css:8429-8436`). Re-measure at 320px.
9. **AdminLogin shell parity (V-09, V-13).** Wrap in a `<main>` landmark (or
   reuse `SiteLayout` with `noindex`), set `document.title` ("Admin login —
   SwiftJob") on mount, add the existing `.sj-skip-link`, redirect to `/admin`
   on mount if `getAdminToken()` exists (import next to `setAdminToken`,
   `AdminLogin.tsx:4`), disable inputs while `loading` (`:131-167`), give the
   dismiss × a 44px target (`:107-122`), and delete the debug logs
   (`:49-50`).
10. **Already-signed-in candidate redirect (V-15).** On mount in
    `CandidateLogin.tsx`, if `localStorage.candidate_token` exists, redirect
    to `/candidate` (mirrors the destination password success already uses,
    `:103`); presence-only is consistent with `SiteLayout.tsx:144-146` today.
11. **Dynamic-mode sub fixes (V-12).** Drive the header subtitle off
    `state==="success"` as well as `mode` (`CandidateLogin.tsx:120-126`), and
    guard the success branch so a mode switch mid-submit cannot strand
    `state="success"` on the password form (`:159` + tab handlers `:136-153`:
    ignore tab clicks while submitting, per item 5).
12. **Dead-code/CSS hygiene (V-11).** Remove or wire `.auth-verified-email`
    (`CandidateVerify.tsx:103`), delete unused `.auth-brand`/`.auth-back`
    (`index.css:5589-5614`) or use them, and consolidate the three `.auth-card`
    blocks (`:5576-5584,6354-6359,7434-7440`) into one so the rendered
    520px/18px result is what the source says. Rename-note only for
    `.button-blue`/`bg-blue-600` ink overrides (`:7740-7755`) — visual no-op,
    do in the same cleanup commit.

Excluded from FIXABLE_NOW (need a decision or infra, not just code):

- **Choosing the single post-verify destination** (`/candidate` overview vs
  `/candidate/applications`, V-05) and any allowlisted `next`/returnTo
  preservation through guards → `/login` → magic-link → verify (V-14): product
  decision + coordinated change across portal guards; the interim timer fix
  is item 3 above.
- **Production Turnstile cell** (site key vs secret pairing, V-01/V-02/V-03
  visibility): requires deployed env values, not in repo.
- **Turnstile on password login**: product/security decision (C8_04 F-03);
  adding the widget is code, enabling it fail-closed is not.
- **Cookie-only sessions**: coordinated auth migration (C8_04 F-01), out of
  scope for a visual pass.
- **Real-device confirmation** of V-02 clipping and the `.turnstile-row`
  note layout: needs a physical phone or device emulation signed into a
  build with a site key configured; static analysis establishes the overflow
  arithmetic only.
