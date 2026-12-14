import { trackClientEvent } from "@/lib/tracking";

export interface PublicCampaign {
  slug: string;
  channel: string;
  utmSource: string | null;
  headline: string;
  subheadline: string;
  ctaLabel: string;
  jobSlug: string | null;
}

export interface CampaignJob {
  slug: string;
  title: string;
  department: string;
}

export async function fetchCampaign(
  slug: string,
): Promise<{ campaign: PublicCampaign; job: CampaignJob | null } | null> {
  const res = await fetch(`/api/campaigns/${encodeURIComponent(slug)}`);
  if (!res.ok) return null;
  return res.json();
}

export async function recordCampaignVisit(
  slug: string,
  clickedCta: boolean,
): Promise<void> {
  try {
    // keepalive lets the request survive page unload, so CTA clicks that
    // navigate straight to the careers page are no longer cancelled.
    await fetch(`/api/campaigns/${encodeURIComponent(slug)}/visit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clickedCta }),
      keepalive: true,
    });
  } catch {
    // Tracking is best-effort; never block the visitor.
  }
}

/**
 * Campaign CTA click: fires the first-party "campaign_cta_click" analytics
 * event AND records the clicked-CTA visit via the existing
 * recordCampaignVisit(slug, true) POST (POST /api/campaigns/:slug/visit,
 * keepalive) -- the same POST CampaignLanding's handleCta already makes.
 * The POST is reused, not reimplemented, so there is exactly one visit
 * POST implementation.
 *
 * Coordinator wiring: REPLACE the existing recordCampaignVisit(slug, true)
 * call in CampaignLanding.handleCta with trackCampaignCta(slug). Do not
 * call both, or the clicked-CTA visit will be double-counted. The
 * separate Meta trackEvent("lead", ...) call in handleCta is untouched by
 * this helper and stays as-is unless the coordinator decides otherwise.
 *
 * Fire-and-forget (returns void, like the current handleCta usage): both
 * trackClientEvent and recordCampaignVisit swallow their own failures.
 * "campaign_cta_click" is accepted by the backend zod enum in
 * POST /api/analytics/events.
 */
export function trackCampaignCta(slug: string): void {
  if (!slug) return;
  trackClientEvent("campaign_cta_click", {
    entityType: "campaign",
    entityId: slug,
  });
  void recordCampaignVisit(slug, true);
}

export interface PublicStats {
  openJobs: number;
  applicationsProcessed: number;
  countriesReached: number;
  employedSoFar?: string | null;
  countriesDisplay?: string | null;
}

export async function fetchPublicStats(): Promise<PublicStats | null> {
  try {
    const res = await fetch("/api/public-stats");
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export interface PublicActivityItem {
  position: string;
  country: string | null;
  appliedAt: string;
}

/** Newest real applications (position/country/time only — no personal data). */
export async function fetchPublicActivity(): Promise<PublicActivityItem[]> {
  try {
    const res = await fetch("/api/public-activity");
    if (!res.ok) return [];
    const data = (await res.json()) as { activity?: PublicActivityItem[] };
    return Array.isArray(data.activity) ? data.activity : [];
  } catch {
    return [];
  }
}
