import { useEffect, useState, type FormEvent } from "react";
import { api } from "../lib/api";
import { formatWindow, minutesToTime, timeToMinutes } from "../lib/schedule";
import { useAuth } from "../context/AuthContext";
import { examDateBounds } from "../lib/exam";
import AnonymousMark from "../components/AnonymousMark";
import type { PactHistoryItem } from "../lib/types";
import { hoursMinutes, shortDate } from "../lib/format";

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
      <div className="page-head">
        <div className="partner-head">
          <AnonymousMark seed={profile.anonymousCode} size={56} />
          <div className="who">
            <span className="eyebrow">What partners see instead of your name</span>
            <h1 style={{ letterSpacing: "0.005em" }}>{profile.anonymousCode}</h1>
          </div>
        </div>
      </div>

      <div className="pact-grid">
        <form onSubmit={handleSave} className="card" style={{ padding: "1.5rem" }}>
          <fieldset>
            <legend>Your goal</legend>
            <label>
              Exam or goal
              <input
                value={studyGoal}
                onChange={(e) => setStudyGoal(e.target.value)}
                maxLength={100}
                required
              />
            </label>
            <label>
              <span>
                Exam date <span className="field-hint">(optional)</span>
              </span>
              <input
                type="date"
                value={examDate}
                min={examDateBounds().min}
                max={examDateBounds().max}
                onChange={(e) => setExamDate(e.target.value)}
              />
            </label>
          </fieldset>

          <fieldset>
            <legend>When you study</legend>
            <div className="grid-2">
              <label>
                From
                <input
                  type="time"
                  value={scheduleStart}
                  onChange={(e) => setScheduleStart(e.target.value)}
                />
              </label>
              <label>
                Until
                <input
                  type="time"
                  value={scheduleEnd}
                  onChange={(e) => setScheduleEnd(e.target.value)}
                />
              </label>
            </div>
            <p className="field-hint" style={{ margin: "-0.4rem 0 0" }}>
              {formatWindow(timeToMinutes(scheduleStart), timeToMinutes(scheduleEnd))} your time (
              {profile.timezone.replace(/_/g, " ")}). An end time before the start runs past
              midnight.
            </p>
            <div>
              <div className="target-readout">
                <label htmlFor="daily-target">Daily study target</label>
                <span className="figure tnum">{hoursMinutes(dailyTarget)}</span>
              </div>
              <input
                id="daily-target"
                type="range"
                min={15}
                max={720}
                step={15}
                value={dailyTarget}
                onChange={(e) => setDailyTarget(Number(e.target.value))}
              />
            </div>
          </fieldset>

          <fieldset>
            <legend>About you</legend>
            <label>
              Short bio
              <textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={280} />
              <span className="field-hint">No names, numbers, links or handles.</span>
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
          </fieldset>

          {error && <p className="error-text">{error}</p>}
          <div className="row">
            <button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save changes"}
            </button>
            {saved && <span className="success-text">Saved.</span>}
          </div>
        </form>

        <aside>
          <div className="card">
            <h2>Private account</h2>
            <p className="muted small">
              Never shown to a partner unless you both choose to reveal.
            </p>
            <dl className="facts">
              <div>
                <dt>Name</dt>
                <dd>{user?.displayName}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd style={{ overflowWrap: "anywhere" }}>{user?.email}</dd>
              </div>
            </dl>
            <button
              className="secondary block"
              style={{ marginTop: "1rem" }}
              onClick={() => void logout()}
            >
              Log out
            </button>
          </div>

          <div className="card">
            <h2>Signed-in devices</h2>
            <ul className="rows">
              {sessions.map((s) => (
                <li key={s.sessionId}>
                  <span>{s.deviceInfo.slice(0, 48)}</span>
                  <span className="muted small">{shortDate(s.lastActiveAt)}</span>
                </li>
              ))}
            </ul>
            {sessions.length > 1 && (
              <button
                className="secondary"
                style={{ marginTop: "0.75rem" }}
                onClick={() => void revokeOtherSessions()}
              >
                Log out other devices
              </button>
            )}
          </div>

          <div className="card">
            <h2>Past pacts</h2>
            {pactHistory.length === 0 ? (
              <p className="muted small" style={{ margin: 0 }}>
                None yet.
              </p>
            ) : (
              <ul className="rows">
                {pactHistory.map((h) => (
                  <li key={h.id} style={{ alignItems: "flex-start" }}>
                    <span>
                      <strong style={{ fontFamily: "var(--serif)" }}>
                        {h.partnerAnonymousCode}
                      </strong>
                      <br />
                      <span className="muted small">
                        {shortDate(h.startedAt)} – {shortDate(h.endedAt)} ·{" "}
                        {END_LABELS[h.endReason] ?? h.endReason.toLowerCase().replace(/_/g, " ")}
                      </span>
                    </span>
                    {h.blockedByMe ? (
                      <span className="muted small">Blocked</span>
                    ) : (
                      <button className="link danger small" onClick={() => void block(h.id)}>
                        Block
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

const END_LABELS: Record<string, string> = {
  GHOSTED: "went quiet",
  USER_LEFT: "ended",
  MUTUAL: "ended together",
  MODERATION: "ended by a moderator"
};
