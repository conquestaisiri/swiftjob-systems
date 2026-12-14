import { useState, useEffect, useMemo } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  X,
  Briefcase,
  Search,
} from "lucide-react";
import type { Job } from "@/data/jobs";
import type { ApplicationQuestion } from "@/lib/applicationQuestions";
import { parseDateOnly } from "@/lib/utils";
import { handleAdminUnauthorized, isUnauthorized } from "@/lib/adminAuth";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";

interface AdminJob extends Job {
  id: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  // Structured columns (migration 020). The write API accepts them via
  // workers-api/src/services/jobs.ts normalizeInput (validated there).
  region?: string | null;
  salaryMinCents?: number | null;
  salaryMaxCents?: number | null;
  salaryCurrency?: string | null;
  salaryPeriod?: string | null;
  expiresAt?: string | null;
  isFeatured?: boolean;
}

// Structured fields (region, salary cents/currency/period, expiresAt) are
// accepted by normalizeInput in workers-api/src/services/jobs.ts, which
// validates them and rejects invalid values with a 400.

// An active job past its expiresAt is hidden by the public API, so admin
// must not present it as "Live": it gets its own Expired badge/count/tab.
function isExpiredJob(job: Pick<AdminJob, "expiresAt">): boolean {
  if (!job.expiresAt) return false;
  // Date-only values (the editor's date picker, before EOD storage on save)
  // expire at the end of that UTC day, mirroring workers-api jobs.ts.
  const raw = /^\d{4}-\d{2}-\d{2}$/.test(job.expiresAt)
    ? `${job.expiresAt}T23:59:59.999Z`
    : job.expiresAt;
  const time = Date.parse(raw);
  return !Number.isNaN(time) && time <= Date.now();
}

const EMPLOYMENT_TYPES = ["Full-time", "Part-time", "Contract"];
// SwiftJob is remote-only — admins cannot publish hybrid/on-site roles.
const WORK_ARRANGEMENTS = ["Remote"];
const EXPERIENCE_LEVELS = ["Entry-Level", "Mid-Level", "Senior"];

const LIST_FIELDS = [
  "responsibilities",
  "requiredQualifications",
  "preferredQualifications",
  "skills",
  "softwareTools",
  "benefits",
  "hiringProcess",
] as const;

type FormState = Record<string, string>;

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toForm(job: Job): FormState {
  const form: FormState = {};
  for (const key of Object.keys(job) as (keyof Job)[]) {
    const value = job[key];
    if (key === "applicationQuestions" && Array.isArray(value)) {
      form[key] = (value as ApplicationQuestion[]).map((question) => question.prompt).join("\n");
    } else if (Array.isArray(value)) {
      form[key] = value.join("\n");
    } else {
      form[key] = String(value ?? "");
    }
  }
  // isFeatured is a boolean toggle in the editor, held in the form as a
  // "true"/"false" string (see EMPTY_FORM + handleSubmit); normalize any
  // missing/other value (e.g. a job predating the field) to "false".
  form.isFeatured = form.isFeatured === "true" ? "true" : "false";
  return form;
}

const EMPTY_FORM: FormState = {
  slug: "",
  title: "",
  department: "",
  employmentType: "Full-time",
  workArrangement: "Remote",
  experienceLevel: "Entry-Level",
  experience: "",
  compensation: "",
  region: "",
  salaryMinCents: "",
  salaryMaxCents: "",
  salaryCurrency: "",
  salaryPeriod: "",
  expiresAt: "",
  referralRewardCents: "8000",
  postedDate: "",
  summary: "",
  overview: "",
  responsibilities: "",
  requiredQualifications: "",
  preferredQualifications: "",
  skills: "",
  softwareTools: "",
  benefits: "",
  workingHours: "",
  hiringProcess: "",
  applicationQuestions: "",
  isActive: "true",
  isFeatured: "false",
};

function JobEditor({
  job,
  departments,
  onSave,
  onClose,
}: {
  job: AdminJob | null;
  departments: string[];
  onSave: (payload: Record<string, unknown>) => Promise<void>;
  onClose: () => void;
}) {
  const [form, setForm] = useState<FormState>(() =>
    job ? toForm(job) : EMPTY_FORM,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [slugTouched, setSlugTouched] = useState(Boolean(job));

  const set =
    (field: string) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => {
      const value = e.target.value;
      setForm((f) => {
        const next = { ...f, [field]: value };
        if (field === "title" && !slugTouched) {
          next.slug = slugify(value);
        }
        return next;
      });
    };

  const toggleActive = () =>
    setForm((f) => ({
      ...f,
      isActive: f.isActive === "true" ? "false" : "true",
    }));

  const toggleFeatured = () =>
    setForm((f) => ({
      ...f,
      isFeatured: f.isFeatured === "true" ? "false" : "true",
    }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {};
      for (const key of Object.keys(form)) {
        if (key === "applicationQuestions") {
          payload[key] = form[key]
            .split(/\r?\n/)
            .map((prompt, index) => ({ id: `custom-${index + 1}`, prompt: prompt.trim(), required: true }))
            .filter((question) => question.prompt);
        } else if ((LIST_FIELDS as readonly string[]).includes(key)) {
          payload[key] = form[key]
            .split("\n")
            .map((v) => v.trim())
            .filter(Boolean);
        } else {
          payload[key] = form[key].trim();
        }
      }
      payload.isActive = form.isActive === "true";
      payload.isFeatured = form.isFeatured === "true";
      await onSave(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save job");
      setSaving(false);
    }
  };

  const textarea = (field: string, rows = 4, placeholder = "") => (
    <div className="job-editor-field job-editor-field-full">
      <label>
        {field.replace(/([A-Z])/g, " $1").trim()}{" "}
        <span className="opt">(one per line)</span>
      </label>
      <textarea
        value={form[field] ?? ""}
        onChange={set(field)}
        rows={rows}
        placeholder={placeholder}
      />
    </div>
  );

  // An active-but-expired job must not read "Live" in the editor either
  // (same predicate as the list badge/counts); isExpiredJob accepts the
  // form's expiresAt string (full stored ISO or a picked date-only value).
  const formExpired =
    form.isActive !== "false" && isExpiredJob({ expiresAt: form.expiresAt });

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content job-editor-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2>{job ? "Edit job" : "Add a job"}</h2>
            <span className="modal-position">
              {job ? job.slug : "New position"}
            </span>
          </div>
          <button onClick={onClose} className="modal-close" aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error && (
              <div className="admin-alert" style={{ marginBottom: 18 }}>
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}

            <div className="job-editor-grid">
              <div className="job-editor-field">
                <label>
                  Title <span className="req">*</span>
                </label>
                <input
                  value={form.title ?? ""}
                  onChange={set("title")}
                  required
                />
              </div>
              <div className="job-editor-field">
                <label>
                  Slug <span className="req">*</span>
                </label>
                <input
                  value={form.slug ?? ""}
                  onChange={(e) => {
                    setSlugTouched(true);
                    set("slug")(e);
                  }}
                  required
                />
              </div>
              <div className="job-editor-field">
                <label>
                  Department <span className="req">*</span>
                </label>
                <input
                  list="job-departments"
                  value={form.department ?? ""}
                  onChange={set("department")}
                  required
                />
                <datalist id="job-departments">
                  {departments.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>
              <div className="job-editor-field">
                <label>
                  Employment type <span className="req">*</span>
                </label>
                <select
                  value={form.employmentType ?? ""}
                  onChange={set("employmentType")}
                  required
                >
                  {EMPLOYMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="job-editor-field">
                <label>
                  Work arrangement <span className="req">*</span>
                </label>
                <select
                  value={form.workArrangement ?? ""}
                  onChange={set("workArrangement")}
                  required
                >
                  {WORK_ARRANGEMENTS.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>
              <div className="job-editor-field">
                <label>
                  Experience level <span className="req">*</span>
                </label>
                <select
                  value={form.experienceLevel ?? ""}
                  onChange={set("experienceLevel")}
                  required
                >
                  {EXPERIENCE_LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div className="job-editor-field">
                <label>
                  Experience <span className="req">*</span>
                </label>
                <input
                  value={form.experience ?? ""}
                  onChange={set("experience")}
                  placeholder="e.g. 1–2 years"
                  required
                />
              </div>
              <div className="job-editor-field">
                <label>
                  Compensation <span className="req">*</span>
                </label>
                <input
                  value={form.compensation ?? ""}
                  onChange={set("compensation")}
                  placeholder="e.g. $700–$1,000/month"
                  required
                />
              </div>
              <div className="job-editor-field">
                <label>Referral reward <span className="opt">$40–$100</span></label>
                <input
                  type="number"
                  min="40"
                  max="100"
                  step="1"
                  value={form.referralRewardCents ? String(Number(form.referralRewardCents) / 100) : ""}
                  onChange={(e) => setForm((f) => ({ ...f, referralRewardCents: e.target.value ? String(Number(e.target.value) * 100) : "" }))}
                  placeholder="e.g. 80"
                />
                <span className="job-editor-help">Paid after a referred candidate is hired and verified.</span>
              </div>
              <div className="job-editor-field">
                <label>
                  Posted date <span className="req">*</span>
                </label>
                <input
                  type="date"
                  value={form.postedDate ?? ""}
                  onChange={set("postedDate")}
                  required
                />
              </div>
              {/* Structured fields (migration 020), validated server-side in
                  normalizeInput. Salary amounts are stored in cents. */}
              <div className="job-editor-field">
                <label>Region</label>
                <select value={form.region ?? ""} onChange={set("region")}>
                  <option value="">Not set</option>
                  <option value="US">United States</option>
                  <option value="GB">United Kingdom</option>
                  <option value="CA">Canada</option>
                  <option value="IE">Ireland</option>
                  <option value="GLOBAL">Global remote</option>
                </select>
              </div>
              <div className="job-editor-field">
                <label>Salary minimum (cents)</label>
                <input
                  inputMode="numeric"
                  value={form.salaryMinCents ?? ""}
                  onChange={set("salaryMinCents")}
                  placeholder="e.g. 300000 = $3,000.00"
                />
                <span className="job-editor-help">Leave blank if unset.</span>
              </div>
              <div className="job-editor-field">
                <label>Salary maximum (cents)</label>
                <input
                  inputMode="numeric"
                  value={form.salaryMaxCents ?? ""}
                  onChange={set("salaryMaxCents")}
                  placeholder="e.g. 650000 = $6,500.00"
                />
                <span className="job-editor-help">Leave blank if unset.</span>
              </div>
              <div className="job-editor-field">
                <label>Salary currency</label>
                <input
                  value={form.salaryCurrency ?? ""}
                  onChange={set("salaryCurrency")}
                  placeholder="USD, GBP, CAD, EUR"
                />
              </div>
              <div className="job-editor-field">
                <label>Salary period</label>
                <select
                  value={form.salaryPeriod ?? ""}
                  onChange={set("salaryPeriod")}
                >
                  <option value="">Not set</option>
                  <option value="hour">Hour</option>
                  <option value="day">Day</option>
                  <option value="week">Week</option>
                  <option value="month">Month</option>
                  <option value="year">Year</option>
                </select>
              </div>
              <div className="job-editor-field">
                <label>Expires at</label>
                <input
                  type="date"
                  value={(form.expiresAt ?? "").slice(0, 10)}
                  onChange={set("expiresAt")}
                />
                <span className="job-editor-help">Date-only expiry stays live through the end of that day.</span>
              </div>
              <div className="job-editor-field job-editor-toggle">
                <label>Status</label>
                <button
                  type="button"
                  className={`admin-active-toggle ${form.isActive === "false" || formExpired ? "is-off" : ""}`}
                  onClick={toggleActive}
                >
                  {form.isActive === "false" || formExpired ? (
                    <EyeOff size={14} />
                  ) : (
                    <Eye size={14} />
                  )}
                  {form.isActive === "false"
                    ? " Hidden"
                    : formExpired
                      ? " Expired"
                      : " Live"}
                </button>
              </div>
              <div className="job-editor-field job-editor-toggle">
                <label>Featured</label>
                <button
                  type="button"
                  className={`admin-active-toggle ${form.isFeatured === "true" ? "" : "is-off"}`}
                  onClick={toggleFeatured}
                >
                  {form.isFeatured === "true" ? (
                    <Eye size={14} />
                  ) : (
                    <EyeOff size={14} />
                  )}
                  {form.isFeatured === "true" ? " Featured" : " Not featured"}
                </button>
              </div>
            </div>

            <div className="job-editor-field job-editor-field-full">
              <label>
                Summary <span className="req">*</span>
              </label>
              <textarea
                value={form.summary ?? ""}
                onChange={set("summary")}
                rows={2}
                required
              />
            </div>
            <div className="job-editor-field job-editor-field-full">
              <label>
                Overview <span className="req">*</span>
              </label>
              <textarea
                value={form.overview ?? ""}
                onChange={set("overview")}
                rows={5}
                required
              />
            </div>
            <div className="job-editor-field job-editor-field-full">
              <label>
                Working hours <span className="req">*</span>
              </label>
              <textarea
                value={form.workingHours ?? ""}
                onChange={set("workingHours")}
                rows={2}
                required
              />
            </div>

            {textarea("responsibilities", 6)}
            {textarea("requiredQualifications", 6)}
            {textarea("preferredQualifications", 4)}
            {textarea("skills", 4)}
            {textarea("softwareTools", 4)}
            {textarea("benefits", 4)}
            {textarea("hiringProcess", 5)}
            <div className="job-editor-field job-editor-field-full">
              <label>
                Role-specific application questions{" "}
                <span className="opt">(one per line, up to 6)</span>
              </label>
              <textarea
                value={form.applicationQuestions ?? ""}
                onChange={set("applicationQuestions")}
                rows={5}
                placeholder="Leave blank to use questions tailored to this role category. Add custom prompts here to override them."
              />
              <span className="job-editor-help">
                Applicants must answer each listed question. Keep prompts focused on skills and experience needed for this position.
              </span>
            </div>
          </div>

          <div className="modal-footer">
            <span className="modal-applied">
              {job
                ? `Last updated ${new Date(job.updatedAt).toLocaleDateString()}`
                : "New position"}
            </span>
            <div className="modal-status-row">
              <button
                type="button"
                onClick={onClose}
                className="button button-sm button-outline"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="button button-blue"
              >
                {saving ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Briefcase size={16} />
                )}
                {saving ? " Saving…" : job ? " Save changes" : " Create job"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function JobsAdmin({ token }: { token: string }) {
  const [jobs, setJobs] = useState<AdminJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editorOpen, setEditorOpen] = useState<null | "new" | AdminJob>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [statusTab, setStatusTab] = useState<
    "all" | "live" | "expired" | "hidden"
  >("all");
  const [search, setSearch] = useState("");

  const departments = useMemo(
    () => [...new Set(jobs.map((j) => j.department))].sort(),
    [jobs],
  );
  const liveCount = jobs.filter(
    (job) => job.isActive && !isExpiredJob(job),
  ).length;
  const expiredCount = jobs.filter(
    (job) => job.isActive && isExpiredJob(job),
  ).length;
  const hiddenCount = jobs.length - liveCount - expiredCount;

  // Client-side only (existing GET /api/admin/jobs fetch): status tab +
  // title/slug search, sorted postedDate descending. The repository already
  // orders by postedDate desc, but re-sorting here keeps the order stable
  // after local toggle/delete updates and if the API order ever changes.
  // Title is the tie-break because many roles share one bulk-seeded date.
  const visibleJobs = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = jobs.filter((job) => {
      if (statusTab === "live" && (!job.isActive || isExpiredJob(job)))
        return false;
      if (statusTab === "expired" && !(job.isActive && isExpiredJob(job)))
        return false;
      if (statusTab === "hidden" && job.isActive) return false;
      if (
        query &&
        !job.title.toLowerCase().includes(query) &&
        !job.slug.toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });
    return [...filtered].sort((a, b) => {
      const aTime = Date.parse(a.postedDate);
      const bTime = Date.parse(b.postedDate);
      const diff =
        (Number.isNaN(bTime) ? 0 : bTime) - (Number.isNaN(aTime) ? 0 : aTime);
      return diff !== 0 ? diff : a.title.localeCompare(b.title);
    });
  }, [jobs, statusTab, search]);

  const loadJobs = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/api/admin/jobs`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (isUnauthorized(res)) {
        handleAdminUnauthorized();
        return;
      }
      if (!res.ok) throw new Error("Failed to fetch jobs");
      const data = await res.json();
      setJobs(data.jobs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load jobs");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadJobs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const saveJob = async (payload: Record<string, unknown>) => {
    const isNew = editorOpen === "new";
    const res = await fetch(
      `${API_BASE}/api/admin/jobs${isNew ? "" : `/${(editorOpen as AdminJob).id}`}`,
      {
        method: isNew ? "POST" : "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      },
    );
    if (isUnauthorized(res)) {
      handleAdminUnauthorized();
      return;
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.error || "Failed to save job");
    await loadJobs();
    setEditorOpen(null);
  };

  const deleteJob = async (job: AdminJob) => {
    if (busy) return; // double-click guard: second click would 404 and lie
    if (
      !window.confirm(
        `Delete the "${job.title}" position? This cannot be undone. Campaigns linking to it will lose their destination.`,
      )
    )
      return;
    setBusy(job.id);
    try {
      const res = await fetch(`${API_BASE}/api/admin/jobs/${job.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (isUnauthorized(res)) {
        handleAdminUnauthorized();
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || "Failed to delete job");
      }
      setJobs((prev) => prev.filter((j) => j.id !== job.id));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete job");
    } finally {
      setBusy(null);
    }
  };

  const toggleActive = async (job: AdminJob) => {
    setBusy(job.id);
    try {
      const payload: Record<string, unknown> = toForm(job);
      for (const key of Object.keys(payload)) {
        if ((LIST_FIELDS as readonly string[]).includes(key)) {
          payload[key] = String(payload[key])
            .split("\n")
            .map((v) => v.trim())
            .filter(Boolean);
        }
      }
      payload.applicationQuestions = String(payload.applicationQuestions ?? "")
        .split(/\r?\n/)
        .map((prompt, index) => ({ id: `custom-${index + 1}`, prompt: prompt.trim(), required: true }))
        .filter((question) => question.prompt);
      payload.isActive = !job.isActive;
      payload.isFeatured = Boolean(job.isFeatured);
      const res = await fetch(`${API_BASE}/api/admin/jobs/${job.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (isUnauthorized(res)) {
        handleAdminUnauthorized();
        return;
      }
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "Failed to update job");
      setJobs((prev) =>
        prev.map((j) => (j.id === job.id ? { ...j, ...data.job } : j)),
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update job");
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="admin-header-bar">
        <h1 className="admin-title">Jobs</h1>
        <div className="admin-header-actions-inline">
          <span
            className="admin-count"
            title="Total includes live, expired and hidden jobs"
          >
            {jobs.length} total · {liveCount} live · {expiredCount} expired ·{" "}
            {hiddenCount} hidden
          </span>
          <button
            className="button button-blue"
            onClick={() => setEditorOpen("new")}
          >
            <Plus size={16} /> Add job
          </button>
        </div>
      </div>

      {error && (
        <div className="admin-alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="admin-loading">
          <Loader2 size={32} className="animate-spin" />
          <p>Loading jobs...</p>
        </div>
      ) : jobs.length === 0 ? (
        <div className="admin-empty">
          <Briefcase size={48} />
          <h3>No jobs yet</h3>
          <p>Add your first position to publish it on the careers page.</p>
        </div>
      ) : (
        <>
          <div
            className="admin-tabs"
            role="tablist"
            aria-label="Filter jobs by status"
          >
            <button
              type="button"
              role="tab"
              aria-selected={statusTab === "all"}
              className={`admin-tab ${statusTab === "all" ? "active" : ""}`}
              onClick={() => setStatusTab("all")}
            >
              All ({jobs.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusTab === "live"}
              className={`admin-tab ${statusTab === "live" ? "active" : ""}`}
              onClick={() => setStatusTab("live")}
            >
              Live ({liveCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusTab === "expired"}
              className={`admin-tab ${statusTab === "expired" ? "active" : ""}`}
              onClick={() => setStatusTab("expired")}
            >
              Expired ({expiredCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusTab === "hidden"}
              className={`admin-tab ${statusTab === "hidden" ? "active" : ""}`}
              onClick={() => setStatusTab("hidden")}
            >
              Hidden ({hiddenCount})
            </button>
          </div>

          <div className="admin-filters">
            <div className="filter-group">
              <div className="search-wrapper">
                <Search size={18} />
                <input
                  type="search"
                  placeholder="Search by title or slug..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="filter-input"
                  aria-label="Search jobs by title or slug"
                />
              </div>
            </div>
          </div>

          {visibleJobs.length === 0 ? (
            <div className="admin-empty">
              <Briefcase size={48} />
              <h3>No jobs match</h3>
              <p>
                {search.trim()
                  ? `No jobs in this view match "${search.trim()}" by title or slug.`
                  : `No ${statusTab} jobs.`}
              </p>
              <button
                type="button"
                className="button button-outline button-sm"
                onClick={() => {
                  setSearch("");
                  setStatusTab("all");
                }}
              >
                Clear filter
              </button>
            </div>
          ) : (
        <div className="admin-table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Position</th>
                <th>Department</th>
                <th>Compensation</th>
                <th>Referral</th>
                <th>Posted</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleJobs.map((job) => (
                <tr key={job.id}>
                  <td>
                    <div className="position-info">
                      <div className="position-title">{job.title}</div>
                      <div className="position-experience">/{job.slug}</div>
                    </div>
                  </td>
                  <td>
                    <div className="position-experience">{job.department}</div>
                  </td>
                  <td>
                    <div className="position-experience">
                      {job.compensation}
                    </div>
                  </td>
                  <td>
                    <div className="position-experience">
                      {typeof job.referralRewardCents === "number" ? `$${Math.round(job.referralRewardCents / 100)}` : "—"}
                    </div>
                  </td>
                  <td className="date-cell">
                    {parseDateOnly(job.postedDate).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                  <td>
                    <span
                      className={`status-badge ${
                        job.isActive && isExpiredJob(job)
                          ? "status-pending"
                          : job.isActive
                            ? "status-live"
                            : "status-hidden"
                      }`}
                    >
                      {job.isActive
                        ? isExpiredJob(job)
                          ? "Expired"
                          : "Live"
                        : "Hidden"}
                    </span>
                  </td>
                  <td>
                    <div className="action-buttons">
                      <button
                        onClick={() => toggleActive(job)}
                        disabled={busy === job.id}
                        className="action-btn"
                        title={
                          job.isActive
                            ? "Hide from careers page"
                            : "Publish to careers page"
                        }
                      >
                        {job.isActive ? (
                          <EyeOff size={16} />
                        ) : (
                          <Eye size={16} />
                        )}
                      </button>
                      <button
                        onClick={() => setEditorOpen(job)}
                        className="action-btn"
                        title="Edit job"
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        disabled={Boolean(busy)}
                        onClick={() => deleteJob(job)}
                        className="action-btn action-btn-danger"
                        title="Delete job"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
          )}
        </>
      )}

      {editorOpen && (
        <JobEditor
          job={editorOpen === "new" ? null : editorOpen}
          departments={departments}
          onSave={saveJob}
          onClose={() => setEditorOpen(null)}
        />
      )}
    </>
  );
}
