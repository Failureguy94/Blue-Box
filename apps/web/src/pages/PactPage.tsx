import { useEffect, useState, useCallback, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import WeeklyReviewCard from "../components/WeeklyReviewCard";
import LiveElapsed from "../components/LiveElapsed";
import { examCountdown } from "../lib/exam";
import { api } from "../lib/api";
import { formatWindow } from "../lib/schedule";
import { getSocket } from "../lib/socket";
import {
  REACTION_LABELS,
  END_PACT_REASONS,
  type ActivePact,
  type EndPactReason,
  type PactHistoryItem,
  type PlanTaskKind,
  describePlanTask,
  type PactEvent,
  type Reaction,
  type ReactionType
} from "../lib/types";
import { useAuth } from "../context/AuthContext";
import AnonymousMark from "../components/AnonymousMark";
import Icon from "../components/Icon";
import { clock, dayLabel, dayNumber, hoursMinutes, relativeTime, shortDate } from "../lib/format";

/**
 * Events that read as something a person did ("Partner checked in"). Everything else, such as
 * the pact going at risk or a private reveal decision, is shown without naming anyone.
 */
const ACTION_EVENTS = new Set([
  "SESSION_STARTED",
  "SESSION_COMPLETED",
  "CHECK_IN_COMPLETED",
  "CHECK_IN_MISSED",
  "REACTION_SENT",
  "PLAN_SET",
  "PLAN_TASK_DONE",
  "REST_DAY_DECLARED",
  "NUDGE_SENT"
]);

function describeEvent(e: PactEvent): string {
  switch (e.type) {
    case "PACT_CREATED":
      return "Pact started";
    case "SESSION_STARTED":
      return `Started a ${(e.metadata?.plannedMinutes as number) ?? "?"} min focus session`;
    case "SESSION_COMPLETED":
      return `Finished a focus session (${(e.metadata?.completedMinutes as number) ?? "?"} min)`;
    case "CHECK_IN_COMPLETED":
      return "Checked in for the day";
    case "CHECK_IN_MISSED":
      return "Missed a day";
    case "REACTION_SENT":
      return `Sent "${
        REACTION_LABELS[e.metadata?.reactionType as ReactionType] ??
        String(e.metadata?.reactionType ?? "")
      }"`;
    case "REVEAL_REQUESTED":
      return "A reveal decision was made privately";
    case "REVEAL_COMPLETED":
      return "Identities revealed";
    case "PACT_AT_RISK":
      return "The pact is at risk";
    case "PACT_ENDED":
      return "Pact ended";
    case "PLAN_SET":
      return `Set a plan for the day${e.metadata?.tasks ? ` (${String(e.metadata.tasks)} tasks)` : ""}`;
    case "PLAN_TASK_DONE":
      return e.metadata?.subject
        ? `Finished ${describePlanTask({
            subject: String(e.metadata.subject),
            kind: e.metadata.kind as PlanTaskKind,
            quantity: Number(e.metadata.quantity)
          })}`
        : "Finished a planned task";
    case "WEEK_COMPLETED":
      return `Week ${e.metadata?.weekIndex ? String(e.metadata.weekIndex) : ""} of the pact is done`;
    case "REST_DAY_DECLARED":
      return `Planned a rest day${e.metadata?.date ? ` on ${String(e.metadata.date)}` : ""}`;
    case "NUDGE_SENT":
      return "Sent a nudge to show up today";
    default:
      return e.type;
  }
}

function describeEnd(p: PactHistoryItem): string {
  switch (p.endReason) {
    case "GHOSTED":
      return p.endedByMe
        ? "Your last pact ended because you missed 5 days in a row."
        : "Your last partner went quiet for 5 days, so the pact ended. That doesn't count against you.";
    case "USER_LEFT":
      return p.endedByMe ? "You ended your last pact." : "Your partner ended the pact.";
    case "MODERATION":
      return "Your last pact was ended by a moderator.";
    default:
      return "Your last pact has ended.";
  }
}

export default function PactPage() {
  const { user } = useAuth();
  const [pact, setPact] = useState<ActivePact | null | undefined>(undefined);
  const [events, setEvents] = useState<PactEvent[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [nudgeNotice, setNudgeNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [endReason, setEndReason] = useState<EndPactReason>("NOT_A_FIT");
  const [findNew, setFindNew] = useState(true);
  const [lastPact, setLastPact] = useState<PactHistoryItem | null>(null);
  const navigate = useNavigate();
  const [freshReveal, setFreshReveal] = useState(false);
  const prevStatus = useRef<string | null>(null);
  const [partnerPhoto, setPartnerPhoto] = useState<string | null>(null);
  const [sentType, setSentType] = useState<ReactionType | null>(null);

  // After a mutual reveal, the face shown is the partner's verified selfie.
  const pactId = pact?.id;
  const pactRevealed = pact?.status === "REVEALED";
  useEffect(() => {
    if (!pactId || !pactRevealed) return;
    let url: string | null = null;
    api<Blob>(`/pacts/${pactId}/partner-photo`, { as: "blob" })
      .then((blob) => {
        url = URL.createObjectURL(blob);
        setPartnerPhoto(url);
      })
      .catch(() => setPartnerPhoto(null));
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [pactId, pactRevealed]);

  const loadAll = useCallback(async () => {
    try {
      const p = await api<ActivePact | null>("/pacts/active");
      // Detect the transition into REVEALED — the emotional peak.
      if (
        p &&
        p.status === "REVEALED" &&
        prevStatus.current !== null &&
        prevStatus.current !== "REVEALED"
      ) {
        setFreshReveal(true);
      }
      prevStatus.current = p ? p.status : null;
      setPact(p);
      if (p) {
        const [ev, re] = await Promise.allSettled([
          api<PactEvent[]>(`/pacts/${p.id}/events?limit=30`),
          api<Reaction[]>(`/pacts/${p.id}/reactions?limit=20`)
        ]);
        if (ev.status === "fulfilled") setEvents(ev.value);
        if (re.status === "fulfilled") setReactions(re.value);
      }
    } catch {
      setPact(null);
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const socket = getSocket();
    if (!socket) return;
    const refresh = () => void loadAll();
    const evts = [
      "partner:session_started",
      "partner:session_completed",
      "partner:check_in_completed",
      "partner:reaction",
      "partner:nudge",
      "partner:rest_day",
      "pact:week_completed",
      "partner:plan_updated",
      "pact:at_risk",
      "pact:ended",
      "pact:revealed"
    ];
    evts.forEach((e) => socket.on(e, refresh));
    return () => {
      evts.forEach((e) => socket.off(e, refresh));
    };
  }, [loadAll]);

  async function sendReaction(type: ReactionType) {
    if (!pact) return;
    setError("");
    try {
      await api(`/pacts/${pact.id}/reactions`, {
        method: "POST",
        body: { type }
      });
      setSentType(type);
      window.setTimeout(() => setSentType((t) => (t === type ? null : t)), 2500);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send reaction");
    }
  }

  async function nudge() {
    if (!pact) return;
    setError("");
    setNudgeNotice("");
    try {
      const result = await api<{ emailed: boolean }>(`/pacts/${pact.id}/nudge`, {
        method: "POST"
      });
      setNudgeNotice(
        result.emailed
          ? "Nudge sent. Your partner gets an email and an in-app alert."
          : "Nudge sent in the app."
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send nudge");
    }
  }

  async function setConsent(consent: boolean) {
    if (!pact) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await api<{ revealed: boolean }>(`/pacts/${pact.id}/reveal-consent`, {
        method: "POST",
        body: { consent }
      });
      setNotice(
        result.revealed
          ? "You both chose to reveal — identities are now visible."
          : "Your choice was recorded privately. Nothing is shared unless you both say yes."
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record choice");
    } finally {
      setBusy(false);
    }
  }

  async function blockPartner() {
    if (!pact) return;
    setError("");
    setBusy(true);
    try {
      await api(`/pacts/${pact.id}/block`, { method: "POST" });
      setConfirmBlock(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not block");
    } finally {
      setBusy(false);
    }
  }

  /** Join the matching queue, then show the matching page either way. */
  async function findNewPartner() {
    try {
      await api("/matching/queue", { method: "POST" });
    } catch {
      // Not verified yet, already waiting, etc.: the matching page explains.
    }
    navigate("/matching");
  }

  async function endPact() {
    if (!pact) return;
    setError("");
    setBusy(true);
    try {
      await api(`/pacts/${pact.id}/end`, { method: "POST", body: { reason: endReason } });
      setConfirmEnd(false);
      if (findNew) {
        await findNewPartner();
        return;
      }
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not end the pact");
    } finally {
      setBusy(false);
    }
  }

  // With no live pact, explain how the last one ended.
  useEffect(() => {
    if (pact !== null) return;
    void api<PactHistoryItem[]>("/pacts/history")
      .then((h) => setLastPact(h[0] ?? null))
      .catch(() => setLastPact(null));
  }, [pact]);

  if (pact === undefined) {
    return <p className="muted">Loading pact…</p>;
  }

  if (pact === null) {
    return (
      <div className="narrow" style={{ paddingTop: "4vh" }}>
        <h1>No active pact</h1>
        {lastPact && <p>{describeEnd(lastPact)}</p>}
        <p className="muted">
          {lastPact
            ? "You won't be matched with the same person again."
            : "Join the queue and you'll be matched with one person working toward a similar goal on a similar schedule."}
        </p>
        <button className="lg" onClick={() => void findNewPartner()}>
          {lastPact ? "Find a new partner" : "Find a partner"}
        </button>
      </div>
    );
  }

  const p = pact.partner;
  const revealed = pact.status === "REVEALED";
  const partnerName = revealed && p.displayName ? p.displayName : p.anonymousCode;
  const day = dayNumber(pact.startedAt);
  const revealDay = pact.revealEligibleAt
    ? dayNumber(pact.startedAt, new Date(pact.revealEligibleAt)) - 1
    : 30;
  const exam = examCountdown(p.examDate);
  const planDone = p.todayPlan.filter((t) => t.done).length;
  const lastFromThem = reactions.find((r) => r.senderUserId !== user?.id);

  // Group the activity feed by day.
  const groups: { label: string; items: PactEvent[] }[] = [];
  for (const e of events) {
    const label = dayLabel(e.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(e);
    else groups.push({ label, items: [e] });
  }

  return (
    <div>
      {/* Reveal moment — a distinct, full-width state change, not a feed line. */}
      {revealed && freshReveal && (
        <div className="reveal-banner">
          <h2>You revealed.</h2>
          <p className="muted" style={{ maxWidth: "44ch", margin: "0.3rem auto 0" }}>
            You both earned this and both said yes. {partnerName} isn't a stranger anymore.
          </p>
          <div className="marks">
            <AnonymousMark seed={p.anonymousCode} size={56} />
            <Icon name="arrow" />
            <AnonymousMark
              seed={p.anonymousCode}
              size={56}
              revealed
              avatarUrl={partnerPhoto ?? p.avatarUrl}
              displayName={p.displayName}
              animateReveal
            />
          </div>
          <button
            className="secondary"
            style={{ marginTop: "1rem" }}
            onClick={() => setFreshReveal(false)}
          >
            Continue
          </button>
        </div>
      )}

      <div className="pact-head">
        <div className="partner-head">
          <AnonymousMark
            seed={p.anonymousCode}
            size={56}
            revealed={revealed}
            avatarUrl={partnerPhoto ?? p.avatarUrl}
            displayName={p.displayName}
          />
          <div className="who">
            <span className="eyebrow">Your pact with</span>
            <h1>{partnerName}</h1>
            <div className="meta">
              <span className="tnum">Day {day}</span>
              {p.identityVerified && (
                <span title="A reviewer confirmed this is a real person">Verified person</span>
              )}
              {exam && <span className="tnum">{exam}</span>}
            </div>
          </div>
        </div>
      </div>

      {pact.status === "AT_RISK" && (
        <div className="notice warn" role="status">
          <p>
            <strong>This pact is at risk.</strong> Two days were missed in a row. If either of you
            misses five, the pact ends.
          </p>
        </div>
      )}

      <WeeklyReviewCard pactId={pact.id} onEnded={() => void loadAll()} />

      <div className="pact-grid">
        <div>
          <div className="panel">
            <section className="their-day">
              <span className="eyebrow">Their day so far</span>
              {p.todayStatus === "COMPLETED" ? (
                <p className="headline">
                  Checked in after <span className="tnum">{hoursMinutes(p.todayStudyMinutes)}</span>{" "}
                  of study.
                </p>
              ) : p.todayStatus === "REST" ? (
                <p className="headline">Taking a planned rest day.</p>
              ) : p.activeSession ? (
                <p className="headline">
                  Studying right now, <LiveElapsed since={p.activeSession.startedAt} /> in.
                </p>
              ) : p.todayStatus === "MISSED" ? (
                <p className="headline">Missed today.</p>
              ) : (
                <p className="headline">
                  {p.todayStudyMinutes > 0 ? (
                    <>
                      <span className="tnum">{hoursMinutes(p.todayStudyMinutes)}</span> studied, not
                      checked in yet.
                    </>
                  ) : (
                    "Hasn't started yet."
                  )}
                </p>
              )}
              <p className="muted small" style={{ margin: 0 }}>
                Their target is {hoursMinutes(p.dailyStudyTargetMinutes)} a day, usually{" "}
                {formatWindow(p.scheduleStartMinutes, p.scheduleEndMinutes)}.
                {pact.togetherMinutesThisWeek > 0 && (
                  <>
                    {" "}
                    You studied at the same time for{" "}
                    <strong className="tnum">
                      {hoursMinutes(pact.togetherMinutesThisWeek)}
                    </strong>{" "}
                    this week.
                  </>
                )}
              </p>
              {(pact.canNudge || pact.nudgedToday) && (
                <div style={{ marginTop: "1rem" }}>
                  <button
                    className="secondary"
                    disabled={!pact.canNudge}
                    onClick={() => void nudge()}
                    title="One nudge a day while your partner hasn't checked in"
                  >
                    {pact.nudgedToday ? "Nudged today" : "Nudge them to show up"}
                  </button>
                  {nudgeNotice && (
                    <p className="success-text" style={{ marginTop: "0.5rem" }}>
                      {nudgeNotice}
                    </p>
                  )}
                </div>
              )}
            </section>

            {p.todayPlan.length > 0 && (
              <section>
                <div className="spread" style={{ marginBottom: "0.6rem" }}>
                  <h2 className="section-label" style={{ margin: 0 }}>
                    Their plan
                  </h2>
                  <span className="muted small tnum">
                    {planDone} of {p.todayPlan.length} done
                  </span>
                </div>
                <ul className="plan-list">
                  {p.todayPlan.map((t) => (
                    <li
                      key={t.id}
                      className="row"
                      style={{ flexWrap: "nowrap", alignItems: "flex-start" }}
                    >
                      <span
                        aria-label={t.done ? "Done" : "Not done"}
                        style={{
                          color: t.done ? "var(--done)" : "var(--line-strong)",
                          display: "flex"
                        }}
                      >
                        <Icon name={t.done ? "check" : "circle"} size={18} />
                      </span>
                      <span className={t.done ? "plan-done" : undefined}>
                        {describePlanTask(t)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section>
              <h2 className="section-label">Send encouragement</h2>
              <div className="reactions">
                {(Object.keys(REACTION_LABELS) as ReactionType[]).map((type) => (
                  <button
                    key={type}
                    className={sentType === type ? "sent" : undefined}
                    onClick={() => void sendReaction(type)}
                  >
                    {sentType === type ? "Sent" : REACTION_LABELS[type]}
                  </button>
                ))}
              </div>
              {lastFromThem && (
                <p className="small" style={{ margin: "0.9rem 0 0" }}>
                  They sent you <strong>“{REACTION_LABELS[lastFromThem.type]}”</strong>{" "}
                  <span className="muted">{relativeTime(lastFromThem.createdAt)}</span>
                </p>
              )}
              <p className="muted small" style={{ margin: "0.5rem 0 0" }}>
                There's no chat on Blue-Box. These six are the only messages, on purpose.
              </p>
              {error && (
                <p className="error-text" style={{ marginTop: "0.5rem" }}>
                  {error}
                </p>
              )}
            </section>
          </div>

          <div className="card">
            <h2>Activity</h2>
            {events.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                Nothing yet. Start a focus session or check in and it shows up here for both of you.
              </p>
            ) : (
              <ul className="timeline">
                {groups.map((g) => (
                  <li key={g.label}>
                    <div className="day-label">{g.label}</div>
                    <ul className="timeline" aria-label={g.label}>
                      {g.items.map((e) => {
                        const named = !!e.actorUserId && ACTION_EVENTS.has(e.type);
                        const mine = named && e.actorUserId === user?.id;
                        return (
                          <li key={e.id} className={`entry${mine ? " mine" : ""}`}>
                            <time dateTime={e.createdAt}>{clock(e.createdAt)}</time>
                            <span>
                              {named && <span className="who">{mine ? "You" : "Partner"}</span>}{" "}
                              {named ? lowerFirst(describeEvent(e)) : describeEvent(e)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <aside>
          <div className="card">
            <h2>Identity reveal</h2>
            {revealed ? (
              <p style={{ margin: 0 }}>
                You both chose to reveal. Your partner is{" "}
                <strong>{p.displayName ?? p.anonymousCode}</strong>.
              </p>
            ) : pact.revealEligible ? (
              <>
                <p className="muted small">
                  You've reached the trust threshold. Your choice is private, and nothing is shown
                  unless you both say yes.
                </p>
                {pact.myRevealConsent !== null && (
                  <p className="small">
                    You chose: <strong>{pact.myRevealConsent ? "Reveal" : "Stay anonymous"}</strong>
                    . You can change this until the reveal happens.
                  </p>
                )}
                <div className="stack-sm">
                  <button className="block" onClick={() => void setConsent(true)} disabled={busy}>
                    Reveal my identity
                  </button>
                  <button
                    className="secondary block"
                    onClick={() => void setConsent(false)}
                    disabled={busy}
                  >
                    Stay anonymous
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="spread small">
                  <span className="tnum">
                    Day {Math.min(day, revealDay)} of {revealDay}
                  </span>
                  {pact.revealEligibleAt && (
                    <span className="muted">Unlocks {shortDate(pact.revealEligibleAt)}</span>
                  )}
                </div>
                <div className="bar thin" aria-hidden>
                  <span style={{ width: `${Math.min(100, (day / revealDay) * 100)}%` }} />
                </div>
                <p className="muted small" style={{ margin: "0.5rem 0 0" }}>
                  Then you each choose privately. Names and faces are shown only if you both say
                  yes.
                </p>
              </>
            )}
            {notice && (
              <p className="success-text" style={{ marginTop: "0.75rem" }}>
                {notice}
              </p>
            )}
          </div>

          <div className="card">
            <h2>About them</h2>
            {p.bio && (
              <p className="small" style={{ fontStyle: "italic" }}>
                “{p.bio}”
              </p>
            )}
            <dl className="facts">
              <div>
                <dt>Goal</dt>
                <dd>{p.studyGoal}</dd>
              </div>
              <div>
                <dt>Streak</dt>
                <dd className="tnum">
                  {p.currentStreak} {p.currentStreak === 1 ? "day" : "days"}
                </dd>
              </div>
              <div>
                <dt>Reliability</dt>
                <dd className="tnum">{p.reliabilityScore} / 100</dd>
              </div>
              <div>
                <dt>Studies</dt>
                <dd className="tnum">
                  {formatWindow(p.scheduleStartMinutes, p.scheduleEndMinutes)}
                </dd>
              </div>
              <div>
                <dt>Time zone</dt>
                <dd>{p.timezone.replace(/_/g, " ")}</dd>
              </div>
              <div>
                <dt>Partners since</dt>
                <dd>{shortDate(pact.startedAt)}</dd>
              </div>
            </dl>
          </div>

          <div className="card" style={{ padding: 0 }}>
            <details className="more" style={{ borderTop: 0 }}>
              <summary>End, report or block</summary>
              <div className="body">
                {confirmEnd ? (
                  <div className="stack-sm">
                    <label>
                      Why are you leaving? Your partner won't see this.
                      <select
                        value={endReason}
                        onChange={(e) => setEndReason(e.target.value as EndPactReason)}
                      >
                        {(Object.keys(END_PACT_REASONS) as EndPactReason[]).map((r) => (
                          <option key={r} value={r}>
                            {END_PACT_REASONS[r]}
                          </option>
                        ))}
                      </select>
                    </label>
                    {endReason === "SAFETY" && (
                      <p className="error-text">
                        Please <Link to="/report">report what happened</Link> first. Once the pact
                        ends you can't report from here.
                      </p>
                    )}
                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={findNew}
                        onChange={(e) => setFindNew(e.target.checked)}
                      />
                      <span>Find me a new partner right away</span>
                    </label>
                    <div className="row">
                      <button className="danger" onClick={() => void endPact()} disabled={busy}>
                        {busy ? "Ending…" : "End the pact"}
                      </button>
                      <button className="ghost" onClick={() => setConfirmEnd(false)}>
                        Keep going
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="muted small">
                      Ending is permanent. Leaving doesn't hurt your reliability score; only going
                      silent does.
                    </p>
                    <button className="danger" onClick={() => setConfirmEnd(true)}>
                      End pact…
                    </button>
                  </>
                )}
                <div className="divider" />
                <p className="small" style={{ marginBottom: "0.5rem" }}>
                  Something wrong? <Link to="/report">Report your partner</Link>.
                </p>
                {confirmBlock ? (
                  <div className="stack-sm">
                    <p className="small" style={{ margin: 0 }}>
                      Blocking ends the pact and you'll never be matched with them again.
                    </p>
                    <div className="row">
                      <button
                        className="danger"
                        onClick={() => void blockPartner()}
                        disabled={busy}
                      >
                        Block and end pact
                      </button>
                      <button className="ghost" onClick={() => setConfirmBlock(false)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button className="link danger small" onClick={() => setConfirmBlock(true)}>
                    Block them
                  </button>
                )}
              </div>
            </details>
          </div>
        </aside>
      </div>
    </div>
  );
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}
