// Generates public/sitemap.xml for the SwiftJob frontend.
//
// Modes:
// - Live wins (production builds): fetch GET /api/jobs from
//   SWIFTJOB_API_BASE or VITE_API_URL. When that fetch SUCCEEDS with at
//   least one valid job, the live slug set is used AS-IS (live slugs
//   ONLY — never unioned with the static catalogue), so DB-published
//   roles reach Google between deploys and retired/static-only roles
//   are NOT resurrected (V7 P0-4 resurrection fix). When neither env
//   var is set, the production default https://swiftjob.online is used
//   if NODE_ENV=production or CF_PAGES is set.
// - Static/offline fallback (local development): parse
//   src/data/jobs.ts only. Automatic when no API base is configured,
//   and the ONLY fallback when the live fetch fails, times out,
//   returns an unexpected payload, or succeeds with ZERO valid jobs
//   (an empty live response is treated as a broken/unpopulated API,
//   not as authoritative proof that no roles exist — fall back to the
//   static catalogue with a warning and still exit 0), so the
//   prebuild hook never breaks an offline build. Force with
//   SWIFTJOB_API_BASE=off. The static catalogue is never merged into
//   a successful non-empty live response. Empty-DB divergence (by
//   design): this generator falls back to static on empty live data,
//   while the API sitemap emits a core-only 200 on an empty DB.
// Category URLs: /careers/category/<slug> is emitted for every
// department with >= MIN_ROLES_PER_CATEGORY jobs in the SELECTED set
// (live set when live succeeds, static counts in fallback), with
// <lastmod> = newest postedDate in that department. This mirrors
// CategoryLanding's threshold so no thin/empty category page is
// advertised, and the API sitemap (workers-api /api/sitemap.xml)
// applies the same rule.
//
// Env values may be an origin (https://swiftjob.online), an API base
// (https://example.com/api), a full jobs endpoint (…/api/jobs), or
// empty (same-origin). Surrounding quotes are stripped.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const SITE_BASE = "https://swiftjob.online";
const DEFAULT_API_BASE = "https://swiftjob.online";
// Public, indexable-only core routes. /login is auth (noindex + robots
// disallow) and /legal has no route (legal pages are /privacy and /terms).
const CORE_URLS = ["/", "/careers", "/for-employers", "/privacy", "/terms"];
const FETCH_TIMEOUT_MS = 8000;
const DISABLED_VALUES = new Set(["off", "none", "static"]);
// Matches MIN_ROLES_PER_CATEGORY in src/pages/CategoryLanding.tsx: a
// category page only presents as a listing at >= this many roles.
const MIN_ROLES_PER_CATEGORY = 3;

function cleanEnvValue(value) {
  if (typeof value !== "string") return "";
  let cleaned = value.trim();
  while (
    cleaned.length >= 2 &&
    ((cleaned.startsWith('"') && cleaned.endsWith('"')) ||
      (cleaned.startsWith("'") && cleaned.endsWith("'")))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}

function resolveApiBase() {
  const explicit =
    cleanEnvValue(process.env.SWIFTJOB_API_BASE) ||
    cleanEnvValue(process.env.VITE_API_URL);
  if (explicit) {
    return DISABLED_VALUES.has(explicit.toLowerCase()) ? null : explicit;
  }
  const isProductionBuild =
    process.env.NODE_ENV === "production" || Boolean(process.env.CF_PAGES);
  return isProductionBuild ? DEFAULT_API_BASE : null;
}

function jobsEndpoint(apiBase) {
  const base = apiBase.replace(/\/+$/, "");
  if (base.endsWith("/api/jobs")) return base;
  if (base.endsWith("/api")) return `${base}/jobs`;
  return `${base}/api/jobs`;
}

// Keep in sync with lastmodFor in workers-api/src/index.ts (API sitemap
// handler): parse with Date and emit the UTC ISO date slice, so invalid
// and offset-datetime inputs are handled identically on both sides
// (e.g. 2026-12-01T01:00+05:00 -> 2026-11-30, 2026-02-31 -> 2026-03-03).
function toLastmod(value) {
  if (typeof value !== "string") return null;
  const posted = new Date(value);
  return Number.isNaN(posted.getTime())
    ? null
    : posted.toISOString().slice(0, 10);
}

// Canonical department slug. Replicates slugifyDepartment in
// src/pages/CategoryLanding.tsx:41-47 (identical to slugify in
// workers-api/src/services/jobs.ts) — do not invent a second mapping,
// e.g. "Senior & Executive" -> "senior-executive".
function slugifyDepartment(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseStaticJobs(source) {
  const slugPattern = /^\s*slug:\s*["']([^"']+)["']/gm;
  const matches = [...source.matchAll(slugPattern)];
  const jobs = new Map();
  matches.forEach((match, index) => {
    const start = match.index ?? 0;
    const end =
      index + 1 < matches.length
        ? (matches[index + 1].index ?? source.length)
        : source.length;
    const block = source.slice(start, end);
    const posted = block.match(/postedDate:\s*["']([^"']+)["']/);
    const dept = block.match(/department:\s*["']([^"']+)["']/);
    const slug = match[1].trim();
    if (slug && !jobs.has(slug)) {
      jobs.set(slug, {
        lastmod: toLastmod(posted ? posted[1] : ""),
        department: dept ? dept[1].trim() || null : null,
      });
    }
  });
  return jobs;
}

async function fetchLiveJobs(apiBase) {
  const endpoint = jobsEndpoint(apiBase);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(endpoint, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      throw new Error(`GET ${endpoint} responded ${response.status}`);
    }
    const data = await response.json();
    // A payload that is neither a job array nor { jobs: [...] } is not
    // a successful live response: throw so the caller falls back to
    // the static catalogue instead of treating it as "0 live jobs".
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data && data.jobs)
        ? data.jobs
        : null;
    if (!list) {
      throw new Error(
        `GET ${endpoint} returned an unexpected payload (expected a job array or { jobs: [...] })`,
      );
    }
    const jobs = new Map();
    for (const job of list) {
      if (!job || typeof job.slug !== "string") continue;
      if (job.isActive === false) continue;
      const slug = job.slug.trim();
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) continue;
      jobs.set(slug, {
        lastmod: toLastmod(
          typeof job.postedDate === "string" ? job.postedDate : "",
        ),
        department:
          typeof job.department === "string" && job.department.trim()
            ? job.department.trim()
            : null,
      });
    }
    return jobs;
  } finally {
    clearTimeout(timer);
  }
}

const apiBase = resolveApiBase();

let staticJobs = new Map();
try {
  const source = await readFile(path.join(root, "src/data/jobs.ts"), "utf8");
  staticJobs = parseStaticJobs(source);
} catch (error) {
  if (!apiBase) throw error;
  console.warn(
    `Sitemap: could not read static jobs.ts (${error.message}); relying on live API.`,
  );
}

// Resurrection fix (V7 P0-4): a successful non-empty live fetch wins
// AS-IS. selectedJobs starts as the static map (the failure/offline/
// empty-live fallback) and is REPLACED by the live map on success — it
// is never unioned. A static-only slug (retired/inactive in the DB)
// therefore drops out of the sitemap instead of being resurrected
// forever. The static map contributes only <lastmod>/department
// fallbacks for a slug that is present in BOTH sets; it never decides
// slug inclusion.
let selectedJobs = staticJobs;
if (apiBase) {
  try {
    const liveJobs = await fetchLiveJobs(apiBase);
    if (liveJobs.size === 0) {
      // Empty-live decision: a fetch that succeeds with 0 valid jobs is
      // treated like a failed fetch (broken/unpopulated API), NOT as an
      // authoritative "no roles exist". Fall back to the static
      // catalogue with a warning and exit 0 instead of refusing to
      // publish. (If the static catalogue is also empty, the size check
      // below still throws.)
      selectedJobs = staticJobs;
      console.warn(
        `Sitemap: live fetch succeeded but returned 0 valid jobs from ${jobsEndpoint(apiBase)}; falling back to static catalogue (${staticJobs.size} jobs) only.`,
      );
    } else {
      selectedJobs = new Map();
      for (const [slug, liveJob] of liveJobs) {
        const staticJob = staticJobs.get(slug);
        selectedJobs.set(slug, {
          lastmod: liveJob.lastmod ?? staticJob?.lastmod ?? null,
          // Live department wins; the static department is only a
          // fallback for a slug present in BOTH sets (it never decides
          // slug inclusion — the slug is already in via the live set).
          department: liveJob.department ?? staticJob?.department ?? null,
        });
      }
      console.log(
        `Sitemap: fetched ${liveJobs.size} live jobs from ${jobsEndpoint(apiBase)}; using live slugs only (static catalogue of ${staticJobs.size} jobs is fallback-only, not merged).`,
      );
    }
  } catch (error) {
    selectedJobs = staticJobs;
    console.warn(
      `Sitemap: live fetch failed (${error.message}); using static fallback only.`,
    );
  }
} else {
  console.log(
    "Sitemap: static mode (no API base configured); using src/data/jobs.ts only.",
  );
}

if (selectedJobs.size === 0) {
  throw new Error(
    "Sitemap: no jobs found in static catalogue or live API; refusing to publish a sitemap with no job URLs.",
  );
}

const escapeXml = (value) =>
  value.replace(/[<>&'"]/g, (character) =>
    ({
      "<": "&lt;",
      ">": "&gt;",
      "&": "&amp;",
      "'": "&apos;",
      '"': "&quot;",
    })[character],
  );

// Category URLs from the SELECTED set (live when live succeeded and
// non-empty, static in fallback): group by canonical department slug,
// keep only departments clearing MIN_ROLES_PER_CATEGORY, <lastmod> =
// newest postedDate in the department. Sorted by slug for a stable,
// deterministic sitemap.
function buildCategoryEntries(jobs) {
  const bySlug = new Map();
  for (const { department, lastmod } of jobs.values()) {
    if (!department) continue;
    const slug = slugifyDepartment(department);
    if (!slug) continue;
    const entry = bySlug.get(slug) ?? { count: 0, lastmod: null };
    entry.count += 1;
    if (lastmod && (!entry.lastmod || lastmod > entry.lastmod)) {
      entry.lastmod = lastmod;
    }
    bySlug.set(slug, entry);
  }
  return [...bySlug.entries()]
    .filter(([, entry]) => entry.count >= MIN_ROLES_PER_CATEGORY)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([slug, entry]) => ({
      loc: `${SITE_BASE}/careers/category/${slug}`,
      lastmod: entry.lastmod,
    }));
}

const categoryEntries = buildCategoryEntries(selectedJobs);
const jobEntries = [...selectedJobs.entries()].map(([slug, job]) => ({
  loc: `${SITE_BASE}/careers/${slug}`,
  lastmod: job.lastmod,
}));
const entries = [
  ...CORE_URLS.map((url) => ({ loc: `${SITE_BASE}${url}`, lastmod: null })),
  ...jobEntries,
  ...categoryEntries,
];

const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries
  .map(
    (entry) =>
      `  <url><loc>${escapeXml(entry.loc)}</loc>${entry.lastmod ? `<lastmod>${escapeXml(entry.lastmod)}</lastmod>` : ""}</url>`,
  )
  .join("\n")}\n</urlset>\n`;
await writeFile(path.join(root, "public/sitemap.xml"), xml, "utf8");
console.log(
  `Generated sitemap with ${entries.length} URLs (${CORE_URLS.length} core, ${jobEntries.length} jobs, ${categoryEntries.length} categories)`,
);
