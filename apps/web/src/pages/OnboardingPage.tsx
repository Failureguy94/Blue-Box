import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { examDateBounds } from "../lib/exam";
import { api } from "../lib/api";
import { formatWindow, timeToMinutes } from "../lib/schedule";
import { useAuth } from "../context/AuthContext";
import ThemeToggle from "../components/ThemeToggle";
import BoxMark from "../components/BoxMark";
import type { Gender } from "../lib/types";

const TIMEZONES = (
  typeof Intl.supportedValuesOf === "function"
    ? Intl.supportedValuesOf("timeZone")
    : ["UTC", "Asia/Kolkata", "America/New_York", "Europe/London"]
) as string[];

export default function OnboardingPage() {
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();

  const [age, setAge] = useState(18);
  const [gender, setGender] = useState<Gender>("MALE");
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC"
  );
  const [studyGoal, setStudyGoal] = useState("");
  const [scheduleStart, setScheduleStart] = useState("18:00");
  const [scheduleEnd, setScheduleEnd] = useState("22:00");
  const [dailyTarget, setDailyTarget] = useState(120);
  const [bio, setBio] = useState("");
  const [examDate, setExamDate] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api("/users/me/profile", {
        method: "POST",
        body: {
          age,
          gender,
          timezone,
          studyGoal,
          scheduleStartMinutes: timeToMinutes(scheduleStart),
          scheduleEndMinutes: timeToMinutes(scheduleEnd),
          dailyStudyTargetMinutes: dailyTarget,
          ...(examDate ? { examDate } : {}),
          bio
        }
      });
      await refreshProfile();
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center-page">
      <div style={{ position: "fixed", top: "1.1rem", right: "1.25rem", zIndex: 5 }}>
        <ThemeToggle />
      </div>
      <div className="card" style={{ width: "100%", maxWidth: 520 }}>
        <div className="auth-brand" style={{ justifyContent: "flex-start", marginBottom: "1rem" }}>
          <BoxMark size={22} />
          Blue-Box
        </div>
        <span className="eyebrow">Step 2 of 2 · Anonymous profile</span>
        <h2 style={{ marginTop: "0.3rem" }}>Build your anonymous profile</h2>
        <p className="onboarding-steps">
          Partners never see your name, email, or photo — only your discipline. Each field below is
          used for matching and accountability, nothing else.
        </p>
        <form onSubmit={handleSubmit}>
          <div className="grid-2">
            <label>
              Age (18–30)
              <input
                type="number"
                min={18}
                max={30}
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                required
              />
            </label>
            <label>
              Gender (used for matching)
              <select value={gender} onChange={(e) => setGender(e.target.value as Gender)}>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
              </select>
            </label>
          </div>
          <label>
            Timezone (aligns your study windows)
            <select value={timezone} onChange={(e) => setTimezone(e.target.value)}>
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </label>
          <label>
            Study goal or exam (matches you with similar goals)
            <input
              value={studyGoal}
              onChange={(e) => setStudyGoal(e.target.value)}
              placeholder="e.g. JEE Advanced 2027, GATE CS, Placements"
              required
              maxLength={100}
            />
          </label>
          <div className="grid-2">
            <label>
              Study window start
              <input
                type="time"
                value={scheduleStart}
                onChange={(e) => setScheduleStart(e.target.value)}
                required
              />
            </label>
            <label>
              Study window end
              <input
                type="time"
                value={scheduleEnd}
                onChange={(e) => setScheduleEnd(e.target.value)}
                required
              />
            </label>
          </div>
          <label>
            Daily study target: {Math.floor(dailyTarget / 60)}h {dailyTarget % 60}m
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
            Short anonymous bio (optional)
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={280}
              placeholder="What are you working toward? No names, no handles."
            />
          </label>
          {error && <p className="error-text">{error}</p>}
          <button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Create profile"}
          </button>
          <p className="muted">
            Preview: your window is{" "}
            {formatWindow(timeToMinutes(scheduleStart), timeToMinutes(scheduleEnd))} local time.
            Night owl? An end time before the start runs past midnight.
          </p>
        </form>
      </div>
    </div>
  );
}
