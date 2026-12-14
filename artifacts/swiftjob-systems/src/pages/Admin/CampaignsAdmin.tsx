import { useEffect, useMemo, useState } from "react";
import {
  Megaphone,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  AlertCircle,
  X,
  Copy,
  Check,
  ArrowUpRight,
} from "lucide-react";
import { adminFetch } from "@/lib/adminApi";

/** An active job past its expiresAt is not an open destination (EOD expiry). */
function isExpiredJob(expiresAt?: string | null): boolean {
  if (!expiresAt) return false;
  const raw = /^\d{4}-\d{2}-\d{2}$/.test(expiresAt)
    ? `${expiresAt}T23:59:59.999Z`
    : expiresAt;
  const t = new Date(raw).getTime();
  return Number.isFinite(t) && t <= Date.now();
}

interface AdminCampaign {
  id: string;
  name: string;
  slug: string;
  channel: string;
  utmSource: string | null;
  jobSlug: string | null;
  headline: string;
  subheadline: string;
  ctaLabel: string;
  isEnabled: boolean;
  createdAt: string;
  visits: number;
  ctaClicks: number;
  applications: number;
  lastVisitAt: string | null;
}

interface AdminJobOption {
  slug: string;
  title: string;
  department: string;
}

const CHANNELS = [
  "Google Ads",
  "Meta Ads",
  "TikTok Ads",
  "LinkedIn",
  "Email",
  "Organic",
  "Referral",
  "Other",
];

const EMPTY_FORM = {
  name: "",
  slug: "",
  channel: "Google Ads",
  utmSource: "",
  jobSlug: "",
  headline: "",
  subheadline: "",
  ctaLabel: "Apply now",
  isEnabled: "true",
};

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Channel -> utm_medium. Keys are the lowercased CHANNELS labels above;
// unlisted channels are slugified, and a blank channel defaults to "organic".
const CHANNEL_MEDIUM: Record<string, string> = {
  "google ads": "cpc",
  "meta ads": "paid_social",
  "tiktok ads": "paid_social",
  linkedin: "paid_social",
  email: "email",
  organic: "organic",
  referral: "referral",
  other: "other",
};

function utmMediumForChannel(channel: string | null | undefined): string {
  const normalized = (channel ?? "").trim().toLowerCase();
  return CHANNEL_MEDIUM[normalized] ?? (slugify(normalized) || "organic");
}

// utm_source: the campaign's own utmSource when set, otherwise the
// slugified channel (e.g. "google-ads"), falling back to "organic".
function utmSourceForChannel(
  utmSource: string | null | undefined,
  channel: string | null | undefined,
): string {
  const explicit = (utmSource ?? "").trim();
  if (explicit) return explicit;
  return slugify(channel ?? "") || "organic";
}

function buildCampaignUrl(campaign: {
  slug: string;
  channel?: string | null;
  utmSource?: string | null;
}): string {
  // Copy the PUBLIC site origin, not the admin panel origin — the admin
  // panel may live on a different domain than the landing pages.
  const base = (
    (import.meta.env.VITE_FRONTEND_URL as string | undefined) ??
    "https://swiftjob.online"
  ).replace(/\/$/, "");
  const slug = slugify(campaign.slug) || "campaign";
  const source = utmSourceForChannel(campaign.utmSource, campaign.channel);
  const medium = utmMediumForChannel(campaign.channel);
  return `${base}/campaign/${slug}?utm_source=${encodeURIComponent(source)}&utm_medium=${encodeURIComponent(medium)}&utm_campaign=${encodeURIComponent(slug)}`;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for non-secure contexts / older browsers: select a
    // temporary textarea and use execCommand.
    let textarea: HTMLTextAreaElement | null = null;
    try {
      textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      textarea.setSelectionRange(0, textarea.value.length);
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      textarea?.remove();
    }
  }
}

// CTA conversion as a percentage of visits. Returns null (hide the label)
// unless both numbers are present and there is at least one visit.
function formatConversionRate(
  visits: unknown,
  ctaClicks: unknown,
): string | null {
  if (typeof visits !== "number" || typeof ctaClicks !== "number") return null;
  if (!Number.isFinite(visits) || !Number.isFinite(ctaClicks)) return null;
  if (visits <= 0) return null;
  const percent = (ctaClicks / visits) * 100;
  return `${Number(percent.toFixed(1))}%`;
}

function CampaignEditor({
  campaign,
  jobs,
  jobsLoaded,
  jobsError,
  onSave,
  onClose,
}: {
  campaign: AdminCampaign | null;
  jobs: AdminJobOption[];
  jobsLoaded: boolean;
  jobsError: boolean;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
  onClose: () => void;
}) {
  const [form, setForm] = useState<Record<string, string>>(() =>
    campaign
      ? {
          name: campaign.name,
          slug: campaign.slug,
          channel: campaign.channel,
          utmSource: campaign.utmSource ?? "",
          jobSlug: campaign.jobSlug ?? "",
          headline: campaign.headline,
          subheadline: campaign.subheadline,
          ctaLabel: campaign.ctaLabel,
          isEnabled: String(campaign.isEnabled),
        }
      : EMPTY_FORM,
  );
  const [slugTouched, setSlugTouched] = useState(Boolean(campaign));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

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
        if (field === "name" && !slugTouched) {
          next.slug = slugify(value);
        }
        return next;
      });
    };

  const toggleEnabled = () =>
    setForm((f) => ({
      ...f,
      isEnabled: f.isEnabled === "true" ? "false" : "true",
    }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      await onSave({
        name: form.name.trim(),
        slug: slugify(form.slug),
        channel: form.channel.trim() || "organic",
        utmSource: form.utmSource.trim() || null,
        jobSlug: form.jobSlug || null,
        headline: form.headline.trim(),
        subheadline: form.subheadline.trim(),
        ctaLabel: form.ctaLabel.trim() || "Apply now",
        isEnabled: form.isEnabled === "true",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save campaign");
      setSaving(false);
    }
  };

  // Preview must match the real route (/campaign/:slug) and the UTM link
  // builder in the campaigns table, not a dead path.
  const landing = buildCampaignUrl({
    slug: form.slug || "campaign",
    channel: form.channel,
    utmSource: form.utmSource,
  });

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content job-editor-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2>{campaign ? "Edit campaign" : "New campaign"}</h2>
            <span className="modal-position">
              {campaign ? campaign.slug : "Ad landing page"}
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
                  Campaign name <span className="req">*</span>
                </label>
                <input
                  value={form.name ?? ""}
                  onChange={set("name")}
                  placeholder="e.g. Meta – Warehouse Week"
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
                  placeholder="warehouse-week"
                  aria-describedby="campaign-slug-help"
                  required
                />
                <span className="opt" id="campaign-slug-help">
                  Lowercase letters, numbers and hyphens only. Becomes the
                  /campaign/ address and the utm_campaign value.
                </span>
              </div>
              <div className="job-editor-field">
                <label>Channel</label>
                <input
                  list="campaign-channels"
                  value={form.channel ?? ""}
                  onChange={set("channel")}
                  aria-describedby="campaign-channel-help"
                />
                <span className="opt" id="campaign-channel-help">
                  Sets utm_medium: Google Ads = cpc; Meta Ads, TikTok Ads
                  and LinkedIn = paid_social; Email = email; Organic =
                  organic; Referral = referral; Other = other. Any other
                  value is slugified, and blank defaults to organic.
                </span>
                <datalist id="campaign-channels">
                  {CHANNELS.map((channel) => (
                    <option key={channel} value={channel} />
                  ))}
                </datalist>
              </div>
              <div className="job-editor-field">
                <label>
                  UTM source <span className="opt">(auto-appended)</span>
                </label>
                <input
                  value={form.utmSource ?? ""}
                  onChange={set("utmSource")}
                  placeholder="meta / google / newsletter"
                  aria-describedby="campaign-utm-source-help"
                />
                <span className="opt" id="campaign-utm-source-help">
                  Sent as utm_source in the UTM link. Leave blank to derive
                  it from the channel (for example, google-ads).
                </span>
              </div>
              <div className="job-editor-field job-editor-field-full">
                <label>
                  Destination
                  <span className="opt"> (job to deep-link the CTA to)</span>
                </label>
                <select value={form.jobSlug ?? ""} onChange={set("jobSlug")}>
                  <option value="">Careers page (no specific role)</option>
                  {form.jobSlug &&
                    !jobs.some((job) => job.slug === form.jobSlug) && (
                      <option value={form.jobSlug} disabled>
                        {`${form.jobSlug} (${jobsLoaded ? "hidden or removed role" : jobsError ? "destination unavailable — could not load roles" : "current destination"})`}
                      </option>
                    )}
                  {jobs.map((job) => (
                    <option
                      key={job.slug}
                      value={job.slug}
                    >{`${job.title} — ${job.department}`}</option>
                  ))}
                </select>
              </div>
              <div className="job-editor-field job-editor-field-full">
                <label>
                  Headline <span className="req">*</span>
                </label>
                <input
                  value={form.headline ?? ""}
                  onChange={set("headline")}
                  placeholder="Match the ad copy so the page feels like one continuous message"
                  required
                />
              </div>
              <div className="job-editor-field job-editor-field-full">
                <label>Subheadline</label>
                <textarea
                  value={form.subheadline ?? ""}
                  onChange={set("subheadline")}
                  rows={3}
                  placeholder="One short sentence that follows up on the ad's promise."
                />
              </div>
              <div className="job-editor-field">
                <label>
                  CTA label <span className="req">*</span>
                </label>
                <input value={form.ctaLabel ?? ""} onChange={set("ctaLabel")} />
              </div>
              <div className="job-editor-field job-editor-toggle">
                <label>Landing page</label>
                <button
                  type="button"
                  onClick={toggleEnabled}
                  className={`admin-toggle${form.isEnabled === "true" ? " on" : ""}`}
                >
                  {form.isEnabled === "true" ? "Live" : "Paused"}
                </button>
              </div>
            </div>

            <div className="campaign-url-preview">
              {landing}
              <span>
                Your ad destination · utm_medium is derived from Channel
                above, utm_campaign from the slug
              </span>
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="button button-outline"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="button button-blue"
              disabled={saving}
            >
              {saving
                ? "Saving…"
                : campaign
                  ? "Save changes"
                  : "Create campaign"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CampaignsAdmin() {
  const [campaigns, setCampaigns] = useState<AdminCampaign[]>([]);
  const [jobs, setJobs] = useState<AdminJobOption[]>([]);
  const [jobsLoaded, setJobsLoaded] = useState(false);
  const [jobsError, setJobsError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editorOpen, setEditorOpen] = useState<AdminCampaign | "new" | null>(
    null,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const jobTitles = useMemo(() => {
    const map = new Map(jobs.map((job) => [job.slug, job.title]));
    return map;
  }, [jobs]);

  const loadCampaigns = async () => {
    const res = await adminFetch("/api/admin/campaigns");
    const data = await res.json();
    setCampaigns(data.campaigns ?? []);
    setLoading(false);
  };

  const loadJobs = async () => {
    try {
      const res = await adminFetch("/api/admin/jobs");
      const data = await res.json();
      // Guard the envelope: a malformed 200 must not flip jobsLoaded (which
      // would mislabel the placeholder as "hidden or removed role").
      if (!Array.isArray(data.jobs)) {
        throw new Error("Unexpected jobs response");
      }
      setJobs(
        data.jobs.filter(
          (j: { isActive?: boolean; expiresAt?: string | null }) =>
            j.isActive !== false && !isExpiredJob(j.expiresAt),
        ),
      );
      setJobsLoaded(true);
    } catch {
      // Destination picker is optional; keep going without it.
      setJobsError(true);
    }
  };

  useEffect(() => {
    loadCampaigns().catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to load campaigns");
      setLoading(false);
    });
    loadJobs();
  }, []);

  const saveCampaign = async (payload: Record<string, unknown>) => {
    const isNew = editorOpen === "new";
    const id = isNew ? "" : (editorOpen as AdminCampaign).id;
    const res = await adminFetch(
      `/api/admin/campaigns${isNew ? "" : `/${id}`}`,
      {
        method: isNew ? "POST" : "PUT",
        body: JSON.stringify(payload),
      },
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to save campaign");
    await loadCampaigns();
    setEditorOpen(null);
  };

  const deleteCampaign = async (campaign: AdminCampaign) => {
    if (
      !window.confirm(
        `Delete the "${campaign.name}" campaign and its visit history? This cannot be undone.`,
      )
    )
      return;
    setBusy(campaign.id);
    try {
      await adminFetch(`/api/admin/campaigns/${campaign.id}`, {
        method: "DELETE",
      });
      setCampaigns((prev) => prev.filter((c) => c.id !== campaign.id));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete campaign");
    } finally {
      setBusy(null);
    }
  };

  const copyLink = async (campaign: AdminCampaign) => {
    const url = buildCampaignUrl(campaign);
    if (await copyTextToClipboard(url)) {
      setCopied(campaign.id);
      setTimeout(() => setCopied(null), 1600);
    } else {
      alert(
        "Could not copy the link. Select the URL in the UTM link column and copy it manually.",
      );
    }
  };

  const formatDate = (value: string | null) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleString("en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <>
      <div className="admin-header-bar">
        <h1 className="admin-title">Campaigns</h1>
        <div className="admin-header-actions-inline">
          <span className="admin-count">{campaigns.length} total</span>
          <button
            className="button button-blue"
            onClick={() => setEditorOpen("new")}
          >
            <Plus size={16} /> New campaign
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
          <p>Loading campaigns...</p>
        </div>
      ) : campaigns.length === 0 ? (
        <div className="admin-empty">
          <Megaphone size={48} />
          <h3>No campaigns yet</h3>
          <p>
            Create a campaign and get a dedicated landing page you can point ads
            at. Every visit, CTA click, and application gets tracked.
          </p>
        </div>
      ) : (
        <div className="admin-table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Channel</th>
                <th>UTM link</th>
                <th>Destination</th>
                <th>Visits</th>
                <th>CTA clicks</th>
                <th>Applications</th>
                <th>Last visit</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((campaign) => (
                <tr key={campaign.id}>
                  <td>
                    <div className="position-info">
                      <div className="position-title">{campaign.name}</div>
                      <div className="position-experience">
                        /campaign/{campaign.slug}
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="position-experience">
                      {campaign.channel}
                    </div>
                  </td>
                  <td>
                    <div
                      className="position-experience"
                      style={{ wordBreak: "break-all", maxWidth: 300 }}
                    >
                      {buildCampaignUrl(campaign)}
                    </div>
                  </td>
                  <td>
                    <div className="position-experience">
                      {campaign.jobSlug
                        ? (jobTitles.get(campaign.jobSlug) ?? campaign.jobSlug)
                        : "Careers page"}
                    </div>
                  </td>
                  <td className="campaign-stat">{campaign.visits}</td>
                  <td className="campaign-stat">
                    {campaign.ctaClicks}
                    {formatConversionRate(
                      campaign.visits,
                      campaign.ctaClicks,
                    ) && (
                      <div className="position-experience">
                        {formatConversionRate(
                          campaign.visits,
                          campaign.ctaClicks,
                        )}{" "}
                        CTA conversion
                      </div>
                    )}
                  </td>
                  <td className="campaign-stat">{campaign.applications}</td>
                  <td className="date-cell">
                    {formatDate(campaign.lastVisitAt)}
                  </td>
                  <td>
                    <span
                      className={`status-badge ${campaign.isEnabled ? "status-live" : "status-hidden"}`}
                    >
                      {campaign.isEnabled ? "Live" : "Paused"}
                    </span>
                  </td>
                  <td>
                    <div className="action-buttons">
                      <button
                        onClick={() => copyLink(campaign)}
                        disabled={busy === campaign.id}
                        className="action-btn"
                        title="Copy UTM link"
                      >
                        {copied === campaign.id ? (
                          <Check size={16} />
                        ) : (
                          <Copy size={16} />
                        )}
                      </button>
                      <a
                        href={`/campaign/${campaign.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="action-btn"
                        title="Open landing page"
                      >
                        <ArrowUpRight size={16} />
                      </a>
                      <button
                        onClick={() => setEditorOpen(campaign)}
                        disabled={busy === campaign.id}
                        className="action-btn"
                        title="Edit campaign"
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        onClick={() => deleteCampaign(campaign)}
                        disabled={busy === campaign.id}
                        className="action-btn action-btn-danger"
                        title="Delete campaign"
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

      {editorOpen && (
        <CampaignEditor
          campaign={editorOpen === "new" ? null : editorOpen}
          jobs={jobs}
          jobsLoaded={jobsLoaded}
          jobsError={jobsError}
          onSave={saveCampaign}
          onClose={() => setEditorOpen(null)}
        />
      )}
    </>
  );
}
