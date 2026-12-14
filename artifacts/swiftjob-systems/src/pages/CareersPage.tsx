import { useState, useMemo, useEffect } from "react";
import { Link } from "wouter";
import {
  Search,
  MapPin,
  Briefcase,
  Clock,
  ArrowUpRight,
  ChevronDown,
  Users,
  SlidersHorizontal,
  X,
  Loader2,
  AlertCircle,
  Bookmark,
} from "lucide-react";
import { SiteLayout } from "@/components/site/SiteLayout";
import {
  EXPERIENCE_LEVELS,
  EMPLOYMENT_TYPES,
  WORK_ARRANGEMENTS,
  type Job,
} from "@/data/jobs";
import { fetchJobs } from "@/lib/jobsApi";
import { translate, type TranslationKey } from "@/lib/i18n";
import { getStoredLanguage, LOCALE_CHANGE_EVENT } from "@/lib/locale";
import { parseDateOnly } from "@/lib/utils";
import { CAREERS_EMAIL } from "@/lib/contact";
import { trackClientEvent } from "@/lib/tracking";
import { SavedJobsButton } from "@/components/SavedJobsButton";
import {
  isSaved,
  loadSavedJobs,
  subscribeSavedJobs,
} from "@/lib/savedJobs";

function formatDate(iso: string) {
  // postedDate is date-only; parse at LOCAL midnight so timezones don't turn
  // "today" into "yesterday" (same treatment as the job detail sidebar).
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

function JobCard({ job, lang }: { job: Job; lang: string }) {
  const referralCode = new URLSearchParams(window.location.search).get("ref");
  const tx = (key: TranslationKey) => translate(lang, key);
  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        height: "100%",
      }}
    >
      <Link
        href={`/careers/${job.slug}${referralCode ? `?ref=${encodeURIComponent(referralCode)}` : ""}`}
        className="job-card"
        aria-label={`View ${job.title} position`}
        data-testid={`job-card-${job.slug}`}
        style={{ flex: 1, height: "100%", boxSizing: "border-box" }}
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
          {tx("careers.viewPosition")} <ArrowUpRight size={14} />
        </div>
      </Link>
      <div
        style={{
          position: "absolute",
          right: 24,
          bottom: 15,
          display: "flex",
          justifyContent: "flex-end",
        }}
      >
        <SavedJobsButton slug={job.slug} title={job.title} />
      </div>
    </div>
  );
}

export function CareersPage() {
  const [lang, setLang] = useState<string>(() => getStoredLanguage());
  useEffect(() => {
    const sync = () => setLang(getStoredLanguage());
    window.addEventListener(LOCALE_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(LOCALE_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const tx = (key: TranslationKey) => translate(lang, key);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState(
    () => new URLSearchParams(window.location.search).get("q") ?? "",
  );
  const [department, setDepartment] = useState("");
  const [employmentType, setEmploymentType] = useState("");
  const [experienceLevel, setExperienceLevel] = useState("");
  const [workArrangement, setWorkArrangement] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [savedSlugs, setSavedSlugs] = useState<ReadonlySet<string>>(
    () => new Set(loadSavedJobs().map((job) => job.slug)),
  );

  useEffect(
    () =>
      subscribeSavedJobs((jobs) => {
        setSavedSlugs(new Set(jobs.map((job) => job.slug)));
      }),
    [],
  );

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

  const departments = useMemo(
    () => [...new Set(jobs.map((j) => j.department))].sort(),
    [jobs],
  );

  const filtered = useMemo(() => {
    return jobs.filter((job) => {
      const q = query.toLowerCase();
      if (
        q &&
        !job.title.toLowerCase().includes(q) &&
        !job.department.toLowerCase().includes(q) &&
        !job.summary.toLowerCase().includes(q)
      )
        return false;
      if (department && job.department !== department) return false;
      if (employmentType && job.employmentType !== employmentType) return false;
      if (experienceLevel && job.experienceLevel !== experienceLevel)
        return false;
      if (workArrangement && job.workArrangement !== workArrangement)
        return false;
      if (savedOnly && !isSaved(job.slug)) return false;
      return true;
    });
  }, [
    query,
    department,
    employmentType,
    experienceLevel,
    workArrangement,
    savedOnly,
    // Re-runs the isSaved() checks above whenever saves change.
    savedSlugs,
    jobs,
  ]);

  const clearFilters = () => {
    setQuery("");
    setDepartment("");
    setEmploymentType("");
    setExperienceLevel("");
    setWorkArrangement("");
    setSavedOnly(false);
  };

  const hasActiveFilters =
    query ||
    department ||
    employmentType ||
    experienceLevel ||
    workArrangement ||
    savedOnly;

  // First-party job_search, debounced. Skips mount with no active search and
  // any state reached before jobs finish loading; only query length is sent.
  useEffect(() => {
    if (loading) return;
    const queryLength = query.trim().length;
    const filters: string[] = [];
    if (queryLength > 0) filters.push("query");
    if (department) filters.push("department");
    if (employmentType) filters.push("employmentType");
    if (experienceLevel) filters.push("experienceLevel");
    if (workArrangement) filters.push("workArrangement");
    if (savedOnly) filters.push("savedOnly");
    if (filters.length === 0) return;
    const timer = window.setTimeout(() => {
      trackClientEvent("job_search", {
        properties: { queryLength, filters },
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [
    query,
    department,
    employmentType,
    experienceLevel,
    workArrangement,
    savedOnly,
    loading,
  ]);

  return (
    <SiteLayout
      title="Remote Careers — SwiftJob"
      description="Explore open remote roles on SwiftJob across customer support, virtual assistance, data, IT, finance, and marketing — each listing states its hours, arrangement, and pay."
    >
      {/* Hero */}
      <section className="careers-hero section-dark">
        <div className="container">
          <div
            className="section-kicker light-eyebrow reveal"
            style={{ marginBottom: "20px" }}
          >
            <span className="eyebrow-line" />
            OPEN POSITIONS
          </div>
          <h1 className="careers-hero-title reveal">
            {tx("careers.titleA")}
            <br />
            <em>{tx("careers.titleB")}</em>
          </h1>
          <p className="careers-hero-sub reveal">{tx("careers.sub")}</p>
          <div className="careers-hero-stats reveal">
            <span>
              <strong>{jobs.length}</strong> open positions
            </span>
            <span className="stat-sep">·</span>
            <span>
              <strong>100%</strong> remote
            </span>
            <span className="stat-sep">·</span>
            <span>
              <strong>Remote</strong> across time zones
            </span>
          </div>
        </div>
        <div
          className="careers-hero-people"
          aria-label="Remote professionals at work"
        >
          <figure>
            <img
              src="/careers-hero-support.jpg"
              alt="Remote customer support professional working from home with a headset"
            />
          </figure>
          <figure>
            <img
              src="/careers-hero-home-call.jpg"
              alt="Professional working remotely from home during a video call"
            />
          </figure>
          <figure>
            <img
              src="/careers-hero-team-call.jpg"
              alt="Laptop showing a remote team video call in a home office"
            />
          </figure>
          <span className="careers-hero-people-note">
            Remote roles.
            <br />
            <strong>One standard of care.</strong>
          </span>
        </div>
      </section>

      {/* Search + Filters */}
      <div className="careers-controls-bar">
        <div className="container">
          <div className="careers-search-row">
            <div className="careers-search-wrap">
              <Search size={17} className="search-icon" />
              <input
                type="search"
                placeholder={tx("careers.searchPlaceholder")}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                }}
                className="careers-search"
                aria-label={tx("careers.searchPlaceholder")}
              />
              {query && (
                <button
                  className="search-clear"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <button
              className={`filters-toggle ${filtersOpen ? "active" : ""}`}
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen(!filtersOpen)}
            >
              <SlidersHorizontal size={15} /> {tx("careers.filters")}
              {hasActiveFilters && <span className="filter-badge" />}
            </button>
            <button
              type="button"
              className={`filters-toggle ${savedOnly ? "active" : ""}`}
              onClick={() => {
                setSavedOnly((value) => !value);
              }}
              aria-pressed={savedOnly}
              data-testid="saved-only-toggle"
            >
              <Bookmark size={15} aria-hidden="true" /> {tx("careers.savedOnly")}
            </button>
          </div>

          {filtersOpen && (
            <div className="careers-filters">
              <div className="filter-group">
                <label htmlFor="careers-department">
                  Department
                  <ChevronDown size={13} />
                </label>
                <select
                  id="careers-department"
                  value={department}
                  onChange={(e) => {
                    setDepartment(e.target.value);
                  }}
                >
                  <option value="">All departments</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div className="filter-group">
                <label htmlFor="careers-employment-type">
                  Employment type
                  <ChevronDown size={13} />
                </label>
                <select
                  id="careers-employment-type"
                  value={employmentType}
                  onChange={(e) => {
                    setEmploymentType(e.target.value);
                  }}
                >
                  <option value="">All types</option>
                  {EMPLOYMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="filter-group">
                <label htmlFor="careers-experience-level">
                  Experience level
                  <ChevronDown size={13} />
                </label>
                <select
                  id="careers-experience-level"
                  value={experienceLevel}
                  onChange={(e) => {
                    setExperienceLevel(e.target.value);
                  }}
                >
                  <option value="">All levels</option>
                  {EXPERIENCE_LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div className="filter-group">
                <label htmlFor="careers-work-arrangement">
                  Work arrangement
                  <ChevronDown size={13} />
                </label>
                <select
                  id="careers-work-arrangement"
                  value={workArrangement}
                  onChange={(e) => {
                    setWorkArrangement(e.target.value);
                  }}
                >
                  <option value="">All arrangements</option>
                  {WORK_ARRANGEMENTS.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>
              {hasActiveFilters && (
                <button className="clear-filters-btn" onClick={clearFilters}>
                  <X size={13} /> {tx("careers.clearFilters")}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Results */}
      <div className="careers-results-section">
        <div className="container">
          {loading ? (
            <div className="no-results">
              <Loader2 size={40} className="spin" />
              <h3>{tx("careers.loading")}</h3>
              <p>Fetching the latest openings.</p>
            </div>
          ) : loadError ? (
            <div className="no-results">
              <AlertCircle size={40} />
              <h3>Something went wrong</h3>
              <p>{loadError}</p>
              <button
                type="button"
                className="button button-blue"
                onClick={() => window.location.reload()}
              >
                Try again
              </button>
            </div>
          ) : (
            <>
              <div className="careers-results-header">
                <span className="results-count" aria-live="polite">
                  <strong>{filtered.length}</strong> position
                  {filtered.length !== 1 ? "s" : ""} found
                  {hasActiveFilters && " · "}
                  {hasActiveFilters && (
                    <button className="inline-clear" onClick={clearFilters}>
                      {tx("careers.clearFilters")}
                    </button>
                  )}
                </span>
                <span className="results-sort">Sorted by most recent</span>
              </div>

              {filtered.length === 0 ? (
                jobs.length === 0 ? (
                  // No jobs at all — don't blame filters that aren't applied.
                  <div className="no-results">
                    <Search size={40} />
                    <h3>{tx("careers.empty")}</h3>
                    <p>
                      We're not hiring for any roles at this exact moment. Check
                      back soon — new positions are posted regularly.
                    </p>
                  </div>
                ) : savedOnly && savedSlugs.size === 0 ? (
                  <div className="no-results">
                    <Bookmark size={40} />
                    <h3>{tx("careers.emptySaved")}</h3>
                    <p>
                      Use the Save job button on any position and it will show
                      up here. Turn off Saved only to browse all positions.
                    </p>
                    <button
                      className="button button-blue"
                      onClick={() => {
                        setSavedOnly(false);
                      }}
                    >
                      Show all positions
                    </button>
                  </div>
                ) : (
                  <div className="no-results">
                    <Search size={40} />
                    <h3>
                      {savedOnly
                        ? "No saved positions match your criteria"
                        : "No positions match your criteria"}
                    </h3>
                    <p>
                      Try adjusting your search or filters to find what you're
                      looking for.
                    </p>
                    <button
                      className="button button-blue"
                      onClick={clearFilters}
                    >
                      {tx("careers.clearFilters")}
                    </button>
                  </div>
                )
              ) : (
                <>
                  <div className="jobs-grid">
                    {filtered.map((job) => (
                      <JobCard key={job.slug} job={job} lang={lang} />
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>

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
            {[
              [
                "Is this really free?",
                "Yes. Applying, the technical check, any role assessment, and onboarding are free for candidates. SwiftJob is paid by the companies we staff. We will never ask you for money at any stage.",
              ],
              [
                "Are these jobs actually remote?",
                "Each listing explains its working arrangement and hours. You work from your own laptop wherever the listing permits, with hours agreed before you start.",
              ],
              [
                "What checks are required?",
                "Every application includes a required technology check for your connection, browser, and computer setup. A typing check is shown only when the role requires it. Some roles also include a separate 5–10 minute assessment matched to the work. The portal saves your progress so you can return later.",
              ],
              [
                "How will I hear back?",
                "Your candidate portal shows your application status. Our team aims to review applications within 2–3 business days and emails you when there is an update.",
              ],
              [
                "What do I need?",
                "A reliable laptop or desktop, a stable internet connection, and the ability to work the hours listed. Any additional tools or training for the role are confirmed before you start.",
              ],
              [
                "Is my data safe?",
                "We never sell your information. Résumés live in access-controlled storage, sign-in links expire in 15 minutes, and you can request deletion anytime. Full details in our privacy policy.",
              ],
            ].map(([q, a]) => (
              <div className="careers-faq-item" key={q}>
                <strong>{q}</strong>
                <p>{a}</p>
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
              DON'T SEE THE RIGHT ROLE?
            </div>
            <h2 className="careers-cta-heading">{tx("careers.ctaTitle")}</h2>
            <p className="careers-cta-sub">
              We keep a pool of strong candidates and match them to roles as
              they open. Email your CV to{" "}
              <a href={`mailto:${CAREERS_EMAIL}`} className="cta-email">
                {CAREERS_EMAIL}
              </a>{" "}
              and we will reach out when something fits.
            </p>
          </div>
          <a href={`mailto:${CAREERS_EMAIL}`} className="button button-mint">
            Get in touch <ArrowUpRight size={17} />
          </a>
        </div>
      </section>
    </SiteLayout>
  );
}
