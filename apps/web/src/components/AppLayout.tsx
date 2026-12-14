import { NavLink, Outlet, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import BoxMark from "./BoxMark";
import Icon, { type IconName } from "./Icon";
import ThemeToggle from "./ThemeToggle";
import { isModerator } from "../lib/types";

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: "/dashboard", label: "Today", icon: "today" },
  { to: "/pact", label: "Pact", icon: "pact" },
  { to: "/matching", label: "Matching", icon: "match" },
  { to: "/profile", label: "Profile", icon: "profile" }
];

/** Authenticated shell — redirects to login / onboarding as needed. */
export default function AppLayout() {
  const { user, profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="center-page">
        <p className="muted">Loading…</p>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  if (!profile) return <Navigate to="/onboarding" replace />;

  const tabs = isModerator(user.role)
    ? [...TABS, { to: "/review", label: "Review", icon: "review" as const }]
    : TABS;

  return (
    <div className="app-shell">
      <header className="topnav">
        <NavLink to="/dashboard" className="brand">
          <BoxMark />
          Blue-Box
        </NavLink>
        <nav className="tabs" aria-label="Main">
          {tabs.map((t) => (
            <NavLink key={t.to} to={t.to}>
              {t.label}
            </NavLink>
          ))}
        </nav>
        <div className="end">
          <ThemeToggle />
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <nav className="tabbar" aria-label="Main">
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to}>
            <Icon name={t.icon} size={22} />
            {t.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
