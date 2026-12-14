import { useEffect, useState, useCallback, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { getSocket } from "../lib/socket";
import type { MyVerification, QueueStatus } from "../lib/types";
import Icon from "../components/Icon";
import { clock } from "../lib/format";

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

function Factors() {
  return (
    <ul className="factor-list">
      {FACTORS.map((f) => (
        <li key={f}>
          <Icon name="check" size={16} />
          {f}
        </li>
      ))}
    </ul>
  );
}

/** Your box, and an empty one waiting to be filled. */
function WaitingArt() {
  return (
    <svg
      className="waiting-art"
      width="132"
      height="64"
      viewBox="0 0 132 64"
      fill="none"
      aria-hidden
    >
      <path d="M32 10 58 22 32 34 6 22Z" fill="var(--ink)" />
      <path d="M6 22v10l26 12V34Z" fill="var(--ink-strong)" />
      <path d="M58 22v10L32 44V34Z" fill="var(--ink)" />
      <g
        className="seek"
        stroke="var(--line-strong)"
        strokeWidth="1.6"
        strokeDasharray="3 3"
        strokeLinejoin="round"
      >
        <path d="M100 10l26 12-26 12-26-12Z" />
        <path d="M74 22v10l26 12 26-12V22M100 34v10" />
      </g>
      <path d="M62 30h8" stroke="var(--line-strong)" strokeWidth="1.6" strokeDasharray="2 3" />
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
      <div className="narrow" style={{ paddingTop: "4vh" }}>
        <span className="eyebrow">Matching</span>
        <h1>{pending ? "Almost there" : "Verify before you're matched"}</h1>
        <p className="muted">
          {pending
            ? "Your selfie is being reviewed, usually within a day. You can join the queue as soon as it's approved."
            : "Every partner on Blue-Box is a verified real person, including you. It takes one live selfie, which stays private unless you both choose to reveal."}
        </p>
        <Link to="/verify" className={pending ? "btn secondary" : "btn lg"}>
          {pending ? "Check status" : "Verify my identity"}
        </Link>
      </div>
    );
  }

  const since = status?.status === "WAITING" && status.since ? clock(status.since) : null;

  return (
    <div className="narrow" style={{ paddingTop: "4vh" }}>
      <span className="eyebrow">Matching</span>
      {waiting ? (
        <>
          <h1>Looking for your partner</h1>
          <WaitingArt />
          <p>
            We're waiting for someone compatible to join. You can close this page: the moment you're
            paired, your pact opens and it shows up on Today.
          </p>
          {since && <p className="muted small">In the queue since {since}.</p>}
          <button className="secondary" onClick={leaveQueue} disabled={busy}>
            Leave the queue
          </button>
          <details className="plain" style={{ marginTop: "2rem" }}>
            <summary>What we match on</summary>
            <Factors />
          </details>
        </>
      ) : (
        <>
          <h1>Find an accountability partner</h1>
          <p className="muted">
            You'll be paired with one person working toward a similar goal on a similar schedule. No
            browsing and no choosing, just a pact to show up every day.
          </p>
          <button className="lg" onClick={joinQueue} disabled={busy}>
            {busy ? "Joining…" : "Join the matching queue"}
          </button>
          <div className="divider" style={{ margin: "2rem 0 1.25rem" }} />
          <h2 className="section-label">What we match on</h2>
          <Factors />
        </>
      )}
      {error && (
        <p className="error-text" style={{ marginTop: "0.75rem" }}>
          {error}
        </p>
      )}
    </div>
  );
}
