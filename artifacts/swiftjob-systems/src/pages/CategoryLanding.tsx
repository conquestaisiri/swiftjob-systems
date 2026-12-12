import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import {
  AlertCircle,
  ArrowUpRight,
  Briefcase,
  Clock,
  Loader2,
  MapPin,
  Search,
  Users,
} from "lucide-react";
import { SiteLayout } from "@/components/site/SiteLayout";
import {
  DEPARTMENTS,
  EXPERIENCE_LEVELS,
  type Job,
} from "@/data/jobs";
import { fetchJobs } from "@/lib/jobsApi";
import { CAREERS_EMAIL } from "@/lib/contact";
import { parseDateOnly } from "@/lib/utils";

/**
 * Programmatic category landing page (PLAN §7): a category page may only
 * present itself as a jobs listing when it has at least this many real,
 * currently listed roles. Below the threshold we render an honest empty
 * state instead of thin programmatic content.
 */
export const MIN_ROLES_PER_CATEGORY = 3;

/** Canonical site origin, matching SiteLayout's canonical URL base. */
const SITE_BASE = "https://swiftjob.online";

/**
 * Canonical department slug. Matches the slugify already used for jobs in
 * `workers-api/src/services/jobs.ts` and `Admin/JobsAdmin.tsx`, e.g.
 * "Senior & Executive" -> "senior-executive",
 * "Entry-Level & Task" -> "entry-level-task".
 * Coordinators building links to this page should use this mapping.
 */
export function slugifyDepartment(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Accept both the canonical slug and the "&" -> "and" spelling
 * (e.g. "senior-and-executive") so links built either way resolve.
 */
function departmentSlugVariants(department: string): string[] {
  return [
    ...new Set([
      slugifyDepartment(department),
      slugifyDepartment(department.replace(/&/g, " and ")),
    ]),
  ];
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function humanizeSlug(slug: string): string {
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function formatDate(iso: string) {
  // Same treatment as CareersPage: parse date-only values at local midnight.
  const d = parseDateOnly(iso);
  if (Number.isNaN(d.getTime())) return "Date unavailable";
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const diffDays = Math.floor(
    (now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24),
  );
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 14) return "1 week ago";
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  const months = Math.floor(diffDays / 30);
  return `${months} month${months === 1 ? "" : "s"} ago`;
}

// Minimal duplicate of the CareersPage JobCard markup (same classes), with
// the referral code passed through from the category page URL.
function CategoryJobCard({
  job,
  referralCode,
}: {
  job: Job;
  referralCode: string | null;
}) {
  return (
    <Link
      href={`/careers/${job.slug}${referralCode ? `?ref=${encodeURIComponent(referralCode)}` : ""}`}
      className="job-card"
      data-testid={`job-card-${job.slug}`}
      aria-label={`View ${job.title} position`}
    >
      <div className="job-card-header">
        <div>
          <span className="job-card-dept">{job.department}</span>
          <h3 className="job-card-title">{job.title}</h3>
        </div>
        <span className="job-card-arrow">
          <ArrowUpRight size={18} />
        </span>
      </div>

      <p className="job-card-summary">{job.summary}</p>

      <div className="job-card-tags">
        <span className="job-tag job-tag-remote">
          <MapPin size={11} /> {job.workArrangement}
        </span>
        <span className="job-tag">
          <Briefcase size={11} /> {job.employmentType}
        </span>
        <span className="job-tag">
          <Users size={11} /> {job.experienceLevel}
        </span>
        <span className="job-tag">
          <Clock size={11} /> {job.experience}
        </span>
      </div>

      <div className="job-card-footer">
        <span className="job-card-comp">{job.compensation}</span>
        <span className="job-card-date">
          Posted {formatDate(job.postedDate)}
        </span>
      </div>

      <div className="job-card-cta">
        View Position <ArrowUpRight size={14} />
      </div>
    </Link>
  );
}

// Intro copy is composed ONLY from titles/levels actually present in the
// filtered roles — no invented department description (AGENTS.md).
function buildIntro(jobs: Job[], displayName: string): string {
  const titles = jobs.slice(0, 3).map((job) => job.title);
  const titlesText =
    titles.length > 1
      ? `${titles.slice(0, -1).join(", ")} and ${titles[titles.length - 1]}`
      : (titles[0] ?? "");
  const moreCount = jobs.length - titles.length;
  const levelCounts = EXPERIENCE_LEVELS.map((level) => ({
    level,
    count: jobs.filter((job) => job.experienceLevel === level).length,
  })).filter(({ count }) => count > 0);
  const levelsText = levelCounts
    .map(({ level, count }) => `${count} ${level.toLowerCase()}`)
    .join(", ");

  return `SwiftJob currently lists ${jobs.length} open ${displayName} roles, including ${titlesText}${moreCount > 0 ? ` and ${moreCount} more` : ""}. By level: ${levelsText}. Open a listing below to see its responsibilities, requirements, working hours and compensation before you apply.`;
}

// Factual Q&As taken from the existing CareersPage candidate FAQ / hiring
// process copy — no new promises.
const CATEGORY_FAQS: ReadonlyArray<readonly [string, string]> = [
  [
    "Is applying for these roles free?",
    "Yes. Applying, the technical check, any role assessment, and onboarding are free for candidates. SwiftJob is paid by the companies we staff. We will never ask you for money at any stage.",
  ],
  [
    "How do I apply?",
    "Open a role below, check its responsibilities, requirements, working hours and compensation, then submit the application on that listing. You can apply before creating an account. Afterwards your candidate portal shows your application status — our team aims to review applications within 2–3 business days and emails you when there is an update.",
  ],
  [
    "What is the technical check?",
    "Every application includes a required technology check for your connection, browser, and computer setup. The technical check is separate from a role assessment: any required role assessment is unlocked only after the recruitment team advances your application.",
  ],
];

export interface CategoryLandingPageProps {
  /**
   * Optional department slug override. When this page is mounted as a
   * wouter <Route component={...}>, wouter passes the matched params as
   * props automatically; otherwise the slug is read via useParams().
   */
  department?: string;
  /** wouter Route-injected props (params come through useParams instead). */
  params?: Record<string, string | undefined>;
  [key: string]: unknown;
}

export function CategoryLandingPage(props: unknown = {}) {
  const params = useParams<Record<string, string>>();
  const departmentProp = (props as CategoryLandingPageProps | null)?.department;
  const rawDepartment =
    departmentProp ?? params.department ?? params.category ?? params.slug ?? "";
  const decodedDepartment = decodeSegment(rawDepartment);
  const departmentSlug = slugifyDepartment(decodedDepartment);

  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const referralCode = new URLSearchParams(window.location.search).get("ref");
  const careersHref = referralCode
    ? `/careers?ref=${encodeURIComponent(referralCode)}`
    : "/careers";

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError("");
    fetchJobs()
      .then((data) => {
        if (!cancelled) setJobs(data);
      })
      .catch(() => {
        if (!cancelled)
          setLoadError(
            "We could not load the positions right now. Please try again shortly.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredJobs = useMemo(() => {
    if (!departmentSlug) return [];
    return jobs.filter((job) =>
      departmentSlugVariants(job.department).includes(departmentSlug),
    );
  }, [jobs, departmentSlug]);

  const displayName =
    filteredJobs[0]?.department ??
    DEPARTMENTS.find((department) =>
      departmentSlugVariants(department).includes(departmentSlug),
    ) ??
    (humanizeSlug(decodedDepartment) || "Open");

  const hasEnoughRoles = filteredJobs.length >= MIN_ROLES_PER_CATEGORY;

  // Canonical category slug for structured-data URLs (e.g. the "&" form
  // "Senior & Executive" -> "senior-executive"). Falls back to the
  // slugified URL segment when no display name could be resolved.
  const canonicalCategorySlug =
    slugifyDepartment(displayName) || departmentSlug;

  // Related categories: every OTHER department in the same fetched
  // jobs list that itself clears the MIN_ROLES_PER_CATEGORY threshold
  // (so every linked category is a real listing page, not a thin
  // programmatic page). Computed from the same fetch — no extra
  // request and no static-catalogue departments with no live roles.
  const relatedDepartments = useMemo(() => {
    const counts = new Map<string, number>();
    for (const job of jobs) {
      const department =
        typeof job.department === "string" ? job.department.trim() : "";
      if (!department) continue;
      counts.set(department, (counts.get(department) ?? 0) + 1);
    }
    return [...counts.entries()]
      .filter(([, count]) => count >= MIN_ROLES_PER_CATEGORY)
      .filter(
        ([department]) =>
          !departmentSlugVariants(department).includes(departmentSlug),
      )
      .map(([department, count]) => ({
        department,
        slug: slugifyDepartment(department),
        count,
      }))
      .filter(({ slug }) => slug.length > 0)
      .sort(
        (a, b) => b.count - a.count || a.department.localeCompare(b.department),
      );
  }, [jobs, departmentSlug]);

  // BreadcrumbList JSON-LD (Home > Careers > Category), injected like
  // JobPage's JobPosting script: replace any stale script by id, clean
  // up on unmount / department change. URLs are canonical (no ?ref=).
  useEffect(() => {
    const itemListElement: Array<Record<string, string | number>> = [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_BASE}/` },
      {
        "@type": "ListItem",
        position: 2,
        name: "Careers",
        item: `${SITE_BASE}/careers`,
      },
    ];
    if (canonicalCategorySlug) {
      itemListElement.push({
        "@type": "ListItem",
        position: 3,
        name: `${displayName || "Open"} remote jobs`,
        item: `${SITE_BASE}/careers/category/${encodeURIComponent(canonicalCategorySlug)}`,
      });
    }
    const data = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement,
    };
    document.getElementById("category-breadcrumb-jsonld")?.remove();
    const script = document.createElement("script");
    script.id = "category-breadcrumb-jsonld";
    script.type = "application/ld+json";
    script.textContent = JSON.stringify(data).replace(/</g, "\\u003c");
    document.head.appendChild(script);
    return () => {
      script.remove();
    };
  }, [displayName, canonicalCategorySlug]);

  const pageTitle = `${displayName || "Open"} remote jobs — SwiftJob`;
  const pageDescription = loading
    ? `Browse open ${displayName} remote jobs on SwiftJob. Free for candidates: we never ask candidates for money at any stage.`
    : hasEnoughRoles
      ? `Browse ${filteredJobs.length} open ${displayName} remote jobs on SwiftJob, including ${filteredJobs
          .slice(0, 2)
          .map((job) => job.title)
          .join(" and ")}. Free for candidates, with clear requirements, working hours and compensation on every listing.`
      : `${displayName} remote jobs on SwiftJob — new roles are added regularly. Browse all open remote positions and apply free for candidates.`;

  return (
    <SiteLayout title={pageTitle} description={pageDescription}>
      {/* Hero */}
      <section className="careers-hero section-dark">
        <div className="container">
          <nav
            aria-label="Breadcrumb"
            style={{ marginBottom: 18, fontSize: "0.85rem", opacity: 0.85 }}
          >
            <Link href="/" style={{ color: "inherit" }}>
              Home
            </Link>{" "}
            <span aria-hidden="true">/</span>{" "}
            <Link href={careersHref} style={{ color: "inherit" }}>
              Careers
            </Link>{" "}
            <span aria-hidden="true">/</span>{" "}
            <span aria-current="page">{displayName} remote jobs</span>
          </nav>
          <div
            className="section-kicker light-eyebrow reveal"
            style={{ marginBottom: "20px" }}
          >
            <span className="eyebrow-line" />
            OPEN POSITIONS
          </div>
          <h1 className="careers-hero-title reveal">
            {displayName} remote jobs
          </h1>
          <p className="careers-hero-sub reveal">
            {loading
              ? `Loading open ${displayName} roles…`
              : hasEnoughRoles
                ? buildIntro(filteredJobs, displayName)
                : `No open ${displayName} roles are listed right now. Browse all open remote positions below — new roles are added regularly.`}
          </p>
          {!loading && hasEnoughRoles && (
            <div className="careers-hero-stats reveal">
              <span>
                <strong>{filteredJobs.length}</strong> open positions
              </span>
              <span className="stat-sep">·</span>
              <span>
                <strong>Free</strong> to apply
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Results / honest empty state */}
      <div className="careers-results-section">
        <div className="container">
          {loading ? (
            <div className="no-results">
              <Loader2 size={40} className="spin" />
              <h3>Loading positions…</h3>
              <p>Fetching the latest openings.</p>
            </div>
          ) : loadError ? (
            <div className="no-results">
              <AlertCircle size={40} />
              <h3>Something went wrong</h3>
              <p>{loadError}</p>
              <Link href={careersHref} className="button button-blue">
                Browse all jobs <ArrowUpRight size={16} />
              </Link>
            </div>
          ) : hasEnoughRoles ? (
            <>
              <div className="careers-results-header">
                <span className="results-count">
                  <strong>{filteredJobs.length}</strong> position
                  {filteredJobs.length !== 1 ? "s" : ""} found
                </span>
              </div>
              <div className="jobs-grid">
                {filteredJobs.map((job) => (
                  <CategoryJobCard
                    key={job.slug}
                    job={job}
                    referralCode={referralCode}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="no-results">
              <Search size={40} />
              <h3>New roles are added regularly</h3>
              <p>
                There are currently fewer than {MIN_ROLES_PER_CATEGORY} open{" "}
                {displayName} roles, so we are not listing this category right
                now. Browse all open remote positions instead — new roles are
                added regularly.
              </p>
              <Link href={careersHref} className="button button-blue">
                Browse all jobs <ArrowUpRight size={16} />
              </Link>
              <p style={{ marginTop: 18 }}>
                Want to be considered for future {displayName} roles? There is
                no email-alert form on this page. You can email your CV to{" "}
                <a href={`mailto:${CAREERS_EMAIL}`}>{CAREERS_EMAIL}</a> and we
                will reach out when something fits.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Related categories: other departments with >= MIN_ROLES_PER_CATEGORY
          open roles in the same fetched jobs list. Rendered even when this
          category is below threshold, so a thin category still links onward
          to real listing pages instead of dead-ending. */}
      {!loading && !loadError && relatedDepartments.length > 0 && (
        <section className="careers-faq" aria-labelledby="related-categories-heading">
          <div className="container">
            <div className="section-kicker" style={{ marginBottom: 14 }}>
              <span className="eyebrow-line" />
              RELATED CATEGORIES
            </div>
            <h2
              id="related-categories-heading"
              style={{
                fontSize: "1.6rem",
                letterSpacing: "-0.02em",
                marginBottom: 6,
              }}
            >
              Other open categories
            </h2>
            <nav aria-label="Related categories">
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 10,
                  marginTop: 16,
                }}
              >
                {relatedDepartments.map(({ department, slug, count }) => (
                  <Link
                    key={slug}
                    href={`/careers/category/${slug}${referralCode ? `?ref=${encodeURIComponent(referralCode)}` : ""}`}
                    className="job-tag"
                    style={{
                      fontSize: 12,
                      padding: "8px 12px",
                      textDecoration: "none",
                    }}
                    aria-label={`Browse ${count} open ${department} remote jobs`}
                  >
                    {department} ({count}) <ArrowUpRight size={12} />
                  </Link>
                ))}
              </div>
            </nav>
          </div>
        </section>
      )}

      {hasEnoughRoles && !loading && !loadError && (
        <>
          {/* Candidate FAQ */}
          <section className="careers-faq">
            <div className="container" style={{ maxWidth: 860 }}>
              <div className="section-kicker" style={{ marginBottom: 14 }}>
                <span className="eyebrow-line" />
                BEFORE YOU APPLY
              </div>
              <h2
                style={{
                  fontSize: "1.6rem",
                  letterSpacing: "-0.02em",
                  marginBottom: 22,
                }}
              >
                Straight answers to fair questions.
              </h2>
              <div className="careers-faq-grid">
                {CATEGORY_FAQS.map(([question, answer]) => (
                  <div className="careers-faq-item" key={question}>
                    <strong>{question}</strong>
                    <p>{answer}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* CTA Banner */}
          <section className="careers-cta-band section-dark">
            <div className="container careers-cta-inner">
              <div>
                <div
                  className="section-kicker light-eyebrow"
                  style={{ marginBottom: 16 }}
                >
                  LOOKING FOR SOMETHING ELSE?
                </div>
                <h2 className="careers-cta-heading">Browse all remote jobs.</h2>
                <p className="careers-cta-sub">
                  See every open position across all departments, with clear
                  requirements, working hours and compensation on each listing.
                </p>
              </div>
              <Link href={careersHref} className="button button-mint">
                Browse all jobs <ArrowUpRight size={17} />
              </Link>
            </div>
          </section>
        </>
      )}
    </SiteLayout>
  );
}

export default CategoryLandingPage;
