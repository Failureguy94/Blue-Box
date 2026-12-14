import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import VerifyPrompt from "../components/VerifyPrompt";
import { getSocket } from "../lib/socket";
import FocusTimer, { CheckDraw } from "../components/FocusTimer";
import Icon from "../components/Icon";
import { hoursMinutes } from "../lib/format";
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
  const pct = today?.dailyTargetMinutes
    ? Math.min(100, (today.studyMinutes / today.dailyTargetMinutes) * 100)
    : 0;
  const checkedIn = today?.status === "COMPLETED";
  const exam = examCountdown(profile?.examDate);

  const partnerStatus = (p: ActivePact) => {
    if (p.partner.todayStatus === "COMPLETED")
      return { cls: "done", text: `Checked in · ${hoursMinutes(p.partner.todayStudyMinutes)}` };
    if (p.partner.todayStatus === "REST") return { cls: "idle", text: "Resting today" };
    if (p.partner.activeSession)
      return {
        cls: "live",
        text: (
          <>
            Studying now · <LiveElapsed since={p.partner.activeSession.startedAt} />
          </>
        )
      };
    if (p.partner.todayStatus === "MISSED") return { cls: "bad", text: "Missed today" };
    return { cls: "warn", text: "Hasn't checked in yet" };
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">
            {new Date().toLocaleDateString(undefined, {
              weekday: "long",
              day: "numeric",
              month: "long"
            })}
          </span>
          <h1>Today</h1>
        </div>
        {exam && (
          <span className="chip ink tnum" title={profile?.studyGoal}>
            {exam}
          </span>
        )}
      </div>

      <VerifyPrompt />
      {warned && (
        <div className="notice bad" role="alert">
          <p>
            <strong>A moderator has warned you about your behaviour in a pact.</strong> Blue-Box is
            for quiet accountability: no pressure to reveal, no contact details, no harassment.
            Another report may lead to suspension.
          </p>
        </div>
      )}
      {nudged && !checkedIn && (
        <div className="notice" role="status">
          <p>
            <strong>Your partner nudged you.</strong> They're waiting to see you show up today.
          </p>
        </div>
      )}
      {pact?.partner.activeSession && !pact.myActiveSession && (
        <div className="notice" role="status">
          <p>
            <strong>Your partner is studying right now</strong> (
            <LiveElapsed since={pact.partner.activeSession.startedAt} />
            ). Start a session to study together.
          </p>
        </div>
      )}

      <div className="dash">
        <div className="dash-col">
          <div className="panel a-today">
            <section className="today-progress">
              <div className="spread" style={{ alignItems: "baseline" }}>
                <div>
                  <span className="figure tnum">{today?.studyMinutes ?? 0}</span>
                  <span className="of tnum">of {today?.dailyTargetMinutes ?? 0} min studied</span>
                </div>
                {checkedIn ? (
                  <span className="status done">Checked in</span>
                ) : targetMet ? (
                  <span className="status done">Target met</span>
                ) : null}
              </div>
              <div className={`bar${targetMet ? " done" : ""}`} aria-hidden>
                <span style={{ width: `${pct}%` }} />
              </div>
            </section>

            <section>
              <h2 className="section-label">Focus session</h2>
              <FocusTimer onSessionChange={() => void loadAll()} />
            </section>

            <section>
              <h2 className="section-label">Daily check-in</h2>
              {checkedIn ? (
                <div className="done-line">
                  <CheckDraw />
                  <p>
                    <strong>You showed up today.</strong>{" "}
                    <span className="muted">Your partner can see it.</span>
                  </p>
                </div>
              ) : justCheckedIn ? (
                <p className="success-text">Checked in. Your streak holds.</p>
              ) : (
                <div className="spread" style={{ flexWrap: "wrap" }}>
                  <p className="muted" style={{ margin: 0, maxWidth: "32rem" }}>
                    {targetMet
                      ? "You've hit your target. Check in to lock in the day."
                      : "When the day's work is done, check in. Your partner sees it."}
                  </p>
                  <button
                    className={targetMet ? "success" : "secondary"}
                    onClick={completeCheckIn}
                    disabled={checkInBusy}
                  >
                    {checkInBusy ? "Checking in…" : "Check in for today"}
                  </button>
                </div>
              )}
              {error && (
                <p className="error-text" style={{ marginTop: "0.5rem" }}>
                  {error}
                </p>
              )}
            </section>
          </div>

          <div className="a-plan">
            <TodayPlan />
          </div>
        </div>

        <div className="dash-col">
          <div className="card a-partner">
            <div className="card-head">
              <h2>Partner</h2>
              {pact && (
                <Link to="/pact" className="open-link">
                  Open pact <Icon name="arrow" size={16} />
                </Link>
              )}
            </div>
            {pact ? (
              <>
                <div className="partner-head">
                  <AnonymousMark
                    seed={pact.partner.anonymousCode}
                    size={44}
                    revealed={pact.status === "REVEALED"}
                    avatarUrl={pact.partner.avatarUrl}
                    displayName={pact.partner.displayName}
                  />
                  <div className="who">
                    <span className="code">
                      {pact.partner.displayName ?? pact.partner.anonymousCode}
                    </span>
                    <span className={`status ${partnerStatus(pact).cls}`}>
                      {partnerStatus(pact).text}
                    </span>
                  </div>
                </div>
                {pact.partner.todayPlan.length > 0 && (
                  <p className="muted small" style={{ margin: "0.75rem 0 0" }}>
                    Their plan: {pact.partner.todayPlan.filter((t) => t.done).length} of{" "}
                    {pact.partner.todayPlan.length} tasks done
                  </p>
                )}
                {pact.status === "AT_RISK" && (
                  <p className="small" style={{ margin: "0.75rem 0 0", color: "var(--warn)" }}>
                    This pact is at risk after missed days.
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="muted" style={{ marginTop: 0 }}>
                  You don't have a partner yet. You'll be matched with one person on a similar goal
                  and schedule.
                </p>
                <Link to="/matching" className="btn">
                  Find a partner
                </Link>
              </>
            )}
          </div>

          <div className="card a-record">
            <h2>Your record</h2>
            <div style={{ marginTop: "1rem" }}>
              <StatTiles stats={stats} />
            </div>
            <h3 className="section-label">Last 30 days</h3>
            <CheckInStrip
              history={history}
              targetMinutes={today?.dailyTargetMinutes ?? 120}
              todayDate={today?.date}
            />
          </div>

          <div className="a-rest">
            <RestDays onChange={() => void loadAll()} />
          </div>
        </div>
      </div>
    </div>
  );
}
