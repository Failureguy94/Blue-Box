import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { API_URL } from "../lib/api";
import AuthShell from "../components/AuthShell";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(email, password);
      navigate("/dashboard");
    } catch (err) {
      // #region agent log
      fetch("http://127.0.0.1:7936/ingest/3a2c6109-a6e6-4379-ba65-4b4b9d583acf", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "a8f14c" },
        body: JSON.stringify({
          sessionId: "a8f14c",
          runId: "pre-fix",
          hypothesisId: "D",
          location: "LoginPage.tsx:handleSubmit",
          message: "login catch",
          data: {
            errName: err instanceof Error ? err.name : typeof err,
            errMessage: err instanceof Error ? err.message.slice(0, 250) : String(err).slice(0, 250),
            apiUrl: API_URL
          },
          timestamp: Date.now()
        })
      }).catch(() => {});
      // #endregion
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <div className="card auth-card">
        <h2>Welcome back</h2>
        <p className="muted">Log in to continue your streak.</p>
        <form onSubmit={handleSubmit}>
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </label>
          {error && <p className="error-text">{error}</p>}
          <button type="submit" disabled={busy}>
            {busy ? "Logging in…" : "Log in"}
          </button>
        </form>
        <p className="muted" style={{ marginTop: "1rem" }}>
          No account? <Link to="/register">Sign up</Link> ·{" "}
          <Link to="/forgot-password">Forgot password?</Link>
        </p>
      </div>
    </AuthShell>
  );
}
