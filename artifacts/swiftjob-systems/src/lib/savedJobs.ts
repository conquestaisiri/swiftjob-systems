/**
 * Saved-jobs store (PLAN section 5.3 candidate nav, section 6.2 taxonomy).
 *
 * Saves are kept per-browser in localStorage under "sj-saved-jobs-v1" as a
 * JSON array of { slug, title, savedAt } (savedAt is an ISO timestamp).
 * When a candidate is signed in (candidate_token present), saves ALSO sync
 * to the account via /api/candidate/saved-jobs (see the account-sync section
 * below): the server copy follows the account across devices, anonymous
 * device-local saves migrate up on the first signed-in sync for that
 * account, and failed sync writes are queued and replayed on the next sync.
 * This store is never application data (AGENTS.md: applications stay
 * self-contained; do not bind this to an unverified email).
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

/** Remove every saved job (storage key removed, change event dispatched).
 * Also drops queued offline sync ops: they belong to the account that was
 * signed in, and must never replay under a different account. */
export function clearSavedJobs(): void {
  memoryFallback = [];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(SAVED_JOBS_STORAGE_KEY);
      window.localStorage.removeItem(SAVED_JOBS_PENDING_KEY);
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
  // Only consume the one-shot latch when a signed-in session actually
  // exists. Latching on an anonymous mount would block the first real
  // sync after a password login SPA navigation in the same session.
  if (!serverSyncStarted && authToken()) {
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
// Anonymous saves stay device-local; on the FIRST signed-in sync for an
// account on this browser, local-only saves are uploaded (migrated).
// After that first sync the server list is authoritative on this browser:
// local-only entries are treated as deleted elsewhere (never re-uploaded),
// which stops a stale device resurrecting unsaves. Failed writes (non-2xx
// or network errors) are queued per account and replayed before the next
// GET. Switching accounts on the same browser never migrates the previous
// account's local saves into the new account.

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";
const SAVED_JOBS_PENDING_KEY = "sj-saved-jobs-pending";
const SAVED_SYNCED_ACCOUNTS_KEY = "sj-saved-synced-accounts";
const SAVED_LAST_ACCOUNT_KEY = "sj-saved-last-account";
let serverSyncStarted = false;

interface PendingOp {
  op: "add" | "remove";
  slug: string;
  title: string;
  account: string;
}

function authToken(): string | null {
  try {
    return window.localStorage.getItem("candidate_token");
  } catch {
    return null;
  }
}

/**
 * Best-effort account identifier for client-side sync bookkeeping ONLY:
 * decode (never verify) the JWT payload email/sub. The server remains the
 * authority; this key just stops one account's queued ops or local saves
 * leaking into another account signed in on the same browser.
 */
function accountKeyFromToken(token: string): string {
  try {
    const payload = token.split(".")[1];
    if (!payload) return "unknown";
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json = JSON.parse(atob(padded)) as Record<string, unknown>;
    const email =
      typeof json.email === "string" ? json.email.trim().toLowerCase() : "";
    const sub = typeof json.sub === "string" ? json.sub.trim().toLowerCase() : "";
    return email || sub || "unknown";
  } catch {
    return "unknown";
  }
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Blocked storage: sync bookkeeping is best-effort.
  }
}

function loadPendingOps(): PendingOp[] {
  try {
    const raw = window.localStorage.getItem(SAVED_JOBS_PENDING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const ops: PendingOp[] = [];
    for (const entry of parsed) {
      if (!isRecord(entry)) continue;
      if (entry.op !== "add" && entry.op !== "remove") continue;
      if (typeof entry.slug !== "string" || !entry.slug.trim()) continue;
      if (typeof entry.account !== "string" || !entry.account) continue;
      ops.push({
        op: entry.op,
        slug: entry.slug,
        title:
          typeof entry.title === "string" && entry.title.trim()
            ? entry.title
            : entry.slug,
        account: entry.account,
      });
    }
    return ops;
  } catch {
    return [];
  }
}

function savePendingOps(ops: PendingOp[]): void {
  writeStorage(SAVED_JOBS_PENDING_KEY, JSON.stringify(ops.slice(-200)));
}

/** Queue a failed sync write. The latest op per (account, slug) wins, so
 * save-then-unsave while offline collapses to just the unsave. */
function queuePendingOp(op: PendingOp): void {
  const rest = loadPendingOps().filter(
    (queued) => !(queued.account === op.account && queued.slug === op.slug),
  );
  savePendingOps([...rest, op]);
}

function loadSyncedAccounts(): string[] {
  try {
    const raw = readStorage(SAVED_SYNCED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string")
      : [];
  } catch {
    return [];
  }
}

function loadLastAccount(): string | null {
  return readStorage(SAVED_LAST_ACCOUNT_KEY);
}

function recordSyncedAccount(account: string): void {
  const accounts = loadSyncedAccounts();
  if (!accounts.includes(account)) accounts.push(account);
  writeStorage(SAVED_SYNCED_ACCOUNTS_KEY, JSON.stringify(accounts));
  writeStorage(SAVED_LAST_ACCOUNT_KEY, account);
}

async function sendOp(token: string, op: PendingOp): Promise<boolean> {
  const headers = { Authorization: `Bearer ${token}` };
  const res =
    op.op === "add"
      ? await fetch(`${API_BASE}/api/candidate/saved-jobs`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ jobSlug: op.slug, title: op.title }),
        })
      : await fetch(
          `${API_BASE}/api/candidate/saved-jobs/${encodeURIComponent(op.slug)}`,
          { method: "DELETE", headers },
        );
  return res.ok;
}

/** Replay this account's queued writes. Successes drop out; failures (and
 * everything after a network error) stay queued for the next sync. */
async function replayPendingOps(
  token: string,
  account: string,
): Promise<void> {
  const queued = loadPendingOps();
  const mine = queued.filter((op) => op.account === account);
  if (mine.length === 0) return;
  const others = queued.filter((op) => op.account !== account);
  const failed: PendingOp[] = [];
  for (let i = 0; i < mine.length; i++) {
    try {
      const ok = await sendOp(token, mine[i]);
      if (!ok) failed.push(mine[i]);
    } catch {
      failed.push(...mine.slice(i));
      break;
    }
  }
  savePendingOps([...others, ...failed]);
}

function syncToggleToServer(slug: string, saved: boolean, title?: string): void {
  const token = authToken();
  if (!token || typeof window === "undefined") return;
  const op: PendingOp = {
    op: saved ? "add" : "remove",
    slug,
    title: title ?? slug,
    account: accountKeyFromToken(token),
  };
  void (async () => {
    try {
      const ok = await sendOp(token, op);
      if (!ok) queuePendingOp(op);
    } catch {
      // Offline/blocked: queue for replay at the next sync.
      queuePendingOp(op);
    }
  })();
}

/** Server rows may carry an empty title (POST default); the sanitizer
 * drops title-less entries, so fall back to the slug before sanitizing. */
function sanitizeServerJobs(value: unknown): SavedJob[] {
  if (!Array.isArray(value)) return [];
  const withTitles = value.map((entry) => {
    if (!isRecord(entry)) return entry;
    const title = typeof entry.title === "string" ? entry.title.trim() : "";
    const slug = typeof entry.slug === "string" ? entry.slug.trim() : "";
    return title ? entry : { ...entry, title: slug };
  });
  return sanitizeList(withTitles);
}

export async function syncSavedJobsFromServer(): Promise<void> {
  const token = authToken();
  if (!token || typeof window === "undefined") return;
  const account = accountKeyFromToken(token);
  try {
    await replayPendingOps(token, account);
    const res = await fetch(`${API_BASE}/api/candidate/saved-jobs`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const data = (await res.json()) as { savedJobs?: unknown };
    const serverJobs = sanitizeServerJobs(data.savedJobs);
    const local = loadSavedJobs();
    const lastAccount = loadLastAccount();
    const switchedAccount =
      lastAccount !== null &&
      account !== "unknown" &&
      lastAccount !== "unknown" &&
      lastAccount !== account;
    const firstSyncForAccount = !loadSyncedAccounts().includes(account);
    const shouldMigrate = firstSyncForAccount && !switchedAccount;
    const serverSlugs = new Set(serverJobs.map((j) => j.slug));
    const localOnly = shouldMigrate
      ? local.filter((j) => !serverSlugs.has(j.slug))
      : [];
    const merged = sanitizeList(
      [...serverJobs, ...localOnly].sort((a, b) =>
        b.savedAt.localeCompare(a.savedAt),
      ),
    );
    persist(merged);
    dispatchChange(merged);
    // Migrate anonymous local saves into the account (first sync only);
    // failures are queued and replayed next time.
    for (const job of localOnly) {
      const op: PendingOp = {
        op: "add",
        slug: job.slug,
        title: job.title,
        account,
      };
      try {
        const ok = await sendOp(token, op);
        if (!ok) queuePendingOp(op);
      } catch {
        queuePendingOp(op);
      }
    }
    recordSyncedAccount(account);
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
