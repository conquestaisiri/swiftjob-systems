# SEO keyword + content map — US / UK / Canada / Ireland remote jobs (2026-12-12)

**Agent:** Campaigns/SEO 5 of 7 · **Mode:** RESEARCH ONLY. No code edited. No deploy.
**This file is the exclusive deliverable:** `AUDIT/2026-12-12/SEO_KEYWORD_MAP.md`.
**Markets:** United States, United Kingdom, Canada, Ireland only. No African-market positioning
(AGENTS.md; PLAN §3.1, PLAN §11; `AUDIT/2026-12-12/_BRIEF.md:15-17`).

**Sources read in full**

- `AGENTS.md` (repo root) — job-content rules: role-specific copy, never invent pay/benefits/
  licences/guarantees; keep `shared/role-application-prompts.ts` in sync with `jobs.ts`;
  hidden/inactive roles stay admin-only.
- `PLAN/2026-12-12/00_MASTER_PLAN.md` §3 (lines 82-137, positioning/landing/copy rules) and
  §7 (lines 256-265, catalogue target model, retire/rewrite stance, programmatic-SEO threshold),
  plus §10 roadmap (lines 320-333) for sequencing context.
- `AUDIT/2026-12-12/05_JOBS_CATALOGUE_AUDIT.md` (Jobs Catalogue Audit, Agent 5/7 prior pass) —
  §§2-9 and Appendix A counts used throughout; this report does not re-derive them, it maps them.
- `artifacts/swiftjob-systems/src/data/jobs.ts` — all 95 `slug` / `title` / `department` values
  extracted by script run 2026-12-12 (method in Appendix). `Job` interface at `jobs.ts:10-32`.
- Routing verified in `artifacts/swiftjob-systems/src/App.tsx:175-196` and
  `src/pages/CareersPage.tsx:102-103,134-149`.
- Free public web sources attempted via webfetch on 2026-12-12 for volume/competition evidence
  (full log in §2.1). Most were blocked; results are reported honestly and **no search-volume
  number is invented anywhere in this report**.

## Executive verdict

- **Do not target keywords at 52 pages yet.** 52 of 95 roles (54.7%) share three exact-copy
  templates (Entry n=19, Senior n=18, Mid n=15 — Jobs Audit §3). They are near-duplicates to
  Google (title/summary differ, body identical) and must be retired-to-hidden or rewritten
  before any of them is an SEO target (§3, §4). Indexing them as-is dilutes the 43 bespoke roles.
- **The current 20-value "department" taxonomy cannot be turned into 20 category pages.**
  18 roles sit in `Senior & Executive` and 19 in `Entry-Level & Task` — those are seniority
  levels, not functions (Jobs Audit §2). `Marketing` (5) overlaps `Marketing & Business
  Operations` (15); `Operations` (7) overlaps both. Launching category pages on these labels
  would create thin, cannibalising pages. SEO4's planned `/careers/category/:dept` must use a
  cleaned functional taxonomy (§1.3) and only where the PLAN §7 threshold is met: **at least 3
  real (verified, active) roles per page** (PLAN line 265).
- **Geo variants (UK / US / CA / IE) are an intent map, not 380 pages.** There is no `region`
  field on `Job` or the `jobs` table (Jobs Audit §5), so no role can honestly be labelled
  "UK remote" or "Canada remote" today. Geo keyword variants (§1.2) map onto the single
  canonical job URL and, later, the single canonical category URL — qualified by verified
  region in title/meta only once the region field exists. Never build
  `/careers/:slug-uk`, `/careers/:slug-us` clones.
- **No volume data was obtainable from free public fetch in this session** (§2.1: Google Trends
  HTTP 429 twice; DuckDuckGo bot challenge; Google Search returned no results; Bing returned the
  same irrelevant result set for three different queries). Every "competition" note in §2.2 is
  therefore labelled a hypothesis to verify with Search Console / Keyword Planner under the
  owner's accounts before money is spent. Any future report quoting monthly volumes without
  that tooling should be treated as invented.
- **Cannibalisation is already in the catalogue, not just in keywords.** At least 12 slug pairs
  or clusters chase the same search intent (e.g. `back-end-developer` vs `backend-developer`;
  `data-entry-clerk` vs `data-entry-specialist` — §5). Each pair resolves to **one canonical
  slug** (prefer the bespoke row, per Jobs Audit §8) before either is optimised.
- **The 90-day plan (§4) is a triage plan first, a publishing plan second:** 5 role dispositions
  per week (rewrite-and-keep only with verified employer + verified pay, otherwise retire),
  category pages only at threshold, 2 candidate guides per week. That reaches disposition of
  all 52 templated roles by week 11 without publishing a single unverified page.

---

## URL architecture — verified vs planned

| URL pattern | Status today (verified 2026-12-12) | Role in this map |
|---|---|---|
| `/careers/:slug` | **Exists.** `App.tsx:192` (`JobPage`). JobPosting JSON-LD emitted client-side (`JobPage.tsx:327-347`). Sitemap lists these (dynamic `/api/sitemap.xml` authoritative; build-time fallback fixed by Jobs Audit §1). | Canonical target for one verified role + one search intent. |
| `/careers` | **Exists.** `App.tsx:193` (`CareersPage`). Search box reads `?q=` (`CareersPage.tsx:102-103`); department filter is client state (`:105,134-149`). | Hub page. Primary target only for the generic "remote jobs" intent (see §2.2 warning). |
| `/careers?q=<term>` | **Exists as search UI**, not as an SEO landing system. PLAN §3.3 hero search box links here (PLAN line 117). | Internal search + campaign landing only. **Never an index target**: infinite faceted duplicates of category/job intent (§5.4). SEO4 to confirm `noindex`/canonical handling; do not put `?q=` URLs in sitemap or SEO internal links. |
| `/careers/category/:dept` | **Planned by SEO4. Does not exist** in `App.tsx:175-196` (no `category` route — verified by search, 0 matches). PLAN line 265 describes the same idea as `/jobs/{category}`; this report follows the brief's `/careers/category/:dept` form. | Future canonical owner of head-term category intent ("remote data entry jobs"), launched only at the ≥3-verified-roles threshold (§1.3, §4). |
| Guides (proposed `/guides/:slug`) | **Does not exist.** No blog/guides route in `App.tsx:175-196`. | The 2-guides-per-week calendar (§4) needs SEO4/coordinator to confirm a home (proposed `/guides/:slug`) before week 3. Until then guides must not be disguised as `/careers?q=` pages. |

Hierarchy rule used throughout §1: **category page owns the head term**
("remote bookkeeper jobs"), **job page owns the apply intent**
("{verified company} {title} remote" + region where verified), **`/careers?q=` owns nothing**
(it is a search box). A job page must not use the category head term as its H1.

---

## 1. Keyword clusters per department

### 1.1 How to read the intent patterns

Every cluster below uses the same three primary patterns, plus geo variants. US is the base
pattern (no suffix needed — "data entry jobs" unqualified defaults to US intent on google.com
for US searchers); UK/CA/IE variants are explicit suffixes. Role titles are spelled the same
across US/UK/CA/IE in this catalogue, so variants differ by geo suffix, not spelling — with two
exceptions noted in §1.4 (CV/resume in guides; "representative" vs "specialist" title splits).

- Pattern A — `jobs [role]`: e.g. "data entry jobs", "backend developer jobs"
- Pattern B — `remote [role] jobs`: e.g. "remote data entry jobs" (primary form for this site;
  SwiftJob is remote-first per PLAN §3.1)
- Pattern C — `[role] jobs [geo]`: e.g. "data entry jobs UK", "virtual assistant jobs Canada",
  "bookkeeper jobs Ireland", "data analyst jobs US"

**Geo rule (binding):** Pattern C variants are mapped in this report so copy, titles and
internal links are ready, but a geo qualifier may only appear on a live page when that role's
eligible region is **verified** (region field per PLAN §7 / Jobs Audit §5 does not exist yet).
Until then the canonical URL carries no geo suffix and at most one honest line such as
"Remote role — see listing for eligible locations" (only if true for that role).

### 1.2 Per-department clusters (current `department` values in `jobs.ts`)

Inventory counts are from Jobs Audit §2 / Appendix A and my script extraction (§Appendix).
"Index decision" uses Jobs Audit §8 triage: **T = templated (52)** → do not index-target until
rewritten and verified; **B = bespoke (43)** → verify-then-keep, job-page target only until
category threshold.

#### A. The three templated level-buckets — 52 roles, DO NOT INDEX-TARGET

These three "departments" are seniority buckets containing the 52 template roles. There is no
single keyword cluster for them; each role inside must first be re-bucketed to a functional
cluster (§1.3) after rewrite, or retired. Listing them here so nothing is silently targeted.

**`Senior & Executive` (18, all T)** — `actuary`, `ceo-fractional`, `cto-fractional`,
`clinical-research-associate`, `cloud-architect`, `corporate-counsel`,
`director-of-engineering`, `director-of-remote-operations`, `head-of-growth`, `ml-ai-engineer`,
`penetration-tester`, `staff-software-engineer`, `product-manager`, `quant-analyst`,
`telehealth-physician`, `teleradiologist`, `senior-fullstack-engineer`, `solutions-architect`.
Illustrative intents (for the retained rewrites only, after re-bucketing): Pattern A
"cloud architect jobs", "product manager jobs"; Pattern B "remote product manager jobs";
Pattern C "cloud architect jobs UK" / "product manager jobs Canada". Regulated subset
(`actuary`, `clinical-research-associate`, `corporate-counsel`, `telehealth-physician`,
`teleradiologist`, `medical-coding-specialist` in cluster C) requires verified licence/
jurisdiction facts on the page or retirement (Jobs Audit §8 rule 5) — never target these
keywords with invented licence copy. **Target URL today: none (retire-to-hidden default).
Post-rewrite candidates:** `/careers/:slug` only, under the §1.3 functional category.
**Category URL: never `/careers/category/senior-and-executive`** (level, not function).

**`Entry-Level & Task` (19, all T)** — `ai-data-annotator-labeler`, `captioner-subtitler`,
`chat-support-representative`, `data-entry-clerk`, `data-verification-specialist`,
`dropshipping-store-manager`, `ecommerce-store-assistant`, `email-support-specialist`,
`general-audio-transcriber`, `general-virtual-assistant`, `inbound-customer-service-rep`,
`lead-generation-assistant`, `online-content-moderator`, `online-k12-tutor`,
`outbound-telemarketer`, `proofreader`, `search-engine-ai-evaluator`,
`survey-micro-task-specialist`, `virtual-receptionist`.
Illustrative intents: Pattern A "data entry jobs", "virtual assistant jobs",
"transcription jobs"; Pattern B "remote data entry jobs", "remote virtual assistant jobs";
Pattern C "data entry jobs UK", "virtual assistant jobs Canada", "transcription jobs Ireland".
Most of these intents are already owned by bespoke counterparts (§5: `data-entry-specialist`,
`virtual-assistant`, `transcriptionist`) — the templated slug is the **loser** in each pair.
**Target URL today: none. Category URL: never `/careers/category/entry-level-and-task`.**

**`Marketing & Business Operations` (15, all T)** — `back-end-developer`, `business-analyst`,
`financial-analyst`, `front-end-web-developer`, `grant-writer`, `instructional-designer`,
`medical-coding-specialist`, `operations-analyst`, `paid-ads-ppc-specialist`,
`qa-software-tester`, `salesforce-administrator`, `scrum-master-agile-coach`,
`seo-director-manager`, `systems-administrator`, `technical-writer`. Note Jobs Audit §2
mis-bucketing: `back-end-developer`, `business-analyst`, `financial-analyst`,
`front-end-web-developer` sit here while bespoke `backend-developer`/`frontend-developer` sit
in Engineering — department filters mislead until triage. Illustrative intents: Pattern A
"business analyst jobs", "salesforce administrator jobs"; Pattern B "remote business analyst
jobs"; Pattern C "business analyst jobs UK", "financial analyst jobs US". **Target URL today:
none. Category URL: never `/careers/category/marketing-and-business-operations`** — this label
overlaps both `Marketing` and `Operations` (§5.3) and must be retired as a taxonomy value,
with any surviving rewrites re-bucketed (§1.3).

#### B. Bespoke functional departments (43) — verify-then-keep, job-page targets

**`Engineering` (9, all B)** — `backend-developer`, `database-administrator`, `devops-engineer`,
`frontend-developer`, `full-stack-developer`, `junior-software-developer`,
`machine-learning-engineer`, `mobile-app-developer`, `qa-engineer`.
Pattern A: "backend developer jobs", "devops engineer jobs", "qa engineer jobs".
Pattern B: "remote backend developer jobs", "remote devops engineer jobs".
Pattern C: "backend developer jobs UK", "devops jobs Canada", "mobile developer jobs Ireland",
"qa engineer jobs US".
**URLs:** `/careers/:slug` per verified role (canonical per §5 pair resolutions);
**`/careers/category/engineering` — first category candidate** (9 bespoke ≥ 3 threshold before
verification; publish only after §4 week-6 gate confirms ≥3 verified remain).

**`Data` (3, all B)** — `data-analyst`, `data-annotation-specialist`, `data-engineer`.
Pattern A: "data analyst jobs", "data engineer jobs", "data annotation jobs".
Pattern B: "remote data analyst jobs". Pattern C: "data analyst jobs UK",
"data engineer jobs Canada", "data analyst jobs Ireland".
**URLs:** job pages; **`/careers/category/data`** only if all 3 verify (fragile — exactly at
threshold, §4). Note overlap with templated `ai-data-annotator-labeler` /
`search-engine-ai-evaluator` (§5) — bespoke slugs are canonical.

**`Operations` (7, all B)** — `inventory-management-assistant`, `order-processing-specialist`,
`research-assistant`, `transcriptionist`, `virtual-assistant`, `executive-assistant`,
`data-entry-specialist`.
Pattern A: "virtual assistant jobs" (hero term of this cluster), "data entry jobs",
"transcription jobs", "executive assistant jobs".
Pattern B: "remote virtual assistant jobs", "remote data entry jobs UK" (B+C combined form
also used by searchers — same canonical URL).
Pattern C: "virtual assistant jobs UK", "data entry jobs Canada", "transcription jobs US",
"executive assistant jobs Ireland".
**URLs:** job pages (`data-entry-specialist` is canonical over `data-entry-clerk`, §5);
**`/careers/category/operations`** candidate at ≥3 verified (PLAN §7). The 1-role departments
`Administration` and `Project Management` fold into this category (§1.3), they do not get
their own category pages.

**`Marketing` (5, all B)** — `community-manager`, `email-marketing-specialist`, `seo-specialist`,
`social-media-assistant`, `marketing-assistant`.
Pattern A: "seo jobs", "social media jobs", "email marketing jobs".
Pattern B: "remote seo jobs". Pattern C: "seo jobs UK", "social media assistant jobs Canada",
"email marketing jobs Ireland".
**URLs:** job pages; **`/careers/category/marketing`** candidate (with Content + Creative folded
in per §1.3 → 7 bespoke roles pre-verification). Head term caution: the category owns
"remote marketing jobs"; `seo-specialist` job page must target the narrower apply intent
("seo specialist remote apply" / verified-company form), not repeat the category H1 (§5.4).

**`Finance` (3, all B)** — `billing-specialist`, `payroll-specialist`, `bookkeeper`.
Pattern A: "bookkeeper jobs", "payroll jobs", "billing jobs".
Pattern B: "remote bookkeeper jobs". Pattern C: "bookkeeper jobs UK",
"remote bookkeeper jobs Canada", "payroll specialist jobs Ireland", "bookkeeper jobs US".
**URLs:** job pages; **`/careers/category/finance`** only if all 3 verify (exactly at
threshold). Templated `financial-analyst` (if ever rewritten) joins this category, it does not
create a separate one.

**`Design` (2, all B)** — `graphic-designer`, `ui-ux-designer`. (`video-editor` sits in
`Creative`, folded into Marketing per §1.3.)
Pattern A: "graphic designer jobs", "ui ux designer jobs". Pattern B: "remote ui ux designer
jobs". Pattern C: "graphic designer jobs UK", "ui designer jobs Canada".
**URLs:** job pages only. **No category page** until a verified rewrite brings the count to ≥3
(§4). Two-role category pages are thin by definition.

**`Human Resources` (2, all B)** — `hr-assistant`, `recruiting-coordinator`.
Pattern A: "hr assistant jobs", "recruiting coordinator jobs". Pattern B: "remote hr jobs".
Pattern C: "recruiting coordinator jobs UK", "hr jobs Canada".
**URLs:** job pages only; no category until ≥3 verified.

**`Technical Support` (2, all B)** — `it-support-specialist`, `technical-support-representative`.
Pattern A: "it support jobs", "technical support jobs". Pattern B: "remote it support jobs".
Pattern C: "it support jobs UK", "technical support jobs Ireland".
**URLs:** job pages; folds into the consolidated support category (§1.3) — do not create a
standalone 2-role category.

**`Sales` (2, all B)** — `lead-generation-specialist`, `appointment-setter`.
Pattern A: "lead generation jobs", "appointment setter jobs". Pattern B: "remote lead
generation jobs". Pattern C: "lead generation jobs Canada", "appointment setter jobs UK".
**URLs:** job pages only; no category until ≥3 verified. `appointment-setter` pay wording
("$600–$900/month + performance bonus") is unverified in-repo and must be confirmed or removed
before this page targets anything (Jobs Audit §4).

**Singletons (1 each, all B) — job-page only, fold into §1.3 categories:**
`Content` (`content-writer` — "content writer jobs" / "remote content writer jobs" /
"content writer jobs UK" → folds to Marketing category); `Security` (`cybersecurity-analyst` —
"cybersecurity analyst jobs" / "remote cybersecurity jobs UK" → folds to Engineering category
for taxonomy, job page remains canonical for its title intent); `Creative` (`video-editor` —
"video editor jobs" / "remote video editor jobs Canada" → Marketing); `Customer Support`
(`customer-support-specialist` — "customer support jobs" / "remote customer support jobs UK" →
Support category); `Customer Success` (`customer-success-representative` — "customer success
jobs" / "remote customer success jobs US" → Support category); `Administration`
(`administrative-coordinator` — "administrative coordinator jobs" → Operations category);
`Real Estate` (`real-estate-operations-associate` — narrow title, job-page only, no category;
geo variants only if region verified); `Project Management` (`project-coordinator` —
"project coordinator jobs" / "remote project coordinator jobs UK" → Operations category).

### 1.3 Cleaned category taxonomy for SEO4 (proposed, threshold-gated)

SEO4 should implement `/careers/category/:dept` against this cleaned set — **not** against the
20 raw `department` strings. A category slug launches only when ≥3 **verified active** roles
map to it (PLAN line 265); counts below are pre-verification bespoke counts and will fall
during triage.

| Proposed category URL | Members (bespoke today) | Pre-verification count | Launch gate |
|---|---|---|---|
| `/careers/category/engineering` | Engineering 9 + `cybersecurity-analyst` | 10 | Publish when ≥3 verify (target wk 6, §4) |
| `/careers/category/operations` | Operations 7 + `administrative-coordinator` + `project-coordinator` | 9 | Publish when ≥3 verify |
| `/careers/category/marketing` | Marketing 5 + `content-writer` + `video-editor` | 7 | Publish when ≥3 verify |
| `/careers/category/customer-support` | `customer-support-specialist` + `customer-success-representative` + Technical Support 2 | 4 | Publish when ≥3 verify; name to confirm with SEO4 (support vs support-and-success) |
| `/careers/category/data` | Data 3 | 3 | Only if all 3 verify |
| `/careers/category/finance` | Finance 3 | 3 | Only if all 3 verify |
| *(held)* design, people-and-recruiting/`human-resources`, sales | 2 each | 2 | No page until verified rewrites reach 3 |

Retired taxonomy values (never URLs): `Senior & Executive`, `Entry-Level & Task`,
`Marketing & Business Operations`, `Content`, `Creative`, `Security` (as a category;
the role stays, under Engineering), `Administration`, `Project Management`,
`Customer Support`/`Customer Success`/`Technical Support` as separate categories,
`Real Estate` as a category. Department re-bucketing is a JobsAdmin data edit owned by the
coordinator (§4), not a code change in this report.

### 1.4 Spelling and title variants (US/UK/CA/IE)

- Role titles in `jobs.ts` use US forms ("representative", "specialist", "center" nowhere —
  check before adding). UK/IE readers search the same titles for these roles; do **not** create
  "organisation"-style title variants. The real split is **CV (UK/IE/CA) vs résumé/resume
  (US/CA)** — that belongs in guides (§4), not job titles.
- Date/currency localisation on category/job pages must follow PLAN §3.4 (`Intl.DateTimeFormat`,
  `Intl.NumberFormat` currency) once structured salary exists; today pay is free text
  (Jobs Audit §4) so **no geo page may state a converted salary**.
- Title-word splits already in the catalogue ("clerk" vs "specialist", "assistant" vs
  "representative", "tester" vs "engineer") are cannibalisation risks, not geo variants (§5).

---

## 2. Volume and competition — honest notes (no invented numbers)

### 2.1 What was actually attempted (webfetch, 2026-12-12, this session)

| Source tried | Query / URL | Result (verbatim gist) | Usable as volume evidence? |
|---|---|---|---|
| Google Trends | `trends.google.com/trends/explore?geo=US&q=remote data entry jobs` | **HTTP 429** (rate-limited/blocked) | No — blocked |
| Google Trends | `…?geo=GB&q=virtual assistant jobs` | **HTTP 429** again | No — blocked |
| DuckDuckGo HTML | `html.duckduckgo.com/html/?q=remote data entry jobs UK` | Bot challenge: "Please complete the following challenge to confirm this search was made by a human. Select all squares containing a duck" | No — captcha |
| Google Search | `google.com/search?q=remote data entry jobs UK` | "If you're having trouble accessing Google Search, please click here" — no results returned | No |
| Bing Search (×3) | "remote virtual assistant jobs Canada"; `""remote data entry jobs" UK"`; "remote bookkeeper jobs US" | **Identical result set for all three queries**: "4,740,000 results" with the same irrelevant top hits (Chrome Remote Desktop, Remote.com EOR, AnyDesk, RemotePC…) | **No — discarded.** A result count identical across unrelated queries is not a volume metric and the SERP shown is not the query's SERP. Recorded here only to prove it was checked and rejected. |
| Wikipedia (control) | `en.wikipedia.org/wiki/Job_board` | Full article returned normally | Control only — proves webfetch works; block is source-specific |

**Conclusion: no search-volume figure appears in this report.** Google Trends via unauthenticated
fetch is blocked (429), as the brief anticipated. Bing's "4,740,000 results" must never be
quoted as demand. Any volume claim requires the owner's signed-in tools (below).

### 2.2 Competition notes — hypotheses to verify, not measurements

The following are **prior expectations based on title genericness and market structure, clearly
labelled unverified**. They exist to sequence verification effort, not to justify spend.

- **"Remote jobs" (generic head term) — expect maximum contention.** PLAN §3.3 targets it via
  the `/careers` hub + hero search box. A small catalogue will not outrank large aggregators
  for this term soon; treat `/careers` rankings for it as a long-term hub goal, and judge early
  SEO on category/long-tail terms below. *Verify:* owner SERP check per geo + Search Console
  queries once indexed.
- **High-volume generic role terms** ("data entry jobs", "virtual assistant jobs",
  "customer support jobs", "bookkeeper jobs") — expect aggregator and staffing-site contention
  in all four geos. This is precisely why §1 targets them at category level with ≥3 verified
  roles and honest pay/region data, rather than at thin templated job pages. *Verify before
  writing copy:* Trend/Keyword Planner pull per geo (US/UK/CA/IE separately — CA and IE volumes
  will differ materially from US; do not extrapolate US numbers to IE).
- **Niche/senior terms** ("cloud architect jobs UK", "penetration tester jobs Canada") — lower
  role-fit for this catalogue today because the pages are templated (cluster A). Competition
  level is irrelevant until the page is real. *Verify only after a rewrite passes §3 gates.*
- **Regulated titles** ("actuary", "telehealth physician", "corporate counsel") — the binding
  constraint is trust/licence accuracy (AGENTS.md), not competition. Do not spend verification
  effort here unless a verified employer need exists (Jobs Audit §8 rule 5).

**Verification protocol (owner/coordinator, before any volume-based decision):**
1. Google Search Console property for swiftjob.online (owner access) — impressions/queries
   for `/careers`, category and job URLs once indexed; this is the only first-party volume truth.
2. Google Keyword Planner or Trends in a signed-in browser, per geo (US, GB, CA, IE separately),
   for the §1 Pattern A/B/C terms of the six §1.3 candidate categories only.
3. Manual SERP snapshot per geo for the same terms (who ranks, what format — aggregator listing
   vs employer page vs guide) recorded with date; refresh quarterly.
Until 1-3 are done, **reject any plan that quotes monthly searches, KD scores or traffic forecasts**.

---

## 3. Content gaps — what must not be indexed-targeted yet

Rule (from Jobs Audit §8, binding on this map): **default is retire.** A role earns indexing
only when ALL hold — (1) verified real hiring need/employer for that exact role, (2) verified
pay band or explicit expectation-based wording (no unverified bonus/benefit claims),
(3) role-specific responsibilities/quals/tools/schedule written for that job, (4) one canonical
slug per duplicate pair (§5), (5) regulated roles: verified licence/jurisdiction facts or retire.

### 3.1 The 52 templated roles — no keyword targeting until rewritten

Full slug list (script extraction confirms first 52 rows of `jobs.ts` are exactly these):

- **Entry template (n=19):** `ai-data-annotator-labeler`, `captioner-subtitler`,
  `chat-support-representative`, `data-entry-clerk`, `data-verification-specialist`,
  `dropshipping-store-manager`, `ecommerce-store-assistant`, `email-support-specialist`,
  `general-audio-transcriber`, `general-virtual-assistant`, `inbound-customer-service-rep`,
  `lead-generation-assistant`, `online-content-moderator`, `online-k12-tutor`,
  `outbound-telemarketer`, `proofreader`, `search-engine-ai-evaluator`,
  `survey-micro-task-specialist`, `virtual-receptionist`.
- **Senior template (n=18):** `actuary`, `ceo-fractional`, `cto-fractional`,
  `clinical-research-associate`, `cloud-architect`, `corporate-counsel`,
  `director-of-engineering`, `director-of-remote-operations`, `head-of-growth`,
  `ml-ai-engineer`, `penetration-tester`, `staff-software-engineer`, `product-manager`,
  `quant-analyst`, `telehealth-physician`, `teleradiologist`, `senior-fullstack-engineer`,
  `solutions-architect`.
- **Mid template (n=15):** `back-end-developer`, `business-analyst`, `financial-analyst`,
  `front-end-web-developer`, `grant-writer`, `instructional-designer`,
  `medical-coding-specialist`, `operations-analyst`, `paid-ads-ppc-specialist`,
  `qa-software-tester`, `salesforce-administrator`, `scrum-master-agile-coach`,
  `seo-director-manager`, `systems-administrator`, `technical-writer`.

Shared-copy evidence (Jobs Audit §3): identical responsibilities/quals/skills/tools/benefits
within each template (e.g. Mid tools "Figma, Notion, Jira, Git, Analytics tools" applied to
`back-end-developer` and `business-analyst` alike; Senior benefits incl. "Clear equity-style
growth paths" unverified in-repo); tier-cloned pay ($3,000–$6,500/mo ×18 Senior,
$1,500–$2,600 ×15 Mid, $650–$950 ×19 Entry — Jobs Audit §4). Runtime enrichment
(`shared/role-content.ts`, reviewed unchanged in Jobs Audit §7) replaces responsibilities/
quals with family-profile copy but never enriches benefits/preferred/skills/tools — so
templated claims still render. **SEO consequence: targeting §1 keywords at these URLs today
optimises duplicate pages. Retire-to-hidden (`isActive=false`, JobsAdmin) removes them from
API + sitemap automatically (Jobs Audit §8) — that is the default disposition in §4 unless a
rewrite with verified facts is supplied.**

### 3.2 The 43 bespoke roles — verify before targeting

Bespoke set = rows 53-95 (`backend-developer` … `technical-support-representative`, full list
in §1.2B). They have role-specific copy (Jobs Audit §3) so they are the plausible keep set, but
each still needs the §3 rule-1/2/3 check. Known specific gaps (Jobs Audit §§2,4,5):

- `appointment-setter`: remove or verify "+ performance bonus" wording before any targeting.
- Department mis-bucketing (§1.2A) must be fixed in data or category filters will lie.
- No `company`, `region`, structured salary or `expires_at` fields exist (Jobs Audit §5):
  category/job copy must not claim "several companies", a geo, a converted salary or a
  freshness date the data cannot support. `postedDate` is bulk-seeded (81/95 roles share
  2026-08-06 / 2026-08-01 — Jobs Audit §2), so sitemap `<lastmod>` is not a freshness claim.
- 43 bespoke roles "fix 5/week" pacing in §4 deliberately does **not** force all 43 through
  rewrite in 90 days; verify-then-keep runs as a coordinator checklist (§4 note) and a bespoke
  role that completes verification late is still not targeted until it passes.

### 3.3 Missing content types (not role copy)

- **Category pages:** none exist (§URL table). Each §1.3 launch needs: verified role cards with
  real counts (never hard-coded, PLAN §3.3 line 119), honest pay/region line, links to job
  pages, and FAQ only where answers are true today.
- **Guides:** no guides home/route exists (see URL table). 26 guides are calendared in §4;
  each must link only to live verified category/job URLs and must not invent salaries, employer
  names or guarantees (AGENTS.md; PLAN §3.4).

---

## 4. 90-day content calendar (13 weeks)

**Cadence (per brief):** fix 5 roles/week · publish a category page only when its §1.3 threshold
is met · 2 guides/week. **"Fix 5" = 5 slug dispositions executed** (rewrite-and-keep completed
with verified copy, **or** retire-to-hidden) — retiring counts, because Jobs Audit §8 default is
retire. Publishing 5 unverified rewrites/week would violate AGENTS.md and is not the plan.
**Owners are coordinator tasks** (no individuals named): `COORD-DATA` (JobsAdmin dispositions,
pay/benefit verification), `COORD-CONTENT` (rewrite copy QA gate), `COORD-SEO` (SEO4 category
implementation + Search Console), `COORD-GUIDES` (guide drafting/QA). Owner (founder) gates:
D10 verified hiring need/pay facts (PLAN §7/§10) — weeks slip if facts don't arrive; the week's
fallback is retire, never publish-unverified.

Week 1-2 also: COORD-SEO confirms `/careers?q=` noindex/canonical approach with SEO4 and the
`/guides/:slug` home; COORD-DATA issues verification checklist for the 43 bespoke roles.

| Wk | Fix 5 roles (disposition) | Category milestone (only at threshold) | 2 guides (candidate-facing, US/UK/CA/IE-aware) | Owner tasks |
|---|---|---|---|---|
| 1 | Duplicate-pair losers + regulated: `back-end-developer` (retire→`backend-developer`), `front-end-web-developer` (retire→`frontend-developer`), `telehealth-physician`, `teleradiologist`, `corporate-counsel` (retire unless licence/employer verified) | None (setup: confirm §1.3 slugs with SEO4) | 1. Before you apply: reading pay, region and hours on a remote listing (US/UK/CA/IE) 2. CV vs résumé for remote roles: UK/IE/CA vs US | COORD-DATA, COORD-GUIDES, COORD-SEO |
| 2 | Senior batch: `actuary`, `ceo-fractional`, `cto-fractional`, `clinical-research-associate`, `cloud-architect` | None | 3. Operational roles: what "remote operations" employers actually mean (no invented employers) 4. Fractional leadership: what the title means before you apply | COORD-DATA, COORD-CONTENT, COORD-GUIDES |
| 3 | Senior batch: `director-of-engineering`, `director-of-remote-operations`, `head-of-growth`, `ml-ai-engineer` (loser→`machine-learning-engineer`), `penetration-tester` | None | 5. Remote engineering applications: portfolio evidence that helps (UK/US) 6. QA tester vs QA engineer: which remote title fits your experience | COORD-DATA, COORD-GUIDES |
| 4 | Senior/Mid: `staff-software-engineer`, `product-manager`, `quant-analyst`, `senior-fullstack-engineer` (loser if `full-stack-developer` kept), `solutions-architect` | Engineering pre-check: count verified Engineering roles (gate wk 6) | 7. Product manager remote applications: evidence, not slogans 8. Analyst roles: business vs data vs financial — choosing your category | COORD-DATA, COORD-CONTENT, COORD-GUIDES |
| 5 | Mid batch: `business-analyst`, `financial-analyst`, `grant-writer`, `instructional-designer`, `medical-coding-specialist` (regulated-check) | None | 9. Remote analyst applications in the UK and Canada: skills evidence 10. Grant writing and instructional design: remote portfolio basics | COORD-DATA, COORD-GUIDES |
| 6 | Mid batch: `operations-analyst`, `paid-ads-ppc-specialist`, `qa-software-tester` (loser→`qa-engineer`), `salesforce-administrator`, `scrum-master-agile-coach` | **Publish `/careers/category/engineering` IF ≥3 verified** (else defer + record why) | 11. Remote QA applications: defect reports and test evidence 12. Salesforce admin remote roles: proving experience without inventing certifications | COORD-SEO, COORD-DATA, COORD-GUIDES |
| 7 | Mid/Entry: `seo-director-manager` (resolve vs `seo-specialist`), `systems-administrator`, `technical-writer`, `ai-data-annotator-labeler` (loser→`data-annotation-specialist`), `captioner-subtitler` | Operations pre-check (gate wk 8) | 13. SEO specialist remote applications: audit evidence samples 14. Technical writing remote applications: portfolio pieces that travel (US/UK) | COORD-DATA, COORD-CONTENT, COORD-GUIDES |
| 8 | Entry batch: `data-entry-clerk` (loser→`data-entry-specialist`), `data-verification-specialist`, `dropshipping-store-manager`, `ecommerce-store-assistant`, `email-support-specialist` | **Publish `/careers/category/operations` IF ≥3 verified** (else defer) | 15. Remote data entry applications (UK/US/CA/IE): accuracy evidence, typing claims 16. E-commerce support remote roles: what the work involves day to day | COORD-SEO, COORD-GUIDES |
| 9 | Entry batch: `general-audio-transcriber` (loser→`transcriptionist`), `general-virtual-assistant` (loser→`virtual-assistant`), `inbound-customer-service-rep`, `lead-generation-assistant` (loser→`lead-generation-specialist`), `online-content-moderator` | Marketing pre-check (gate wk 10) | 17. Remote transcription applications: test-piece and confidentiality basics 18. Virtual assistant remote roles (Canada/UK/US): scope, tools, boundaries | COORD-DATA, COORD-GUIDES |
| 10 | Entry batch: `online-k12-tutor`, `outbound-telemarketer`, `proofreader`, `search-engine-ai-evaluator`, `survey-micro-task-specialist` | **Publish `/careers/category/marketing` IF ≥3 verified** (else defer) | 19. Online tutoring remote applications (IE/UK/US): safeguarding/honesty basics — no invented credentials 20. Proofreading remote work: samples and turnaround honesty | COORD-SEO, COORD-GUIDES |
| 11 | Last templated: `virtual-receptionist`, `chat-support-representative` + bespoke priority fixes (3): `appointment-setter` (bonus wording), department re-bucketing of survivors, `(if applicable)` tool hedges | Support/Data/Finance pre-checks (gates wk 12-13) | 21. Remote customer support applications: written-communication evidence 22. Appointment setting and lead generation: honest expectations, no income claims | COORD-DATA, COORD-CONTENT, COORD-GUIDES |
| 12 | Bespoke verify sprint (5): highest-traffic bespoke first per Search Console COORD-SEO pull — `data-entry-specialist`, `virtual-assistant`, `bookkeeper`, `backend-developer`, `frontend-developer` | **Publish `/careers/category/customer-support` IF ≥3 verified; `/careers/category/data` IF all 3 Data verify** (else defer each) | 23. Remote bookkeeping applications (US/UK/CA/IE): qualifications honesty — never invent licences 24. Backend/frontend remote applications: project evidence over tool lists | COORD-SEO, COORD-DATA, COORD-GUIDES |
| 13 | Bespoke verify sprint (5): `data-analyst`, `data-engineer`, `qa-engineer`, `seo-specialist`, `customer-support-specialist` + quarter review | **Publish `/careers/category/finance` IF all 3 Finance verify** (else defer); record all category counts vs threshold | 25. Data analyst remote applications: sample analysis and privacy basics 26. How SwiftJob applications work: browse → apply → verify email → track (matches real journey, AGENTS.md) | COORD-SEO, COORD-GUIDES |

**Totals:** 52 templated dispositions by end week 11 (5×10 + 2 in week 11 alongside 3 bespoke
priority fixes); 10 bespoke verifications in weeks 12-13 as the priority subset — remaining
bespoke roles stay verify-then-keep on the coordinator checklist and are **not** keyword targets
until verified (§3.2). 26 guides. Up to 6 category launches, each threshold-gated; deferring a
launch is a correct outcome, publishing below threshold is not (PLAN line 265:
"only when each page has ≥3 real roles"; PLAN §10 explicitly excludes "programmatic SEO sprawl"
from the 90 days, line 333).

**Weekly acceptance criteria (coordinator QA gate, PLAN §7 line 263):** real employer/need
recorded or role hidden · verified pay or expectation wording, no invented benefits · role-specific
copy (boilerplate check: no template array survives) · canonical slug kept, loser hidden ·
regulated facts verified or hidden · guide links only to live verified URLs. Any week failing
the gate ships retirements only.

---

## 5. Cannibalisation risks (duplicate-intent slug pairs and clusters)

Jobs Audit §6 flags the two named pairs; script/title inspection extends the same logic to the
full catalogue. **Resolution rule (Jobs Audit §8 rule 4): keep one canonical slug — prefer the
bespoke row — retire/hide the other.** "Senior/Junior" variants may both survive only if their
copy, pay band and verified employer need genuinely differ; identical template copy differing
only in the word Senior is still cannibalisation.

### 5.1 Named pairs (Jobs Audit §6/§8)

| Pair | Shared intent | Canonical (keep) | Retire (default) |
|---|---|---|---|
| `back-end-developer` (T, Mid) vs `backend-developer` (B, Engineering) | "backend developer jobs" / "remote backend developer jobs" | `backend-developer` | `back-end-developer` |
| `front-end-web-developer` (T, Mid) vs `frontend-developer` (B, Engineering) | "frontend developer jobs" / "remote frontend developer jobs" | `frontend-developer` | `front-end-web-developer` |

Note prompt sync passes for both slugs (Jobs Audit §6: 0 drift) — sync proves questions exist,
not that two pages should. When the loser is hidden, its prompt/job sync must be re-checked by
COORD-DATA (hidden roles must not remain in the public fallback catalogue).

### 5.2 Extended pairs/clusters found in titles (same rule applies)

| Cluster | Slugs competing for one intent | Resolution |
|---|---|---|
| ML/AI engineer | `ml-ai-engineer` (T) vs `machine-learning-engineer` (B) | Keep bespoke; retire templated |
| Full-stack / software | `senior-fullstack-engineer` (T), `full-stack-developer` (B), `junior-software-developer` (B), `staff-software-engineer` (T) | Keep at most one bespoke full-stack + junior if copy/pay truly differ; retire templated unless verified senior need with distinct copy |
| QA | `qa-software-tester` (T) vs `qa-engineer` (B) | Keep `qa-engineer`; retire templated |
| SEO | `seo-director-manager` (T) vs `seo-specialist` (B) | Keep bespoke specialist; director-level only if verified distinct hire |
| Data entry | `data-entry-clerk` (T) vs `data-entry-specialist` (B) | Keep specialist; retire clerk |
| Annotation/evaluation | `ai-data-annotator-labeler` (T), `search-engine-ai-evaluator` (T) vs `data-annotation-specialist` (B) | Keep bespoke; retire both templated (revisit evaluator only with verified distinct need) |
| Transcription/captioning | `general-audio-transcriber` (T), `captioner-subtitler` (T) vs `transcriptionist` (B) | Keep `transcriptionist`; captioning survives only as verified distinct rewrite |
| Virtual assistant | `general-virtual-assistant` (T) vs `virtual-assistant` (B) | Keep bespoke; retire templated |
| Lead generation | `lead-generation-assistant` (T) vs `lead-generation-specialist` (B) | Keep bespoke; retire templated |
| Support (6-way) | `chat-support-representative` (T), `email-support-specialist` (T), `inbound-customer-service-rep` (T) vs `customer-support-specialist` (B), `technical-support-representative` (B), `it-support-specialist` (B) | Bespoke three may coexist (customer vs technical vs IT are distinguishable intents with distinct copy); templated three retire unless rewritten into those distinct intents — never three pages for "customer support jobs" |
| Analysts | `business-analyst` (T), `operations-analyst` (T), `financial-analyst` (T) vs `data-analyst` (B) | Bespoke data role canonical for data intent; templated analyst roles survive only as verified distinct rewrites in correct categories |
| Assistants/admin | `virtual-receptionist` (T) vs `executive-assistant` (B), `administrative-coordinator` (B) | Keep bespoke two; templated receptionist retires unless verified distinct need |
| Writing | `grant-writer` (T), `technical-writer` (T), `instructional-designer` (T) vs `content-writer` (B) | Keep content-writer; others only as verified distinct rewrites (grant/technical/instructional are separable intents if copy is real) |
| Architects/leads | `cloud-architect` (T) vs `solutions-architect` (T); `director-of-engineering` (T), `cto-fractional` (T) | All templated Senior — at most verified rewrites survive, each in Engineering category with distinct copy; no pair may share template body |

### 5.3 Department-level cannibalisation

`Marketing` vs `Marketing & Business Operations`; `Operations` vs `Entry-Level & Task` vs
`Administration`; `Senior & Executive`/`Entry-Level & Task` as level buckets. If SEO4 built
category URLs from raw strings, e.g. `/careers/category/marketing` and
`/careers/category/marketing-and-business-operations` would chase overlapping intents with
mis-bucketed members (Jobs Audit §2). §1.3 retires these labels precisely to prevent that.
Category H1/title must also differ from every member job H1 (§URL hierarchy rule).

### 5.4 Facet cannibalisation (`/careers?q=`)

`?q=data+entry`, the Operations category, and `/careers/data-entry-specialist` all match
"data entry jobs" today. Only the last two may be indexed (category = head term, job = apply
intent, §1). `?q=` pages must be excluded from sitemap/internal SEO linking and, per SEO4
confirmation (§4 week 1), canonicalised/noindexed so they neither compete nor dilute.
The hero search box (PLAN line 117) remains a UX feature — it is not an SEO surface.

---

## Appendix — evidence log and method

**Catalogue extraction (2026-12-12):** Node script parsed `jobs.ts` text with
`/slug:\s*"%([^"]+)",\s*title:\s*"([^"]+)",\s*department:\s*"([^"]+)"/g` over the file,
yielding 95 rows; grouped by `department` (20 values, counts matching Jobs Audit Appendix A:
Senior & Executive 18, Entry-Level & Task 19, Marketing & Business Operations 15, Engineering 9,
Operations 7, Marketing 5, Finance 3, Data 3, Human Resources 2, Design 2, Technical Support 2,
Sales 2, singletons Content/Security/Creative/Customer Support/Customer Success/Administration/
Real Estate/Project Management 1 each). First 52 rows = templated set (Entry 19 + Senior 18 +
Mid 15, matching Jobs Audit §3 group slugs); rows 53-95 = bespoke 43. `Job` interface read at
`jobs.ts:10-32` (no company/region/salary/expiry fields — corroborates Jobs Audit §5).

**Routing:** `App.tsx:192` `/careers/:slug`, `:193` `/careers`; search for `category` in
`App.tsx` = 0 matches (category route planned, not live). `CareersPage.tsx:102-103` reads `?q=`.
`JobPage.tsx:327-347` emits JobPosting JSON-LD. No guides/blog route in `App.tsx:175-196`.

**Webfetch attempts:** see §2.1 table (Trends 429 ×2; DuckDuckGo captcha; Google no-results;
Bing identical irrelevant ×3 — discarded; Wikipedia control OK). No volume number is asserted.

**What this report did not do:** edit code/data, deploy, run migrations, send email, touch the
Windows checker, or create the category/guides routes (SEO4/coordinator-owned). Slug
dispositions in §4/§5 are recommendations for COORD-DATA execution via JobsAdmin `isActive`,
consistent with Jobs Audit §8.

## Encoding check

UTF-8 strict decode (Node `TextDecoder` with `fatal: true`) over this file, 2026-12-12 —
**PASS, no BOM**:

```
SEO_KEYWORD_MAP.md: utf8=PASS bom=no bytes=45195 nonAsciiBytes=684
```

Non-ASCII bytes are valid UTF-8 punctuation only (em/en dashes, middle dots in tables).
No Windows-1252/latin1 bytes.
