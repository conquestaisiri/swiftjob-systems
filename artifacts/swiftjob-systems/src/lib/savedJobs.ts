/**
 * Saved-jobs store (PLAN section 5.3 candidate nav, section 6.2 taxonomy).
 *
 * Frontend-only primitive: there is no account/backend sync yet. Saves are
 * kept per-browser in localStorage under "sj-saved-jobs-v1" as a JSON array
 * of { slug, title, savedAt } (savedAt is an ISO timestamp). This is device
 * storage only -- it never sends the candidate's data anywhere and is not a
 * profile (AGENTS.md: applications stay self-contained; do not bind this to
 * an unverified email or reuse it as application data).
 *
 * The shape and error handling mirror lib/locale.ts: every storage access
 * is wrapped in try/catch so private-mode / blocked storage degrades to an
 * in-memory list for the page session instead of throwing. Mutations
 * dispatch a "sj-saved-jobs-change" CustomEvent (detail { jobs }) in this
 * tab, and subscribe() also listens for the native "storage" event so other
 * tabs/runtimes stay in sync (the pattern used by LocaleSwitcher).
 *
 * Ordering: newest first. toggle() prepends a new save; the list is capped
 * at MAX_SAVED_JOBS entries (oldest drop off the end).
 *
 * Analytics: this module deliberately does not call tracking.ts.
 * "job_save" is not in CLIENT_EVENT_NAMES yet (tracking.ts is not owned by
 * this file). SavedJobsButton dispatches a "sj-job-saved" CustomEvent for
 * the coordinator to map to trackClientEvent("job_save" | "job_unsave", ...)
 * once that name is added there.
 */

export interface SavedJob {
  slug: string;
  title: string;
  /** ISO timestamp of when the job was saved. */
  savedAt: string;
}

export interface SavedJobsChangeDetail {
  jobs: SavedJob[];
}

export type SavedJobsListener = (jobs: SavedJob[]) => void;

export const SAVED_JOBS_STORAGE_KEY = "sj-saved-jobs-v1";
export const SAVED_JOBS_CHANGE_EVENT = "sj-saved-jobs-change";
export const MAX_SAVED_JOBS = 200;

/**
 * In-memory fallback used only when localStorage is unavailable or a write
 * fails (private mode, quota). null means "no blockage known; trust
 * storage". Once a write fails we prefer this copy for the rest of the
 * session so toggle()/isSaved() stay consistent in-page.
 */
let memoryFallback: SavedJob[] | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Validate one stored entry. Returns a cleaned copy (trimmed strings,
 * canonical ISO savedAt) or null when the entry is malformed and must be
 * dropped: non-object, empty/non-string slug or title, or an unparseable
 * savedAt.
 */
function sanitizeEntry(value: unknown): SavedJob | null {
  if (!isRecord(value)) {
    return null;
  }
  const slug = typeof value.slug === "string" ? value.slug.trim() : "";
  const title = typeof value.title === "string" ? value.title.trim() : "";
  const savedAtRaw =
    typeof value.savedAt === "string" ? value.savedAt.trim() : "";
  if (!slug || !title || !savedAtRaw) {
    return null;
  }
  const parsed = new Date(savedAtRaw);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return { slug, title, savedAt: parsed.toISOString() };
}

/** Validate a parsed JSON value: array only, drop malformed, dedupe by
 * slug (first occurrence wins), cap at MAX_SAVED_JOBS. */
function sanitizeList(value: unknown): SavedJob[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set<string>();
  const jobs: SavedJob[] = [];
  for (const entry of value) {
    const clean = sanitizeEntry(entry);
    if (!clean || seen.has(clean.slug)) {
      continue;
    }
    seen.add(clean.slug);
    jobs.push(clean);
    if (jobs.length >= MAX_SAVED_JOBS) {
      break;
    }
  }
  return jobs;
}

function cloneJobs(jobs: readonly SavedJob[]): SavedJob[] {
  return jobs.map((job) => ({ ...job }));
}

/**
 * Load saved jobs: parse localStorage, drop malformed entries, dedupe by
 * slug, cap at MAX_SAVED_JOBS. Corrupt JSON, a non-array value, missing
 * storage, or a thrown storage error all yield [] (or the in-memory
 * fallback when storage has already been found blocked this session).
 * Returns copies so callers cannot mutate the store.
 */
export function loadSavedJobs(): SavedJob[] {
  if (memoryFallback !== null) {
    return cloneJobs(memoryFallback);
  }
  if (typeof window === "undefined") {
    return [];
  }
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(SAVED_JOBS_STORAGE_KEY);
  } catch {
    // Storage unavailable (private mode, blocked): fall back to memory.
    memoryFallback = [];
    return [];
  }
  if (!raw) {
    return [];
  }
  try {
    return sanitizeList(JSON.parse(raw) as unknown);
  } catch {
    // Corrupt JSON: treat as empty rather than throwing into the UI.
    return [];
  }
}

/** Persist without throwing. On failure, keep the in-memory copy so the
 * current page session still behaves consistently. */
function persist(jobs: readonly SavedJob[]): void {
  memoryFallback = cloneJobs(jobs);
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(
      SAVED_JOBS_STORAGE_KEY,
      JSON.stringify(cloneJobs(jobs)),
    );
    // Storage accepted the write: future loads may trust it again.
    memoryFallback = null;
  } catch {
    // Keep memoryFallback: in-page state stays coherent for this session.
  }
}

function dispatchChange(jobs: readonly SavedJob[]): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.dispatchEvent(
      new CustomEvent<SavedJobsChangeDetail>(SAVED_JOBS_CHANGE_EVENT, {
        detail: { jobs: cloneJobs(jobs) },
      }),
    );
  } catch {
    // Subscribed components also re-read on interaction; never throw.
  }
}

/** True when `slug` is currently saved. Blank slugs are never saved. */
export function isSaved(slug: string): boolean {
  const clean = typeof slug === "string" ? slug.trim() : "";
  if (!clean) {
    return false;
  }
  return loadSavedJobs().some((job) => job.slug === clean);
}

/**
 * Toggle one job. Returns true when the job is now saved, false when it
 * was removed (or the slug was blank, in which case nothing changes).
 * A blank title falls back to the slug so the stored entry stays valid.
 * New saves are prepended and the list is capped at MAX_SAVED_JOBS.
 */
export function toggleSavedJob(slug: string, title: string): boolean {
  const cleanSlug = typeof slug === "string" ? slug.trim() : "";
  if (!cleanSlug) {
    return false;
  }
  const current = loadSavedJobs();
  if (current.some((job) => job.slug === cleanSlug)) {
    const next = current.filter((job) => job.slug !== cleanSlug);
    persist(next);
    dispatchChange(next);
    syncToggleToServer(cleanSlug, false);
    return false;
  }
  const cleanTitle =
    typeof title === "string" && title.trim() ? title.trim() : cleanSlug;
  const entry: SavedJob = {
    slug: cleanSlug,
    title: cleanTitle,
    savedAt: new Date().toISOString(),
  };
  const next = [entry, ...current].slice(0, MAX_SAVED_JOBS);
  persist(next);
  dispatchChange(next);
  syncToggleToServer(cleanSlug, true, cleanTitle);
  return true;
}

/** Current saved jobs, newest first. Copies; safe to mutate the result. */
export function listSavedJobs(): SavedJob[] {
  return loadSavedJobs();
}

/** Remove every saved job (storage key removed, change event dispatched). */
export function clearSavedJobs(): void {
  memoryFallback = [];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(SAVED_JOBS_STORAGE_KEY);
      memoryFallback = null;
    } catch {
      // Keep the empty in-memory copy for this session.
    }
  }
  dispatchChange([]);
}

// --- Subscription: CustomEvent (same tab) + "storage" event (other tabs) ---

const listeners = new Set<SavedJobsListener>();
let listeningToWindow = false;

function notifyListeners(): void {
  const jobs = loadSavedJobs();
  for (const listener of Array.from(listeners)) {
    try {
      listener(cloneJobs(jobs));
    } catch {
      // One broken listener must not break the store or other listeners.
    }
  }
}

function handleWindowChange(): void {
  notifyListeners();
}

function handleStorageEvent(event: StorageEvent): void {
  // key === null happens on localStorage.clear() in another tab: resync.
  if (event.key !== null && event.key !== SAVED_JOBS_STORAGE_KEY) {
    return;
  }
  // Another tab changed storage: drop any in-memory fallback and re-read.
  memoryFallback = null;
  notifyListeners();
}

function attachWindowListeners(): void {
  if (listeningToWindow || typeof window === "undefined") {
    return;
  }
  try {
    window.addEventListener(SAVED_JOBS_CHANGE_EVENT, handleWindowChange);
    window.addEventListener("storage", handleStorageEvent);
    listeningToWindow = true;
  } catch {
    // No window events available; callers can still poll loadSavedJobs().
  }
}

function detachWindowListenersIfIdle(): void {
  if (!listeningToWindow || listeners.size > 0 || typeof window === "undefined") {
    return;
  }
  try {
    window.removeEventListener(SAVED_JOBS_CHANGE_EVENT, handleWindowChange);
    window.removeEventListener("storage", handleStorageEvent);
  } catch {
    // Ignore: teardown must never throw.
  }
  listeningToWindow = false;
}

/**
 * Subscribe to saved-jobs changes. The listener receives a fresh jobs
 * snapshot on every same-tab mutation (via "sj-saved-jobs-change") and on
 * cross-tab storage changes (via the native "storage" event). It is NOT
 * called synchronously on subscribe -- read the initial state with
 * loadSavedJobs()/isSaved() when mounting. Returns an unsubscribe function.
 */
export function subscribeSavedJobs(
  listener: SavedJobsListener,
): () => void {
  if (typeof listener !== "function") {
    return () => {};
  }
  listeners.add(listener);
  attachWindowListeners();
  if (!serverSyncStarted) {
    serverSyncStarted = true;
    void syncSavedJobsFromServer();
  }
  return () => {
    listeners.delete(listener);
    detachWindowListenersIfIdle();
  };
}

// --- Account sync (signed-in candidates) ---
// When a candidate_token exists, saves also persist server-side via
// /api/candidate/saved-jobs so they follow the account across devices.
// Anonymous saves stay device-local; on first signed-in sync, local-only
// saves are uploaded (migrated) and server entries win for shared slugs.

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";
let serverSyncStarted = false;

function authToken(): string | null {
  try {
    return window.localStorage.getItem("candidate_token");
  } catch {
    return null;
  }
}

function syncToggleToServer(slug: string, saved: boolean, title?: string): void {
  const token = authToken();
  if (!token || typeof window === "undefined") return;
  const headers = { Authorization: `Bearer ${token}` };
  void (async () => {
    try {
      if (saved) {
        await fetch(`${API_BASE}/api/candidate/saved-jobs`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ jobSlug: slug, title: title ?? slug }),
        });
      } else {
        await fetch(
          `${API_BASE}/api/candidate/saved-jobs/${encodeURIComponent(slug)}`,
          { method: "DELETE", headers },
        );
      }
    } catch {
      // Offline/blocked: local copy stays authoritative for this session.
    }
  })();
}

export async function syncSavedJobsFromServer(): Promise<void> {
  const token = authToken();
  if (!token || typeof window === "undefined") return;
  try {
    const res = await fetch(`${API_BASE}/api/candidate/saved-jobs`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const data = (await res.json()) as { savedJobs?: unknown };
    const serverJobs = sanitizeList(data.savedJobs);
    const local = loadSavedJobs();
    const serverSlugs = new Set(serverJobs.map((j) => j.slug));
    const localOnly = local.filter((j) => !serverSlugs.has(j.slug));
    const merged = sanitizeList([...serverJobs, ...localOnly]);
    persist(merged);
    dispatchChange(merged);
    // Migrate anonymous local saves into the account (best-effort).
    for (const job of localOnly) {
      try {
        await fetch(`${API_BASE}/api/candidate/saved-jobs`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ jobSlug: job.slug, title: job.title }),
        });
      } catch {
        // Keep the local copy; a later sync will retry.
      }
    }
  } catch {
    // Network unavailable: local state remains.
  }
}

// Spec-name aliases (load / list / toggle / clear / subscribe) so callers
// written against the short verbs resolve to the same functions.
export const load = loadSavedJobs;
export const list = listSavedJobs;
export const toggle = toggleSavedJob;
export const clear = clearSavedJobs;
export const subscribe = subscribeSavedJobs;
