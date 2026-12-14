import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import AnonymousMark from "../components/AnonymousMark";
import type { ActivePact } from "../lib/types";

const REASONS = [
  { value: "HARASSMENT", label: "Harassment" },
  { value: "IDENTITY_PRESSURE", label: "Pressuring me to reveal identity" },
  { value: "SPAM", label: "Spam or misuse" },
  { value: "INAPPROPRIATE_BIO", label: "Inappropriate bio" },
  { value: "OTHER", label: "Other" }
];

export default function ReportPage() {
  const navigate = useNavigate();
  const [pact, setPact] = useState<ActivePact | null>(null);
  const [reason, setReason] = useState("HARASSMENT");
  const [details, setDetails] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [alsoBlock, setAlsoBlock] = useState(false);

  useEffect(() => {
    void api<ActivePact | null>("/pacts/active")
      .then(setPact)
      .catch(() => setPact(null));
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!pact) return;
    setError("");
    setBusy(true);
    try {
      await api("/reports", {
        method: "POST",
        body: { pactId: pact.id, reason, details }
      });
      if (alsoBlock) {
        await api(`/pacts/${pact.id}/block`, { method: "POST" });
      }
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit report");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="narrow" style={{ paddingTop: "4vh", maxWidth: 480 }}>
      <div>
        <h1>Report your partner</h1>
        <p className="muted">Reports are confidential, and a moderator reviews every one.</p>
        {done ? (
          <>
            <p className="success-text">
              Report submitted. Our moderation team will review it.
              {alsoBlock && " You've blocked this person and the pact has ended."}
            </p>
            <button onClick={() => navigate(alsoBlock ? "/matching" : "/pact")}>
              {alsoBlock ? "Find a new partner" : "Back to pact"}
            </button>
          </>
        ) : pact ? (
          <form onSubmit={handleSubmit}>
            <div className="partner-head" style={{ marginBottom: "0.4rem" }}>
              <AnonymousMark seed={pact.partner.anonymousCode} size={36} />
              <div className="who">
                <span className="code">{pact.partner.anonymousCode}</span>
                <span className="muted small">Your current partner</span>
              </div>
            </div>
            <label>
              Reason
              <select value={reason} onChange={(e) => setReason(e.target.value)}>
                {REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>
                What happened? <span className="field-hint">(optional)</span>
              </span>
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                maxLength={1000}
              />
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={alsoBlock}
                onChange={(e) => setAlsoBlock(e.target.checked)}
              />
              <span>
                Also block this person. This ends the pact and you'll never be matched again.
              </span>
            </label>
            {error && <p className="error-text">{error}</p>}
            <button type="submit" className="danger" disabled={busy}>
              {busy ? "Submitting…" : "Submit report"}
            </button>
          </form>
        ) : (
          <p className="muted">
            You need an active pact to file a report — reports apply to your current partner.
          </p>
        )}
      </div>
    </div>
  );
}
