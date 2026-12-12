// Meta Pixel conversion tracking is optional and only loads when
// VITE_META_PIXEL_ID is set at build time. Without it every call is a no-op.

import { getLocaleCurrency, isLocaleId } from "@/lib/locale";

type TrackEvent =
  | "page_view"
  | "view_content"
  | "lead"
  | "cta_click"
  | "apply_submit"
  | "referral_start";

const META_PIXEL_ID =
  (import.meta.env.VITE_META_PIXEL_ID as string | undefined)?.trim() || "";

let initialized = false;
// True once fbq("init", META_PIXEL_ID) has been queued on the stub (or
// delivered after takeover). Deliberately NOT reset on script error or load
// timeout: the stub queue is retained across a retry, so its queued init
// will still be delivered exactly once; resetting the flag would enqueue a
// second init for the same pixel. It also stays set after a successful load
// (init delivered), so no later re-entry can re-init the pixel.
let initQueued = false;

const FB_EVENTS_SRC = "https://connect.facebook.net/en_US/fbevents.js";
// If fbevents.js neither loads nor errors within this window after the
// script append (silent block, e.g. a blocker that swallows the request),
// initialized is reset so a later call can retry the load.
const FB_EVENTS_LOAD_TIMEOUT_MS = 4000;

let loadTimeout: ReturnType<typeof setTimeout> | null = null;
let pendingScript: HTMLScriptElement | null = null;

function clearLoadTimeout(): void {
  if (loadTimeout !== null) {
    clearTimeout(loadTimeout);
    loadTimeout = null;
  }
}

function handleScriptLoadSuccess(): void {
  // fbevents.js executed and took over the stub (queue flushed, callMethod
  // set). Cancel the silent-block timeout; initialized/initQueued stay set.
  clearLoadTimeout();
  pendingScript = null;
}

function handleScriptLoadFailure(): void {
  clearLoadTimeout();
  pendingScript = null;
  // Allow a later call to retry. initQueued stays set (see above).
  initialized = false;
}

interface LoadScriptHandlers {
  onError?: () => void;
  onLoad?: () => void;
}

function loadScript(
  src: string,
  handlers?: LoadScriptHandlers,
): HTMLScriptElement {
  const existing = document.querySelector(
    `script[data-track-src="${src}"]`,
  ) as HTMLScriptElement | null;
  if (existing) {
    // A previous attempt (or foreign code) already appended this script:
    // attach our handlers (chaining any existing ones) instead of returning
    // silently, so failure/success still resets/cleans up the load state.
    const prevOnError = existing.onerror;
    const prevOnLoad = existing.onload;
    existing.onerror = (event) => {
      // Remove the dead element (as in the new-script path) so a retry
      // appends a fresh script instead of re-finding this one.
      existing.remove();
      prevOnError?.call(existing, event);
      handlers?.onError?.();
    };
    existing.onload = (event) => {
      prevOnLoad?.call(existing, event);
      handlers?.onLoad?.();
    };
    return existing;
  }
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  script.dataset.trackSrc = src;
  script.onload = () => {
    handlers?.onLoad?.();
  };
  script.onerror = () => {
    // Remove the dead element so a later retry is not short-circuited by
    // the querySelector guard above.
    script.remove();
    handlers?.onError?.();
  };
  document.head.appendChild(script);
  return script;
}

interface FbqFunction {
  (...args: unknown[]): void;
  queue: unknown[][];
  push: FbqFunction;
  loaded: boolean;
  version: string;
  callMethod?: (...args: unknown[]) => void;
}

declare global {
  interface Window {
    fbq?: FbqFunction;
    _fbq?: FbqFunction;
  }
}

// Canonical Meta pixel stub: install window.fbq as a queueing function
// BEFORE loading the Meta script so calls made before it arrives are
// queued and replayed once it loads. The Meta script dereferences the bare
// global fbq (version/queue), so a plain-array _fbq can never initialise it.
function installFbqStub(): FbqFunction {
  const existing = window.fbq;
  if (typeof existing === "function") {
    return existing;
  }
  function stubFn(...args: unknown[]): void {
    const self = stubFn as unknown as FbqFunction;
    if (self.callMethod) {
      self.callMethod(...args);
    } else {
      (self.queue ??= []).push(args);
    }
  }
  const stub = stubFn as unknown as FbqFunction;
  stub.queue = [];
  stub.push = stub;
  stub.loaded = true;
  stub.version = "2.0";
  window.fbq = stub;
  window._fbq = stub;
  return stub;
}

export function initTracking(): void {
  if (initialized) return;
  initialized = true;

  if (!META_PIXEL_ID) return;
  try {
    // Stub first, init via the stub (queued until load), script second.
    // Queueing init BEFORE loadScript means even a synchronous append
    // failure cannot leave a later tracked event ahead of init in the
    // queue. The initQueued guard stops a retry from enqueueing a second
    // init for the same pixel ID.
    // Deliberately no fbq("track", "PageView") here: PageViewTracker sends
    // PageView through trackClientEvent/trackEvent, so an extra call would
    // double-count.
    const fbq = installFbqStub();
    if (!initQueued) {
      fbq("init", META_PIXEL_ID);
      initQueued = true;
    }
    if (typeof fbq.callMethod === "function") {
      // The real fbevents.js already took over the stub (e.g. late load
      // after a timeout reset, or a foreign pre-loaded pixel): the queued
      // init was already flushed, so no script load or timeout is needed.
      clearLoadTimeout();
      pendingScript = null;
      return;
    }
    pendingScript = loadScript(FB_EVENTS_SRC, {
      onError: handleScriptLoadFailure,
      onLoad: handleScriptLoadSuccess,
    });
    // Silent-block timeout: if the script neither loads nor errors within
    // FB_EVENTS_LOAD_TIMEOUT_MS of the append, drop the dead element and
    // reset initialized so a later call can retry. Success (onload, or a
    // callMethod takeover detected here/in the callback) cancels it.
    clearLoadTimeout();
    loadTimeout = setTimeout(() => {
      loadTimeout = null;
      try {
        if (typeof window.fbq?.callMethod === "function") {
          handleScriptLoadSuccess();
          return;
        }
      } catch {
        // Fall through to the reset below.
      }
      const dead =
        pendingScript ??
        (document.querySelector(
          `script[data-track-src="${FB_EVENTS_SRC}"]`,
        ) as HTMLScriptElement | null);
      dead?.remove();
      handleScriptLoadFailure();
    }, FB_EVENTS_LOAD_TIMEOUT_MS);
  } catch {
    // If the init call itself threw, initQueued was never set (it is set
    // only after fbq("init", ...) returns), so a retry may queue it then.
    // If loadScript threw after init was queued, initQueued stays set and
    // the retry will load the script without a duplicate init.
    clearLoadTimeout();
    pendingScript = null;
    initialized = false;
    // Never let tracking break the site.
  }
}

const META_EVENT_NAMES: Record<
  Exclude<TrackEvent, "cta_click" | "referral_start">,
  string
> = {
  page_view: "PageView",
  view_content: "ViewContent",
  lead: "Lead",
  apply_submit: "CompleteRegistration",
};

// Non-standard events go through fbq("trackCustom", ...) rather than
// fbq("track", ...) with a prefixed custom name. The queueing stub installed
// above forwards any argument list (queued until fbevents.js loads, then
// dispatched via callMethod), so trackCustom is supported pre-load too.
// cta_click is dormant-by-design: no current caller invokes
// trackEvent("cta_click"); the branch is retained unwired pending an owner
// taxonomy decision. referral_start below is live.
const META_CUSTOM_EVENT_NAMES: Record<"cta_click" | "referral_start", string> = {
  cta_click: "cta_click",
  referral_start: "referral_start",
};

export function trackEvent(
  event: TrackEvent,
  params?: Record<string, unknown>,
): void {
  initTracking();
  if (!META_PIXEL_ID) return;

  try {
    // The stub installed by initTracking queues calls until fbevents.js
    // loads, so pre-load calls are delivered rather than dropped.
    if (typeof window.fbq === "function") {
      if (event === "cta_click" || event === "referral_start") {
        window.fbq("trackCustom", META_CUSTOM_EVENT_NAMES[event], params ?? {});
      } else {
        window.fbq("track", META_EVENT_NAMES[event], params ?? {});
      }
    }
  } catch {
    // Never let tracking break the site.
  }
}

// First-party server-side analytics (PLAN section 6.2). The Meta pixel above
// is unchanged; trackClientEvent additionally POSTs each event to the Worker
// so analytics_events survives ad-blockers. The backend accepts all 12
// CLIENT_EVENT_NAMES below. It is fire-and-forget: every failure (no fetch,
// storage blocked, network down) is swallowed silently and can never break
// the UI.
export const CLIENT_EVENT_NAMES = [
  "page_view",
  "job_view",
  "job_search",
  "apply_start",
  "apply_submit",
  "login_success",
  "locale_changed",
  "currency_changed",
  "job_save",
  "job_unsave",
  "campaign_cta_click",
  "contact_submit",
] as const;

export type ClientEventName = (typeof CLIENT_EVENT_NAMES)[number];

export interface TrackClientEventProps {
  entityType?: string;
  entityId?: string;
  jobSlug?: string;
  source?: string;
  medium?: string;
  campaign?: string;
  path?: string;
  locale?: string;
  country?: string;
  device?: string;
  properties?: Record<string, unknown>;
}

const ANALYTICS_API_BASE = (
  (import.meta.env.VITE_API_URL as string | undefined) ?? ""
).replace(/\/+$/, "");

const ANALYTICS_SESSION_STORAGE_KEY = "swiftjob_analytics_session_id";

let cachedAnalyticsSessionId = "";

function createAnalyticsSessionId(): string {
  try {
    if (
      typeof crypto !== "undefined" &&
      typeof crypto.randomUUID === "function"
    ) {
      return crypto.randomUUID();
    }
  } catch {
    // Fall through to the non-crypto fallback below.
  }
  return `${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export function getAnalyticsSessionId(): string {
  if (cachedAnalyticsSessionId) return cachedAnalyticsSessionId;

  try {
    const existing = window.sessionStorage.getItem(
      ANALYTICS_SESSION_STORAGE_KEY,
    );
    if (existing && existing.length <= 128) {
      cachedAnalyticsSessionId = existing;
      return cachedAnalyticsSessionId;
    }
  } catch {
    // Storage can be blocked (private mode, embedded webviews); the
    // in-memory cache below still keeps one id for this page session.
  }

  cachedAnalyticsSessionId = createAnalyticsSessionId();
  try {
    window.sessionStorage.setItem(
      ANALYTICS_SESSION_STORAGE_KEY,
      cachedAnalyticsSessionId,
    );
  } catch {
    // Never let tracking break the site.
  }
  return cachedAnalyticsSessionId;
}

export function trackClientEvent(
  name: ClientEventName,
  props: TrackClientEventProps = {},
): void {
  // page_view / apply_submit also have Meta mappings; going through
  // trackEvent keeps a single call site per action, so coordinators should
  // replace (not supplement) an existing trackEvent call with this one.
  try {
    if (name === "page_view" || name === "apply_submit") {
      trackEvent(name, props.properties ?? {});
    }
  } catch {
    // Never let tracking break the site.
  }

  try {
    if (typeof fetch !== "function") return;

    let path = props.path;
    if (!path) {
      try {
        path = window.location.pathname;
      } catch {
        path = undefined;
      }
    }

    let locale = props.locale;
    if (!locale) {
      try {
        locale = navigator.language;
      } catch {
        locale = undefined;
      }
    }

    const payload = {
      eventName: name,
      occurredAt: new Date().toISOString(),
      sessionId: getAnalyticsSessionId(),
      entityType: props.entityType,
      entityId: props.entityId,
      jobSlug: props.jobSlug,
      source: props.source,
      medium: props.medium,
      campaign: props.campaign,
      path,
      locale,
      country: props.country,
      device: props.device,
      properties: props.properties ?? {},
    };

    void fetch(`${ANALYTICS_API_BASE}/api/analytics/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      // Never let tracking break the site.
    });
  } catch {
    // Never let tracking break the site.
  }
}

/**
 * Bridge a locale change into first-party analytics. Only supported
 * LocaleIds fire either event, so a forged/synthetic locale-change event
 * cannot emit a raw-locale locale_changed paired with a fallback
 * currency_changed. currency_changed carries the same top-level locale
 * alongside the derived currency, so its row does not fall back to
 * navigator.language.
 */
export function trackLocaleChange(locale: unknown): void {
  if (!isLocaleId(locale)) return;
  trackClientEvent("locale_changed", { locale });
  trackClientEvent("currency_changed", {
    locale,
    properties: { currency: getLocaleCurrency(locale) },
  });
}
