import { Link, Redirect } from "wouter";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  Briefcase,
  ClipboardList,
  ContactRound,
  LayoutDashboard,
  Link2,
  Loader2,
  LogOut,
  Megaphone,
  Menu,
  Send,
  Settings,
  WalletCards,
  X,
} from "lucide-react";
import { clearAdminToken, getAdminToken } from "@/lib/adminApi";

export type AdminView =
  | "overview"
  | "applications"
  | "referrals"
  | "candidate-referrals"
  | "contacts"
  | "jobs"
  | "mail"
  | "campaigns"
  | "activity"
  | "settings";

const NAV_GROUPS: {
  label: string;
  items: {
    view: AdminView;
    label: string;
    href: string;
    icon: typeof LayoutDashboard;
  }[];
}[] = [
  {
    label: "Dashboard",
    items: [
      {
        view: "overview",
        label: "Overview",
        href: "/admin",
        icon: LayoutDashboard,
      },
    ],
  },
  {
    label: "Hiring",
    items: [
      {
        view: "applications",
        label: "Applications",
        href: "/admin/applications",
        icon: ClipboardList,
      },
      {
        view: "referrals",
        label: "Referrals",
        href: "/admin/referrals",
        icon: Link2,
      },
      {
        view: "candidate-referrals",
        label: "Referral rewards",
        href: "/admin/candidate-referrals",
        icon: WalletCards,
      },
      {
        view: "contacts",
        label: "Contacts",
        href: "/admin/contacts",
        icon: ContactRound,
      },
      { view: "jobs", label: "Jobs", href: "/admin/jobs", icon: Briefcase },
    ],
  },
  {
    label: "Growth",
    items: [
      {
        view: "campaigns",
        label: "Campaigns",
        href: "/admin/campaigns",
        icon: Megaphone,
      },
    ],
  },
  {
    label: "Communications",
    items: [
      { view: "mail", label: "Send mail", href: "/admin/mail", icon: Send },
    ],
  },
  {
    label: "System",
    items: [
      {
        view: "activity",
        label: "Activity log",
        href: "/admin/activity",
        icon: Activity,
      },
      {
        view: "settings",
        label: "Settings",
        href: "/admin/settings",
        icon: Settings,
      },
    ],
  },
];

interface AdminLayoutProps {
  view?: AdminView;
  children: ReactNode | ((token: string) => ReactNode);
}

export function AdminLayout({ view, children }: AdminLayoutProps) {
  const [token, setToken] = useState<string | null>(() => getAdminToken());
  const [loggedOut, setLoggedOut] = useState(false);
  // The <=720px rules in index.css predate the later "new admin shell"
  // block, so the fixed 238px sidebar + flex row win the cascade on
  // small screens and squeeze .admin-main. Track the breakpoint in JS
  // and restore the intended stacked layout with sparing inline styles
  // below; nav starts closed on narrow screens, open on desktop.
  const [isNarrow, setIsNarrow] = useState<boolean>(() =>
    typeof window === "undefined"
      ? false
      : window.matchMedia("(max-width: 720px)").matches,
  );
  const [navOpen, setNavOpen] = useState<boolean>(() =>
    typeof window === "undefined"
      ? true
      : !window.matchMedia("(max-width: 720px)").matches,
  );
  const navToggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setToken(getAdminToken());
  }, []);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 720px)");
    const onChange = (event: MediaQueryListEvent) => {
      setIsNarrow(event.matches);
      setNavOpen(!event.matches);
    };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!navOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // Never collapse the nav (or steal focus) while a modal is open.
        if (document.querySelector('.modal-content, [aria-modal="true"]')) {
          return;
        }
        setNavOpen(false);
        navToggleRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navOpen]);

  if (!token) {
    return <Redirect to="/admin/login" />;
  }

  if (loggedOut) {
    return <Redirect to="/admin/login" />;
  }

  const handleLogout = () => {
    clearAdminToken();
    setLoggedOut(true);
  };

  return (
    <div className="admin-shell">
      <a className="sj-skip-link" href="#admin-content">Skip to main content</a>
      <header className="admin-topbar">
        <Link href="/admin" className="admin-brand">
          <img src="/swiftjob-mark-light.png?v=supplied-20260912" alt="" aria-hidden="true" />
          <span>SwiftJob</span>
          <span className="admin-brand-area">admin</span>
        </Link>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            ref={navToggleRef}
            type="button"
            onClick={() => setNavOpen((open) => !open)}
            className="admin-logout-btn"
            aria-expanded={navOpen}
            aria-controls="admin-sidebar"
            aria-label={
              navOpen ? "Hide admin navigation" : "Show admin navigation"
            }
          >
            {navOpen ? <X size={15} aria-hidden="true" /> : <Menu size={15} aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="admin-logout-btn"
          >
            <LogOut size={15} aria-hidden="true" />
            Logout
          </button>
        </div>
      </header>

      <div
        className="admin-body"
        style={isNarrow ? { display: "block", width: "100%" } : undefined}
      >
        <nav
          id="admin-sidebar"
          className="admin-sidebar"
          aria-label="Admin navigation"
          style={
            !navOpen
              ? { display: "none" }
              : isNarrow
                ? {
                    width: "100%",
                    padding: "10px 12px 4px",
                    position: "static",
                    display: "flex",
                    gap: 14,
                    overflowX: "auto",
                  }
                : undefined
          }
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="admin-nav-group">
              <div className="admin-nav-group-label">{group.label}</div>
              {group.items.map((item) => (
                <Link
                  key={item.view}
                  href={item.href}
                  className={`admin-nav-link${view === item.view ? " active" : ""}`}
                  aria-current={view === item.view ? "page" : undefined}
                >
                  <item.icon size={16} aria-hidden="true" />
                  {item.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>

        <main
          id="admin-content"
          tabIndex={-1}
          className="admin-main"
          style={
            isNarrow
              ? {
                  width: "100%",
                  padding: "18px 14px 60px",
                  overflowX: "auto",
                  boxSizing: "border-box",
                }
              : undefined
          }
        >
          <Suspense
            fallback={
              <div className="admin-loading" role="status" aria-label="Loading page">
                <Loader2 size={32} className="animate-spin" aria-hidden="true" />
                <p>Loading page</p>
              </div>
            }
          >
            {typeof children === "function" ? children(token) : children}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
