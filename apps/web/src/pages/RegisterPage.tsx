import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AuthShell from "../components/AuthShell";

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await register(email, password, displayName);
      navigate("/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <>
        <h1>Create your account</h1>
        <p className="lead">
          Your name and email stay private. Partners only ever see your anonymous profile.
        </p>
        <form onSubmit={handleRegister}>
          <label>
            Your name
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              minLength={2}
              maxLength={50}
              autoComplete="name"
            />
            <span className="field-hint">
              Private. Your partner sees it only if you both choose to reveal.
            </span>
          </label>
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
              minLength={8}
              maxLength={128}
              pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*\d).*"
              title="At least one lowercase letter, one uppercase letter and one number"
              autoComplete="new-password"
            />
            <span className="field-hint">
              At least 8 characters, with an uppercase letter, a lowercase letter and a number.
            </span>
          </label>
          {error && <p className="error-text">{error}</p>}
          <button type="submit" className="lg" disabled={busy}>
            {busy ? "Creating…" : "Sign up"}
          </button>
        </form>
        <p className="after">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </>
    </AuthShell>
  );
}
