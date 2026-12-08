import { useEffect, useState, type FormEvent } from "react";
import { api } from "../lib/api";
import { formatWindow, minutesToTime, timeToMinutes } from "../lib/schedule";
import { useAuth } from "../context/AuthContext";
import { examDateBounds } from "../lib/exam";
import AnonymousMark from "../components/AnonymousMark";
import type { PactHistoryItem } from "../lib/types";

interface SessionInfo {
  sessionId: string;
  deviceInfo: string;
  ipAddress: string;
  createdAt: string;
  lastActiveAt: string;
}

export default function ProfilePage() {
  const { user, profile, refreshProfile, logout } = useAuth();

  const [studyGoal, setStudyGoal] = useState("");
  const [bio, setBio] = useState("");
  const [examDate, setExamDate] = useState("");
  const [scheduleStart, setScheduleStart] = useState("18:00");
  const [scheduleEnd, setScheduleEnd] = useState("22:00");
  const [dailyTarget, setDailyTarget] = useState(120);
  const [emailReminders, setEmailReminders] = useState(true);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [pactHistory, setPactHistory] = useState<PactHistoryItem[]>([]);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);

  useEffect(() => {
    if (profile) {
      setStudyGoal(profile.studyGoal);
      setBio(profile.bio);
      setScheduleStart(minutesToTime(profile.scheduleStartMinutes));
      setScheduleEnd(minutesToTime(profile.scheduleEndMinutes));
      setDailyTarget(profile.dailyStudyTargetMinutes);
      setEmailReminders(profile.emailReminders ?? true);
      setExamDate(profile.examDate ?? "");
    }
  }, [profile]);

  async function block(pactId: string) {
    try {
      await api(`/pacts/${pactId}/block`, { method: "POST" });
      setPactHistory((hs) => hs.map((h) => (h.id === pactId ? { ...h, blockedByMe: true } : h)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not block");
    }
  }

  useEffect(() => {
    void api<PactHistoryItem[]>("/pacts/history")
      .then(setPactHistory)
      .catch(() => setPactHistory([]));
    void api<SessionInfo[]>("/auth/sessions")
      .then(setSessions)
      .catch(() => setSessions([]));
  }, []);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSaved(false);
    setBusy(true);
    try {
      await api("/users/me/profile", {
        method: "PATCH",
        body: {
          studyGoal,
          bio,
          scheduleStartMinutes: timeToMinutes(scheduleStart),
          scheduleEndMinutes: timeToMinutes(scheduleEnd),
          dailyStudyTargetMinutes: dailyTarget,
          emailReminders,
          examDate: examDate || null
        }
      });
      await refreshProfile();
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  async function revokeOtherSessions() {
    await api("/auth/sessions", { method: "DELETE" });
    const list = await api<SessionInfo[]>("/auth/sessions");
    setSessions(list);
  }

  if (!profile) {
    return <p className="muted">Loading profile…</p>;
  }

  return (
    <div>
      <div className="partner-head" style={{ marginBottom: "1.2rem" }}>
        <AnonymousMark seed={profile.anonymousCode} size={52} />
        <div className="who">
          <span className="eyebrow">Your anonymous identity</span>
          <h1 style={{ fontSize: "1.5rem", margin: 0 }}>{profile.anonymousCode}</h1>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2>Anonymous profile</h2>
          <form onSubmit={handleSave}>
            <label>
              Study goal
              <input
                value={studyGoal}
                onChange={(e) => setStudyGoal(e.target.value)}
                maxLength={100}
                required
              />
            </label>
            <div className="grid-2">
              <label>
                Window start
                <input
                  type="time"
                  value={scheduleStart}
                  onChange={(e) => setScheduleStart(e.target.value)}
                />
              </label>
              <label>
                Window end
                <input
                  type="time"
                  value={scheduleEnd}
                  onChange={(e) => setScheduleEnd(e.target.value)}
                />
              </label>
            </div>
            <p className="field-hint" style={{ marginTop: "-0.4rem" }}>
              {formatWindow(timeToMinutes(scheduleStart), timeToMinutes(scheduleEnd))} local time.
              An end time before the start runs past midnight.
            </p>
            <label>
              Daily target: {Math.floor(dailyTarget / 60)}h {dailyTarget % 60}m
              <input
                type="range"
                min={15}
                max={720}
                step={15}
                value={dailyTarget}
                onChange={(e) => setDailyTarget(Number(e.target.value))}
              />
            </label>
            <label>
              Exam date (optional)
              <input
                type="date"
                value={examDate}
                min={examDateBounds().min}
                max={examDateBounds().max}
                onChange={(e) => setExamDate(e.target.value)}
              />
            </label>
            <label>
              Bio
              <textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={280} />
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={emailReminders}
                onChange={(e) => setEmailReminders(e.target.checked)}
              />
              <span>
                Email me if I haven't checked in an hour before my study window ends, and when my
                partner nudges me
              </span>
            </label>
            {error && <p className="error-text">{error}</p>}
            {saved && <p className="success-text">Saved.</p>}
            <button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save changes"}
            </button>
          </form>
        </div>

        <div>
          <div className="card">
            <h2>Private account</h2>
            <p className="muted">Never shown to partners before mutual reveal.</p>
            <p>
              <strong>{user?.displayName}</strong>
              <br />
              <span className="muted">{user?.email}</span>
            </p>
            <button className="danger" onClick={() => void logout()}>
              Log out
            </button>
          </div>

          <div className="card">
            <h2>Active sessions</h2>
            <ul className="event-feed">
              {sessions.map((s) => (
                <li key={s.sessionId}>
                  <span>{s.deviceInfo.slice(0, 48)}</span>
                  <span className="when">{new Date(s.lastActiveAt).toLocaleDateString()}</span>
                </li>
              ))}
            </ul>
            {sessions.length > 1 && (
              <button
                className="secondary"
                style={{ marginTop: "0.8rem" }}
                onClick={() => void revokeOtherSessions()}
              >
                Log out other devices
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <h2>Pact history</h2>
        {pactHistory.length === 0 ? (
          <p className="muted">No past pacts.</p>
        ) : (
          <ul className="event-feed">
            {pactHistory.map((h) => (
              <li key={h.id}>
                <span>
                  {h.partnerAnonymousCode} — {h.partnerStudyGoal} (
                  {h.endReason.toLowerCase().replace("_", " ")})
                </span>
                <span className="when">
                  {new Date(h.startedAt).toLocaleDateString()} –{" "}
                  {new Date(h.endedAt).toLocaleDateString()}
                  {" · "}
                  {h.blockedByMe ? (
                    <span className="muted">Blocked</span>
                  ) : (
                    <button className="ghost" onClick={() => void block(h.id)}>
                      Block
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
