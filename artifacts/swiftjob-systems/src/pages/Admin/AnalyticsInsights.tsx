import { useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { adminFetch } from "@/lib/adminApi";

/**
 * Owner analytics panel (PLAN section 6.3). Reads
 * GET /api/admin/analytics/summary.
 *
 * Until that endpoint exists (404, version skew) or the network fails,
 * this panel renders a clean empty state instead of an error, so Overview
 * never breaks because of analytics. Server errors (5xx) surface as an
 * alert — they are never mistaken for an empty week.
 *
 * Assumed contract (every field optional; read defensively, and a wrapped
 * shape such as { summary: { ... } } is also accepted):
 * {
 *   days: number,
 *   totalEvents: number,
 *   byEvent: Record<string, number>,
 *   byJob: Array<{ jobSlug: string, views: number, applies: number }>,
 *   recent: Array<{ eventName: string, occurredAt: string, jobSlug?: string, path?: string }>
 * }
 *
 * Recent rows render only the event name, path/job slug, and time. No email
 * or other personal data is read or rendered, even if the payload carries
 * extra fields, and any query string is stripped from paths.
 */

interface AnalyticsByJob {
  jobSlug?: string | null;
  slug?: string | null;
  views?: number | null;
  applies?: number | null;
  applications?: number | null;
}

interface AnalyticsRecentItem {
  eventName?: string | null;
  event_name?: string | null;
  name?: string | null;
  occurredAt?: string | null;
  occurred_at?: string | null;
  timestamp?: string | null;
  jobSlug?: string | null;
  job_slug?: string | null;
  path?: string | null;
}

type AnalyticsByEvent =
  | Record<string, number | string>
  | Array<{
      eventName?: string | null;
      event?: string | null;
      name?: string | null;
      count?: number | string | null;
      total?: number | string | null;
    }>
  | null
  | undefined;

interface AnalyticsSummary {
  days?: number | string | null;
  totalEvents?: number | string | null;
  total_events?: number | string | null;
  byEvent?: AnalyticsByEvent;
  byJob?: AnalyticsByJob[] | null;
  recent?: AnalyticsRecentItem[] | null;
}

type PanelState = "loading" | "ready" | "empty" | "error";

function toCount(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function unwrap(payload: unknown): AnalyticsSummary {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return {};
  }
  const root = payload as Record<string, unknown>;
  for (const key of ["summary", "analytics", "data"]) {
    const nested = root[key];
    if (nested && typeof nested === "object" && !Array.isArray(nested)) {
      return nested as AnalyticsSummary;
    }
  }
  return root as AnalyticsSummary;
}

function normalizeByEvent(
  raw: AnalyticsSummary["byEvent"],
): Record<string, number> {
  const out: Record<string, number> = {};
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const name = item?.eventName ?? item?.event ?? item?.name;
      if (name) {
        out[name] = toCount(item?.count ?? item?.total);
      }
    }
    return out;
  }
  if (raw && typeof raw === "object") {
    for (const [name, value] of Object.entries(raw)) {
      out[name] = toCount(value);
    }
  }
  return out;
}

function pickCount(
  byEvent: Record<string, number>,
  names: string[],
): number | null {
  for (const name of names) {
    if (name in byEvent) return byEvent[name];
  }
  return null;
}

function sumMatching(
  byEvent: Record<string, number>,
  predicate: (lowerName: string) => boolean,
): number {
  return Object.entries(byEvent)
    .filter(([name]) => predicate(name.toLowerCase()))
    .reduce((sum, [, count]) => sum + count, 0);
}

function formatTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function safePath(path: string | null | undefined): string | null {
  if (!path) return null;
  const clean = path.split(/[?#]/)[0];
  return clean ? clean : null;
}

export function AnalyticsInsights() {
  const [state, setState] = useState<PanelState>("loading");
  const [summary, setSummary] = useState<AnalyticsSummary>({});
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await adminFetch("/api/admin/analytics/summary");
        const data = unwrap(await res.json().catch(() => null));
        if (!active) return;
        setSummary(data);
        setState("ready");
      } catch (err) {
        if (!active) return;
        const message = err instanceof Error ? err.message : "";
        // Endpoint not deployed yet (404) or a network failure: show the
        // clean empty state rather than alarming the owner with an alert.
        // Version skew (404 from an older deployment) or a genuine network
        // failure renders the clean empty state. HTTP 5xx errors carry a
        // `status` (adminFetch) and fall through to the error alert — a
        // broken backend must not masquerade as a quiet week.
        const status = (err as { status?: number })?.status;
        const notReady = err instanceof TypeError || status === 404;
        if (notReady) {
          setState("empty");
        } else {
          setError(message || "Failed to load analytics");
          setState("error");
        }
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const byEvent = normalizeByEvent(summary.byEvent);
  const byJob = Array.isArray(summary.byJob) ? summary.byJob : [];
  const recent = Array.isArray(summary.recent) ? summary.recent : [];

  const daysRaw = Number(summary.days);
  const days = Number.isFinite(daysRaw) && daysRaw > 0 ? daysRaw : 7;
  const periodLabel = `in the last ${days} ${days === 1 ? "day" : "days"}`;

  const byEventTotal = Object.values(byEvent).reduce(
    (sum, count) => sum + count,
    0,
  );
  const totalEvents =
    toCount(summary.totalEvents ?? summary.total_events) || byEventTotal;

  const pageViews =
    pickCount(byEvent, ["page_view", "pageView", "page_views", "pageviews"]) ??
    sumMatching(byEvent, (name) => name === "page_view");

  const byJobApplies = byJob.reduce(
    (sum, job) => sum + toCount(job.applies ?? job.applications),
    0,
  );
  const applies =
    pickCount(byEvent, [
      "apply_submit",
      "applySubmit",
      "apply_submitted",
      "application_submitted",
      "applies",
    ]) ??
    (byJobApplies > 0
      ? byJobApplies
      : sumMatching(
          byEvent,
          (name) => name.includes("apply") && name.includes("submit"),
        ));

  const loginSuccess = pickCount(byEvent, [
    "login_success",
    "loginSuccess",
    "logins",
    "login",
  ]);
  const loginPassword = pickCount(byEvent, [
    "login_password",
    "loginPassword",
  ]);
  const logins =
    loginSuccess !== null
      ? loginSuccess + (loginPassword ?? 0)
      : sumMatching(
          byEvent,
          (name) =>
            name.includes("login") &&
            name !== "login_magic_sent" &&
            !name.includes("logout"),
        );

  const topEvents = Object.entries(byEvent)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  const topJobs = byJob
    .map((job) => {
      const views = toCount(job.views);
      const jobApplies = toCount(job.applies ?? job.applications);
      return {
        label: job.jobSlug ?? job.slug ?? "Unknown job",
        views,
        applies: jobApplies,
        total: views + jobApplies,
      };
    })
    .filter((job) => job.total > 0)
    .sort((a, b) => b.total - a.total || b.views - a.views)
    .slice(0, 8);

  const hasData =
    totalEvents > 0 ||
    topEvents.length > 0 ||
    topJobs.length > 0 ||
    recent.length > 0;

  if (state === "loading") {
    return (
      <div className="overview-section">
        <h3>Analytics insights</h3>
        <div className="admin-loading" style={{ padding: 30 }}>
          <Loader2 size={32} className="animate-spin" />
          <p>Loading analytics...</p>
        </div>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="overview-section">
        <h3>Analytics insights</h3>
        <div className="admin-alert" style={{ marginBottom: 0 }}>
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  if (state === "empty" || !hasData) {
    return (
      <div className="overview-section">
        <h3>Analytics insights</h3>
        <p className="overview-empty-line">
          Analytics will appear here once events are flowing.
        </p>
      </div>
    );
  }

  const cards = [
    { label: "Total events", value: totalEvents },
    { label: "Page views", value: pageViews },
    { label: "Applies", value: applies },
    { label: "Logins", value: logins },
  ];

  return (
    <>
      <div className="overview-section">
        <h3>Analytics insights</h3>
        <div className="overview-grid" style={{ marginBottom: 0 }}>
          {cards.map((card) => (
            <div key={card.label} className="overview-card">
              <div className="overview-card-label">{card.label}</div>
              <div className="overview-card-value">
                {card.value.toLocaleString()}
              </div>
              <div className="overview-card-sub">{periodLabel}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="overview-section">
        <h3>Top events</h3>
        {topEvents.length > 0 ? (
          <div className="overview-position-row">
            {topEvents.map(([eventName, count]) => (
              <span key={eventName} className="overview-position-chip">
                {eventName}
                <strong>{count.toLocaleString()}</strong>
              </span>
            ))}
          </div>
        ) : (
          <p className="overview-empty-line">No events yet.</p>
        )}
      </div>

      <div className="overview-section">
        <h3>Top jobs</h3>
        {topJobs.length > 0 ? (
          <div className="overview-position-row">
            {topJobs.map((job, index) => (
              <span
                key={`${job.label}-${index}`}
                className="overview-position-chip"
              >
                {job.label}
                <strong>
                  {job.views.toLocaleString()} views ·{" "}
                  {job.applies.toLocaleString()} applies
                </strong>
              </span>
            ))}
          </div>
        ) : (
          <p className="overview-empty-line">No job activity yet.</p>
        )}
      </div>

      {recent.length > 0 && (
        <div className="overview-section">
          <h3>Recent events</h3>
          <div className="admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Path</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {recent.slice(0, 10).map((item, index) => {
                  const occurredAt =
                    item.occurredAt ?? item.occurred_at ?? item.timestamp;
                  return (
                    <tr
                      key={`${item.eventName ?? item.event_name ?? item.name ?? "event"}-${occurredAt ?? "unknown"}-${index}`}
                    >
                      <td>
                        {item.eventName ?? item.event_name ?? item.name ?? "—"}
                      </td>
                      <td>
                        {safePath(item.path) ??
                          item.jobSlug ??
                          item.job_slug ??
                          "—"}
                      </td>
                      <td className="date-cell">{formatTime(occurredAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
