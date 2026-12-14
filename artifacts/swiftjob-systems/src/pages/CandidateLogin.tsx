import { useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Mail,
  Loader2,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle,
  AlertCircle,
  KeyRound,
} from "lucide-react";
import { SiteLayout } from "@/components/site/SiteLayout";
import { useTurnstile } from "@/lib/turnstile";
import { trackClientEvent } from "@/lib/tracking";

type Mode = "magic" | "password";

export function CandidateLogin() {
  const loginParams = new URLSearchParams(window.location.search);
  const cameFromApplication =
    loginParams.get("from") === "application";
  const emailFromQuery = loginParams.get("email") ?? "";
  const [mode, setMode] = useState<Mode>("magic");
  const [email, setEmail] = useState(emailFromQuery);
  const [password, setPassword] = useState("");
  const [state, setState] = useState<
    "idle" | "submitting" | "success" | "error"
  >("idle");
  const [message, setMessage] = useState("");
  const turnstile = useTurnstile();
  const [, setLocation] = useLocation();

  const handleMagic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setMessage("Please enter a valid email address.");
      setState("error");
      return;
    }
    if (turnstile.enabled && !turnstile.token) {
      setMessage(
        turnstile.failed
          ? "The security check could not load. Please use password sign-in below, or check your connection and try again."
          : "Please complete the security check first.",
      );
      setState("error");
      return;
    }

    setState("submitting");
    setMessage("");

    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          turnstileToken: turnstile.token ?? undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send magic link");

      setState("success");
      setMessage(data.message || "Check your email for a magic link.");
    } catch (err) {
      setState("error");
      setMessage(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
      turnstile.reset();
    }
  };

  const handlePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setMessage("Enter your email and password.");
      setState("error");
      return;
    }
    setState("submitting");
    setMessage("");
    try {
      const res = await fetch("/api/auth/login-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign-in failed");
      localStorage.setItem("candidate_token", data.token);
      trackClientEvent("login_success", {
        properties: { method: "password" },
      });
      setLocation("/candidate");
    } catch (err) {
      setState("error");
      setMessage(err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  return (
    <SiteLayout title="Candidate Portal — SwiftJob">
      <div className="auth-shell">
        <div className="auth-card reveal is-visible">
          <div className="auth-header">
            <h1>
              {cameFromApplication
                ? "Secure your candidate portal"
                : "Access your candidate portal"}
            </h1>
            <p>
              {mode === "magic"
                ? cameFromApplication
                  ? "We’ve prefilled the email you applied with. Send yourself a secure sign-in link to verify ownership and view this application in your portal."
                  : "Enter the email you used to apply. We'll send a secure link; first-time candidates verify their email to activate portal access."
                : "Use the password you set in your candidate portal."}
            </p>
          </div>

          {/* Mode switch (toggle buttons — only one form is mounted at a
              time, so a full tab pattern would be dishonest here) */}
          <div
            className="auth-mode-row"
            hidden={state === "success" && mode === "magic"}
          >
            <button
              type="button"
              aria-pressed={mode === "magic"}
              disabled={state === "submitting"}
              className={`auth-mode-btn${mode === "magic" ? " active" : ""}`}
              onClick={() => {
                setMode("magic");
                setState("idle");
                setMessage("");
              }}
            >
              <Mail size={14} /> Email link
            </button>
            <button
              type="button"
              aria-pressed={mode === "password"}
              disabled={state === "submitting"}
              className={`auth-mode-btn${mode === "password" ? " active" : ""}`}
              onClick={() => {
                setMode("password");
                setState("idle");
                setMessage("");
              }}
            >
              <KeyRound size={14} /> Password
            </button>
          </div>

          {state === "success" && mode === "magic" ? (
            <div className="auth-success" role="status" aria-live="polite">
              <div className="success-icon">
                <CheckCircle size={48} strokeWidth={1.5} />
              </div>
              <h2 tabIndex={-1} autoFocus>Check your inbox</h2>
              <p>{message}</p>
              <p className="auth-hint">
                The link expires in 15 minutes and can only be used once. If
                you don&apos;t see it within a few minutes, check your spam,
                junk and promotions folders — it is sent to {email.trim()}.
              </p>
              <p className="auth-hint">
                Still nothing? Request a new link and we&apos;ll send a fresh
                one to that address.
              </p>
              <div className="error-actions">
                {/* Plain anchor (not wouter Link): a full reload remounts the
                    form and security check, so a resend works cleanly. */}
                <a
                  href={`/login?email=${encodeURIComponent(email.trim())}${cameFromApplication ? "&from=application" : ""}`}
                  className="button button-outline"
                >
                  Request a new link <ArrowUpRight size={16} />
                </a>
              </div>
            </div>
          ) : mode === "magic" ? (
            <form
              onSubmit={handleMagic}
              className="auth-form"
              noValidate
              aria-busy={state === "submitting"}
            >
              {state === "error" && (
                <div
                  id="auth-error"
                  className="auth-error"
                  role="alert"
                  aria-live="assertive"
                >
                  <AlertCircle size={18} />
                  <span>{message}</span>
                </div>
              )}
              {state === "error" && (
                <p className="auth-hint">
                  Check the email address and try again. If a link you already
                  received has expired or been used, submitting this form
                  requests a fresh one.
                </p>
              )}

              <div className="form-field">
                <label htmlFor="email">Email address</label>
                <div className="input-wrapper">
                  <Mail size={18} className="input-icon" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    required
                    aria-invalid={state === "error" || undefined}
                    aria-describedby={
                      state === "error" ? "auth-error" : undefined
                    }
                    disabled={state === "submitting"}
                    className={state === "error" ? "has-error" : ""}
                  />
                </div>
              </div>

              {turnstile.enabled && (
                <div className="turnstile-row">
                  <div ref={turnstile.ref} className="turnstile-widget" />
                  {turnstile.failed && (
                    <p className="auth-note" role="status">
                      The security check could not load. You can sign in with
                      your password below instead.
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                className="button button-blue auth-submit"
                disabled={
                  state === "submitting" ||
                  (turnstile.enabled && !turnstile.token && !turnstile.failed)
                }
              >
                {state === "submitting" ? (
                  <>
                    <Loader2 size={18} className="spin" aria-hidden="true" />
                    Sending your sign-in link…
                  </>
                ) : (
                  <>
                    Send magic link <ArrowUpRight size={16} />
                  </>
                )}
              </button>

              <p className="auth-note">
                By continuing, you agree to our{" "}
                <Link href="/terms">Terms of Service</Link> and{" "}
                <Link href="/privacy">Privacy Policy</Link>. We&apos;ll only use
                your email to send the sign-in link and application updates.
              </p>
            </form>
          ) : (
            <form
              onSubmit={handlePassword}
              className="auth-form"
              noValidate
              aria-busy={state === "submitting"}
            >
              {state === "error" && (
                <div
                  id="auth-error"
                  className="auth-error"
                  role="alert"
                  aria-live="assertive"
                >
                  <AlertCircle size={18} />
                  <span>{message}</span>
                </div>
              )}

              <div className="form-field">
                <label htmlFor="email-pw">Email address</label>
                <div className="input-wrapper">
                  <Mail size={18} className="input-icon" />
                  <input
                    id="email-pw"
                    name="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    required
                    aria-invalid={state === "error" || undefined}
                    aria-describedby={
                      state === "error" ? "auth-error" : undefined
                    }
                    disabled={state === "submitting"}
                    className={state === "error" ? "has-error" : ""}
                  />
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="password">Password</label>
                <div className="input-wrapper">
                  <KeyRound size={18} className="input-icon" />
                  <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Your portal password"
                    autoComplete="current-password"
                    required
                    aria-invalid={state === "error" || undefined}
                    aria-describedby={
                      state === "error" ? "auth-error" : undefined
                    }
                    disabled={state === "submitting"}
                    className={state === "error" ? "has-error" : ""}
                  />
                </div>
              </div>

              <button
                type="submit"
                className="button button-blue auth-submit"
                disabled={state === "submitting"}
              >
                {state === "submitting" ? (
                  <>
                    <Loader2 size={18} className="spin" aria-hidden="true" />
                    Signing you in…
                  </>
                ) : (
                  <>
                    Sign in <ArrowUpRight size={16} />
                  </>
                )}
              </button>

              <p className="auth-note">
                Forgot your password? Switch to{" "}
                <button
                  type="button"
                  className="auth-linklike"
                  onClick={() => {
                    setMode("magic");
                    setState("idle");
                    setMessage("");
                  }}
                >
                  Email link
                </button>{" "}
                — signing in by email works as your reset, and you can set a new
                password afterwards.
              </p>
            </form>
          )}

          <div className="auth-footer">
            <button
              type="button"
              className="text-link"
              onClick={() => {
                if (window.history.length > 1) {
                  window.history.back();
                } else {
                  setLocation("/");
                }
              }}
            >
              <ArrowLeft size={14} /> Back
            </button>
          </div>
        </div>
      </div>
    </SiteLayout>
  );
}
