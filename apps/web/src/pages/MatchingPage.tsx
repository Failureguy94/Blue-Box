import { useEffect, useState, useCallback, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { getSocket } from "../lib/socket";
import type { MyVerification, QueueStatus } from "../lib/types";

const POLL_MS = 10_000;

const FACTORS = [
  "Both partners verified with a live selfie",
  "Opposite-gender pairing (MVP hypothesis)",
  "Never a past partner, or anyone you reported or who reported you",
  "At most 4 years apart in age",
  "At most 3 hours apart in time zone",
  "At least an hour of shared study time each day",
  "Goal similarity",
  "Reliability compatibility",
  "A bonus when your exam dates are within a month of each other"
];

function Tick() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 12.5 L9.5 18 L20 6" />
    </svg>
  );
}

export default function MatchingPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<QueueStatus | null>(null);
  const [verification, setVerification] = useState<MyVerification | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const s = await api<QueueStatus>("/matching/queue/status");
      setStatus(s);
      if (s.status === "MATCHED") navigate("/pact");
    } catch {
      // ignore transient poll errors
    }
  }, [navigate]);

  useEffect(() => {
    void loadStatus();
    api<MyVerification>("/verification/me")
      .then(setVerification)
      .catch(() => setVerification(null));

    const socket = getSocket();
    const onMatched = () => navigate("/pact");
    socket?.on("pact:created", onMatched);

    pollRef.current = setInterval(() => void loadStatus(), POLL_MS);
    return () => {
      socket?.off("pact:created", onMatched);
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [loadStatus, navigate]);

  async function joinQueue() {
    setError("");
    setBusy(true);
    try {
      const result = await api<{ status: string }>("/matching/queue", {
        method: "POST"
      });
      if (result.status === "MATCHED") {
        navigate("/pact");
        return;
      }
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join queue");
    } finally {
      setBusy(false);
    }
  }

  async function leaveQueue() {
    setBusy(true);
    try {
      await api("/matching/queue", { method: "DELETE" });
      await loadStatus();
    } finally {
      setBusy(false);
    }
  }

  const waiting = status?.status === "WAITING";
  const needsVerification = !!verification && verification.status !== "APPROVED" && !waiting;

  if (needsVerification) {
    const pending = verification.status === "PENDING";
    return (
      <div className="center-page">
        <div className="card auth-card" style={{ textAlign: "center" }}>
          <span className="eyebrow">Matching</span>
          <h2 style={{ marginTop: "0.3rem" }}>
            {pending ? "Almost there" : "Verify before you're matched"}
          </h2>
          <p className="muted">
            {pending
              ? "Your selfie is being reviewed. You can join the queue as soon as it's approved."
              : "Every partner on Blue-Box is a verified real person — including you. It takes one live selfie, which stays private unless you both choose to reveal."}
          </p>
          <Link to="/verify" style={{ borderBottom: "none" }}>
            <button style={{ marginTop: "0.6rem" }}>
              {pending ? "Check status" : "Verify my identity"}
            </button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="center-page">
      <div className="card auth-card" style={{ textAlign: "center" }}>
        <span className="eyebrow">Matching</span>
        <h2 style={{ marginTop: "0.3rem" }}>Find an accountability partner</h2>

        {waiting ? (
          <>
            <div className="searching" aria-hidden>
              <div className="pulse-box" />
              <div className="dots">
                <span />
                <span />
                <span />
              </div>
            </div>
            <p className="muted">
              Searching for a compatible partner. You can close this page — we'll pair you the
              moment someone compatible joins.
            </p>
            <ul className="factor-list">
              {FACTORS.map((f) => (
                <li key={f}>
                  <Tick />
                  {f}
                </li>
              ))}
            </ul>
            <button
              className="danger"
              onClick={leaveQueue}
              disabled={busy}
              style={{ marginTop: "1.2rem" }}
            >
              Leave queue
            </button>
          </>
        ) : (
          <>
            <p className="muted">
              You'll be paired with one person working toward a similar goal on a similar schedule.
              No browsing, no choosing — just a pact to show up every day.
            </p>
            <ul className="factor-list">
              {FACTORS.map((f) => (
                <li key={f}>
                  <Tick />
                  {f}
                </li>
              ))}
            </ul>
            <button onClick={joinQueue} disabled={busy} style={{ marginTop: "1.2rem" }}>
              {busy ? "Joining…" : "Join the matching queue"}
            </button>
          </>
        )}
        {error && (
          <p className="error-text" style={{ marginTop: "0.7rem" }}>
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
