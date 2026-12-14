import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { AlertCircle, Loader2 } from "lucide-react";
import { API_BASE, getAdminToken, setAdminToken } from "@/lib/adminApi";
import { useTurnstile } from "@/lib/turnstile";

export function AdminLogin() {
  const [, navigate] = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const turnstile = useTurnstile();

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Admin sign in — SwiftJob";
    if (getAdminToken()) {
      navigate("/admin", { replace: true });
    }
    return () => {
      document.title = previousTitle;
    };
  }, [navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    // Read from FormData as fallback for browser autofill that doesn't trigger React onChange
    const form = e.currentTarget as HTMLFormElement;
    const fd = new FormData(form);
    const formEmail = (fd.get("email") as string | null)?.trim() || "";
    const formPassword = (fd.get("password") as string | null) || "";
    // FormData reflects what is actually in the fields when autofill does not
    // dispatch React change events; prefer it over potentially stale state.
    const cleanEmail = (formEmail || email).trim();
    const cleanPassword = formPassword || password;
    if (!cleanEmail || !cleanPassword) {
      setError("Please enter both email and password.");
      return;
    }
    if (turnstile.enabled && !turnstile.token) {
      setError(
        turnstile.failed
          ? "The security check could not load. Check your connection, disable blockers for this page, and reload."
          : "Please complete the security check first.",
      );
      return;
    }
    setLoading(true);

    try {
      const payload = JSON.stringify({
        email: cleanEmail,
        password: cleanPassword,
        turnstileToken: turnstile.token || undefined,
      });

      console.log("[AdminLogin] Posting to:", `${API_BASE}/api/admin/login`);
      console.log("[AdminLogin] Body length:", payload.length);

      const res = await fetch(`${API_BASE}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
      });

      let data: Record<string, unknown> = {};
      try {
        data = await res.json();
      } catch {
        throw new Error(`Server returned ${res.status}. Please try again.`);
      }

      if (!res.ok) {
        throw new Error(
          (data.error as string) || `Login failed (${res.status})`,
        );
      }

      setAdminToken(data.token as string);
      navigate("/admin", { replace: true });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "An unexpected error occurred.";
      setError(msg);
      console.error("[AdminLogin]", msg);
      turnstile.reset();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-login-page">
      <a className="sj-skip-link" href="#admin-main">
        Skip to main content
      </a>
      <main id="admin-main" tabIndex={-1} className="w-full max-w-md">
        <div className="admin-login-card">
          <div className="text-center mb-8">
            <div className="admin-login-brand">
              <img src="/swiftjob-mark.png?v=supplied-20260912" alt="SwiftJob" />
              <span>SwiftJob</span>
              <span className="admin-login-brand-area">admin</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900">Admin login</h1>
            <p className="text-slate-500 mt-2">
              Sign in to manage applications, referrals and campaigns
            </p>
          </div>

          {error && (
            <div
              id="admin-login-error"
              className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm flex items-center gap-2"
              role="alert"
            >
              <AlertCircle size={16} />
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError("")}
                aria-label="Dismiss"
                style={{
                  marginLeft: "auto",
                  background: "none",
                  border: 0,
                  cursor: "pointer",
                  color: "#c43b3b",
                  fontSize: 16,
                  lineHeight: 1,
                }}
              >
                \u00d7
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="admin-email" className="block text-sm font-medium text-slate-700 mb-1">
                Email or username
              </label>
              <input
                id="admin-email"
                name="email"
                type="text"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError("");
                }}
                onInput={(e) => setEmail((e.target as HTMLInputElement).value)}
                placeholder="Email or username"
                autoComplete="username"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "admin-login-error" : undefined}
                className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
            </div>
            <div>
              <label htmlFor="admin-password" className="block text-sm font-medium text-slate-700 mb-1">
                Password
              </label>
              <input
                id="admin-password"
                name="password"
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError("");
                }}
                onInput={(e) =>
                  setPassword((e.target as HTMLInputElement).value)
                }
                placeholder="Your password"
                autoComplete="current-password"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "admin-login-error" : undefined}
                className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
            </div>
            {turnstile.enabled && (
              <div className="turnstile-row">
                <div ref={turnstile.ref} className="turnstile-widget" />
                {turnstile.failed && (
                  <p role="status" className="text-sm text-slate-600">
                    The security check could not load. Check your connection
                    or disable blockers for this page, then reload.
                  </p>
                )}
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Signing in…
                </>
              ) : (
                "Sign In"
              )}
            </button>
          </form>

          <p className="text-center text-slate-500 text-sm mt-6">
            <Link href="/" className="text-blue-600 hover:underline">
              ← Back to site
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
