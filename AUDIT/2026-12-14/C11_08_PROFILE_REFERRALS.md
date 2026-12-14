# C11-08 — Verification of profile/referrals fixes: CandidateProfile / CandidateReferrals / ReferralPage

- **Date:** 2026-12-14 · **Mode:** read-only verifier (no source edits; only this file and the appended
  `C11.08` section in `FIXABLE_NOW.md` written)
- **HEAD audited:** `edc473d`. The fixes under test landed in `6386f4a` ("Cycle 10 fixes…",
  `git show` verified for every file below); the only later diffs touching `index.css` /
  `workers-api/src/{index,repositories}.ts` (`e418653`, `9eb6a61`, merge `3e430fa`) contain no
  profile/referral-logic changes (landing activity band) — all verdicts below are from direct
  reads at HEAD, not from the diffs.
- **Files traced:** `CandidateProfile.tsx` (36), `CandidateReferrals.tsx` (96),
  `ReferralPage.tsx` (628), `CandidateOverview.tsx`, `index.css`,
  `workers-api/src/repositories.ts:489-549,615-627`, `workers-api/src/index.ts:3538-3671,3753-3825`,
  `workers-api/src/schema.ts:208-229`.
- **Executed checks:** (a) money sweep over every integer cent 0…1,000,000 vs exact
  integer-arithmetic formatting (node, exact replica of `CandidateReferrals.tsx:12`) —
  **0 mismatches**; (b) completeness-logic replica (empty/full/partial states); (c) WCAG
  contrast recomputed locally. No browser run and no typecheck/test suite (read-only pass); no
  automated tests exist for these paths (`*.test.*` glob for CandidateProfile/CandidateReferrals/
  ReferralPage/`candidateRepository` referral methods: none found).

## Verdict summary (assigned checks)

| Check | Verdict |
|---|---|
| Completeness: saved snapshot + bar + missing list (+CV 13th) | **FIXED (core)** — colour + load-failed guard + Overview sync still open (§1.1) |
| `createReferralLink` idempotent per (owner, role incl. null), traced via POST | **FIXED (server)** — frontend belts + DB guarantee still open (§1.2) |
| Revoke-default still sticks | **PASS — intact** (§1.3) |
| Money exactness | **PASS — executed sweep, 0 mismatches** (§1.4) |
| Stat card renamed "Hired rewards awaiting payment" | **FIXED** (§1.5) |
| Row payout humanized | **PARTIAL** — binary label misstates applied/rejected rows (§1.5) |
| URL wrap CSS | **FIXED by alternative** (wrap, not selectable input) (§1.6) |
| Referred-by class applied | **PARTIAL** — class on inner `<span>`, icon outside the pill (§1.7) |
| Private-badge gap | **FIXED** (6px; spec said 7px) — `margin-top` residual (§1.8) |

---

## 1. Assigned checks

### 1.1 Completeness: saved snapshot + bar + missing list — FIXED (core), 3 residuals

All three parts of the C10-08-01 spec are present in `CandidateProfile.tsx`:

- **Saved snapshot:** `savedProfile` state (`:26`, init `null`); set alongside `setForm` on load
  success (`:27`) and save success (`:29`), each as a fresh `{ ...EMPTY, ...data.profile }`
  (two separate spreads rather than C10's shared `merged` object — values equal at set time;
  typing only mutates `form` via the `set()` updater at `:28`, so the snapshot cannot drift).
- **Missing list + CV as 13th:** `:33` derives over `savedProfileValues = savedProfile ?? EMPTY`
  — 12 labelled text fields plus `resumeFilename` counted via `hasSavedCv`;
  `completenessTotal = 13`. The hint embeds the names:
  `` `${filled} of 13 key details filled in - missing: ${[...missing, ...(hasSavedCv ? [] : ["saved CV"])].join(", ")}.` ``
  Replica check: empty profile → `0/13`, missing all 12 + saved CV, 0%; full → `13/13`, 100%;
  missing phone+CV → `11/13`, missing "Phone, saved CV", 85% (bar width `Math.round`).
  Server side agrees: GET returns the gated `resumeFilename` (`index.ts:3658-3661`) and PATCH
  returns the full profile row (`index.ts:3757-3758`; `upsertProfile` preserves
  `resumeFilename` when undefined, `repositories.ts:482`), so the snapshot survives saves.
- **Bar:** `:35` renders a real progressbar — `role="progressbar"`,
  `aria-valuemax={completenessTotal}` (13), `aria-valuenow={completenessFilled}`,
  `width: %` rounded, `#14532d` fill. Deviation from C10's letter: inline styles, **not** the
  `.overview-progress-track/.overview-progress-bar` classes — functionally equivalent, noted
  only because the classes remain unused on this page.

Residuals (all pre-spec'd in C10-08-01, none taken):

1. **Contrast not darkened:** `.candidate-profile-muted` is still `#7a8796 !important`
   (`index.css:7346`) = **3.66:1 on white (recomputed)** — fails AA for the 13px hint, and the
   `!important` beats the summary paragraph's `#5f6e82` at `:7332`. Spec colour `#5f6e82` =
   5.20:1 (recomputed).
2. **Load-failed announcement:** the summary (hint + bar) still renders when `loadFailed` is set;
   with `savedProfile = null` it announces "0 of 13 … missing: <everything>" under the Retry
   button. C10's optional `{!loadFailed && …}` guard was not taken.
3. **Saved-CV strip reads live `form.resumeFilename`** (`:35`), not the snapshot. No input on
   the page can change `resumeFilename`, so in practice it equals the saved value — cosmetic
   inconsistency only.

Overview twin (C10-08-02) is **still open**: `OverviewProfile` has no `resumeFilename`
(`CandidateOverview.tsx:27-40`), `profileFields` is still the 12 text fields (`:138-144`), and
the bar is still `aria-hidden` with no progressbar semantics (`:267`). The two pages now
disagree (`n of 13` vs `n of 12`) until the CV is the difference.

### 1.2 Idempotent `createReferralLink` per (owner, role incl. null) — FIXED (server)

Trace, POST route → repository:

- `POST /api/candidate/referrals` (`index.ts:3798-3811`): `jobSlug` trimmed-or-`null` (`:3801`),
  unknown slug rejected 400 (`:3802`), then `candidateRepository.createReferralLink(user.email,
  jobSlug)` (`:3803`); response echoes the returned `link.code/…` with 201 (`:3806`). Its
  `jobSlug` field is echoed from the request rather than `link.jobSlug` — equivalent by
  construction (the matched row's slug is exactly `cleanSlug`).
- `createReferralLink` (`repositories.ts:489-518`): owner normalized lower+trim (`:491`);
  `cleanSlug = jobSlug?.trim() || null` (`:494`); existing-**active** lookup before the insert
  loop — `eq(ownerEmail)` ∧ (`eq(jobSlug, cleanSlug)` **or** `isNull(jobSlug)` when null) ∧
  `eq(active, true)`, `asc(createdAt)` limit 1 (`:495-503`) — the null branch is mandatory and
  present (`eq(col, null)` never matches in SQL); hit → `return existing` (`:504`). Insert loop
  with `23505` code-collision retry unchanged (`:505-517`). `asc`/`isNull` imports already
  present (`:31,36`).

This closes both halves of C10-08-05's server ask, including the POST-any bypass: an explicit
create with only a *revoked* default mints a fresh one (deliberate user action), while an
*active* default is returned as-is.

Residuals: (a) **no DB guarantee** — schema still has only `code` unique (`schema.ts:211`), so
two concurrent POSTs can both miss the check and insert two active links (the narrow race C10
flagged; a partial unique index + prod dedupe remains not-now, see §3); (b) **frontend belts
absent** — role select is not `disabled={saving}` (`CandidateReferrals.tsx:90`) and the prepend
at `:56` has no dedupe guard, so a repeated tap prepends the *same* link twice locally (duplicate
React keys) until reload, even though the server returns one row; (c) pre-existing duplicate
active links are not healed — the earliest is returned on create, but `listReferralLinks`
(`repositories.ts:535-540`) still lists all of them.

### 1.3 Revoke-default still sticks — PASS

`ensureDefaultReferralLink` (`repositories.ts:520-533`) is unchanged by the idempotence edit and
still correct: active default → return it (`:523-526`); otherwise any *ever-had-default* row
(active flag ignored, `isNull(jobSlug)`, newest first) → return that inactive row and mint
nothing (`:529-531`); only a first-ever owner reaches `createReferralLink(normalized, null)`
(`:532`). The sole caller, GET referrals (`index.ts:3768`), ignores the return and lists
active-only (`repositories.ts:537-539`), so a revoked default stays absent across loads — and
the new §1.2 check cannot resurrect it, because `ensureDefault` never calls create when a
revoked row exists. (`deactivateReferralLink` sets `active=false` owner+code scoped:
`repositories.ts:542-549`.)

### 1.4 Money exactness — PASS (executed)

`money()` (`CandidateReferrals.tsx:12`) is untouched by `6386f4a`. Executed sweep:
**0 mismatches** over every integer cent 0…1,000,000 vs exact integer formatting; spots
`7549→$75.49`, `7550→$75.50`, `7599→$75.99`, `4000→$40`, `10000→$100`, `123456→$1234.56`,
`0→$0`, `99→$0.99`. Domain is integer-safe: `rewardCents` is an integer column
(`schema.ts:225`), clamped `Math.round` to 4000–10000 on attach (`repositories.ts:623`), and
totals are integer sums (`index.ts:3784-3790`). No thousands separator above $999 — cosmetic,
unchanged.

### 1.5 Stat-card rename + row payout — card FIXED, row PARTIAL

- **Card:** exact string `Hired rewards awaiting payment` (`CandidateReferrals.tsx:89`),
  still bound to `totals.pendingCents`, whose server definition is hired-and-unpaid only
  (`index.ts:3787-3788`). Correct.
- **Row:** raw `{row.payoutStatus}` replaced by a binary humanization (`:93`):
  `payoutStatus === "paid" ? "paid" : "awaiting payment"`. The raw enum is gone, but C10-08-06's
  four-way `payoutLabel()` was **not** implemented: an *applied* referral (created
  `status:"applied", payoutStatus:"pending"`, `repositories.ts:622-624`) and a *rejected* one
  both read e.g. `$40 · awaiting payment` — implying money owed for an application alone,
  contributing $0 to the renamed card. Spec behaviour was applied→"Reward if hired",
  rejected→"Not payable", hired→"Awaiting payment", paid→"Paid". The panel subcopy is also
  unchanged ("Rewards remain pending until SwiftJob verifies the hire.", `:93`).

### 1.6 URL wrap CSS — FIXED by alternative (truncation gone)

The C10-03 selectable `<input class="candidate-link-url">` was **not** built — `:91` still
renders `<code>{row.url}</code>` — but the truncation defect is fixed by the cheaper route C9
offered: `index.css:10554` `.candidate-link-row code{white-space:normal;overflow-wrap:anywhere}`
(same specificity 0-1-1 as `:5927`, later in file) overrides `white-space:nowrap`; the row's
text column already has `min-width:0` (`:5924`) and the `<code>`'s `overflow:hidden` lets the
grid item shrink, so the full URL — including the trailing `SJREF-…` code — wraps visibly
instead of ellipsising. Residuals: `:5927`'s `overflow:hidden`/`text-overflow:ellipsis`
declarations are now dead weight (harmless); the 11px `#64748b` on `#f7f8fa` (≈4.48:1 per
C10's recompute) is unchanged; manual copy is drag-select over wrapped text rather than a
select-on-focus input (the Copy button remains the primary path). No browser run in this pass —
verdict is cascade reasoning.

### 1.7 Referred-by class applied — PARTIAL (applied to the wrong element)

`ReferralPage.tsx:561` now reads `<span className="referral-referred-by">Referred by …</span>`,
but the C10-08-07 spec was a wrapper *div* carrying the class around icon+text. As built:

- The pill styles (`.referral-referred-by`, `index.css:6309-6321`: `display:flex`, gap 7px,
  margin 10px/14px, tinted bg/border, padding) land on the inner **span** (a block-level flex
  box), recoloured by the later same-specificity override `:10552` (`#52667a`, 5.93:1 on white,
  recomputed). The `<ShieldCheck size={13}>` at `:560` sits **outside** the pill as a bare
  inline sibling in the fragment — icon and pill are not grouped.
- The descendant rule `.referral-referred-by span` (`:6322`) is now dead (no nested span).
- Spacing survives by accident: `.sidebar-title` has `margin-bottom:18px` (`:2427`) and the
  pill span carries its own 10px/14px margins.

Literal ask ("class applied") = yes; intent (styled icon+text pill) = not met. One-element fix
in FIXABLE_NOW C11-08-04.

### 1.8 Private-badge gap — FIXED (margin-top residual)

Pill rule at `index.css:10513` (landed `1422a54`) plus the append rule `:10553`
`.referral-private-badge{gap:6px}` — cascade-additive, so the badge is now inline-flex with a
6px icon/text gap (C10 asked 7px; functionally identical). The spec's `margin-top:14px` was
**not** added; badge separation from the intro paragraph (`ReferralPage.tsx:470-487`, inline
`marginTop:18`, no `marginBottom`) relies on paragraph defaults. Badge contrast
`#14532d` on `#eef7f0` = 8.33:1 (recomputed). The JSX space text node (`:489`) is now redundant
but harmless.

---

## 2. Remaining C9-08 items — judgement

C9-08 = `C9_08_PROFILE_REFERRALS.md` (V-01…V-13 + §§1–3); its still-open remainder was restated
as C10-08-01…09 in `C10_08_PROFILE_REFERRALS.md`. Judged at HEAD, grouped by C10 item where they
overlap. Regression anchors from C9-8/C10 §1 all still PASS intact and are not re-listed per row:
Profile load-failed disable+Retry (`CandidateProfile.tsx:26-27,29,35`), links-empty sentence
(`:91`), revoke JSON guard (`:74-75`), money (§1.4).

| Item | Verdict | Evidence at HEAD |
|---|---|---|
| C9 V-01 header bar flex | **FIXED** | `index.css:10508` `display:flex…flex-wrap:wrap` |
| C9 V-02 cand-shell button variants | **FIXED** | `:10509` outline, `:10510` sm 40px, `:10550-10551` ghost (`.cand-shell` scope) |
| C9 V-03 `--forest` token | **FIXED** | `:10511` `:root{--forest:#14532d}` |
| C9 V-04 two card systems | **PARTIAL** | `.candidate-panel` shadowed (`:10498`); `.candidate-stat-card` (`:5897-5905`) still flat, 23px vs Overview's 30px shadowed cards |
| C10-01 completeness bar/missing/CV/saved | **PARTIAL** | core fixed (§1.1); muted colour `#7a8796` (`:7346`, 3.66:1), load-failed guard, Overview-class reuse open |
| C10-02 Overview completeness sync | **OPEN** | no `resumeFilename` (`CandidateOverview.tsx:27-40`), 12 fields (`:138-144`), `aria-hidden` track (`:267`) |
| C9 §1.1 V-05/V-06 input size + select match | **PARTIAL** | ≤720px 16px inputs+selects fixed (`index.css:10515`); desktop still inherits 12px (`:5920,5935`) and `.filter-select` mismatch |
| C9 §1.1 V-07 filled-focus | **PARTIAL** | keyboard `:focus-visible` global (`:10346-10351`); no mouse/touch filled-focus treatment for profile controls |
| C9 §1.1 save row sticky; §1.2 summary duplication | **OPEN** (cosmetic) | Save still at form end (`:35`); summary still restates subtitle |
| C9 §1.3 saved-CV containment | **FIXED** (css); icon/empty-state OPEN | wrap+`min-width:0`+`overflow-wrap:anywhere` (`:10517-10518`), mobile column (`:10556`); no `FileText` icon, empty state still muted sentence (`CandidateProfile.tsx:35`) |
| C9 §1.4 alert at top | **OPEN** | success/error still above summary (`:35`), nothing scrolls/focuses |
| C10-03 URL truncation | **FIXED*** | wrap alternative (§1.6); *input/select-on-focus + colour not done |
| C10-04 copy timer + Copied feedback | **OPEN** | `copy()` bare `setTimeout` (`CandidateReferrals.tsx:61-64`), icon always `<Copy>`, no tint, error never cleared on success |
| C10-05 duplicate links | **PARTIAL** | server idempotence fixed (§1.2); select-disable + prepend-dedupe belts open; DB partial-unique **not-now** (§3) |
| C10-06 pending-rewards collision | **PARTIAL** | card renamed (§1.5); 4-way `payoutLabel` + subcopy open |
| C9/C10 §2.1 stat icons, §2.2 create-row feel | **OPEN** | Pending/Paid still both `WalletCards` (`:89`); select label aria-only, no new-row highlight |
| C9 §2.3 V-10/V-11 actions layout/hierarchy | **FIXED** | actions flex (`index.css:10512`, beats `:5924`); Copy now bordered via cand-shell outline (`:10509`), Revoke tinted (`:10549`) |
| C9 §2.4 slug/status/date rendering | **OPEN** | raw `jobSlug`, raw lowercase `status`, `createdAt` typed (`:10`) but unrendered (`:93`) |
| C9 §2.5 always-green pill; mobile table scroll hint | **OPEN** | every row `status-badge status-live` (`:93`); no scroll cue |
| C9 §2.6 / C10 false-empty dashboard on load failure | **OPEN** | no `loadFailed` gate/retry in Referrals (`:32-47,88-94`); failure renders zero stats + empty sentences |
| C9 §2.7 shell header ≤520px / 44px nav | **OPEN** | no `.cand-brand-label` hide (`:10460`); `.cand-nav-link` ~37px (`:10466`); name-hide ≤760 was already fixed (`:10486`) |
| C10-07 badge + referred-by | **PARTIAL** | gap fixed (§1.8); `margin-top` open; referred-by misapplied (§1.7) |
| C10-08 ReferralPage sticky mobile CTA | **OPEN** | zero `sj-sticky-mobile-cta` hits in `ReferralPage.tsx`; CTA still sidebar-foot on ≤900px (`:583-599`) |
| C10-09 create-link JSON guard | **OPEN** | create `:54` still bare `res.json()` (revoke `:74` guarded) |
| C9 §3.1 placeholders/interpolation | **OPEN** | `heroTitle`/`heroSubtitle`/`ctaLabel` raw (`ReferralPage.tsx:465,468,598`); intro `<p>` unconditional (`:470`) |
| C9 §3.2 section rhythm/support hierarchy/sidebar boilerplate | **OPEN** | unchanged (`:502-582`) |
| C9 §3.5 error shell | **OPEN** | mailto-only, 140px inline padding, no retry/exit (`:340-366`) |
| C9 §3.6 reduced-motion spinners | **OPEN** | no reduced-motion block covers `.spin`/`animate-spin` (`:3380-3394` et al.); `.spin` at `:2758` still rotates |

---

## 3. Explicitly not fixable-now

- **Hard DB guarantee for referral-link idempotence** (partial unique index on
  `(owner_email, coalesce(job_slug,'')) WHERE active`): needs a migration plus a prod dedupe
  (deactivate all-but-earliest per owner+role) first, with counts from an authenticated export
  per repo guidance — not assumed here. Until then the §1.2 check-then-insert race stands.
- **Profile CV upload affordance** and **completeness re-weighting** (all 13 items equal):
  product decisions; inclusion of the CV in the count (done) ≠ an upload path (not claimed).

## 4. Summary

Of the eight assigned checks: completeness core, server idempotence, revoke-default, money,
stat-card rename, URL wrap, and badge gap are **fixed/pass**; row-payout humanization and
referred-by are **partial** (present but semantically/structurally off-spec). Of the remaining
C9-08/C10-08 items: 5 fixed outright (V-01, V-02, V-03, §2.3 layout, CV containment-css, plus
URL truncation by alternative), 6 partial, the rest still open — all itemised with exact
single-purpose edits in `FIXABLE_NOW.md` §C11.08. The one load-bearing correctness flaw among
the partials is §1.5: non-hired referrals still display "awaiting payment".

*End of C11-08. No source files were modified in this cycle.*
