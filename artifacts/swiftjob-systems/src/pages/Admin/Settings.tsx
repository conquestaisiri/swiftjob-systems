import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Plus, Save } from "lucide-react";
import { adminFetch, getAdminToken } from "@/lib/adminApi";

function adminEmailFromToken(): string {
  try {
    const token = getAdminToken();
    if (!token) return "";
    const payload = token.split(".")[1];
    if (!payload) return "";
    const json = JSON.parse(
      decodeURIComponent(
        atob(payload.replace(/-/g, "+").replace(/_/g, "/"))
          .split("")
          .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
          .join(""),
      ),
    ) as { email?: unknown };
    return typeof json.email === "string" ? json.email : "";
  } catch {
    return "";
  }
}

const NEXT_STEP_KEYS = [
  "roomLink",
  "nextStepDelay",
  "waitTitle",
  "waitBody",
  "readyTitle",
  "readyBody",
  "openRoomLabel",
  "roomNote",
] as const;

const NEXT_STEP_FIELDS: {
  key: (typeof NEXT_STEP_KEYS)[number];
  label: string;
  hint: string;
  textarea?: boolean;
}[] = [
  {
    key: "roomLink",
    label: "Default room link",
    hint: "Used when a candidate has no room link of their own (referrals use their own link first).",
  },
  {
    key: "nextStepDelay",
    label: "Wait time before the room is revealed (seconds)",
    hint: "Between 5 and 300 seconds before the candidate's room link is revealed.",
  },
  {
    key: "waitTitle",
    label: "Waiting title",
    hint: "Shown on the waiting screen.",
  },
  {
    key: "waitBody",
    label: "Waiting message",
    hint: "Short line shown while the candidate waits.",
    textarea: true,
  },
  {
    key: "readyTitle",
    label: "Ready title",
    hint: "Shown once the room is revealed.",
  },
  {
    key: "readyBody",
    label: "Ready message",
    hint: "Explains how to open the room.",
    textarea: true,
  },
  {
    key: "openRoomLabel",
    label: "Open-room button label",
    hint: "Text on the button that opens the room.",
  },
  {
    key: "roomNote",
    label: "Room footnote",
    hint: "Small note under the room link (shown on the referral confirmation page).",
    textarea: true,
  },
];

interface SendStatus {
  dailyLimit: number;
  sentToday: number;
  remaining: number;
}

export function Settings() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savedNotice, setSavedNotice] = useState("");
  const savedNoticeTimerRef = useRef<number | null>(null);
  const flashSavedNotice = (text: string) => {
    setSavedNotice(text);
    if (savedNoticeTimerRef.current !== null) {
      window.clearTimeout(savedNoticeTimerRef.current);
    }
    savedNoticeTimerRef.current = window.setTimeout(
      () => setSavedNotice(""),
      2500,
    );
  };
  const [sendStatus, setSendStatus] = useState<SendStatus | null>(null);
  const [limitInput, setLimitInput] = useState("");
  const [savingLimit, setSavingLimit] = useState(false);
  const [content, setContent] = useState<Record<string, string>>({});
  const [savingContent, setSavingContent] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [sendRes, contentRes] = await Promise.all([
        adminFetch("/api/admin/referrals/status"),
        adminFetch("/api/admin/referrals/content"),
      ]);
      const [sendData, contentData] = await Promise.all([
        sendRes.json(),
        contentRes.json(),
      ]);
      setSendStatus(sendData.status ?? null);
      const merged: Record<string, string> = {};
      for (const key of NEXT_STEP_KEYS) {
        merged[key] = contentData.content?.[key] ?? "";
      }
      setContent(merged);
      setLoaded(true);
      setLimitInput(
        sendData.status?.dailyLimit ? String(sendData.status.dailyLimit) : "",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loaded) return;
    setError("");
    const parsed = Number(limitInput);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 100000) {
      setError("Daily limit must be between 1 and 100000.");
      return;
    }
    setSavingLimit(true);
    try {
      const res = await adminFetch("/api/admin/referrals/limit", {
        method: "PUT",
        body: JSON.stringify({ limit: Math.round(parsed) }),
      });
      if (!res.ok) throw new Error("Failed to save limit");
      // The PUT returns { settings } — refetch the send status so the gauge
      // reflects the new limit immediately instead of blanking out. A failed
      // refetch must not turn a successful save into an error.
      try {
        const statusRes = await adminFetch("/api/admin/referrals/status");
        if (statusRes.ok) {
          const statusData = await statusRes.json();
          setSendStatus(statusData.status ?? null);
        }
      } catch {
        // Keep the success notice; the gauge refreshes on next load.
      }
      flashSavedNotice("Daily send limit saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save limit");
    } finally {
      setSavingLimit(false);
    }
  };

  const saveContent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loaded) return;
    setError("");
    // The server silently clamps the wait to 5–300s — validate here so the
    // admin isn't shown a value the system will ignore.
    const delayRaw = (content.nextStepDelay ?? "").trim();
    if (delayRaw) {
      const d = Number(delayRaw);
      if (!Number.isInteger(d) || d < 5 || d > 300) {
        setError("Wait time must be a whole number between 5 and 300 seconds.");
        setSavingContent(false);
        return;
      }
    }
    setSavingContent(true);
    try {
      const res = await adminFetch("/api/admin/referrals/content", {
        method: "PUT",
        body: JSON.stringify({ content }),
      });
      const submittedContent = { ...content };
      const data = await res.json();
      // Merge the server echo only into fields the admin has not edited
      // while the save was in flight, so typing is never clobbered.
      setContent((prev) => {
        const next = { ...prev };
        for (const [key, value] of Object.entries(
          (data.content ?? {}) as Record<string, string>,
        )) {
          if (prev[key] === submittedContent[key]) {
            next[key] = value;
          }
        }
        return next;
      });
      flashSavedNotice("Next step defaults saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save content");
    } finally {
      setSavingContent(false);
    }
  };

  if (loading) {
    return (
      <div className="admin-loading">
        <Loader2 size={32} className="animate-spin" />
        <p>Loading settings...</p>
      </div>
    );
  }

  const sentPercent = sendStatus
    ? Math.min(
        100,
        Math.round(
          ((sendStatus.sentToday ?? 0) / Math.max(1, sendStatus.dailyLimit)) *
            100,
        ),
      )
    : 0;

  return (
    <>
      <div className="admin-header-bar">
        <h1 className="admin-title">Settings</h1>
        <span className="admin-count">Global defaults</span>
      </div>

      {error && (
        <div className="admin-alert">
          <AlertCircle size={18} />
          <span>{error}</span>
          {!loaded && (
            <button
              type="button"
              className="button button-outline button-sm"
              onClick={load}
            >
              Retry
            </button>
          )}
        </div>
      )}
      {savedNotice && (
        <div className="admin-alert admin-alert-ok">
          <CheckCircle2 size={18} />
          <span>{savedNotice}</span>
        </div>
      )}

      <div className="settings-card">
        <h3>Referred-candidate emails</h3>
        <p className="settings-hint">
          Referral invites are sent in batches from the Referrals panel. This
          limit protects your sending volume for the day. Resend Free allows
          100/day; paid Resend plans have no daily limit — set this to match
          your Resend plan. Counts referral sends only — custom and
          transactional mail are not counted.
        </p>
        {sendStatus && (
          <div className="settings-gauge">
            <span>
              Sent today: <strong>{sendStatus.sentToday}</strong> · Remaining:{" "}
              <strong>{sendStatus.remaining}</strong> of{" "}
              <strong>{sendStatus.dailyLimit}</strong>
            </span>
            <div
              className="overview-progress-track"
              role="progressbar"
              aria-label="Daily referral sends used"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={sentPercent}
            >
              <div
                className="overview-progress-bar"
                style={{ width: `${sentPercent}%` }}
              />
            </div>
          </div>
        )}
        <form onSubmit={saveLimit} className="settings-inline-form">
          <label htmlFor="daily-limit">Daily send limit</label>
          <input
            id="daily-limit"
            type="number"
            min={1}
            max={100000}
            disabled={savingLimit || !loaded}
            style={{ paddingLeft: 12 }}
            value={limitInput}
            onChange={(e) => setLimitInput(e.target.value)}
            className="filter-input settings-number"
          />
          <button
            type="submit"
            disabled={savingLimit || !loaded}
            className="button button-sm button-blue"
          >
            {savingLimit ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Save size={14} />
            )}
            Save
          </button>
        </form>
      </div>

      <div className="settings-card">
        <div className="flex items-center gap-2 mb-1">
          <Plus size={16} className="text-slate-500" />
          <h3 style={{ margin: 0 }}>Next step flow — global defaults</h3>
        </div>
        <p className="settings-hint">
          Room link and wait time are candidate-wide defaults. The
          waiting/ready screen wording is used on the referral confirmation
          page. Per-candidate overrides are set from the Applications panel.
        </p>
        <form onSubmit={saveContent} className="settings-form">
          {NEXT_STEP_FIELDS.map((field) => (
            <div key={field.key} className="settings-field">
              <label htmlFor={`next-step-${field.key}`} className="block text-sm font-medium text-slate-700 mb-1">
                {field.label}
              </label>
              {field.textarea ? (
                <textarea
                  id={`next-step-${field.key}`}
                  disabled={savingContent || !loaded}
                  value={content[field.key] ?? ""}
                  onChange={(e) =>
                    setContent((prev) => ({
                      ...prev,
                      [field.key]: e.target.value,
                    }))
                  }
                  className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent min-h-[80px]"
                />
              ) : (
                <input
                  id={`next-step-${field.key}`}
                  disabled={savingContent || !loaded}
                  type={field.key === "nextStepDelay" ? "number" : "text"}
                  min={field.key === "nextStepDelay" ? 5 : undefined}
                  max={field.key === "nextStepDelay" ? 300 : undefined}
                  value={content[field.key] ?? ""}
                  onChange={(e) =>
                    setContent((prev) => ({
                      ...prev,
                      [field.key]: e.target.value,
                    }))
                  }
                  className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              )}
              <p className="text-xs text-slate-400 mt-1">{field.hint}</p>
            </div>
          ))}
          <div className="settings-save-row">
            <button
              type="submit"
              disabled={savingContent || !loaded}
              className="button button-blue"
            >
              {savingContent ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Save size={15} />
              )}
              {savingContent ? " Saving…" : " Save next step defaults"}
            </button>
          </div>
        </form>
      </div>

      <div className="settings-card">
        <h3>Account</h3>
        <p className="settings-hint">
          Signed in as <strong>{adminEmailFromToken() || "admin"}</strong>.
          This session is protected by the admin password configured on the
          server (ADMIN_PASSWORD) — change it in your hosting provider&apos;s
          secret settings, not here.
        </p>
      </div>

      <div className="settings-card">
        <h3>Email streams</h3>
        <p className="settings-hint">
          Transactional mail (sign-in links, application confirmations and
          status updates) and outreach mail (referral invitations, Mail panel
          sends) use separate sender streams so campaigns never affect
          sign-in delivery. Streams are configured on the server via
          EMAIL_FROM, EMAIL_FROM_TRANSACTIONAL, EMAIL_FROM_OUTREACH and
          EMAIL_POSTAL_ADDRESS — they are intentionally not editable here.
        </p>
      </div>

      <div className="settings-card">
        <h3>Service</h3>
        <p className="settings-hint">
          Public site:{" "}
          <a href="/" target="_blank" rel="noreferrer">
            swiftjob.online
          </a>{" "}
          · Privacy policy and Terms are linked in the public footer. Daily
          referral send limit above applies to referral invitations only.
        </p>
      </div>
    </>
  );
}
