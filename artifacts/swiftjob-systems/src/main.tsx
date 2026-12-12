import { createRoot } from "react-dom/client";

import App from "./App";
import { initTracking } from "./lib/tracking";

import "./index.css";

initTracking();

// No <StrictMode> by decision (CYCLE4_02 F9): effects across the app were
// written assuming single-invoke, so enabling it needs a separate audit.
// The tracking / verification double-fire guards are now mostly in place;
// before enabling, re-check every mount effect for idempotence under dev
// double-mount (fetches, subscriptions, tracking events, redirects) and
// smoke-test the dev-only paths.
createRoot(document.getElementById("root")!).render(<App />);
