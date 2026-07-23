import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import AuthShell from "../components/AuthShell";

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [newPassword, setNewPassword] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api("/auth/reset-password", {
        method: "POST",
        body: { token, newPassword }
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <div className="card auth-card">
        <h2>Set a new password</h2>
        {done ? (
          <>
            <p className="success-text">Password updated.</p>
            <Link to="/login">
              <button>Log in</button>
            </Link>
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <label>
              New password (min 8 characters)
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </label>
            {error && <p className="error-text">{error}</p>}
            <button type="submit" disabled={busy || !token}>
              {busy ? "Saving…" : "Reset password"}
            </button>
            {!token && <p className="error-text">Missing reset token in the link.</p>}
          </form>
        )}
      </div>
    </AuthShell>
  );
}
