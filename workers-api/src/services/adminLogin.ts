/** Accept the configured administrator email or username, case-insensitively. */
export function matchesAdminLoginIdentifier(
  identifier: string,
  adminEmail: string,
  adminUsername?: string,
): boolean {
  const normalized = identifier.trim().toLowerCase();
  if (!normalized) return false;

  return [adminEmail, adminUsername].some(
    (accepted) => accepted?.trim().toLowerCase() === normalized,
  );
}

/**
 * Compare the configured admin password exactly: case-sensitive, no trimming,
 * and without short-circuiting on the first differing byte.
 *
 * Synchronous by contract — the login caller in index.ts checks the boolean
 * result inline. Mirrors the repo's constant-time secret compare in
 * meetingDownloadEvents.ts, extended to fold in the length difference so a
 * length mismatch does not return early.
 */
export function matchesAdminPassword(candidate: string, configured: string): boolean {
  if (!candidate || !configured) return false;

  const candidateBytes = new TextEncoder().encode(candidate);
  const configuredBytes = new TextEncoder().encode(configured);

  let difference = candidateBytes.length ^ configuredBytes.length;
  const maxLength = Math.max(candidateBytes.length, configuredBytes.length);
  for (let index = 0; index < maxLength; index++) {
    difference |= (candidateBytes[index] ?? 0) ^ (configuredBytes[index] ?? 0);
  }
  return difference === 0;
}
