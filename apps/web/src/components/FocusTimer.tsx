import { useEffect, useState, useCallback, useRef } from "react";
import { api } from "../lib/api";
import type { StudySession } from "../lib/types";
import { STOIC_URL } from "../lib/companion";

function fmt(seconds: number): string {
  const m = Math.floor(Math.abs(seconds) / 60);
  const s = Math.abs(seconds) % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Restrained draw-in checkmark shown briefly when a session completes. */
export function CheckDraw() {
  return (
    <svg className="check-draw" viewBox="0 0 52 52" aria-hidden>
      <circle cx="26" cy="26" r="26" />
      <path d="M15 27 l7 7 l15 -16" />
    </svg>
  );
}

const PRESETS = [25, 50, 90];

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
      <div className="timer">
        <span className={`status ${done ? "done" : "live"}`}>
          {done
            ? "Planned time reached. Finish when you're ready."
            : `Focusing · ${session.plannedMinutes} min planned`}
        </span>
        <div className={`timer-display${done ? " over" : ""}`} role="timer" aria-live="off">
          {done ? `+${fmt(elapsed - plannedSeconds)}` : fmt(remaining)}
        </div>
        <div className={`bar thin${done ? " done" : ""}`} aria-hidden>
          <span style={{ width: `${pct}%` }} />
        </div>
        <div className="row" style={{ marginTop: "0.5rem" }}>
          <button className={done ? "success" : undefined} onClick={complete} disabled={busy}>
            Finish session
          </button>
          <button className="ghost" onClick={cancel} disabled={busy}>
            Discard
          </button>
        </div>
        {error && <p className="error-text">{error}</p>}
      </div>
    );
  }

  if (justCompleted) {
    return (
      <div className="done-line">
        <CheckDraw />
        <div>
          <p>
            <strong>Session logged.</strong> Your partner can see it.
          </p>
          <button className="link" onClick={() => setJustCompleted(false)}>
            Start another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="timer">
      <div className="timer-row">
        <div className="timer-display" aria-label={`${planned} minutes`}>
          {fmt(planned * 60)}
        </div>
        <div className="presets" role="group" aria-label="Session length">
          {PRESETS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={planned === m}
              onClick={() => setPlanned(m)}
            >
              {m} min
            </button>
          ))}
        </div>
      </div>
      <input
        type="range"
        min={5}
        max={180}
        step={5}
        value={planned}
        onChange={(e) => setPlanned(Number(e.target.value))}
        aria-label="Planned focus minutes"
      />
      <div>
        <button onClick={start} disabled={busy}>
          {busy ? "Starting…" : "Start focus session"}
        </button>
      </div>
      {error && <p className="error-text">{error}</p>}
      <p className="muted small" style={{ margin: "0.6rem 0 0" }}>
        Phone keeps pulling you away?{" "}
        <a href={STOIC_URL} target="_blank" rel="noopener">
          STOIC
        </a>{" "}
        can block apps while you focus. Free on Android.
      </p>
    </div>
  );
}
