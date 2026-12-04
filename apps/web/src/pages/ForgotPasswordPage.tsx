import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import AuthShell from "../components/AuthShell";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      // The API answers identically for known and unknown emails, so showing
      // the confirmation only on success does not enable enumeration. A failure
      // means the request itself did not go through (or the feature is off).
      await api("/auth/forgot-password", {
        method: "POST",
        body: { email }
      });
      setSent(true);
    } catch {
      setError("Password reset isn't available right now. Please try again later.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <div className="card auth-card">
        <h2>Reset password</h2>
        {sent ? (
          <p className="success-text">
            If an account with that email exists, a reset link has been sent.
          </p>
        ) : (
          <form onSubmit={handleSubmit}>
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            {error && <p className="error-text">{error}</p>}
            <button type="submit" disabled={busy}>
              {busy ? "Sending…" : "Send reset link"}
            </button>
          </form>
        )}
        <p className="muted" style={{ marginTop: "1rem" }}>
          <Link to="/login">Back to login</Link>
        </p>
      </div>
    </AuthShell>
  );
}
