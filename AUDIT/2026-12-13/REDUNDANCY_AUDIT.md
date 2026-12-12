# Redundancy hunt — coordinator pass (2026-12-13)

Agents hit the usage limit, so this pass was done by the coordinator directly.
Items already removed are listed first; remaining candidates need product
taste calls and are NOT removed blindly.

## Removed this pass
- Duplicate hero "Browse jobs" button under the search bar (header Browse jobs kept).
- Categories nav option (desktop + mobile + footer) and the landing categories cards section.
- Eyebrow dashes sitewide (CSS `display:none` on `.landing-v2-eyebrow i`, `.campaign-eyebrow i`, `.eyebrow-line`).
- JobsAdmin quick-actions duplication in Overview replaced with Needs-attention counts.
- Employer pricing/amounts from /for-employers (talk-to-us only).

## Candidates noticed (kept deliberately, for owner review)
- Landing: "How applying works" text link appears in hero and again in intro section — one could go.
- Landing sticky mobile Browse-jobs bar duplicates header Browse jobs on mobile (intentional affordance; remove if owner dislikes).
- Footer repeats Jobs/Browse jobs / Sign in paths already in header (standard footer pattern; kept).
- Candidate portal: Profile/Referrals links appear in portal header on multiple pages (consistent nav pattern; kept).
- Admin sidebar + topbar brand both link to /admin (standard; kept).
- JobPage: header Apply + sidebar Apply + mobile sticky apply all anchor to #apply (standard job-site pattern; kept — one is never on screen with another at most widths).

## Verdict
No other clear-cut harmful duplicates found by grep of CTA labels
(Browse jobs / Apply / Sign in) across src. Remaining repeats are
conventional navigation patterns rather than same-viewport clutter.
