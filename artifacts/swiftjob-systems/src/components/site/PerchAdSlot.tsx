import { useEffect, useRef } from "react";

const PERCH_EMBED_URL = "https://www.perchads.com/embed.js";
const PERCH_SPACE_ID = "hwn9hvtqb8";
const ALLOWED_HOSTNAMES = new Set(["swiftjob.online", "www.swiftjob.online"]);

// Never render ads on private, auth, assessment, application, campaign, or
// referral surfaces (PLAN D7 / 8.3). Segment boundaries keep lookalikes such
// as "/adminx" allowed. Any "/careers/<slug>" path is a job-detail/apply
// context (JobPage at "/careers/:slug", plus "/careers/apply" and
// "/careers/apply/success"); the bare "/careers" list is not matched.
const BLOCKED_PATH_PATTERNS = [
  /^\/admin(?:\/|$)/,
  /^\/candidate(?:\/|$)/,
  /^\/login(?:\/|$)/,
  /^\/assessment(?:\/|$)/,
  /^\/campaign(?:\/|$)/,
  /^\/referral(?:\/|$)/,
  /^\/r(?:\/|$)/,
  /^\/careers\/.+/,
];

function isAdAllowedHere(): boolean {
  if (typeof window === "undefined") return false;
  if (!ALLOWED_HOSTNAMES.has(window.location.hostname)) return false;
  const pathname = window.location.pathname;
  return !BLOCKED_PATH_PATTERNS.some((pattern) => pattern.test(pathname));
}

export function PerchAdSlot() {
  const mountRef = useRef<HTMLDivElement>(null);
  const allowed = isAdAllowedHere();

  useEffect(() => {
    if (!allowed) return;

    const mount = mountRef.current;
    if (!mount) return;

    let script: HTMLScriptElement | null = null;
    let injected = false;
    const inject = () => {
      if (injected) return;
      injected = true;
      script = document.createElement("script");
      script.async = true;
      script.src = PERCH_EMBED_URL;
      script.dataset.space = PERCH_SPACE_ID;
      mount.appendChild(script);
    };

    // Lazy equivalent: only fetch the ad script when the slot is near the
    // viewport, so a below-fold placement does not compete with LCP/INP.
    if (typeof IntersectionObserver === "undefined") {
      inject();
      return () => {
        script?.remove();
        mount.replaceChildren();
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          inject();
          observer.disconnect();
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(mount);

    return () => {
      observer.disconnect();
      script?.remove();
      mount.replaceChildren();
    };
  }, [allowed]);

  if (!allowed) return null;

  return (
    <aside className="perch-ad-placement" aria-label="Advertisement">
      <span className="perch-ad-label">Advertisement</span>
      <div className="perch-ad-slot" ref={mountRef} />
    </aside>
  );
}
