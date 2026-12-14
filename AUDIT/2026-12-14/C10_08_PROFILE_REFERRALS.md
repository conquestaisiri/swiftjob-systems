# C10-08 — Regression check (C9-8 fixes) + remaining C9-08 items: Profile / Referrals / ReferralPage

- **Date:** 2026-12-14 · **Mode:** read-only audit (no source edits; only this file and the
  appended C10.08 section in `FIXABLE_NOW.md` written)
- **HEAD audited:** `c58140f` ("Cycle 9 remainder…"). The four regression targets and the
  revoke-default guard all landed in `5386aa7` ("Cycle 8 audit fixes…", `git log -S`
  verified); several C9 *visual* items landed later in `1422a54` as the append-block at
  `index.css:10503-10531` (see §2.5 correction).
- **Files traced:** `CandidateProfile.tsx` (36 lines), `CandidateReferrals.tsx` (96),
  `ReferralPage.tsx` (628), `CandidateOverview.tsx`, `CandidateLayout.tsx`,
  `index.css`, `workers-api/src/index.ts` (referrals/profile endpoints),
  `workers-api/src/repositories.ts:475-526`, `workers-api/src/schema.ts:208-215`.
- **Method:** source/cascade trace at current line numbers; executed checks — (a) money
  sweep over every integer cent value 0…1,000,000 against integer-arithmetic formatting,
  (b) WCAG contrast recomputed locally for `#7a8796`/`#5f6e82`/`#64748b`/`#526174`.
  No browser run, no typecheck/test suite run (read-only pass), and no automated tests
  exist for these paths (`*.test.*` glob: none for CandidateProfile/CandidateReferrals/
  ReferralPage or `candidateRepository` referral methods) — verification for the proposed
  edits is therefore stated as manual re-tests per item.

## Verdict summary

| Check / remaining item | Verdict |
|---|---|
| Profile load-failed disable + Retry | **PASS — intact** (§1.1) |
| Referrals links-empty message | **PASS — intact** on true-empty; also (wrongly) shown on load failure (§1.2) |
| Referral revoke JSON guard | **PASS — intact**; sibling create path still unguarded (§1.3) |
| Money formatting exact cents | **PASS — executed sweep, 0 mismatches** (§1.4) |
| Completeness bar / missing list / CV inclusion | **Still open** (§2.1) — implementable now, frontend-only |
| URL truncation / copy timer | **Still open** (§2.2) — implementable now, frontend-only |
| Duplicate links | **Still open** (§2.3) — app-level dedupe implementable now; DB guarantee not now |
| Revoke-default resurrection | **FIXED** in `5386aa7` (§2.3) — premise corrected; POST-any bypass is part of duplicate item |
| Pending-rewards label collision | **Still open** (§2.4) — implementable now, frontend-only |
| ReferralPage badge CSS | **FIXED** in `1422a54` (`index.css:10513`) — residual: no `gap`; "Referred by" still unwrapped (§2.5) |
| ReferralPage sticky mobile CTA | **Still open** (§2.5) — implementable now, frontend/CSS-only |

---

## 1. Regression checks (C9-8 fixes)

### 1.1 Profile load-failed disable + Retry — PASS

All four links of the chain are present and wired together:

- `loadFailed` state declared (`CandidateProfile.tsx:26`), set `true` only in the load
  catch with the user message (:27), cleared only on load success (:27).
- **Disable:** the whole form grid *and* the Save row sit inside
  `<fieldset disabled={loadFailed}>` (:35), so inputs, selects, textareas and Save are
  natively disabled together. Defence in depth: `save()` itself early-returns when
  `loadFailed` (:29).
- **Retry:** `{loadFailed && <button … onClick={() => window.location.reload()}>Retry
  loading profile</button>}` (:35), rendered under the `role="alert"` error (:35).
  Cosmetic improvement since C9: the button is now actually bordered on this shell —
  `.cand-shell .button-outline` (`index.css:10509`, added `1422a54`) applies because
  `CandidateLayout` renders `.cand-shell` (`CandidateLayout.tsx:54`).
- 401 path (:27) redirects before `loadFailed` matters; a non-JSON 200 body throws in
  `res.json()` (:27, unguarded) and lands in the same fail-closed catch → Retry. Benign.

Residuals carried over from C9 §1.4 are **not regressions** and unchanged: the disabled
form still renders (white backgrounds, "0 of 12…" hint) so failure looks like a blank new
profile, and Retry reloads the whole page instead of refetching. §2.1's edits keep the
hint visible under `loadFailed` unless the optional guard there is taken.

### 1.2 Links-empty message — PASS (with a load-failure coupling)

`CandidateReferrals.tsx:91`:
`{links.length === 0 && <p className="candidate-panel-empty">No referral links yet. Create your first link above.</p>}`
styled at `index.css:5918` (13px `#64748b`). It correctly *can* now be reached for real:
with the revoke-default fix (§2.3) a revoked default stays revoked, so "no links" is a
stable state instead of a transient one.

Coupling (pre-existing, C9 §2.6 / FIXABLE_NOW C9 V5 + C9_14 P5a already queued, not
re-queued here): there is still no `loadFailed` gate in this component
(`CandidateReferrals.tsx:32-47,88-94`), so after a failed load the dashboard renders with
initial `links=[]` and this sentence (plus all-zero stats) appears under the error banner.
The fix itself is intact; the false-empty rendering is the separate still-open V5 item.

### 1.3 Referral revoke JSON guard — PASS (sibling create path still unguarded)

`CandidateReferrals.tsx:74-75`:
```ts
const data = await res.json().catch(() => ({ error: "" }));
if (!res.ok) throw new Error(data.error || "Could not revoke link");
```
Exactly the intended guard: a non-JSON error page (e.g. 502 HTML) yields the fallback
message instead of a raw `SyntaxError`, and a JSON `{error}` still surfaces verbatim.
Revoke success filters the row locally (:76); 404 leaves the stale row with the top alert
(pre-existing).

Adjacent residual (one-line fix proposed in FIXABLE_NOW C10-08-09): the **create** path
at :54 is still `const data = await res.json();` unguarded — a non-JSON error response
there throws into the catch (:57) and shows the parser's raw message. `load()` :36 is
also unguarded but its effect catch (:45) replaces it with a generic message, so only
create needs the mirror of :74.

### 1.4 Money formatting exact cents — PASS (executed)

`CandidateReferrals.tsx:12`:
```ts
function money(cents: number) { const v = cents / 100; return `$${Number.isInteger(v) ? v : v.toFixed(2)}`; }
```
Executed sweep: for **every integer cents value 0…1,000,000**, output equals exact
integer-arithmetic formatting (`$<dollars>` when `cents % 100 === 0`, else
`$<dollars>.<two-digit cents>`) — **0 mismatches**. Spot values: `7549→$75.49`,
`7550→$75.50`, `7599→$75.99`, `4000→$40`, `10000→$100`, `123456→$1234.56`.
Reward cents are integers server-side (clamped 4000–10000 on attach,
`repositories.ts:596`; integer column `schema.ts:225`), so the float division cannot
produce a wrong cent in the domain range. No thousands separator above $999 — cosmetic,
not a cents error, and unchanged behaviour. Scope note: this PASS is for the candidate
helper only; the admin sibling `CandidateReferralRewardsAdmin.tsx:18`
(`Math.round(cents/100)`) still rounds to whole dollars — different surface, not a
regression of this fix.

---

## 2. Remaining C9-08 items — assessment + exact implementable-now edits

### 2.1 Completeness bar / missing-field list / CV inclusion — OPEN, implementable now (frontend-only)

**Evidence it is still open.**
- `CandidateProfile.tsx:33`: completeness = count of non-empty among the same 12 text
  fields, derived from **live `form` state** (unsaved typing inflates it; a failed save
  silently reverts the claim). `resumeFilename` is not counted — "Profile complete" can
  coexist with no CV, even though applying requires a file or the saved CV
  (`workers-api/src/index.ts:857`).
- Rendered (:35) as one sentence in `.candidate-profile-muted` (`index.css:7346`,
  `#7a8796` = **3.66:1 on white, recomputed — fails AA** for 13px text). No bar, no
  missing-field names.
- The reusable bar exists: `.overview-progress-track/.overview-progress-bar`
  (`index.css:8496-8507`), used only by Overview/Admin today. Overview has the twin
  defect: 12 server fields, no CV (`CandidateOverview.tsx:127-137`), bar wrapped in
  `aria-hidden` with no `progressbar` semantics (:256-263), and its `OverviewProfile`
  type (:27-40) omits `resumeFilename` even though the GET already returns it
  (`index.ts:3629-3632`).

**Exact edits.**

1. `CandidateProfile.tsx:26` (after the `savedName` state on that mega-line): add a saved
   snapshot so completeness reflects *saved* values on both pages consistently:
   `const [savedForm, setSavedForm] = useState<Profile>(EMPTY);`
2. `CandidateProfile.tsx:27` (load success) and `:29` (save success): replace each
   `setForm({ ...EMPTY, ...data.profile });` with
   `const merged = { ...EMPTY, ...data.profile }; setForm(merged); setSavedForm(merged);`
3. `CandidateProfile.tsx:33`: replace the positional `keyProfileValues` computation with
   labelled items over `savedForm`, CV as the 13th:
   ```ts
   const profileItems: Array<[string | null | undefined, string]> = [
     [savedForm.fullName, "Full name"], [savedForm.phone, "Phone"],
     [savedForm.country, "Country"], [savedForm.city, "City"],
     [savedForm.timezone, "Timezone"], [savedForm.address, "Address"],
     [savedForm.linkedinUrl, "LinkedIn URL"], [savedForm.portfolioUrl, "Portfolio URL"],
     [savedForm.headline, "Professional headline"], [savedForm.skills, "Skills"],
     [savedForm.experienceSummary, "Experience summary"], [savedForm.education, "Education or training"],
     [savedForm.resumeFilename, "Saved CV"],
   ];
   const missingProfileLabels = profileItems.filter(([v]) => !(typeof v === "string" && v.trim().length > 0)).map(([, l]) => l);
   const filledProfileCount = profileItems.length - missingProfileLabels.length;
   const completenessPercent = Math.round((filledProfileCount / profileItems.length) * 100);
   const completenessHint = missingProfileLabels.length === 0
     ? "Profile complete - all key details and your saved CV are filled in."
     : `${filledProfileCount} of ${profileItems.length} key details filled in.`;
   ```
4. `CandidateProfile.tsx:35`, immediately after `<p className="candidate-profile-muted">{completenessHint}</p>`:
   ```tsx
   <div className="overview-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={completenessPercent} aria-label="Profile completeness"><div className="overview-progress-bar" style={{ width: `${completenessPercent}%` }} /></div>
   {missingProfileLabels.length > 0 && <p className="candidate-profile-muted">Still to add: {missingProfileLabels.join(", ")}.</p>}
   ```
5. `index.css:7346`: `.candidate-profile-muted { … color: #7a8796 !important; }` → `#5f6e82`
   (**5.20:1**, recomputed; also fixes Overview's use of the class at
   `CandidateOverview.tsx:252`). Append at EOF (after :10531):
   `.candidate-profile-summary .overview-progress-track{margin-top:12px}`
6. Overview sync (keeps the two pages agreeing): `CandidateOverview.tsx:40` add
   `resumeFilename?: string | null;` to `OverviewProfile`; :132 append
   `profile.resumeFilename,` to `profileFields` (length becomes 13; :253/:260 already
   read `profileFields.length`, so sentence and bar follow automatically); :256 replace
   `aria-hidden="true"` wrapper with
   `role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((filledProfile / profileFields.length) * 100)} aria-label="Profile completeness"`.

**Boundaries.** No API change (GET already sends `resumeFilename`). Inclusion ≠ upload:
Profile still has no CV upload affordance (feature decision, not claimed here) — the
existing no-CV sentence under the summary (:35) remains the route to Applications.
Equal weighting of the 13 items is retained deliberately; re-weighting is a product
decision. Optional guard if desired while editing line 35: wrap steps 4's block in
`{!loadFailed && <>…</>}` so a failed load doesn't announce "0 of 13".

### 2.2 URL truncation / copy timer — OPEN, implementable now (frontend-only)

**Evidence.** `CandidateReferrals.tsx:91` renders the URL in `<code>` with
`index.css:5927` `overflow:hidden; text-overflow:ellipsis; white-space:nowrap` (11px
`#64748b` on row `#f7f8fa` = 4.48:1, recomputed) — the identifying `SJREF-…` suffix
(`index.ts:3752` url shape) is exactly what ellipsises, and `<code>` is not a selectable
input, so the failure copy at :63 ("Select the link and copy it manually") is unreliable.
`copy()` (:61-63) sets `setTimeout(...,1800)` with no ref/clear: copying link B within
1.8s of link A lets A's timer clear B's "Copied" early; success also never clears a prior
error alert. The button icon is always `<Copy>` and "Copied" is a text-only swap (:91).
Duplicate-title rows are indistinguishable for the same truncation reason.

**Exact edits.**
1. `CandidateReferrals.tsx:91`: replace `<code>{row.url}</code>` with
   ```tsx
   <input className="candidate-link-url" readOnly value={row.url} aria-label={`Referral link for ${row.jobTitle}`} onFocus={(e) => e.currentTarget.select()} />
   ```
   and append at `index.css` EOF:
   `.candidate-link-url{width:100%;min-width:0;border:0;background:transparent;padding:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:#526174}`
   (`#526174` on the row's `#f7f8fa` ≈ 6:1). The old :5927 rule becomes dead — delete or
   leave; focus-select makes manual copy truthful.
2. Timer: add `useRef` to the :1 import; after the `copied` state (:29) add
   `const copyTimerRef = useRef<number | undefined>(undefined);` and unmount cleanup
   `useEffect(() => () => window.clearTimeout(copyTimerRef.current), []);`
   Replace the `copy` body (:61-64) with:
   ```ts
   const copy = async (row: LinkRow) => {
     try {
       await navigator.clipboard.writeText(row.url);
       window.clearTimeout(copyTimerRef.current);
       setError("");
       setCopied(row.code);
       copyTimerRef.current = window.setTimeout(() => setCopied(""), 1800);
     } catch { setError("Copy failed. Select the link and copy it manually."); }
   };
   ```
   Clearing the previous timer before arming the new one is the fix: B always gets its
   full 1800ms.
3. Visible feedback: add `Check` to the :3 lucide import; in the :91 copy button swap
   icon conditionally (`{copied === row.code ? <Check size={14} /> : <Copy size={14} />}`)
   and append CSS `.candidate-link-copied{background:#ecfdf5;border-color:#a7d7c5;color:#14532d}`
   with the conditional class on that button.

### 2.3 Duplicate links / revoke-default — revoke-default FIXED; duplicates OPEN

**Revoke-default: fixed, premise corrected.** `ensureDefaultReferralLink`
(`repositories.ts:493-506`, `5386aa7`) now checks *ever-had-default* (active **or**
inactive, `isNull(jobSlug)`): first-ever owner → mint; active exists → return it; only a
revoked default exists → return that inactive row and mint nothing. The sole caller
(`index.ts:3739`) ignores the return and lists active-only (:510-512), so revoking the
default sticks across loads. ✔

**Duplicates: still open, including a POST-any bypass of the fix.**
- `createReferralLink` (`repositories.ts:475-491`) unconditionally inserts; its only
  retry is on code-collision `23505`. `POST /api/candidate/referrals` (`index.ts:3769-3778`)
  performs no existence check, so repeated taps mint unlimited active codes per role —
  and choosing "Any open position" (`jobSlug: undefined` → `null`, :3772) inserts a *new*
  active default even when one is active or was revoked, bypassing §2.3's guard.
- Frontend mirrors it: prepend with no dedupe guard (:56), select not disabled while
  `saving` (:90). Schema has only `code` unique (`schema.ts:211`) — no
  owner+role uniqueness.

**Implementable now (app-level idempotence, no migration):**
1. `repositories.ts:475-478`, inside `createReferralLink` after `normalized` is computed
   and before the insert loop (`isNull` already imported :36, `asc` :31):
   ```ts
   const slugCondition = jobSlug?.trim()
     ? eq(candidateReferralLinks.jobSlug, jobSlug.trim())
     : isNull(candidateReferralLinks.jobSlug);
   const [existing] = await db.select().from(candidateReferralLinks)
     .where(and(eq(candidateReferralLinks.ownerEmail, normalized), slugCondition, eq(candidateReferralLinks.active, true)))
     .orderBy(asc(candidateReferralLinks.createdAt)).limit(1);
   if (existing) return existing;
   ```
   (Branching is mandatory: `eq(col, null)` never matches in SQL.) `index.ts:3774-3777`
   needs no change — it returns `link.code/…` from whichever row came back; keeping 201
   is harmless since the client only checks `res.ok`. This also closes the POST-any
   bypass: an explicit Create with an active default returns it; with only a revoked
   default it mints a new one, which is a deliberate user action, not silent resurrection.
2. Frontend belts (`CandidateReferrals.tsx`): :90 select gets `disabled={saving}`;
   :56 prepend becomes
   `setLinks((current) => current.some((l) => l.code === data.link.code) ? current : [data.link, ...current]);`

**Not now:** a hard guarantee needs a partial unique index (next migration would be
`025_…sql`, e.g. on `(owner_email, coalesce(job_slug,'')) WHERE active`) **plus** a prod
dedupe (deactivate all-but-earliest per owner+role) before it can be created — existing
duplicates would make the index build fail, and per repo guidance prod counts must come
from an authenticated export, not assumption. The check-then-insert above still has a
narrow concurrent-request race until that lands; say so in the PR description.

### 2.4 Pending-rewards label collision — OPEN, implementable now (frontend-only)

**Evidence (three senses of "pending" on one screen).**
- Stat card (:89) "Pending rewards" shows `pendingCents`, which the server defines as
  **hired-and-unpaid only** (`index.ts:3755-3761`: `paid` sums if paid, `else if hired`
  pending) — a new referrer sees `$0`.
- Every activity row (:93) renders raw `{money} · {payoutStatus}`; rows are created with
  `status:"applied", payoutStatus:"pending"` (`repositories.ts:595-597`), so an
  application-only referral shows "**$40 · pending**" while contributing $0 to Pending
  rewards — implying money owed for an application alone.
- The panel subcopy (:93) adds a third sense: "Rewards remain pending until SwiftJob
  verifies the hire."

**Exact edits** (`CandidateReferrals.tsx` only; server definition is correct, untouched):
1. After `rewardLabel` (:13-18) add:
   ```ts
   function payoutLabel(row: ReferralRow) {
     if (row.payoutStatus === "paid") return "Paid";
     if (row.status === "hired") return "Awaiting payment";
     if (row.status === "rejected") return "Not payable";
     return "Reward if hired";
   }
   ```
2. :89 `<span>Pending rewards</span>` → `<span>Hired rewards awaiting payment</span>`.
3. :93 cell `{money(row.rewardCents)} · {row.payoutStatus}` →
   `{money(row.rewardCents)} · {payoutLabel(row)}` (applied reads "$40 · Reward if hired").
4. :93 subcopy "Rewards remain pending until SwiftJob verifies the hire." →
   "A reward counts here only after SwiftJob verifies the hire; payment follows afterwards."
   (Restates existing server behaviour; no new promise.)

Adjacent C9 items on the same lines (always-green `status-live` pill, raw `jobSlug`,
unrendered `createdAt` at :93) are outside this item's assigned scope and unchanged here.

### 2.5 ReferralPage badge CSS + sticky mobile CTA — badge FIXED (residual gap), CTA OPEN

**Badge: premise corrected.** `.referral-private-badge` now has a pill rule —
`index.css:10513` (`1422a54`): inline-flex, tinted bg/border, 12px/700, 999px radius —
and the markup (`ReferralPage.tsx:488-491`) renders inside it. Two residuals remain:
(a) the rule has **no `gap`** — icon/text separation relies entirely on the JSX space
text node at :489; (b) the sibling "Referred by" line (:558-563) is still a bare fragment
(`<ShieldCheck/><span>…`) inside the card, while the purpose-built pill class
`.referral-referred-by` (`index.css:6309-6324`, flex/gap/margin) exists unused on this page.

**Exact edits.**
1. `index.css:10513`: add `gap:7px;margin-top:14px;` to the existing rule (mirrors
   `.referral-referred-by` spacing at :6310-6313).
2. `ReferralPage.tsx:558-563`: replace the fragment with the existing class:
   ```tsx
   {hasReferrer && (
     <div className="referral-referred-by">
       <ShieldCheck size={13} />
       <span>Referred by {referredBy}</span>
     </div>
   )}
   ```

**Sticky mobile CTA: still absent.** `sj-sticky-mobile-cta` is used only by
`JobPage.tsx:1573` and `CampaignLanding.tsx:256` (grep: zero hits in ReferralPage).
On ≤900px the layout is one column and the sidebar — last in DOM, CTA at :583-599 —
becomes `position:static` at the foot (`index.css:3308-3314`), below all sections
(:502-551). The utility (`index.css:10391-10410`, fixed bar, safe-area padding, hidden
≥861px) and its clearance contract (:10341-10343; `html{scroll-padding-bottom}` :10442)
already exist; `index.css:10516` even pre-adds `.job-body` bottom padding ≤860px.

**Exact edits.**
1. `ReferralPage.tsx` after `handleContinue` (:393-409), factor the label once:
   `const ctaLabel = tracking ? "Opening…" : applyFallback ? "Apply for this role" : content.ctaLabel || "Continue to your next step";`
   and replace the sidebar button's text expression (:594-598) with `{ctaLabel}`
   (icons already imported :7-10).
2. Insert immediately after the `job-body` close (:607), before the NextStepFlow comment
   (:609) — mirroring `JobPage.tsx:1573-1582`/`CampaignLanding.tsx:256-268`:
   ```tsx
   <div className="sj-sticky-mobile-cta referral-sticky-cta">
     <button type="button" className="button button-blue sidebar-apply-btn"
       style={{ flex: 1, marginBottom: 0 }} onClick={handleContinue} disabled={tracking}>
       {tracking ? <Loader2 size={15} className="spin" /> : <ArrowUpRight size={15} />}
       {ctaLabel}
     </button>
   </div>
   <div className="campaign-sticky-spacer" aria-hidden="true" />
   ```
   (`sidebar-apply-btn`/`button-blue` are the sidebar button's own classes at :587,
   `:2448-2451`; the inline flex/margin overrides its `width:100%`/`margin-bottom:12px`
   inside the flex bar. `tracking` guard in `handleContinue:394` prevents double-fire
   from the two buttons.)
3. Clearance: the reused `.campaign-sticky-spacer` (`index.css:10446-10447`, 76px ≤860px)
   as the last child of `SiteLayout`'s `<main>` (`SiteLayout.tsx:269-271`) keeps the
   footer reachable, per the utility's contract comment (:10341-10343).
4. Breakpoint seam: the utility hides ≥861px (:10406-10410) but this layout only becomes
   two-column >900px (:3308) — at 861-900px the CTA would still be buried. Append at EOF:
   `@media (min-width:861px) and (max-width:900px){.sj-sticky-mobile-cta.referral-sticky-cta{display:flex}}`
   Verified non-issue: when the flow opens, `.modal-overlay` z-index 100 (`index.css:4937`)
   sits above the bar's z-index 30 (:10396).

---

## 3. Summary

| Item | Status at HEAD | FIXABLE_NOW |
|---|---|---|
| 4 C9-8 regression targets | All PASS intact/verified (§1) | — (except adjacent create-guard C10-08-09) |
| Completeness: bar + missing list + CV-in-13th, saved-values, AA colour | Open | C10-08-01, C10-08-02 |
| URL input (no truncation) + copy-timer ref + check/tint feedback | Open | C10-08-03, C10-08-04 |
| Duplicate links (per-role + POST-any) | Open; revoke-default fixed | C10-08-05 (unique-index guarantee explicitly not-now) |
| Pending-rewards collision | Open | C10-08-06 |
| Badge pill | Fixed `1422a54`; gap + referred-by wrap remain | C10-08-07 |
| Sticky mobile CTA (≤900px incl. 861-900 override) | Open | C10-08-08 |

*End of C10-08. No source files were modified in this cycle.*
