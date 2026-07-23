import { useEffect, useState, useCallback, useRef } from "react";
import { api } from "../lib/api";
import type { StudySession } from "../lib/types";

function fmt(seconds: number): string {
  const m = Math.floor(Math.abs(seconds) / 60);
  const s = Math.abs(seconds) % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Restrained draw-in checkmark shown briefly when a session completes. */
function CheckDraw() {
  return (
    <svg className="check-draw" viewBox="0 0 52 52" aria-hidden>
      <circle cx="26" cy="26" r="23" />
      <path d="M15 27 l7 7 l15 -16" />
    </svg>
  );
}

interface Props {
  onSessionChange: () => void;
}

/** Focus timer — drives study sessions against the API. */
export default function FocusTimer({ onSessionChange }: Props) {
  const [session, setSession] = useState<StudySession | null>(null);
  const [planned, setPlanned] = useState(50);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [justCompleted, setJustCompleted] = useState(false);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadActive = useCallback(async () => {
    try {
      const active = await api<StudySession | null>("/study/sessions/active");
      setSession(active);
    } catch {
      setSession(null);
    }
  }, []);

  useEffect(() => {
    void loadActive();
  }, [loadActive]);

  useEffect(() => {
    if (tickRef.current) clearInterval(tickRef.current);
    if (!session) {
      setElapsed(0);
      return;
    }
    const started = new Date(session.startedAt).getTime();
    const tick = () => setElapsed(Math.floor((Date.now() - started) / 1000));
    tick();
    tickRef.current = setInterval(tick, 1000);
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
    };
  }, [session]);

  async function start() {
    setError("");
    setBusy(true);
    try {
      const s = await api<StudySession>("/study/sessions", {
        method: "POST",
        body: { plannedMinutes: planned }
      });
      setSession(s);
      onSessionChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start");
    } finally {
      setBusy(false);
    }
  }

  async function complete() {
    if (!session) return;
    setError("");
    setBusy(true);
    try {
      await api(`/study/sessions/${session.id}/complete`, {
        method: "POST",
        body: {}
      });
      setSession(null);
      setJustCompleted(true);
      window.setTimeout(() => setJustCompleted(false), 2200);
      onSessionChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete");
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!session) return;
    setBusy(true);
    try {
      await api(`/study/sessions/${session.id}/cancel`, { method: "POST" });
      setSession(null);
      onSessionChange();
    } finally {
      setBusy(false);
    }
  }

  if (session) {
    const plannedSeconds = session.plannedMinutes * 60;
    const remaining = plannedSeconds - elapsed;
    const pct = Math.min(100, (elapsed / plannedSeconds) * 100);
    const done = remaining <= 0;

    return (
      <div className="timer-ring">
        <span className={`tag ${done ? "good" : "pending"}`}>
          {done ? "Target reached — finish when ready" : "Focus session active"}
        </span>
        <div className={`timer-display${done ? " over" : ""}`}>
          {done ? `+${fmt(elapsed - plannedSeconds)}` : fmt(remaining)}
        </div>
        <div className="progress-bar">
          <div className={`fill ${done ? "done" : ""}`} style={{ width: `${pct}%` }} />
        </div>
        <div className="row">
          <button className="success" onClick={complete} disabled={busy}>
            Complete session
          </button>
          <button className="danger" onClick={cancel} disabled={busy}>
            Cancel
          </button>
        </div>
        {error && <p className="error-text">{error}</p>}
      </div>
    );
  }

  if (justCompleted) {
    return (
      <div className="timer-ring">
        <CheckDraw />
        <p className="success-text" style={{ textAlign: "center" }}>
          Session logged. That's on the record.
        </p>
        <button
          className="secondary"
          onClick={() => setJustCompleted(false)}
          style={{ marginTop: "0.6rem" }}
        >
          Start another
        </button>
      </div>
    );
  }

  return (
    <div className="timer-ring">
      <div className="timer-display">{fmt(planned * 60)}</div>
      <label style={{ width: "100%" }}>
        Planned focus: {planned} min
        <input
          type="range"
          min={5}
          max={180}
          step={5}
          value={planned}
          onChange={(e) => setPlanned(Number(e.target.value))}
        />
      </label>
      <button onClick={start} disabled={busy} style={{ marginTop: "0.8rem" }}>
        {busy ? "Starting…" : "Start focus session"}
      </button>
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}
