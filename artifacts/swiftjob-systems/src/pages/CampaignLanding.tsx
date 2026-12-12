import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import {
  fetchCampaign,
  recordCampaignVisit,
  trackCampaignCta,
  type CampaignJob,
  type PublicCampaign,
} from "@/lib/campaignApi";
import { trackClientEvent, trackEvent } from "@/lib/tracking";
import { SiteFooter } from "@/components/site/SiteFooter";

// Session-scoped once guard, mirroring the campaign visit dedupe below:
// returns true the first time a key is claimed in this browser session.
// sessionStorage stays primary; when it is unavailable (private mode /
// blocked storage), the module-level Set below is consulted instead, so
// cross-remount repeats within the same page session are still collapsed
// (the Set cannot survive a full page reload, where fail-open still applies).
const claimedSessionKeys = new Set<string>();

function claimSessionOnce(key: string): boolean {
  try {
    if (sessionStorage.getItem(key)) {
      claimedSessionKeys.add(key);
      return false;
    }
    sessionStorage.setItem(key, "1");
    claimedSessionKeys.add(key);
    return true;
  } catch {
    if (claimedSessionKeys.has(key)) return false;
    claimedSessionKeys.add(key);
    return true;
  }
}

export function CampaignLanding() {
  const [location] = useLocation();
  const slug = location.replace("/campaign/", "").replace(/\/$/, "");
  const [campaign, setCampaign] = useState<PublicCampaign | null>(null);
  const [job, setJob] = useState<CampaignJob | null>(null);
  const [loading, setLoading] = useState(true);
  const recorded = useRef(false);
  const jobViewTrackedRef = useRef<string | null>(null);
  const viewContentTrackedRef = useRef<string | null>(null);
  const leadTrackedRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchCampaign(slug)
      .then((data) => {
        if (cancelled) return;
        if (!data) {
          document.title = "Opportunity no longer available — SwiftJob";
          setCampaign(null);
          return;
        }
        setCampaign(data.campaign);
        setJob(data.job);
        document.title = `${data.campaign.headline} — SwiftJob`;
        if (
          viewContentTrackedRef.current !== data.campaign.slug &&
          claimSessionOnce(`sj_campaign_view_content_${data.campaign.slug}`)
        ) {
          viewContentTrackedRef.current = data.campaign.slug;
          trackEvent("view_content", {
            campaign: data.campaign.slug,
            channel: data.campaign.channel,
            source: "campaign",
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          document.title = "Opportunity no longer available — SwiftJob";
          setCampaign(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    if (!recorded.current) {
      recorded.current = true;
      // One plain visit per browser session per campaign — SPA remounts and
      // back-navigation must not inflate visit counts. CTA clicks (below)
      // are distinct events and always record.
      const dedupeKey = `sj_campaign_visit_${slug}`;
      try {
        if (!sessionStorage.getItem(dedupeKey)) {
          sessionStorage.setItem(dedupeKey, "1");
          recordCampaignVisit(slug, false);
        }
      } catch {
        recordCampaignVisit(slug, false);
      }
    }
    return () => {
      cancelled = true;
    };
  }, [slug]);

  // One first-party job_view per campaign/job once data has loaded, mirroring
  // JobPage. The global PageViewTracker already fires page_view for this route,
  // so no page_view is fired here; the session-deduped campaign visit above
  // is unchanged. The ref key keeps remounts/back-navigation from refiring.
  useEffect(() => {
    if (!campaign?.jobSlug) return;
    const key = `${slug}:${campaign.jobSlug}`;
    if (jobViewTrackedRef.current === key) return;
    jobViewTrackedRef.current = key;
    trackClientEvent("job_view", {
      jobSlug: campaign.jobSlug,
      properties: { source: "campaign" },
    });
  }, [campaign, slug]);

  const destinationUrl = () => {
    const base = job ? `/careers/${job.slug}` : "/careers";
    const params = new URLSearchParams();
    if (campaign?.utmSource) params.set("utm_source", campaign.utmSource);
    params.set("campaign", slug);
    const query = params.toString();
    return query ? `${base}?${query}` : base;
  };

  const handleCta = () => {
    trackCampaignCta(slug);
    // Meta Lead is session-deduped per campaign (Meta fires once per
    // browser session, like the plain visit above); the first-party
    // campaign_cta_click + clicked-CTA visit in trackCampaignCta still
    // record every click.
    if (
      leadTrackedRef.current !== slug &&
      claimSessionOnce(`sj_campaign_lead_${slug}`)
    ) {
      leadTrackedRef.current = slug;
      trackEvent("lead", {
        campaign: slug,
        channel: campaign?.channel,
        source: "campaign",
      });
    }
  };

  if (loading) {
    return (
      <div className="campaign-shell">
        <a className="sj-skip-link" href="#main-content">Skip to main content</a>
        <header className="campaign-header">
          <Link href="/" className="landing-v2-brand">
            <img src="/swiftjob-mark.png?v=supplied-20260912" alt="" aria-hidden="true" />
            <span>SwiftJob</span>
          </Link>
        </header>
        <main className="campaign-main" id="main-content" tabIndex={-1}>
          <Loader2
            size={36}
            className="spin"
            style={{ margin: "120px auto 0" }}
            aria-hidden="true"
          />
          <p className="campaign-loading" role="status" aria-live="polite">
            Loading…
          </p>
        </main>
        <SiteFooter />
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="campaign-shell">
        <a className="sj-skip-link" href="#main-content">Skip to main content</a>
        <header className="campaign-header">
          <Link href="/" className="landing-v2-brand">
            <img src="/swiftjob-mark.png?v=supplied-20260912" alt="" aria-hidden="true" />
            <span>SwiftJob</span>
          </Link>
        </header>
        <main className="campaign-main campaign-missing" id="main-content" tabIndex={-1}>
          <div>
            <h1>This opportunity is no longer available</h1>
            <p>
              The page you reached has been closed. You can still browse the
              open roles on the SwiftJob careers page.
            </p>
            <Link
              href="/careers"
              className="landing-v2-button landing-v2-button-dark"
            >
              Browse open roles <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <div className="campaign-trustline" style={{ marginTop: 18 }}>
              <ShieldCheck size={15} aria-hidden="true" />
              <span>Free for candidates</span>
            </div>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="campaign-shell">
      <a className="sj-skip-link" href="#main-content">Skip to main content</a>
      <header className="campaign-header">
        <Link href="/" className="landing-v2-brand">
          <img src="/swiftjob-mark.png?v=supplied-20260912" alt="" aria-hidden="true" />
          <span>SwiftJob</span>
        </Link>
      </header>

      <main className="campaign-main" id="main-content" tabIndex={-1}>
        <section className="campaign-hero">
          <span className="campaign-eyebrow">
            <i />
            {campaign.channel
              ? `${campaign.channel} opportunity`
              : "SwiftJob opportunity"}
          </span>
          <h1>{campaign.headline}</h1>
          {campaign.subheadline && <p>{campaign.subheadline}</p>}

          {job && (
            <div className="campaign-job-card">
              <div>
                <span>{job.department}</span>
                <strong>{job.title}</strong>
              </div>
              <small>Remote · Flexible · Full training & support</small>
            </div>
          )}

          <a
            href={destinationUrl()}
            onClick={handleCta}
            className="campaign-cta"
          >
            {campaign.ctaLabel} <ArrowRight size={18} aria-hidden="true" />
          </a>

          <div className="campaign-trustline">
            <ShieldCheck size={15} aria-hidden="true" />
            <span>
              Free for candidates · No recruitment fees · Your details stay
              private
            </span>
          </div>
        </section>
      </main>

      <div className="sj-sticky-mobile-cta">
        <a
          href={destinationUrl()}
          onClick={handleCta}
          className="campaign-cta"
          style={{ flex: 1, justifyContent: "center" }}
        >
          {campaign.ctaLabel} <ArrowRight size={18} aria-hidden="true" />
        </a>
      </div>

      <SiteFooter />
      <div className="campaign-sticky-spacer" aria-hidden="true" />
    </div>
  );
}
