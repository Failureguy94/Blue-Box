import { useCallback, useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import BoxMark from "../components/BoxMark";
import ReportReviewList from "../components/ReportReviewList";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { isModerator, type PendingVerification } from "../lib/types";

const REJECT_REASONS = [
  "The gesture isn't visible. Please retake with your hand in the frame.",
  "Your face isn't clearly visible. Please retake in better light, facing the camera.",
  "This doesn't look like a live photo of a person.",
  "The photo doesn't match the age or gender on your profile."
];

function ReviewItem({ item, onDone }: { item: PendingVerification; onDone: () => void }) {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [reason, setReason] = useState(REJECT_REASONS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let url: string | null = null;
    api<Blob>(`/verification/review/${item.id}/photo`, { as: "blob" })
      .then((blob) => {
        url = URL.createObjectURL(blob);
        setPhotoUrl(url);
      })
      .catch(() => setError("Could not load the selfie"));
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [item.id]);

  async function decide(decision: "APPROVE" | "REJECT") {
    setBusy(true);
    setError("");
    try {
      await api(`/verification/review/${item.id}`, {
        method: "POST",
        body: decision === "REJECT" ? { decision, reason } : { decision }
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the decision");
      setBusy(false);
    }
  }

  return (
    <div className="card review-item">
      <div className="review-photo">
        {photoUrl ? (
          <img src={photoUrl} alt="Selfie awaiting review" />
        ) : (
          <span className="muted">Loading…</span>
        )}
      </div>
      <div className="review-body">
        <span className="eyebrow">{item.anonymousCode ?? "New user"}</span>
        <div className="review-check">
          <span className="muted">Asked to</span>
          <strong>{item.gesture}</strong>
        </div>
        <div className="review-check">
          <span className="muted">Claims</span>
          <strong>
            {item.declaredAge}, {item.declaredGender === "FEMALE" ? "female" : "male"}
          </strong>
        </div>
        <p className="field-hint">
          Submitted {new Date(item.submittedAt).toLocaleString()} · attempt {item.attempts}
        </p>

        <button onClick={() => void decide("APPROVE")} disabled={busy || !photoUrl}>
          Approve
        </button>

        <label style={{ marginTop: "0.9rem" }}>
          Reason shown to the user if rejected
          <select value={reason} onChange={(e) => setReason(e.target.value)}>
            {REJECT_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <button className="danger" onClick={() => void decide("REJECT")} disabled={busy}>
          Reject
        </button>
        {error && <p className="error-text">{error}</p>}
      </div>
    </div>
  );
}

/** Moderator queue: approve a selfie only if it is a live photo of a real
 *  person doing the requested gesture, and they match the claimed age and gender. */
export default function ReviewPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<PendingVerification[] | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"verification" | "reports">("verification");

  const load = useCallback(async () => {
    try {
      setItems(await api<PendingVerification[]>("/verification/review"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the review queue");
    }
  }, []);

  useEffect(() => {
    if (isModerator(user?.role)) void load();
  }, [load, user?.role]);

  if (!isModerator(user?.role)) return <Navigate to="/dashboard" replace />;

  return (
    <div className="app-shell">
      <header className="topnav">
        <Link to="/dashboard" className="brand">
          <BoxMark />
          Blue-Box
        </Link>
      </header>
      <main>
        <span className="eyebrow">Moderation</span>
        <h1 style={{ fontSize: "1.7rem", marginTop: "0.2rem" }}>
          {tab === "verification" ? "Verification review" : "Reports"}
        </h1>
        <div className="row" role="tablist" style={{ marginBottom: "1rem" }}>
          <button
            role="tab"
            aria-selected={tab === "verification"}
            className={tab === "verification" ? undefined : "secondary"}
            onClick={() => setTab("verification")}
          >
            Identity verification
          </button>
          <button
            role="tab"
            aria-selected={tab === "reports"}
            className={tab === "reports" ? undefined : "secondary"}
            onClick={() => setTab("reports")}
          >
            Reports
          </button>
        </div>

        {tab === "reports" ? (
          <ReportReviewList />
        ) : (
          <>
            <p className="muted" style={{ maxWidth: "60ch" }}>
              Approve only a live photo of a real person doing the requested gesture, who plausibly
              matches the claimed age and gender. Rejected selfies are deleted immediately.
            </p>

            {error && <p className="error-text">{error}</p>}
            {items && items.length === 0 && <p className="muted">Nothing waiting for review.</p>}

            <div className="review-list">
              {items?.map((item) => (
                <ReviewItem key={item.id} item={item} onDone={() => void load()} />
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
