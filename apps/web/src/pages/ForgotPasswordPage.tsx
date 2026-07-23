import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import AuthShell from "../components/AuthShell";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/auth/forgot-password", {
        method: "POST",
        body: { email }
      });
    } finally {
      // Always show the same confirmation — no email enumeration
      setSent(true);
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
