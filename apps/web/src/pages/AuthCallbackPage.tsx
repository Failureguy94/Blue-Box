import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/** Handles the Google OAuth redirect: /auth/callback?token=<accessToken> */
export default function AuthCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { setTokenFromCallback } = useAuth();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    const token = params.get('token');
    if (!token) {
      navigate('/login');
      return;
    }
    void setTokenFromCallback(token).then(() => navigate('/dashboard'));
  }, [params, navigate, setTokenFromCallback]);

  return (
    <div className="center-page">
      <p className="muted">Signing you in…</p>
    </div>
  );
}
