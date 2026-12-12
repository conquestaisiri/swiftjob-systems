import { trackClientEvent } from "@/lib/tracking";
import type { JobSavedEventDetail } from "@/components/SavedJobsButton";

// Keep in sync with JOB_SAVED_EVENT ("sj-job-saved") exported by
// SavedJobsButton.tsx. The literal is duplicated here -- rather than a
// runtime import of the component module -- so importing this bridge into
// the app shell does not pull the button (and its icon imports) into the
// main bundle. The detail shape is imported type-only, so a change to
// JobSavedEventDetail still fails typecheck here.
const JOB_SAVED_EVENT_NAME = "sj-job-saved";

let activeCleanup: (() => void) | null = null;

/**
 * Bridges the SavedJobsButton window event to first-party analytics:
 * "sj-job-saved" { slug, title, saved } ->
 * trackClientEvent(saved ? "job_save" : "job_unsave",
 *   { jobSlug: slug, properties: { title } }).
 *
 * Idempotent singleton: repeat calls while active return the same cleanup
 * and never register a second listener (which would double-count saves).
 * The returned cleanup removes the listener and resets the singleton, so
 * initAnalyticsBridge() may be called again afterwards. Calling cleanup
 * more than once is a no-op. Safe to call during SSR / without window:
 * it registers nothing and returns a no-op cleanup.
 *
 * "job_save" / "job_unsave" are accepted by the backend zod enum in
 * POST /api/analytics/events. Failures are swallowed silently by
 * trackClientEvent (fire-and-forget; the save itself is unaffected).
 */
export function initAnalyticsBridge(): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }
  if (activeCleanup) {
    return activeCleanup;
  }

  const listener = (event: Event): void => {
    try {
      const detail = (event as CustomEvent<JobSavedEventDetail>).detail;
      if (!detail || typeof detail.slug !== "string" || !detail.slug) {
        return;
      }
      trackClientEvent(detail.saved ? "job_save" : "job_unsave", {
        jobSlug: detail.slug,
        properties: { title: detail.title },
      });
    } catch {
      // Never let analytics break the save interaction.
    }
  };

  window.addEventListener(JOB_SAVED_EVENT_NAME, listener);

  const cleanup = (): void => {
    window.removeEventListener(JOB_SAVED_EVENT_NAME, listener);
    if (activeCleanup === cleanup) {
      activeCleanup = null;
    }
  };
  activeCleanup = cleanup;
  return cleanup;
}
