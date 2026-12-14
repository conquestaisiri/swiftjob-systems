import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ArrowRight, Briefcase, ClipboardCheck, Loader2 } from "lucide-react";
import { CandidateLayout } from "@/components/CandidateLayout";
import { candidateEmailFromToken, revokeCandidateSession } from "@/lib/candidateAuth";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";

interface OverviewApplication {
  id: string;
  position: string;
  email: string;
  status: string;
  referenceCode: string;
  jobSlug?: string | null;
  createdAt: string;
  meetLink?: string | null;
  nextStep?: { roomLink?: string; backgroundUrl?: string; delaySeconds?: number } | null;
  techCheck?: { required: boolean; status: string } | null;
  assessment?: {
    required?: boolean;
    available?: boolean;
    status?: string;
  } | null;
}

interface OverviewProfile {
  fullName?: string;
  phone?: string | null;
  country?: string | null;
  city?: string | null;
  timezone?: string | null;
  address?: string | null;
  linkedinUrl?: string | null;
  portfolioUrl?: string | null;
  headline?: string | null;
  skills?: string | null;
  experienceSummary?: string | null;
  education?: string | null;
}

function needsAction(app: OverviewApplication): boolean {
  // Decision-first, mirroring the applications detail panel: a decided
  // application never prompts for checks the backend blocks.
  if (app.status === "Rejected" || app.status === "Hired") return false;
  if (app.techCheck?.required && app.techCheck.status !== "completed") return true;
  if (
    app.assessment?.required &&
    app.assessment.available &&
    app.assessment.status !== "completed"
  ) {
    return true;
  }
  if (app.status === "Shortlisted" && (app.meetLink || app.nextStep?.roomLink)) return true;
  return false;
}

export function CandidateOverviewPage() {
  const [token, setToken] = useState<string | null>(() =>
    typeof window !== "undefined" ? localStorage.getItem("candidate_token") : null,
  );
  const [applications, setApplications] = useState<OverviewApplication[]>([]);
  const [profile, setProfile] = useState<OverviewProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      window.location.href = "/login";
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const headers = { Authorization: `Bearer ${token}` };
        const [appsRes, profileRes] = await Promise.all([
          fetch(`${API_BASE}/api/candidate/applications`, { headers }),
          fetch(`${API_BASE}/api/candidate/profile`, { headers }),
        ]);
        if (appsRes.status === 401) {
          localStorage.removeItem("candidate_token");
          window.location.href = "/login";
          return;
        }
        if (!appsRes.ok) {
          if (!cancelled) setError("We could not load your overview. Please try again.");
          return;
        }
        const appsData = await appsRes.json();
        const profileData = profileRes.ok ? await profileRes.json() : null;
        if (!cancelled) {
          setApplications(Array.isArray(appsData.applications) ? appsData.applications : []);
          setProfile(profileData?.profile ?? null);
        }
      } catch {
        if (!cancelled) setError("We could not load your overview. Please try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const signOut = async () => {
    const ok = await revokeCandidateSession(token);
    if (!ok) {
      setError("Could not sign out at the server. Your session is still active — please try again.");
      return;
    }
    setToken(null);
    window.location.href = "/login";
  };

  const emailFallback = (
    applications[0]?.email ??
    candidateEmailFromToken(token) ??
    ""
  )
    .split("@")[0]
    .replace(/[._-]+/g, " ")
    .trim();
  const displayName =
    profile?.fullName?.trim() ||
    (emailFallback
      ? emailFallback.charAt(0).toUpperCase() + emailFallback.slice(1)
      : "there");
  const firstName = displayName.split(/\s+/)[0] || "there";
  const email =
    applications[0]?.email ?? candidateEmailFromToken(token) ?? undefined;
  const awaitingAction = applications.filter(needsAction);
  const inReview = applications.filter(
    (a) => a.status === "New" || a.status === "Reviewing",
  ).length;
  const shortlisted = applications.filter((a) => a.status === "Shortlisted").length;
  const nextApp = awaitingAction[0] ?? applications[0];
  const profileFields = profile
    ? [
        profile.fullName, profile.phone, profile.country, profile.city,
        profile.timezone, profile.address, profile.linkedinUrl,
        profile.portfolioUrl, profile.headline, profile.skills,
        profile.experienceSummary, profile.education,
      ]
    : [];
  const filledProfile = profileFields.filter(
    (v) => typeof v === "string" && v.trim().length > 0,
  ).length;
  const assessmentUrl = (app: OverviewApplication) =>
    `/assessment?id=${encodeURIComponent(app.id)}&email=${encodeURIComponent(app.email)}&ref=${encodeURIComponent(app.referenceCode)}&job=${encodeURIComponent(app.jobSlug ?? "")}`;

  return (
    <CandidateLayout
      active="overview"
      candidateName={profile?.fullName || undefined}
      email={email}
      onSignOut={signOut}
    >
      <div className="container">
        {loading ? (
          <div className="candidate-loading" role="status">
            <Loader2 size={32} className="animate-spin" aria-hidden="true" />
            <p>Loading your overview…</p>
          </div>
        ) : (
          <>
            <section className="cand-welcome">
              <h1 className="cand-welcome-title">Welcome, {firstName}</h1>
              <p className="cand-welcome-sub">
                You have {applications.length}{" "}
                {applications.length === 1 ? "application" : "applications"}
                {awaitingAction.length > 0
                  ? ` and ${awaitingAction.length} pending action${awaitingAction.length === 1 ? "" : "s"}`
                  : ""}
                .
              </p>
            </section>

            {error && (
              <div className="candidate-alert" role="alert">
                {error}
              </div>
            )}

            <div className="cand-stat-grid">
              <div className="cand-stat-card">
                <strong>{applications.length}</strong>
                <span>Applications</span>
              </div>
              <div className="cand-stat-card">
                <strong>{awaitingAction.length}</strong>
                <span>Awaiting your action</span>
              </div>
              <div className="cand-stat-card">
                <strong>{inReview}</strong>
                <span>In review</span>
              </div>
              <div className="cand-stat-card">
                <strong>{shortlisted}</strong>
                <span>Shortlisted</span>
              </div>
            </div>

            {nextApp && needsAction(nextApp) && (
              <section className="cand-nextstep-card">
                <ClipboardCheck size={22} aria-hidden="true" />
                <div>
                  <h2>Your next step: {nextApp.position}</h2>
                  <p>
                    {nextApp.techCheck?.required &&
                    nextApp.techCheck.status !== "completed"
                      ? "Complete your technical check so we can confirm your setup for this role."
                      : "Complete your role assessment — it is unlocked and waiting for you."}
                  </p>
                </div>
                <Link href={assessmentUrl(nextApp)} className="button button-blue">
                  Continue <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </section>
            )}

            <section className="cand-panel-card">
              <div className="candidate-panel-heading">
                <h2>Recent applications</h2>
                <Link href="/candidate/applications" className="text-link">
                  View all <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
              {applications.length === 0 ? (
                <p className="candidate-panel-empty">
                  No applications yet.{" "}
                  <Link href="/careers" className="text-link">
                    Browse open roles
                  </Link>
                </p>
              ) : (
                applications.slice(0, 3).map((app) => (
                  <Link
                    key={app.id}
                    href="/candidate/applications"
                    className="cand-recent-row"
                  >
                    <span>
                      <strong>{app.position}</strong>
                      <small>
                        {app.referenceCode} · {app.status}
                      </small>
                    </span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                ))
              )}
            </section>

            {profile && (
              <section className="cand-panel-card">
                <div className="candidate-panel-heading">
                  <h2>Profile completeness</h2>
                  <Link href="/candidate/profile" className="text-link">
                    Update profile <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
                <p className="candidate-profile-muted">
                  {filledProfile} of {profileFields.length} key details filled
                  in.
                </p>
                <div className="overview-progress-track" aria-hidden="true">
                  <div
                    className="overview-progress-bar"
                    style={{
                      width: `${profileFields.length ? Math.round((filledProfile / profileFields.length) * 100) : 0}%`,
                    }}
                  />
                </div>
              </section>
            )}

            <p className="cand-overview-cta">
              <Briefcase size={16} aria-hidden="true" />{" "}
              <Link href="/careers" className="text-link">
                Browse open roles
              </Link>
            </p>
          </>
        )}
      </div>
    </CandidateLayout>
  );
}

export default CandidateOverviewPage;
