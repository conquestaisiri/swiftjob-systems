import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Cloudflare Turnstile integration.
 *
 * The API verifies turnstile tokens on the magic-link and admin-login
 * endpoints whenever TURNSTILE_SECRET_KEY is set. This module renders the
 * widget client-side when a site key is configured (VITE_TURNSTILE_SITE_KEY)
 * and exposes the resulting token for the request body. When no site key is
 * set, the widget is skipped and `enabled` is false — matching the API,
 * which fails closed whenever a secret is configured (and in production or
 * unset environments).
 */

export const TURNSTILE_SITE_KEY =
  (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || "";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      remove: (id: string) => void;
      reset: (id?: string) => void;
    };
    onTurnstileLoad?: () => void;
  }
}

let scriptPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve) => {
    if (typeof window === "undefined" || window.turnstile) {
      resolve();
      return;
    }
    const previous = window.onTurnstileLoad;
    window.onTurnstileLoad = () => {
      previous?.();
      resolve();
    };
    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.turnstile) resolve();
    };
    // Never leave callers hanging on a blocked script: resolve anyway so
    // the widget simply never renders and the `failed` state can surface
    // instead of a permanently disabled submit button.
    script.onerror = () => resolve();
    window.setTimeout(() => resolve(), 10000);
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export interface TurnstileState {
  /** Whether a site key is configured (widget rendered). */
  enabled: boolean;
  /** The verification token, or null while not solved. */
  token: string | null;
  /** True when the widget script could not load (blocked network/adblock). */
  failed: boolean;
  /** Attach to a div where the widget should render (callback ref: the
   * container may unmount/remount, e.g. login mode switches). */
  ref: React.RefCallback<HTMLDivElement>;
  /** Reset the widget (e.g. after a failed submit). */
  reset: () => void;
}

export function useTurnstile(): TurnstileState {
  const [token, setToken] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [compactViewport, setCompactViewport] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 480px)").matches,
  );
  const [scriptReady, setScriptReady] = useState(false);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const widgetId = useRef<string | null>(null);

  // Callback ref: consumers may unmount/remount the container (e.g. the
  // candidate login Email-link/Password mode switch), so rendering must
  // follow the element instead of a one-shot mount effect.
  const ref = useCallback((el: HTMLDivElement | null) => {
    setContainer(el);
    // Container unmounted (e.g. login mode switch): any solved token
    // belongs to the destroyed widget — never carry it into a remount.
    if (!el) setToken(null);
  }, []);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return;
    let disposed = false;
    loadTurnstileScript().then(() => {
      if (disposed) return;
      if (window.turnstile) {
        setScriptReady(true);
      } else {
        setFailed(true);
      }
    });
    return () => {
      disposed = true;
    };
  }, []);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return undefined;
    const onResize = () => {
      setCompactViewport(window.matchMedia("(max-width: 480px)").matches);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!scriptReady || !container || !window.turnstile) return;
    const compact =
      compactViewport ||
      (container.clientWidth > 0 && container.clientWidth < 320);
    const id = window.turnstile.render(container, {
      sitekey: TURNSTILE_SITE_KEY,
      theme: "light",
      size: compact ? "compact" : "normal",
      callback: (t: string) => setToken(t),
      "expired-callback": () => setToken(null),
      "error-callback": () => setToken(null),
    });
    widgetId.current = id;
    return () => {
      setToken(null);
      try {
        window.turnstile?.remove(id);
      } catch {
        /* best-effort cleanup */
      }
      if (widgetId.current === id) {
        widgetId.current = null;
      }
    };
  }, [scriptReady, container, compactViewport]);

  const reset = () => {
    setToken(null);
    if (window.turnstile && widgetId.current) {
      try {
        window.turnstile.reset(widgetId.current);
      } catch {
        /* best-effort reset */
      }
    }
  };

  return { enabled: Boolean(TURNSTILE_SITE_KEY), token, ref, reset, failed };
}
