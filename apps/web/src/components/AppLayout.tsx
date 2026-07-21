import { NavLink, Outlet, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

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
          Blue<span>-Box</span>
        </NavLink>
        <nav>
          <NavLink to="/dashboard">Today</NavLink>
          <NavLink to="/pact">Pact</NavLink>
          <NavLink to="/matching">Matching</NavLink>
          <NavLink to="/profile">Profile</NavLink>
          <button
            className="secondary"
            style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
            onClick={() => void logout()}
          >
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
