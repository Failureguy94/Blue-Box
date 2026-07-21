import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="hero-landing">
      <h1>
        Study consistently with an anonymous{' '}
        <span style={{ color: 'var(--accent)' }}>accountability partner</span>
      </h1>
      <p>
        Blue-Box pairs you with one stranger who is also trying to stay
        disciplined. No photos. No chat. No browsing. Just repeated proof of
        effort — identity is earned, never given.
      </p>
      <div className="row" style={{ justifyContent: 'center' }}>
        {user ? (
          <Link to="/dashboard">
            <button>Go to dashboard</button>
          </Link>
        ) : (
          <>
            <Link to="/register">
              <button>Get started</button>
            </Link>
            <Link to="/login">
              <button className="secondary">Log in</button>
            </Link>
          </>
        )}
      </div>
      <div className="principles">
        <span className="badge neutral">Discipline over appearance</span>
        <span className="badge neutral">Consistency over motivation</span>
        <span className="badge neutral">Trust over identity</span>
        <span className="badge neutral">Accountability over social media</span>
      </div>
      <p className="muted" style={{ marginTop: '2rem' }}>
        Blue-Box is not a dating app. No profile photos, social handles, or
        unrestricted chat.
      </p>
    </div>
  );
}
