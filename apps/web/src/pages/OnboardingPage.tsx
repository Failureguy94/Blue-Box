import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { examDateBounds } from "../lib/exam";
import { api } from "../lib/api";
import { formatWindow, timeToMinutes } from "../lib/schedule";
import { useAuth } from "../context/AuthContext";
import AuthShell from "../components/AuthShell";
import { hoursMinutes } from "../lib/format";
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
    <AuthShell wide>
      <span className="eyebrow">Step 2 of 2</span>
      <h1>Your anonymous profile</h1>
      <p className="lead">
        Partners never see your name, email or photo. They see your goal, your hours and whether you
        showed up. Everything here is used for matching, nothing else.
      </p>
      <form onSubmit={handleSubmit} className="card" style={{ padding: "1.5rem" }}>
        <fieldset>
          <legend>About you</legend>
          <div className="grid-2">
            <label>
              Age
              <input
                type="number"
                min={18}
                max={30}
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                required
              />
              <span className="field-hint">Blue-Box is for ages 18 to 30.</span>
            </label>
            <label>
              Gender
              <select value={gender} onChange={(e) => setGender(e.target.value as Gender)}>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
              </select>
              <span className="field-hint">Used only for matching.</span>
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>Your goal</legend>
          <label>
            Exam or goal
            <input
              value={studyGoal}
              onChange={(e) => setStudyGoal(e.target.value)}
              placeholder="e.g. JEE Advanced 2027, GATE CS, placements"
              required
              maxLength={100}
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
                required
              />
            </label>
            <label>
              Until
              <input
                type="time"
                value={scheduleEnd}
                onChange={(e) => setScheduleEnd(e.target.value)}
                required
              />
            </label>
          </div>
          <p className="field-hint" style={{ margin: "-0.4rem 0 0" }}>
            {formatWindow(timeToMinutes(scheduleStart), timeToMinutes(scheduleEnd))} your time.
            Night owl? An end time before the start runs past midnight.
          </p>
          <label>
            Time zone
            <select value={timezone} onChange={(e) => setTimezone(e.target.value)}>
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </label>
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
            <p className="field-hint" style={{ margin: 0 }}>
              The bar you're held to every day. You can change it later.
            </p>
          </div>
        </fieldset>

        <fieldset>
          <legend>A line about you</legend>
          <label>
            <span>
              Short bio <span className="field-hint">(optional)</span>
            </span>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={280}
              placeholder="What are you working toward? No names, numbers or handles."
            />
          </label>
        </fieldset>

        {error && <p className="error-text">{error}</p>}
        <button type="submit" className="lg" disabled={busy}>
          {busy ? "Saving…" : "Create profile"}
        </button>
      </form>
    </AuthShell>
  );
}
