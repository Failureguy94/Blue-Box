import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AuthShell from "../components/AuthShell";

export default function RegisterPage() {
  const { register, verifyEmail } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<"form" | "otp">("form");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await register(email, password, displayName);
      setStep("otp");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await verifyEmail(email, otp);
      navigate("/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <div className="card auth-card">
        {step === "form" ? (
          <>
            <h2>Create your account</h2>
            <p className="muted">
              Your name and email stay private. Partners only ever see your anonymous profile.
            </p>
            <form onSubmit={handleRegister}>
              <label>
                Display name (private)
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={50}
                />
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
                Password (min 8 characters)
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </label>
              {error && <p className="error-text">{error}</p>}
              <button type="submit" disabled={busy}>
                {busy ? "Creating…" : "Sign up"}
              </button>
            </form>
            <p className="muted" style={{ marginTop: "1rem" }}>
              Already have an account? <Link to="/login">Log in</Link>
            </p>
          </>
        ) : (
          <>
            <h2>Check your email</h2>
            <p className="muted">
              We sent a 6-digit code to <strong>{email}</strong>.
            </p>
            <form onSubmit={handleVerify}>
              <label>
                Verification code
                <input
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  required
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="123456"
                />
              </label>
              {error && <p className="error-text">{error}</p>}
              <button type="submit" disabled={busy}>
                {busy ? "Verifying…" : "Verify email"}
              </button>
            </form>
          </>
        )}
      </div>
    </AuthShell>
  );
}
