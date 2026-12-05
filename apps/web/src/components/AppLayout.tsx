import { NavLink, Outlet, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import BoxMark from "./BoxMark";
import ThemeToggle from "./ThemeToggle";
import { isModerator } from "../lib/types";

/** Authenticated shell — redirects to login / onboarding as needed. */
export default function AppLayout() {
  const { user, profile, loading, logout } = useAuth();

  if (loading) {
    return (
      <div className="center-page">
        <p className="muted">Loading…</p>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  if (!profile) return <Navigate to="/onboarding" replace />;

  return (
    <div className="app-shell">
      <header className="topnav">
        <NavLink to="/dashboard" className="brand">
          <BoxMark />
          Blue-Box
        </NavLink>
        <nav>
          <NavLink to="/dashboard">Today</NavLink>
          <NavLink to="/pact">Pact</NavLink>
          <NavLink to="/matching">Matching</NavLink>
          <NavLink to="/profile">Profile</NavLink>
          {isModerator(user.role) && <NavLink to="/review">Review</NavLink>}
          <ThemeToggle />
          <button className="ghost" onClick={() => void logout()}>
            Log out
          </button>
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  );
}
