import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "wouter";
import { Loader2, CheckCircle, AlertCircle, ArrowUpRight } from "lucide-react";
import { SiteLayout } from "@/components/site/SiteLayout";
import { trackClientEvent } from "@/lib/tracking";

export function CandidateVerify() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  const [state, setState] = useState<"verifying" | "success" | "error">(
    "verifying",
  );
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  // One-use magic links must only be redeemed (and tracked) once, even if
  // React runs this effect twice in development (StrictMode double-invoke).
  const attemptedTokenRef = useRef<string | null>(null);
  const redirectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    // Already redeemed (including after the URL token is stripped below,
    // which re-runs this effect with token === null): never error over a
    // completed verification.
    if (
      attemptedTokenRef.current &&
      (attemptedTokenRef.current === token || token === null)
    ) {
      return;
    }
    if (!token) {
      setState("error");
      setMessage("Invalid or missing sign-in link. Please request a new one.");
      return;
    }
    attemptedTokenRef.current = token;

    const verify = async () => {
      try {
        const res = await fetch(
          `/api/auth/verify?token=${encodeURIComponent(token)}`,
        );
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Invalid or expired sign-in link");
        }

        // Store the token in localStorage for subsequent API calls
        localStorage.setItem("candidate_token", data.token);
        trackClientEvent("login_success", {
          properties: { method: "magic_link" },
        });
        setEmail(data.email);
        setState("success");
        setMessage("Your email is verified. Redirecting to your overview...");

        // Strip the one-time token from the URL now that it has been
        // redeemed, and keep the redirect cancellable (button/unmount).
        window.history.replaceState(null, "", window.location.pathname);
        redirectTimerRef.current = window.setTimeout(() => {
          window.location.href = "/candidate";
        }, 2000);
      } catch (err) {
        setState("error");
        setMessage(
          err instanceof Error
            ? err.message
            : "Sign-in failed. Please request a new link.",
        );
      }
    };

    verify();
  }, [token]);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  if (state === "verifying") {
    return (
      <SiteLayout title="Signing In — SwiftJob">
        <div className="auth-shell">
          <div className="auth-card reveal is-visible">
            <div
              className="auth-verifying"
              role="status"
              aria-live="polite"
              aria-busy="true"
            >
              <Loader2 size={48} className="spin" aria-hidden="true" />
              <h2>Verifying your sign-in link…</h2>
              <p>
                Please wait while we securely sign you in. This usually takes
                a few seconds — please keep this tab open.
              </p>
            </div>
          </div>
        </div>
      </SiteLayout>
    );
  }

  if (state === "success") {
    return (
      <SiteLayout title="Sign In Successful — SwiftJob">
        <div className="auth-shell">
          <div className="auth-card reveal is-visible">
            <div className="auth-success" role="status" aria-live="polite">
              <div className="success-icon">
                <CheckCircle size={48} strokeWidth={1.5} />
              </div>
              <h2>Your candidate portal is ready</h2>
              <p className="auth-verified-email">{email}</p>
              <p>{message}</p>
              <Link
                href="/candidate"
                className="button button-blue"
                onClick={() => {
                  if (redirectTimerRef.current !== null) {
                    window.clearTimeout(redirectTimerRef.current);
                  }
                }}
              >
                Go to my candidate overview <ArrowUpRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </SiteLayout>
    );
  }

  const isExpiredOrInvalidLink = /expired|invalid|missing/i.test(message);

  return (
    <SiteLayout title="Sign In Failed — SwiftJob">
      <div className="auth-shell">
        <div className="auth-card reveal is-visible">
          <div className="auth-error-state" role="alert">
            <div className="error-icon">
              <AlertCircle size={48} strokeWidth={1.5} />
            </div>
            <h2>
              {isExpiredOrInvalidLink
                ? "This sign-in link has expired or is invalid"
                : "Unable to sign in"}
            </h2>
            <p>{message}</p>
            <p>
              Sign-in links can only be used once and expire after 15 minutes.
              If this one has already been used or has expired, request a
              fresh link — then check your spam, junk and promotions folders
              for the new email.
            </p>
            <div className="error-actions">
              <Link href="/login" className="button button-blue">
                Request a new link <ArrowUpRight size={16} />
              </Link>
              <button
                type="button"
                className="button button-outline"
                onClick={() => {
                  if (window.history.length > 1) {
                    window.history.back();
                  } else {
                    window.location.href = "/";
                  }
                }}
              >
                Back
              </button>
            </div>
          </div>
        </div>
      </div>
    </SiteLayout>
  );
}
