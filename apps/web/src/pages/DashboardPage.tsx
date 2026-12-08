import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import VerifyPrompt from "../components/VerifyPrompt";
import { getSocket } from "../lib/socket";
import FocusTimer from "../components/FocusTimer";
import StatTiles from "../components/StatTiles";
import CheckInStrip from "../components/CheckInStrip";
import AnonymousMark from "../components/AnonymousMark";
import RestDays from "../components/RestDays";
import TodayPlan from "../components/TodayPlan";
import LiveElapsed from "../components/LiveElapsed";
import { useAuth } from "../context/AuthContext";
import { examCountdown } from "../lib/exam";
import type { Stats, TodayCheckIn, CheckInRecord, ActivePact } from "../lib/types";

export default function DashboardPage() {
  const { profile } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [today, setToday] = useState<TodayCheckIn | null>(null);
  const [history, setHistory] = useState<CheckInRecord[]>([]);
  const [pact, setPact] = useState<ActivePact | null>(null);
  const [checkInBusy, setCheckInBusy] = useState(false);
  const [justCheckedIn, setJustCheckedIn] = useState(false);
  const [error, setError] = useState("");
  const [nudged, setNudged] = useState(false);
  const [warned, setWarned] = useState(false);

  const loadAll = useCallback(async () => {
    const [s, t, h, p] = await Promise.allSettled([
      api<Stats>("/users/me/stats"),
      api<TodayCheckIn>("/study/check-in/today"),
      api<CheckInRecord[]>("/study/check-in/history?limit=30"),
      api<ActivePact | null>("/pacts/active")
    ]);
    if (s.status === "fulfilled") setStats(s.value);
    if (t.status === "fulfilled") setToday(t.value);
    if (h.status === "fulfilled") setHistory(h.value);
    if (p.status === "fulfilled") setPact(p.value);
  }, []);

  useEffect(() => {
    void loadAll();
    const socket = getSocket();
    if (!socket) return;
    const refresh = () => void loadAll();
    const events = [
      "partner:session_started",
      "partner:session_completed",
      "partner:check_in_completed",
      "partner:rest_day",
      "pact:created",
      "pact:at_risk",
      "pact:ended",
      "pact:revealed"
    ];
    events.forEach((e) => socket.on(e, refresh));
    const onNudge = () => setNudged(true);
    socket.on("partner:nudge", onNudge);
    const onWarning = () => setWarned(true);
    socket.on("moderation:warning", onWarning);
    return () => {
      events.forEach((e) => socket.off(e, refresh));
      socket.off("partner:nudge", onNudge);
      socket.off("moderation:warning", onWarning);
    };
  }, [loadAll]);

  async function completeCheckIn() {
    setError("");
    setCheckInBusy(true);
    try {
      await api("/study/check-in", { method: "POST" });
      setJustCheckedIn(true);
      window.setTimeout(() => setJustCheckedIn(false), 2400);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Check-in failed");
    } finally {
      setCheckInBusy(false);
    }
  }

  const targetMet =
    today !== null &&
    today.dailyTargetMinutes > 0 &&
    today.studyMinutes >= today.dailyTargetMinutes;

  const partnerStatus = (p: ActivePact) => {
    if (p.partner.todayStatus === "COMPLETED")
      return {
        cls: "good",
        text: `Checked in today · ${p.partner.todayStudyMinutes} min`
      };
    if (p.partner.todayStatus === "REST") return { cls: "pending", text: "Resting today" };
    if (p.partner.activeSession) return { cls: "pending", text: "Studying right now" };
    return { cls: "warn", text: "Not checked in yet today" };
  };

  return (
    <div>
      <span className="eyebrow">
        {new Date().toLocaleDateString(undefined, {
          weekday: "long",
          month: "long",
          day: "numeric"
        })}
      </span>
      <div className="spread">
        <h1 style={{ fontSize: "1.7rem", marginTop: "0.2rem" }}>Your ledger</h1>
        {examCountdown(profile?.examDate) && (
          <span className="tag pending tnum" title={profile?.studyGoal}>
            {examCountdown(profile?.examDate)}
          </span>
        )}
      </div>
      <VerifyPrompt />
      {warned && (
        <div className="card nudge-banner" role="alert">
          <strong>A moderator issued a warning about your behaviour in a pact.</strong> Blue-Box is
          for quiet accountability: no pressure to reveal, no contact details, no harassment.
          Another report may lead to suspension.
        </div>
      )}
      {nudged && today?.status !== "COMPLETED" && (
        <div className="card nudge-banner" role="status">
          <strong>Your partner nudged you.</strong> They're waiting to see you show up today.
        </div>
      )}
      {pact?.partner.activeSession && !pact.myActiveSession && (
        <div className="card study-together-banner" role="status">
          <strong>Your partner is studying right now</strong> (
          <LiveElapsed since={pact.partner.activeSession.startedAt} />
          ). Start a focus session to study together.
        </div>
      )}
      <StatTiles stats={stats} />

      <div style={{ marginTop: "1.1rem" }}>
        <TodayPlan />
      </div>

      <div className="grid-2" style={{ marginTop: "1.1rem" }}>
        <div className="card">
          <div className="card-head">
            <h2>Focus session</h2>
            {today && (
              <span className="muted tnum">
                {today.studyMinutes}/{today.dailyTargetMinutes} min today
              </span>
            )}
          </div>
          <FocusTimer onSessionChange={() => void loadAll()} />
        </div>

        <div className="card">
          <div className="card-head">
            <h2>Daily check-in</h2>
            {today?.status === "COMPLETED" && <span className="tag good">Done · {today.date}</span>}
          </div>

          {today?.status === "COMPLETED" ? (
            <p className="muted" style={{ marginTop: 0 }}>
              You showed up today. Your partner can see it — that's the whole point.
            </p>
          ) : justCheckedIn ? (
            <p className="success-text">Marked complete. Streak intact.</p>
          ) : (
            <>
              <p className="muted" style={{ marginTop: 0 }}>
                {targetMet
                  ? "Target reached — lock in your day."
                  : "Put in your study time, then check in to hold your streak."}
              </p>
              <button
                className={targetMet ? "success" : undefined}
                onClick={completeCheckIn}
                disabled={checkInBusy}
              >
                {checkInBusy ? "Checking in…" : "Mark today complete"}
              </button>
              {error && (
                <p className="error-text" style={{ marginTop: "0.5rem" }}>
                  {error}
                </p>
              )}
            </>
          )}

          <div className="divider" />
          <h2 style={{ fontSize: "0.98rem" }}>Last 30 days</h2>
          <CheckInStrip
            history={history}
            targetMinutes={today?.dailyTargetMinutes ?? 120}
            todayDate={today?.date}
          />
        </div>
      </div>

      <RestDays onChange={() => void loadAll()} />

      <div className="card">
        <div className="card-head">
          <h2>Accountability partner</h2>
          {pact && (
            <span className={`tag ${pact.status === "AT_RISK" ? "warn" : "good"}`}>
              {pact.status.replace("_", " ")}
            </span>
          )}
        </div>
        {pact ? (
          <div className="spread">
            <div className="partner-head">
              <AnonymousMark
                seed={pact.partner.anonymousCode}
                size={46}
                revealed={pact.status === "REVEALED"}
                avatarUrl={pact.partner.avatarUrl}
                displayName={pact.partner.displayName}
              />
              <div className="who">
                <span className="code">
                  {pact.partner.displayName ?? pact.partner.anonymousCode}
                </span>
                <span className={`tag ${partnerStatus(pact).cls}`}>{partnerStatus(pact).text}</span>
              </div>
            </div>
            <Link to="/pact" style={{ borderBottom: "none" }}>
              <button className="secondary">Open pact</button>
            </Link>
          </div>
        ) : (
          <div className="spread">
            <p className="muted" style={{ margin: 0 }}>
              You don't have a partner yet.
            </p>
            <Link to="/matching" style={{ borderBottom: "none" }}>
              <button>Find a partner</button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
