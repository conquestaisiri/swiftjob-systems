# SEO Technical Audit — internal linking, canonical/robots, sitemap, hreflang readiness

- Agent: Campaigns/SEO Agent 6/7 — RESEARCH ONLY. No code edited. This file is the sole deliverable.
- Snapshot: 2026-12-12 15:57 +01:00 (working tree; other agents were editing concurrently — see "snapshot warning").
- Brief inputs read: `AGENTS.md`, PLAN section 7 (`PLAN/2026-12-12/00_MASTER_PLAN.md:256-265`), PLAN section 9.3 locale (`PLAN/2026-12-12/00_MASTER_PLAN.md:310-316`), `artifacts/swiftjob-systems/src/App.tsx` routes, `artifacts/swiftjob-systems/scripts/generate-sitemap.mjs`, SiteLayout/Landing/Careers/JobPage link patterns (grep + read only).
- Shorthand below: `FE` = `artifacts/swiftjob-systems`. All `file:line` citations were re-grepped at snapshot time; for files other agents are actively changing (`FE/src/pages/CareersPage.tsx`, `FE/src/pages/LandingPage.tsx`), re-grep the named symbol before editing rather than trusting the line number blindly.

## Snapshot warning — the tree moved during this audit (evidence, not a defect in the brief)

Three fixes landed in the working tree while this audit was running, which changed several findings mid-flight. Coordinator: verify each item below against the tree at edit time.

1. `FE/scripts/generate-sitemap.mjs:26-28` — `CORE_URLS` changed from `["/", "/careers", "/login", "/legal", "/privacy"]` (as first read) to `["/", "/careers", "/for-employers", "/privacy", "/terms"]`, with a comment at lines 26-27 now stating "/login is auth (noindex + robots disallow) and /legal has no route".
2. `FE/public/sitemap.xml:3-7` — regenerated to match: `/`, `/careers`, `/for-employers`, `/privacy`, `/terms`, then 95 job URLs. Verified count: 100 `<loc>` total = 5 core + 95 jobs; static catalogue in `FE/src/data/jobs.ts` = 95 unique slugs (regex count, see Appendix).
3. `FE/public/robots.txt:1-9` — changed from a bare `Allow: /` (3 lines, as first read) to `Allow: /` plus `Disallow: /admin`, `/candidate`, `/login`, `/assessment`, `/r/` (lines 3-7) and the sitemap line (line 9).

What did **not** move, and therefore remains the live defect: the API-served sitemap at `workers-api/src/index.ts:493` still contains the old core list (see Contradiction C1). Because `FE/public/_worker.js:69-84` proxies `/sitemap.xml` to the API first and only falls back to the static file when the API fails, the static fix above does **not** by itself fix the sitemap Google receives in production.

## Executive summary — contradictions first

| # | Contradiction | Evidence | Severity |
|---|---|---|---|
| C1 | **Served sitemap still advertises a noindex auth page and a non-existent route, and omits two indexable pages.** Live API core list is `["/", "/careers", "/login", "/legal", "/privacy"]`; `/login` is `noindex,nofollow` in both metadata layers and robots-disallowed; `/legal` has no route in `FE/src/App.tsx` (legal routes are `/privacy` line 189 and `/terms` line 190); `/for-employers` (App line 191) and `/terms` are omitted from the live sitemap. | `workers-api/src/index.ts:493`; `FE/public/_worker.js:69-84` (API-first proxy); `FE/src/App.tsx:189-191`; static side already fixed at `FE/scripts/generate-sitemap.mjs:26-28` and `FE/public/sitemap.xml:3-7` | P0 |
| C2 | **Private referral briefings are indexable.** The private-route regex in both layers covers `/r/` but not `/referral/`, yet `/referral/:code` is a personal briefing ("Do not share them publicly" — Terms, `FE/src/pages/Legal.tsx:330-335`; view-recording described at `Legal.tsx:84-87`). Both layers emit `index, follow` for it. | `FE/public/_worker.js:34-37`; `FE/src/components/site/SiteLayout.tsx:68-69`; route `FE/src/App.tsx:194` | P0 |
| C3 | **Post-application success page is indexable.** `/careers/apply/success` (App line 185) renders via SiteLayout (`FE/src/pages/ApplicationSuccess.tsx:109-112`) and matches no private pattern, so it gets `index, follow` and a self-canonical — despite carrying application identifiers in its query string (built at `FE/src/pages/JobPage.tsx:512-522`; canonical correctly strips the query, see Section 2). | `FE/src/App.tsx:184-187`; `FE/src/pages/ApplicationSuccess.tsx:109-112` | P0/P1 |
| C4 | **Two copies of the same private-route regex can drift.** `_worker.js:34` (edge, plain JS) and `SiteLayout.tsx:68` (client TS) are currently identical and currently wrong in the same way (C2/C3). Any fix must land in both. | `FE/public/_worker.js:34-37`; `FE/src/components/site/SiteLayout.tsx:68-69` | P1 (process) |
| C5 | **Raw HTML contradicts per-page metadata for non-JS consumers.** `FE/index.html:11-12` hard-codes `robots index,follow` and canonical `/` for every route; deep links only get correct canonical/og:url/robots after the `_worker.js:39-53` rewrite (direct load) plus `SiteLayout.tsx:44-69` (post-render). Title/description/og:title are **not** rewritten by `_worker.js` (it only rewrites canonical, og:url, robots — lines 39-53), so social scrapers and non-rendering crawlers see homepage title/description (`FE/index.html:6-10, 13-50`) on every job URL. There is no prerender/SSR: `FE/package.json:8-9` is only `prebuild` (sitemap) + `vite build`. | `FE/index.html:6-24`; `FE/public/_worker.js:27-63`; `FE/package.json:7-11` | P1/P2 |
| C6 | **`llms.txt` contradicts itself.** It lists `/login` as a public page (line 9) and then instructs "Do not index candidate or administrator account pages" (line 15). `/login` is in fact noindex (both layers) and now robots-disallowed. | `FE/public/llms.txt:7-15` | P2 |
| C7 | **Robots-disallow + noindex belt-and-braces on auth routes.** `FE/public/robots.txt:3-7` disallows `/admin`, `/candidate`, `/login`, `/assessment`, `/r/` while both meta layers also say `noindex,nofollow`. A disallowed URL cannot be crawled, so its noindex is never seen; externally linked disallowed URLs can still surface as URL-only results. This combination is defensible for crawl-budget, but the comment at `generate-sitemap.mjs:26-27` presents "noindex + robots disallow" as simply correct — coordinator should make an explicit, recorded choice (see P2-3). | `FE/public/robots.txt:3-7`; `FE/scripts/generate-sitemap.mjs:26-27` | P2 (decision) |

Things that are **correct** and should not be "fixed": canonicals are pathname-only in both layers (`FE/src/components/site/SiteLayout.tsx:45`, `FE/public/_worker.js:32-33`), so `?ref=`, `?campaign=`, `?utm_*` and `?q=` variants canonicalize to the clean URL; `/careers/apply/success` is correctly ordered before `/careers/:slug` in `FE/src/App.tsx:184-193` so it is not swallowed as slug `apply`; no `Priority`/`changefreq` spam in either sitemap generator.

---

## 1. Internal link graph

### 1.1 Map (HTML links only; sitemap/discovery shown dashed)

```
                        +-----------------------------+
  header/footer (all    |  /  LandingPage (own header,|
  SiteLayout pages) --> |  NO SiteLayout; title only) |
                        +--+--------+----------------+
                           | 1 click on role preview (max 3 jobs)
                           | 1 click "Browse jobs"/nav/search
                           v
  /for-employers --(NO inbound HTML link anywhere; nav "For employers"
                    points to /#employers anchor instead. Sitemap only.)
                           |
  /privacy, /terms <-------+-- footer + login links (terms also footer)
                           |
  +--------------------------------------------------------------+
  | /careers  (CareersPage; hub)                                 |
  |  - JobCard anchor per VISIBLE job (first 9; rest behind a    |
  |    <button> "Load more" with no href)                        |
  |  - filters/search are client state, no crawlable URLs        |
  +--+-------------------+--------------------+------------------+
     | job cards         |                    |
     v                   v                    v
  /careers/:slug <--- landing preview (3)   /campaign/:slug CTA <a>
     |  ^                                     /r/:code JS redirect
     |  +-- /referral/:code (JS button assign, not an <a>)
     |  |
     |  +-- WORKSPACE: application form is on the SAME URL,
     |     id="apply" (JobPage:810); Apply buttons are <button>
     |     scrollIntoView (JobPage:531-533, 588, 798) - no anchor link
     |
     +-- outbound only upward: breadcrumb / + /careers (549-551),
         "All positions"/"All open positions" (592, 802).
         NO related/similar-jobs block (grep: no matches).
  - - sitemap.xml (95 job URLs) - - > every /careers/:slug (discovery,
      not link equity; live vs static mismatch = C1/P0-4)
```

### 1.2 Which pages link to job pages (`/careers/<slug>`)

| Source page | Mechanism | Anchor text | Evidence |
|---|---|---|---|
| `/careers` job cards (primary hub) | Whole-card `<Link href={/careers/${job.slug}${ref}}>` | Entire card: department, `<h3>` title, summary, tags, compensation, posted date, plus generic CTA "View Position" (1 source string, rendered per visible card) | `FE/src/pages/CareersPage.tsx:56-110` (Link 67-68, title 76, CTA 108); site-wide grep for `/careers/` returns this as the only card-pattern link |
| `/` landing role preview | `<Link href={/careers/${job.slug}}>` for `jobs.slice(0, 3)` from `fetchJobs()`; fallback pseudo-job `slug:"careers"` links to `/careers` | Department span + job **title** in `<strong>` — the most descriptive per-job anchor on the site | `FE/src/pages/LandingPage.tsx:90` (slice), `:485-496` region (href at 488, title at ~493) |
| `/campaign/:slug` | CTA `<a href={destinationUrl()}>` where destination is `/careers/${job.slug}` (+ `campaign`/`utm_source` params) when a job is attached, else `/careers` | Campaign-configured `ctaLabel` (default "Apply now" in admin) | `FE/src/pages/CampaignLanding.tsx:66-73, 161-167` |
| `/r/:code` (candidate referral) | JS `window.location.replace(/careers/<slug>?ref=<code>)` — not an `<a>` | n/a (redirect) | `FE/src/pages/CandidateReferralLanding.tsx:9` |
| `/referral/:code` (private briefing) | `<button onClick={handleContinue}>` ending in `window.location.assign(ctaHref)`; `applyHref` is only set when a fetched job title exactly/partially matches (lines 112-121) | "Apply for this role" / configured label on a button | `FE/src/pages/ReferralPage.tsx:121, 220-221, 245-277, 452-468` |
| `sitemap.xml` | `<loc>` discovery for all 95 static slugs; live API list via `_worker` proxy | n/a | `FE/public/sitemap.xml:8+`; `workers-api/src/index.ts:491-499` |

No other page links to a job slug: site-wide grep for `/careers/` in `FE/src` returned exactly the sources above plus routing/breadcrumb strings (`FE/src/App.tsx:185,192`). In particular **job pages do not link to each other** (no related block — `FE/src/pages/JobPage.tsx` grep for related/similar returned no matches), and **the footer links to no job, category, department, or region page** (`FE/src/components/site/SiteFooter.tsx:39-65`: Explore = Jobs `/careers` line 41, Categories `/#work` line 42, How it works `/#process` line 43, For employers `/#employers` line 44, Contact `/#contact` line 45, Terms/Privacy lines 46-47; For candidates = Browse jobs `/careers` line 52, Sign in/portal lines 53-55).

### 1.3 Header/nav/footer pattern

- SiteLayout pages share: NAV_ITEMS Jobs `/careers`, Categories `/#work`, How it works `/#process`, For employers `/#employers` (`FE/src/components/site/SiteLayout.tsx:7-12, 119-135, 167-190`); "Browse jobs" button to `/careers` (lines 149-155, mobile 182-188); Sign in / My account (lines 139-148).
- LandingPage duplicates its own header instead of SiteLayout (nav Jobs/Categories/How it works/For employers at `FE/src/pages/LandingPage.tsx:139-152` region; it renders `SiteFooter` directly) — same `/#anchor` destinations, so "Categories" and "For employers" never leave the homepage from any nav/footer instance.
- **Categories are labels, not hubs.** The three landing category cards (`FE/src/pages/LandingPage.tsx:24-43` data; rendered ~358-385) each link to the bare `/careers` (href line 361) — no department query, no category landing URL — even though each carries a distinct `aria-label` ("Browse <title> jobs", line 364) and the identical visible text "Browse roles" (line 381). Careers filters are `<select>` client state with no URL parameters except the initial `?q=` read (`FE/src/pages/CareersPage.tsx:102-104` region at first read; filters ~328-396 at first read — re-grep `careers-department` before editing). This is consistent with PLAN section 7 deferring programmatic pages ("`/jobs/{category}`, `/jobs/{category}/{region}` only when each page has >=3 real roles", `PLAN/2026-12-12/00_MASTER_PLAN.md:265`) — do not build category sprawl now; the P1 fix is only to stop pretending three distinct cards are three distinct destinations (either wire the existing `?q=` search param the way the hero search does at `LandingPage.tsx:97`, or keep one hub link and say so).

### 1.4 Anchor-text quality — "View Position" count

- **Source occurrences of the literal string "View Position": 1** (`FE/src/pages/CareersPage.tsx:108`, inside `JobCard`). **Rendered occurrences: one per visible card** — i.e. 9 initially (see 1.5), rising as "Load more" is clicked.
- Mitigation already present: the CTA `<div>` sits inside a single whole-card anchor (`CareersPage.tsx:67-110`), so a crawler's anchor text for that URL is the full card text including the job `<h3>` title (line 76) and summary — not the bare generic phrase. The landing preview anchor is better still (department + title text, `LandingPage.tsx:485-496`).
- Residual problems are (a) accessibility/link-list quality: every card announces an identical "View Position" with no `aria-label` on the Link (lines 67-72 carry only href/class/data-testid/style) and no visually-hidden title in the CTA; (b) the same identical visible "Browse roles" on 3 landing category cards (line 381) — softened by distinct `aria-label`s (line 364) but meaningless as link destinations (1.3); (c) generic hub anchors "Browse jobs" repeated in header/footer/hero (`SiteLayout.tsx:154,187`; `SiteFooter.tsx:52`; `LandingPage.tsx:152,183` region) — acceptable for a single hub URL.
- Job-page apply CTAs are `<button>`s ("Apply now" `JobPage.tsx:588`, "Apply for this role" line ~800) — correct for scroll actions, but there is no `<a href="#apply">` anywhere despite `id="apply"` existing at `JobPage.tsx:810`, so the form is not deep-linkable by anchor from other pages.

### 1.5 Depth to the application form

The form lives **on the job URL itself** (`FE/src/pages/JobPage.tsx:809-828`, `id="apply"` line 810), reached by scrolling (buttons call `scrollToForm`, lines 531-533). Click-depth therefore equals click-depth to the job page; the cost is scroll/action, not navigation.

| Journey | Clicks to job page | To form |
|---|---|---|
| Home role preview -> job | 1 | + scroll (same page) |
| Home nav/hero "Browse jobs" or search -> `/careers` -> card -> job | 2 (search submit lands on `/careers?q=`, `LandingPage.tsx:97`) | + scroll |
| Any SiteLayout page header/footer "Browse jobs" -> `/careers` -> card -> job | 2 | + scroll |
| Campaign ad landing CTA -> job | 1 | + scroll |
| `/r/:code` referral link -> JS redirect -> job | 1 (automatic) | + scroll |
| `/referral/:code` briefing -> button JS -> job (if title matched) | 1 (JS, not a link) | + scroll |

### 1.6 Orphan risks, ranked

1. **Jobs beyond the first 9 on `/careers` (highest risk).** `JOBS_PER_PAGE = 9` (`CareersPage.tsx:35`), `visible = filtered.slice(0, visibleCount)` (line 210), `visible.map(...)` renders only the slice (line 556), and "Load more positions" is a `<button onClick>` that increments state (lines 561-569) — it creates **no URL and no `<a href>`**, so a crawler executing JS but not clicking sees exactly 9 job links from the hub. With 95 static roles (Appendix), ~86 roles depend on sitemap discovery + external links + the 3 landing-preview slots (which overlap the same first slice in practice, since both call `fetchJobs()` — `FE/src/lib/jobsApi.ts:10-21`, falling back to static `JOBS` on any API failure). Note also the order risk in the preview: `slice(0, 3)` (LandingPage line 90) takes API order, not a verified "latest" sort — the heading claims "Latest open remote roles" (LandingPage line 458 region).
2. **`/for-employers` is a true HTML orphan.** Route exists (`FE/src/App.tsx:191`, page at `FE/src/pages/ForEmployers.tsx:94-97` with its own title/description), but a site-wide grep for `/for-employers` in `FE/src` returns **only the route definition** — every "For employers" nav/footer/hero link points to the `/#employers` homepage anchor instead (`SiteLayout.tsx:11`; `SiteFooter.tsx:44,62`; `LandingPage.tsx:145,176` regions). It was omitted from the live sitemap (C1); the regenerated static sitemap now includes it (line 5), which gives sitemap-only discovery but zero internal link equity.
3. **Retired/hidden static roles are advertised by the build-time sitemap indefinitely.** `generate-sitemap.mjs` seeds `merged` from the static catalogue and only adds/overwrites live slugs (`const merged = new Map(staticJobs)`, line 140; live loop immediately after) — a slug present statically but deactivated in the DB is never removed when the live fetch succeeds. Its job URL then 404s in content (API 404 is deliberately not resurrected from static copy, `FE/src/lib/jobsApi.ts:26-35`) while remaining `index,follow` with a self-canonical (Section 2) — a soft-404 generator. This interacts directly with PLAN section 7's triage ("Rewrite the 95 templated roles only where a real hiring need exists; retire the rest to hidden. Honest target: 30 real roles beats 95 templates", `PLAN/2026-12-12/00_MASTER_PLAN.md:263`) and with `AGENTS.md:16` (do not assume a reported role count without an authenticated export — this audit likewise verified only the static 95 + sitemap 95, **not** the live DB catalogue).
4. **`/terms` discovery gap (live only).** Linked from footer (`SiteFooter.tsx:46`) and CandidateLogin (grep: `FE/src/pages/CandidateLogin.tsx:240`), omitted from the live API sitemap (`workers-api/src/index.ts:493`), now present in the static sitemap (line 7). Low risk once C1 is fixed.
5. **Category/region intent pages do not exist** — intentional per PLAN line 265 (build only at >=3 real roles per page). Recorded here so nobody "fixes" it with thin pages before the section 7 catalogue triage lands.

---

## 2. Canonical / robots / noindex behaviour per route

### 2.1 The three layers (and why all three matter)

1. **Raw HTML (`FE/index.html`)** — served for every route before JS: `robots index,follow` (line 11), canonical `https://swiftjob.online/` (line 12), og:url `/` (line 24), homepage title/description/og/twitter blocks (lines 6-10, 13-50). Correct only for `/`.
2. **Edge rewrite (`FE/public/_worker.js:27-63`, `rewriteDocumentMetadata`)** — on direct loads of HTML responses, replaces canonical + og:url with `${PUBLIC_ORIGIN}${pathname}` (lines 32-33, 39-48) and robots with private ? `noindex,nofollow` : `index,follow` using `/^\/(admin|candidate|login|assessment|r(?:\/|$))/` (lines 34-37, 49-53). It does **not** rewrite title, meta description, og:title/description/image, or `html lang`. Also proxies `/sitemap.xml` (lines 69-85) and `/api/*` (lines 87-132).
3. **Client (`FE/src/components/site/SiteLayout.tsx:44-70`)** — on mount/location change, sets canonical + og:url from `window.location.pathname` (line 45) and robots from the **identical regex** (line 68). Title/description are set separately (lines 26-40) only when a page renders SiteLayout with those props.

Consequences: (a) direct-load canonical/robots are correct for covered routes even without JS, **provided `_worker.js` is actually deployed** (Pages worker) — on a plain static host everything deep-links canonicalize to `/`; (b) **SPA transitions leak stale head state**: LandingPage (`FE/src/pages/LandingPage.tsx:88` sets only `document.title`, no SiteLayout), CampaignLanding (`FE/src/pages/CampaignLanding.tsx:34` sets only `document.title`, no SiteLayout — only `SiteFooter` at line 178), and AdminLayout pages (`FE/src/pages/Admin/AdminLayout.tsx:121`) never update canonical/robots client-side, so navigating e.g. `/careers` -> `/` leaves canonical `/careers` until reload (harmless for Google's rendering of a fresh fetch, sloppy for anything reading the live DOM); (c) job-page title/description/JSON-LD exist only after a client fetch succeeds (Section 5).

### 2.2 Per-route table (intended vs actual, both layers agreeing unless noted)

| Route (App.tsx) | Renders | Canonical (direct load) | Robots (direct load) | Robots (SPA nav) | Verdict |
|---|---|---|---|---|---|
| `/` (175) | LandingPage, own header/footer; `document.title` only (LandingPage:88) | `/` (worker + static agree) | index,follow | stale from previous page (no SiteLayout) | OK on direct load; P1 stale-head on SPA nav |
| `/careers` (193) | CareersPage + SiteLayout title/desc (CareersPage:262-263 at snapshot) | `/careers` | index,follow | index,follow (SiteLayout) | OK. Note: `?q=`/`?ref=` stripped from canonical by pathname-only logic — correct |
| `/careers/:slug` (192) | JobPage + SiteLayout (title=`${job.title} - Careers...`, desc=summary; `JobPage.tsx:542-545` region) | `/careers/<slug>` | index,follow | index,follow | OK for live jobs. **Dead slug:** "Position Not Found" state (JobPage:369-391) keeps index,follow + self-canonical = soft-404 (P1-5) |
| `/careers/apply/success` (185) | ApplicationSuccess + SiteLayout (109-112) | `/careers/apply/success` (query stripped) | **index,follow — WRONG, should be noindex** (C3) | index,follow (SiteLayout regex misses it) | P0/P1 |
| `/privacy` (189), `/terms` (190) | LegalShell + SiteLayout title only, default description reused (`Legal.tsx:15`; `SiteLayout.tsx:29-31`) | self | index,follow | index,follow | OK (identical generic meta description on both — minor) |
| `/for-employers` (191) | ForEmployersPage + SiteLayout title/desc (ForEmployers:94-97) | `/for-employers` | index,follow | index,follow | Indexable but **orphaned** (1.6-2) and missing from live sitemap (C1) |
| `/login` (176), `/login/confirm` (177) | CandidateLogin / CandidateVerify + SiteLayout | self | noindex,nofollow (regex `/login` prefix covers both) + robots.txt `Disallow: /login` | noindex,nofollow | Correct intent; sitemap contradiction = C1; disallow+noindex note = C7 |
| `/candidate/applications|profile|referrals` (178-183) | Candidate pages + SiteLayout | self | noindex,nofollow + robots disallow `/candidate` | noindex,nofollow | OK |
| `/assessment` (188) | AssessmentPage + SiteLayout (many states, e.g. lines 344-834 region) | self | noindex,nofollow + robots disallow | noindex,nofollow | OK |
| `/admin/*` (197-247) | AdminLogin / AdminLayout — **no SiteLayout** | self (worker only) | noindex,nofollow (worker regex `/admin`) + robots disallow | **stale** — no client setter; direct-load HTML meta is the only noindex signal | OK on direct load (meta in initial HTML is what crawlers read); P1 consistency |
| `/referral/:code` (194) | ReferralPage + SiteLayout ("private briefing", ReferralPage:314-317) | self | **index,follow — WRONG** (C2; regex requires `r/` or end, `referral` fails it) | index,follow | **P0 privacy/indexing** |
| `/r/:code` (195) | CandidateReferralLanding + SiteLayout:10, then JS redirect to job (line 9) | self | noindex,nofollow + robots disallow `/r/` | noindex,nofollow | OK |
| `/campaign/:slug` (196) | CampaignLanding, **no SiteLayout** (title only, CampaignLanding:34) | `/campaign/<slug>` (worker) | index,follow (worker default) | stale/no setter (title only) | **Decision needed:** paid/thin landing pages indexable by default; recommend noindex (P1-6) |
| catch-all (248) | NotFound + SiteLayout title/desc (`FE/src/pages/not-found.tsx:7-10`) | **self (unknown path)** e.g. `/legal`, any dead slug | **index,follow** | index,follow | Soft-404: SPA fallback serves 200 content with self-canonical + index. P1-5 |

### 2.3 Contradictions, consolidated (coordinator action list cross-refers to Section 4)

- **C1** Live sitemap vs robots/canonical (table above; `workers-api/src/index.ts:493` vs `FE/public/robots.txt:5` vs `SiteLayout.tsx:68-69`/`_worker.js:34-37`). Fixing `generate-sitemap.mjs` alone is insufficient while `_worker.js:69-84` prefers the API response.
- **C2** `/referral/:code` private-by-copy, public-by-meta (both layers).
- **C3** `/careers/apply/success` indexable confirmation page with identifiers in the pre-canonical query string.
- **C4** Duplicated private-route regex (`_worker.js:34`, `SiteLayout.tsx:68`) — currently in sync, both incomplete; `FE/public/robots.txt:3-7` is a third, separately maintained list (also missing `/referral`, `/careers/apply`, `/campaign`).
- **C5** Raw-HTML homepage meta on every deep link; `_worker` rewrites only 3 tags; no prerender (`FE/package.json:8-9`).
- **C6** `llms.txt:9` vs `:15`.
- **C7** Disallow+noindex interaction on auth routes (`robots.txt:3-7` + both meta layers) and the over-confident comment at `generate-sitemap.mjs:26-27`. Also note: `/legal` is still a *reachable* URL (catch-all NotFound with self-canonical `/legal`, index,follow) even though it is now out of the static sitemap — removing it from the live sitemap (P0-1) stops advertising it, but the soft-404 behaviour (P1-5) is what makes it harmless.

---

## 3. hreflang readiness for the en-US / en-GB / en-CA / en-IE launch

### 3.1 Current state

- **No hreflang anywhere.** Grep for `hreflang|x-default` across `FE` and `workers-api/src` returns no matches. The only locale signals in served HTML are `<html lang="en">` (`FE/index.html:2` — generic, not a launch locale) and `og:locale en_US` (`FE/index.html:23`).
- **Locale machinery exists but is URL-less and client-only.** `FE/src/lib/locale.ts:20-55` defines exactly the four launch locales with fixed currencies (en-US/USD, en-GB/GBP, en-CA/CAD, en-IE/EUR; default en-US line 41); detection is `localStorage` -> `navigator.language` -> en-US (`locale.ts:137-157`), persisted to cookie+localStorage (`locale.ts:165-188`). The header `LocaleSwitcher` (`FE/src/components/site/LocaleSwitcher.tsx:48-57, 67-80`) changes that preference **without navigation or URL change**. No Cloudflare country header is read anywhere (`CF-IPCountry|request.cf` grep over `FE`: no matches) — PLAN 9.3's intended detection order ("Cloudflare country header -> default; Accept-Language tie-break; visitor override; persist cookie", `PLAN/2026-12-12/00_MASTER_PLAN.md:313`) is therefore only partly implemented (override + persistence yes; edge geo-detection no).
- **This matches PLAN 9.3 by design:** "URL stays clean (no `/en/` prefixes at launch — revisit if translations launch" (`PLAN/.../00_MASTER_PLAN.md:313`). With one URL per page serving all four English variants, there is nothing valid to annotate yet.

### 3.2 Recommendation — annotate nothing now; adopt this pattern when localized URLs exist

Do **not** add self-referencing hreflang tags pointing four locale codes at the same URL, and do not add an `x-default` to the root, until each locale has its own crawlable URL. Google requires distinct, fully reciprocal, absolute URLs per annotation; four codes on one URL is invalid noise, and canonical (currently pathname-self in both layers) would contradict it.

When localized URLs are introduced (trigger per PLAN 9.3: full translations, e.g. fr-CA, or a deliberate per-locale URL launch), adopt a **symmetric locale-prefix pattern on public routes only**:

```
https://swiftjob.online/en-us/                      (default locale, also the x-default target)
https://swiftjob.online/en-us/careers
https://swiftjob.online/en-us/careers/<slug>
https://swiftjob.online/en-gb/careers/<slug>
https://swiftjob.online/en-ca/careers/<slug>
https://swiftjob.online/en-ie/careers/<slug>
...same prefix scheme for /for-employers, /privacy, /terms
```

Rules to implement at that time (files in Section 4, P2-1):

1. Every public page emits the **full cluster on every locale version** (self + siblings + `x-default` -> en-US URL), absolute URLs, identical on each page in the cluster. Sources, in priority order: HTML `<link rel="alternate" hreflang>` injected by the same `_worker.js` rewrite step that already owns canonical/og:url/robots (`FE/public/_worker.js:39-53`) **and** mirrored client-side in `SiteLayout.tsx:44-69` (same dual-layer pattern as C4 — keep in sync or accept direct-load-only correctness and document it); plus `<xhtml:link>` alternates in both sitemap generators if sitemaps carry alternates.
2. `html lang` becomes per-locale (`en-US` etc., replacing static `en` at `FE/index.html:2`) and `og:locale` per-locale (`en_US`/`en_GB`/`en_CA`/`en_IE`, replacing static line 23) — both currently hard-coded, so this needs the worker/client rewrite to own them.
3. Canonical stays **self-referencing per locale** (current pathname logic already yields this once prefixed routes exist — no cross-locale canonicalization, which would collapse the cluster).
4. Locale detection gains the missing first step (Cloudflare country header in `_worker.js`, falling back to Accept-Language, then cookie) purely as a *redirect-free defaulting* mechanism: never geo-redirect crawlers or users by URL; the switcher links each locale explicitly so all versions are crawlable.
5. Private routes (`/admin`, `/candidate`, `/login`, `/assessment`, `/referral`, `/r`, `/campaign`, apply-success, catch-all) get **no** locale prefixes and no hreflang — they stay noindex (Section 2). `detectLocale()`'s en-AU/plain-`en` -> en-US collapsing (`locale.ts:83-105`) is fine for display formatting but must not create phantom locale URLs.
6. Salary display already avoids fake FX conversion (`locale.ts:264-302`: reformat only, with `salaryCurrenciesDiffer` helper for an "approx." label) — keep that; hreflang must not be used to imply per-locale salary pages that PLAN 7/9.3 have not built.

Readiness verdict: **not ready, and correctly so** — the locale *formatting* foundation (`locale.ts`, `LocaleSwitcher`) is launch-appropriate for clean URLs; the *URL/annotation* layer is entirely absent and should stay absent until localized URLs exist.

---

## 4. Prioritized fix list (coordinator edits; this audit edited none)

Exact files are given for the coordinator/another agent. "Verify" = cheap check after the edit, no deploy implied by this audit (`AGENTS.md:24`).

### P0 — before any publicity/ads push (indexation-correctness and privacy)

| # | Fix | Exact files to edit | Verify |
|---|---|---|---|
| P0-1 | Live sitemap core list: replace `["/", "/careers", "/login", "/legal", "/privacy"]` with the static list `["/", "/careers", "/for-employers", "/privacy", "/terms"]`. (Static generator already correct: `generate-sitemap.mjs:26-28`.) | `workers-api/src/index.ts` (line 493, `coreUrls` in `GET /api/sitemap.xml`) | Local/worker test or curl of the API sitemap shows no `/login`, no `/legal`, includes `/for-employers` + `/terms`; then confirm `_worker` proxy serves it (`FE/public/_worker.js:69-84`) |
| P0-2 | Make private routes noindex in **both** meta layers: extend the regex at `_worker.js:34` and `SiteLayout.tsx:68` to also cover `referral(?:/\|$)` and `careers/apply/success(?:/\|$)`. Decide `/campaign` under P1-6 and add it in the same edit if decided noindex. Keep the two patterns byte-identical and cross-comment them. | `FE/public/_worker.js`; `FE/src/components/site/SiteLayout.tsx` | Direct-load HTML for `/referral/x` and `/careers/apply/success` contains `noindex,nofollow`; SPA-rendered DOM likewise |
| P0-3 | Optionally belt-and-braces robots.txt for the same routes (decision recorded with C7): add `Disallow: /referral/` and `Disallow: /careers/apply/` if coordinator wants them uncrawled rather than crawl-and-noindex. | `FE/public/robots.txt` | `curl /robots.txt` matches intent; no public page newly disallowed |
| P0-4 | Stop the build-time sitemap resurrecting retired roles: in production mode, when the live fetch succeeds, use the live slug set (static catalogue only as failure fallback); never union-forever. Align with PLAN section 7 triage (95 -> ~30 verified) — data retirement itself is the catalogue owner's job, this fix only stops the sitemap advertising hidden roles. | `FE/scripts/generate-sitemap.mjs` (merged-map block at line 140; mode comments lines 3-13) — **coordinate with whoever owns the live-merge design; do not double-edit if W2-3/the sitemap owner is already there** | With a slug removed/hidden in DB, regenerated `public/sitemap.xml` drops it; JobPage for that slug shows Position Not Found (already true, `FE/src/lib/jobsApi.ts:29`) |
| P0-5 | `/careers` must expose every published job as a crawlable anchor without user interaction: interim-safe option is rendering all filtered cards (remove the slice gate at `CareersPage.tsx:210`/`556`); durable option is real pagination **anchors** (path-based, e.g. `/careers/page/<n>`, because canonical is pathname-only and would collapse `?page=` variants — `SiteLayout.tsx:45`, `_worker.js:33`). Pick one; button-only "Load more" (lines 561-569) cannot remain the only path to jobs 10+. | `FE/src/pages/CareersPage.tsx` (JOBS_PER_PAGE line 35, visible slice line 210, render line 556, load-more lines 561-569); if path pagination: `FE/src/App.tsx` (new route near line 193) + both canonical layers | Rendered DOM of `/careers` (fresh load, no clicks) contains an `<a>` to every published slug; canonical of page 2 (if any) is self |
| P0-6 | (Data, PLAN section 7 — listed because it gates P0-4/P0-5 impact) Triage the 95 static roles to verified-real vs hidden **before** scaling traffic to them (PLAN lines 263-265). This audit takes no position on which roles are real; per `AGENTS.md:13-16` nothing here invents pay/employer facts. | Catalogue owner: `FE/src/data/jobs.ts` + DB via Jobs admin (per `AGENTS.md:14-16` sync rules) | Sitemap count == published-real count, not 95-by-default |

### P1 — next sprint (discoverability and template hygiene)

| # | Fix | Exact files to edit | Verify |
|---|---|---|---|
| P1-1 | Give `/for-employers` real inbound links: point the primary "For employers" nav/footer links at `/for-employers` (keep the homepage `/#employers` section as a secondary anchor link if wanted). | `FE/src/components/site/SiteLayout.tsx` (NAV_ITEMS line 11); `FE/src/components/site/SiteFooter.tsx` (lines 44, 62); `FE/src/pages/LandingPage.tsx` (nav lines ~145, ~176 region — re-grep `/#employers`/`#employers`) | Site-wide grep for `/for-employers` returns inbound `<a>`s, not only the route |
| P1-2 | Descriptive card CTAs: add `aria-label` with the job title to the JobCard Link, and/or a visually-hidden title inside the CTA span, keeping the visible design. | `FE/src/pages/CareersPage.tsx` (Link lines 67-72, CTA line 108) | Link list / screen-reader pass shows distinct names per card |
| P1-3 | Landing category cards: either differentiate destinations using the existing search param (hero already links `/careers?q=<term>`, `LandingPage.tsx:97`; CareersPage reads `q`) or collapse to a single honest hub link. Do not invent `/jobs/<category>` URLs until PLAN line 265 threshold is met. | `FE/src/pages/LandingPage.tsx` (categories data lines 24-43; card href line 361, aria-label line 364, visible text line 381) | Three cards no longer share identical visible text + identical bare href, or are explicitly one hub link |
| P1-4 | Related jobs on the job page (same department first, then others; title-based anchors) + `BreadcrumbList` JSON-LD emitted alongside the existing JobPosting injection. Ends the upward-only dead end (breadcrumb at `JobPage.tsx:547-555` region). | `FE/src/pages/JobPage.tsx` (breadcrumb lines 547-554; JSON-LD effect lines 330-347; insertion point after sidebar `FE/src/pages/JobPage.tsx:802-810` region); optional new `FE/src/components/site/RelatedJobs.tsx` | Job page DOM contains sibling job links; rich-results test parses BreadcrumbList |
| P1-5 | Soft-404 handling: NotFound route and dead-slug JobPage state should be `noindex,follow` (minimum) — e.g. a `noindex` prop threaded through SiteLayout's robots logic — and/or true-404 status at the edge for unmatched paths. Covers `/legal`, typos, and retired slugs from P0-4. | `FE/src/components/site/SiteLayout.tsx` (props lines 14-18, robots lines 62-69); `FE/src/pages/not-found.tsx` (lines 7-10); `FE/src/pages/JobPage.tsx` (not-found render lines 369-391); possibly `FE/public/_worker.js` (status handling lines 55-62, 134-137) | Unknown URL renders with `noindex` meta (direct load + SPA) |
| P1-6 | Decide campaign indexation explicitly. Recommendation: `noindex,follow` for `/campaign/:slug` (paid, thin, slug-enumerable) unless a campaign is deliberately evergreen. Implementation needs a page-level robots setter since CampaignLanding has no SiteLayout. | `FE/src/pages/CampaignLanding.tsx` (title effect line 34 region); `FE/public/_worker.js` + `FE/src/components/site/SiteLayout.tsx` regexes if direct-load consistency wanted; `FE/public/robots.txt` only if uncrawl preferred | Campaign URL shows chosen robots value on direct load and SPA nav |
| P1-7 | Stale-head consistency for non-SiteLayout pages (Landing, Campaign, Admin): centralize title/description/canonical/robots updates (hook or shared component) so SPA transitions never leave a previous page's canonical/robots in the DOM. Direct loads are already covered by `_worker.js:39-53`. | `FE/src/pages/LandingPage.tsx` (line 88); `FE/src/pages/CampaignLanding.tsx` (line 34); `FE/src/pages/Admin/AdminLayout.tsx` (line 121); shared logic in `FE/src/components/site/SiteLayout.tsx` (lines 26-70) | Navigate `/careers` -> `/` -> `/admin/login` client-side; head tags track each route |

### P2 — polish / future (do not block launch)

| # | Fix | Exact files to edit | Verify |
|---|---|---|---|
| P2-1 | hreflang: **implement nothing now** (Section 3.2). When localized URLs launch, add the full reciprocal cluster + x-default via `_worker.js` meta rewrite and `SiteLayout`, per-locale `lang`/`og:locale`, and sitemap alternates if used. | Future: `FE/public/_worker.js`; `FE/src/components/site/SiteLayout.tsx`; `FE/index.html` (lines 2, 23); `FE/scripts/generate-sitemap.mjs`; `workers-api/src/index.ts` (sitemap) | All cluster URLs validate reciprocal; canonicals self per locale |
| P2-2 | Per-job social/OG metadata for non-JS scrapers (extend the `_worker` rewrite to title/description/og:title for `/careers/:slug` from the jobs API, or prerender). Trade-off against edge complexity — P2, not launch-blocking for Google (JS rendering), but blog/social shares of job URLs currently show homepage copy (`FE/index.html:13-50`). | `FE/public/_worker.js` (rewrite block lines 39-53); data source `FE/src/lib/jobsApi.ts` / API `GET /api/jobs/:slug` | `curl` of a job URL (no JS) shows job-specific og:title/description |
| P2-3 | Record the robots.txt philosophy (disallow vs allow+noindex for auth/private, C7) in a comment in `robots.txt` and fix the `llms.txt` contradiction (remove `/login` from public pages or move it under an explicit non-indexed note). | `FE/public/robots.txt`; `FE/public/llms.txt` (lines 9, 15); comment at `FE/scripts/generate-sitemap.mjs:26-27` for wording accuracy | Files read consistently; no behavioural change unless decided |
| P2-4 | Live API sitemap `<lastmod>`: emit per-job lastmod (posted/updated date as available from `jobService.listPublic()`) to match the static generator (`generate-sitemap.mjs` entries block ~176-187). Do not add `priority`/`changefreq` (ignored by Google). | `workers-api/src/index.ts` (sitemap handler lines 489-510, entries line 497) | Served sitemap validates; lastmods sane |
| P2-5 | Distinct meta descriptions for `/privacy` and `/terms` (both currently inherit the homepage default via `Legal.tsx:15` + `SiteLayout.tsx:29-31`). | `FE/src/pages/Legal.tsx` (LegalShell line 15) | Each legal page has its own description |
| P2-6 | Deep-linkable apply anchor: change one JobPage apply CTA to `<a href="#apply">` (form `id="apply"` exists, `JobPage.tsx:810`) and/or link the form from landing previews where appropriate. | `FE/src/pages/JobPage.tsx` (CTA lines 588, ~798-800) | `/careers/<slug>#apply` scrolls to form from an external anchor |

---

## 5. JobPosting schema coverage gap (W2-3 owns the build — reference only, not duplicated here)

A builder already exists in the working tree: `FE/src/lib/structuredData.ts` (untracked at snapshot), injected client-side by `FE/src/pages/JobPage.tsx:330-347` as `<script id="jobposting-jsonld" type="application/ld+json">` after `fetchJobBySlug` resolves. Its own header is explicit that it is pure/null-safe and "never invents an employer, address, salary, benefit, or expiry date" (`structuredData.ts:4-22`). This audit does not redesign it; the gaps below are the coverage consequences the SEO side needs the coordinator to track against W2-3's work.

| Field | Current behaviour | Source | Gap / risk |
|---|---|---|---|
| `title`, `description` | Title from job; description = stripped `overview` \|\| `summary` (`structuredData.ts:185-187`) | `structuredData.ts:169-187` | Descriptions are the templated boilerplate flagged in PLAN section 7 (`PLAN/.../00_MASTER_PLAN.md:259,263`) — schema will faithfully publish weak copy until roles are rewritten/retired (P0-6) |
| `hiringOrganization` | Always `Organization / SwiftJob` | `structuredData.ts:12-13, 179-182` | No employer entity on the job yet (PLAN section 7 target `companies` table, PLAN line 261). Once real employers land, `name` (and ideally `sameAs`/logo) must switch to the company or Google Jobs shows the wrong organization |
| `jobLocation` / `jobLocationType` | `jobLocation` never emitted; `TELECOMMUTING` only when `workArrangement` matches remote/global | `structuredData.ts:14-16, 105-109, 192-194` | No region targeting (US/UK/CA/IE) despite locale launch — `applicantLocationRequirements` cannot be emitted until structured region exists (migration 020 has `region`, see below) |
| `datePosted` | Emitted when `postedDate` parses as ISO date (all 95 static roles carry `postedDate`, `FE/src/data/jobs.ts:19` interface, values from line 44 onward) | `structuredData.ts:111-132, 196-197` | Least problematic field |
| `validThrough` | Emitted only if the job object carries `expiresAt` — the `Job` type has no such field | `structuredData.ts:17-18, 58-60, 199-200`; `FE/src/data/jobs.ts:10-32` (no `expiresAt`) | **Normally absent today.** Google Jobs expects it; without expiry, closed roles linger. Depends on 45-day expiry/auto-hide in PLAN section 7 (line 265) |
| `baseSalary` | Emitted only when `compensation` parses as a `$min-$max` range; currency **hard-coded USD**; `unitText MONTH` only when "/month" appears | `structuredData.ts:19-21, 134-162` (USD at line 159) | Static catalogue: all 95 `compensation` strings follow the `$X-$Y/month` pattern (verified by grouping — Appendix), so the parser branch fires for fallback data. Live DB free-text coverage is **unverified** (no authenticated export, `AGENTS.md:16`) — "Competitive"-style values silently drop `baseSalary`. Hard-coded USD will be wrong for GBP/CAD/EUR-denominated postings once structured salary lands; structured `salary_min_cents`/`salary_currency`/`salary_period` exist in migration 020 (below) but are not consumed by the `Job` type or builder (grep: no `salaryMin`/`expiresAt`/`companyId` in `FE/src/data/jobs.ts`) |
| Delivery | Client-injected only, after API fetch; removed on unmount/slug change | `FE/src/pages/JobPage.tsx:330-347` | Absent from raw HTML (C5): visible to JS-rendering crawlers (Google) after fetch, invisible to non-rendering consumers; if `fetchJobBySlug` 404s (stats) no schema — correct for dead roles, but note deliberate-404 vs static-fallback split at `FE/src/lib/jobsApi.ts:26-35` |

Migration 020 (`workers-api/migrations/020_companies_employers_billing.sql`) already adds the target columns (`company_id` lines 20, 27; `region` line 29; `salary_min_cents` line 30; `expires_at` line 34) per PLAN section 7 line 261 — but per `AGENTS.md:20-24` this audit did not apply migrations, run the API, or verify live values, and the frontend `Job` interface (`FE/src/data/jobs.ts:10-32`) does not yet carry those fields into `structuredData.ts`. **Coordinator:** W2-3 to wire API -> `Job` -> `jobPostingJsonLd` for company/region/structured-salary/expiry; SEO acceptance check when done: rich-results test on 3 live job URLs (one per currency/region) showing `validThrough`, correct `hiringOrganization`, correct `baseSalary.currency`, and `jobLocationType`/`applicantLocationRequirements` consistent with the visible listing. Also note `AGENTS.md:13`: never emit schema values (pay, employer, benefits) that are not verified on the page itself.

---

## Appendix — evidence, counts, and limits

Verification performed (read-only; no build run because `prebuild` rewrites `public/sitemap.xml` — `FE/package.json:8` — and this audit edits no code):

- Sitemap: `FE/public/sitemap.xml` = 100 `<loc>` = 5 core (`/` , `/careers`, `/for-employers`, `/privacy`, `/terms` — lines 3-7) + 95 `/careers/<slug>` (from line 8). Static catalogue `FE/src/data/jobs.ts`: 95 `slug:` matches, 95 unique (PowerShell regex count; interface at lines 10-32 declares the field, data from line 34).
- Compensation strings in static `jobs.ts`: 95 values, all in `$<min>-$<max>/month` shape (top groups: 19x $650-$950/month, 18x $3,000-$6,500/month, 15x $1,500-$2,600/month, 7x $700-$1,000/month, 5x $1,000-$1,500/month, remainder smaller groups) — i.e. the `structuredData.ts:74-76` range/month regexes are expected to fire for every static fallback role; live-DB strings unverified (see Section 5).
- Greps run: `/careers/` (all inbound job links), `View Position|Browse jobs|Apply now`, `SiteLayout|canonical|noindex|robots`, `hreflang|rel="alternate"|og:locale`, `/for-employers` (route-only), `/legal` (no src matches), `related|similar` in JobPage (no matches), `jobPostingJsonLd` (builder + JobPage injection only), `CF-IPCountry|hreflang` (no matches), `privateRoute` (exactly the two layers in C4).
- Live properties **not** fetched/verified in this research-only pass: served `/sitemap.xml` content (depends on deployment of `workers-api` + `_worker.js` together — curl it after P0-1 deploys), live DB job count/active flags (`AGENTS.md:16`), Google Search Console coverage, and real-device rendering. Do not quote "95 live roles" from this file — it is 95 static-fallback roles and 95 static-sitemap URLs.
- Robots/meta layers summary for the coordinator's checklist: `FE/index.html:11-12` (raw) -> `FE/public/_worker.js:34-53` (edge direct load) -> `FE/src/components/site/SiteLayout.tsx:45-69` (client) -> `FE/public/robots.txt:1-9` (crawl) -> sitemaps `FE/public/sitemap.xml` (static, fixed) + `workers-api/src/index.ts:489-510` (live, P0-1). All five must agree; today the live sitemap is the odd one out, plus the two regex misses (C2/C3).

Encoding check: UTF-8, verified by strict decode after write (see final line of file).
