import { clearSavedJobs } from "./savedJobs";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";

/**
 * Sign the candidate out in the only safe order: ask the server to revoke
 * the session first; ONLY on success clear the local token and this
 * device's saved jobs. On failure nothing local is touched and the caller
 * keeps the (still valid) session and can retry — clearing the token
 * after a failed revocation would strand a live server/cookie session
 * while falsely claiming the user is signed out.
 */
export async function revokeCandidateSession(
  token: string | null,
): Promise<boolean> {
  if (token) {
    try {
      const res = await fetch(`${API_BASE}/api/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        credentials: "include",
      });
      if (!res.ok) return false;
    } catch {
      return false;
    }
  }
  try {
    window.localStorage.removeItem("candidate_token");
  } catch {
    // Blocked storage: the token is unusable on this device anyway.
  }
  clearSavedJobs();
  return true;
}

/**
 * Display-only email-claim decode for identity chrome (never trusted for
 * authorization). Lets the candidate shell show the signed-in email even
 * on pages that do not otherwise load the profile.
 */
export function candidateEmailFromToken(
  token: string | null,
): string | null {
  if (!token) return null;
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json = JSON.parse(atob(padded)) as Record<string, unknown>;
    return typeof json.email === "string" && json.email.trim()
      ? json.email.trim()
      : null;
  } catch {
    return null;
  }
}
