import { useEffect, useState, type MouseEvent } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";

import {
  isSaved,
  subscribeSavedJobs,
  toggleSavedJob,
} from "@/lib/savedJobs";
import { cn } from "@/lib/utils";

/**
 * Dispatched on window after every toggle, for coordinator analytics
 * wiring. Detail: { slug, title, saved } where `saved` is the NEW state.
 *
 * This component deliberately does not call tracking.ts: "job_save" /
 * "job_unsave" (PLAN section 6.2 taxonomy) are not in CLIENT_EVENT_NAMES
 * yet, and tracking.ts is not owned here. The coordinator should listen
 * for this event and map it once, e.g.:
 *
 *   window.addEventListener(JOB_SAVED_EVENT, (event) => {
 *     const { slug, saved } = (event as CustomEvent<JobSavedEventDetail>).detail;
 *     trackClientEvent(saved ? "job_save" : "job_unsave", { jobSlug: slug });
 *   });
 */
export const JOB_SAVED_EVENT = "sj-job-saved";

export interface JobSavedEventDetail {
  slug: string;
  title: string;
  saved: boolean;
}

export interface SavedJobsButtonProps {
  slug: string;
  title: string;
  className?: string;
}

/**
 * Save/unsave toggle for one job (frontend-only, localStorage-backed via
 * lib/savedJobs.ts). Renders a native <button type="button"> so keyboard
 * use (Tab + Enter/Space) works with no extra handling, reflects state
 * with aria-pressed, and re-syncs when other mounted buttons or other
 * tabs change the same save (subscribeSavedJobs covers both).
 *
 * Safe inside a whole-card Link (Careers cards): the click handler calls
 * preventDefault() + stopPropagation() before toggling, so activating the
 * button never navigates. Note a <button> inside an <a> is technically
 * invalid HTML nesting; the coordinator may restructure the card in
 * Wave 3 -- this handler is what makes the current nesting behave.
 *
 * Focus: no local outline styling -- the global :focus-visible rule in
 * index.css applies. Pass className to restyle per placement (card corner
 * vs JobPage header); saved state is also exposed as data-saved="true".
 */
export function SavedJobsButton({
  slug,
  title,
  className,
}: SavedJobsButtonProps) {
  const cleanSlug = typeof slug === "string" ? slug.trim() : "";
  const cleanTitle =
    typeof title === "string" && title.trim() ? title.trim() : cleanSlug;
  const [saved, setSaved] = useState<boolean>(() => isSaved(cleanSlug));

  useEffect(() => {
    setSaved(isSaved(cleanSlug));
    const unsubscribe = subscribeSavedJobs(() => {
      setSaved(isSaved(cleanSlug));
    });
    return unsubscribe;
  }, [cleanSlug]);

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    // Inside a Link card: never navigate, never bubble to the anchor.
    event.preventDefault();
    event.stopPropagation();
    if (!cleanSlug) {
      return;
    }
    const next = toggleSavedJob(cleanSlug, cleanTitle);
    setSaved(next);
    try {
      window.dispatchEvent(
        new CustomEvent<JobSavedEventDetail>(JOB_SAVED_EVENT, {
          detail: { slug: cleanSlug, title: cleanTitle, saved: next },
        }),
      );
    } catch {
      // Analytics wiring is optional; the save itself already happened.
    }
  };

  const label = saved ? "Saved" : "Save job";
  const ariaLabel = saved
    ? `Remove ${cleanTitle || "this job"} from saved jobs`
    : `Save ${cleanTitle || "this job"}`;

  return (
    <button
      type="button"
      className={cn(
        "inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
        saved
          ? "border-slate-900 bg-slate-900 text-white hover:bg-slate-700"
          : "border-slate-400 bg-transparent text-current hover:bg-slate-100",
        className,
      )}
      aria-pressed={saved}
      aria-label={ariaLabel}
      disabled={!cleanSlug}
      data-saved={saved ? "true" : undefined}
      data-testid={cleanSlug ? `saved-job-${cleanSlug}` : undefined}
      onClick={handleClick}
    >
      {saved ? (
        <BookmarkCheck size={16} aria-hidden="true" />
      ) : (
        <Bookmark size={16} aria-hidden="true" />
      )}
      <span>{label}</span>
    </button>
  );
}
