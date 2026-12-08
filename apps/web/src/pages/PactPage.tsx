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

function describeEvent(e: PactEvent): string {
  switch (e.type) {
    case "PACT_CREATED":
      return "Pact started";
    case "SESSION_STARTED":
      return `Focus session started (${(e.metadata?.plannedMinutes as number) ?? "?"} min planned)`;
    case "SESSION_COMPLETED":
      return `Focus session completed (${(e.metadata?.completedMinutes as number) ?? "?"} min)`;
    case "CHECK_IN_COMPLETED":
      return "Daily check-in completed";
    case "CHECK_IN_MISSED":
      return "A day was missed";
    case "REACTION_SENT":
      return `Reaction: ${
        REACTION_LABELS[e.metadata?.reactionType as ReactionType] ??
        String(e.metadata?.reactionType ?? "")
      }`;
    case "REVEAL_REQUESTED":
      return "A reveal decision was made privately";
    case "REVEAL_COMPLETED":
      return "Identities revealed";
    case "PACT_AT_RISK":
      return "Pact marked at-risk";
    case "PACT_ENDED":
      return "Pact ended";
    case "PLAN_SET":
      return `Set today's plan${e.metadata?.tasks ? ` (${String(e.metadata.tasks)} tasks)` : ""}`;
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
      return "Nudged their partner to show up today";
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
      <div className="center-page">
        <div className="card auth-card" style={{ textAlign: "center" }}>
          <h2>No active pact</h2>
          {lastPact && <p>{describeEnd(lastPact)}</p>}
          <p className="muted">
            {lastPact
              ? "You won't be matched with the same person again."
              : "Join the queue to get matched with an accountability partner."}
          </p>
          <button onClick={() => void findNewPartner()}>
            {lastPact ? "Find a new partner" : "Find a partner"}
          </button>
        </div>
      </div>
    );
  }

  const p = pact.partner;
  const revealed = pact.status === "REVEALED";
  const partnerName = revealed && p.displayName ? p.displayName : p.anonymousCode;

  const statusTag = pact.status === "AT_RISK" ? "warn" : revealed ? "good" : "good";

  return (
    <div>
      {/* Reveal moment — a distinct, full-width state change, not a feed line. */}
      {revealed && freshReveal && (
        <div className="reveal-banner">
          <span className="eyebrow">The box is open</span>
          <h2>You revealed.</h2>
          <p className="muted" style={{ maxWidth: "44ch", margin: "0.3rem auto 0" }}>
            You both earned this and both said yes. {partnerName} isn't a stranger anymore.
          </p>
          <div className="marks">
            <AnonymousMark seed={p.anonymousCode} size={56} />
            <span className="join" aria-hidden>
              →
            </span>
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

      <div className="spread" style={{ marginBottom: "1.2rem" }}>
        <div className="partner-head">
          <AnonymousMark
            seed={p.anonymousCode}
            size={44}
            revealed={revealed}
            avatarUrl={partnerPhoto ?? p.avatarUrl}
            displayName={p.displayName}
          />
          <div className="who">
            <span className="eyebrow">Pact with</span>
            <h1 style={{ fontSize: "1.5rem", margin: 0 }}>{partnerName}</h1>
            {p.identityVerified && (
              <span className="tag good" title="A reviewer confirmed this is a real person">
                Verified
              </span>
            )}
          </div>
        </div>
        <span className={`tag ${statusTag}`}>{pact.status.replace("_", " ")}</span>
      </div>

      <WeeklyReviewCard pactId={pact.id} onEnded={() => void loadAll()} />

      <div className="grid-2">
        <div className="card">
          <h2>Partner</h2>
          <p className="muted" style={{ marginBottom: "0.9rem" }}>
            {p.bio || "No bio."}
          </p>
          {examCountdown(p.examDate) && (
            <p style={{ marginTop: "-0.4rem" }}>
              <span className="tag pending tnum">{examCountdown(p.examDate)}</span>
            </p>
          )}
          <div className="grid-2" style={{ gap: "0.6rem" }}>
            <div className="stat-tile accent">
              <div className="stat-value">
                {p.currentStreak}
                <span className="unit">days</span>
              </div>
              <div className="label">Streak</div>
            </div>
            <div className="stat-tile">
              <div className="stat-value">{p.reliabilityScore}</div>
              <div className="meter" aria-hidden>
                <div
                  className="fill"
                  style={{
                    width: `${Math.max(0, Math.min(100, p.reliabilityScore))}%`
                  }}
                />
              </div>
              <div className="label">Reliability</div>
            </div>
          </div>
          <ul className="event-feed" style={{ marginTop: "0.9rem" }}>
            <li>
              <span>Goal</span>
              <span className="when" style={{ color: "var(--text)" }}>
                {p.studyGoal}
              </span>
            </li>
            <li>
              <span>Studies</span>
              <span className="when" style={{ color: "var(--text)" }}>
                {formatWindow(p.scheduleStartMinutes, p.scheduleEndMinutes)} · {p.timezone}
              </span>
            </li>
            <li>
              <span>Partners since</span>
              <span className="when" style={{ color: "var(--text)" }}>
                {new Date(pact.startedAt).toLocaleDateString()}
              </span>
            </li>
          </ul>
          <p style={{ marginTop: "0.9rem", marginBottom: 0 }}>
            {p.todayStatus === "COMPLETED" ? (
              <span className="tag good">Checked in today · {p.todayStudyMinutes} min</span>
            ) : p.todayStatus === "REST" ? (
              <span className="tag pending">Resting today · planned rest day</span>
            ) : p.activeSession ? (
              <span className="tag pending">
                Studying right now · <LiveElapsed since={p.activeSession.startedAt} />
              </span>
            ) : (
              <span className="tag warn">Not checked in yet today</span>
            )}
          </p>
          {pact.togetherMinutesThisWeek > 0 && (
            <p className="muted" style={{ marginTop: "0.6rem", marginBottom: 0 }}>
              Studied together in the last 7 days:{" "}
              <strong className="tnum">{pact.togetherMinutesThisWeek} min</strong>
            </p>
          )}
          {p.todayPlan.length > 0 && (
            <div style={{ marginTop: "0.9rem" }}>
              <span className="eyebrow">Their plan today</span>
              <ul className="plan-list">
                {p.todayPlan.map((t) => (
                  <li key={t.id} className={t.done ? "plan-done" : undefined}>
                    <span aria-hidden>{t.done ? "✓" : "○"}</span> {describePlanTask(t)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(pact.canNudge || pact.nudgedToday) && (
            <p style={{ marginTop: "0.6rem", marginBottom: 0 }}>
              <button
                className="secondary"
                disabled={!pact.canNudge}
                onClick={() => void nudge()}
                title="One nudge a day while your partner hasn't checked in"
              >
                {pact.nudgedToday ? "Nudged today" : "Nudge to show up"}
              </button>
            </p>
          )}
          {nudgeNotice && (
            <p className="success-text" style={{ marginBottom: 0 }}>
              {nudgeNotice}
            </p>
          )}
        </div>

        <div className="card">
          <h2>Send encouragement</h2>
          <p className="muted">Predefined reactions only — Blue-Box has no chat by design.</p>
          <div className="row">
            {(Object.keys(REACTION_LABELS) as ReactionType[]).map((type) => (
              <button key={type} className="stamp" onClick={() => void sendReaction(type)}>
                {REACTION_LABELS[type]}
              </button>
            ))}
          </div>
          {reactions.length > 0 && (
            <>
              <div className="divider" />
              <h2 style={{ fontSize: "0.98rem" }}>Recent reactions</h2>
              <ul className="event-feed">
                {reactions.slice(0, 6).map((r) => (
                  <li key={r.id}>
                    <span>
                      <span className="actor">
                        {r.senderUserId === user?.id ? "You" : "Partner"}
                      </span>{" "}
                      {REACTION_LABELS[r.type]}
                    </span>
                    <span className="when">{new Date(r.createdAt).toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {error && <p className="error-text">{error}</p>}
        </div>
      </div>

      <div className="card">
        <h2>Identity reveal</h2>
        {revealed ? (
          <p className="success-text">
            You both revealed. Your partner is <strong>{p.displayName ?? p.anonymousCode}</strong>.
          </p>
        ) : pact.revealEligible ? (
          <>
            <p className="muted">
              Your pact has earned the trust threshold. Would you like to reveal your identity? Your
              choice is private — identities are shown only if you both say yes.
            </p>
            {pact.myRevealConsent !== null && (
              <p className="muted">
                Your current choice:{" "}
                <strong>{pact.myRevealConsent ? "Reveal" : "Stay anonymous"}</strong> (you can
                change it until reveal completes)
              </p>
            )}
            <div className="row">
              <button onClick={() => void setConsent(true)} disabled={busy}>
                Yes, reveal my identity
              </button>
              <button className="secondary" onClick={() => void setConsent(false)} disabled={busy}>
                No, stay anonymous
              </button>
            </div>
          </>
        ) : (
          <p className="muted">
            Reveal unlocks{" "}
            {pact.revealEligibleAt
              ? `on ${new Date(pact.revealEligibleAt).toLocaleDateString()}`
              : "after enough consistent days"}
            . Keep showing up.
          </p>
        )}
        {notice && <p className="success-text">{notice}</p>}
      </div>

      <div className="grid-2">
        <div className="card">
          <h2>Activity</h2>
          <ul className="event-feed">
            {events.map((e) => (
              <li key={e.id}>
                <span>
                  <span className="actor">
                    {e.actorUserId === user?.id ? "You" : e.actorUserId ? "Partner" : "•"}
                  </span>{" "}
                  — {describeEvent(e)}
                </span>
                <span className="when">{new Date(e.createdAt).toLocaleString()}</span>
              </li>
            ))}
            {events.length === 0 && (
              <li>
                <span className="muted">No activity yet.</span>
              </li>
            )}
          </ul>
        </div>

        <div className="card">
          <h2>Pact controls</h2>
          <p className="muted">
            Ending the pact is permanent. Your reliability history is preserved and you can re-enter
            matching afterwards.
          </p>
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
                <p className="error-text" style={{ margin: 0 }}>
                  Please <Link to="/report">report what happened</Link> first. Once the pact ends
                  you can't report from here.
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
              <p className="muted" style={{ margin: 0 }}>
                Leaving doesn't hurt your reliability score. Only going silent does.
              </p>
              <div className="row">
                <button className="danger" onClick={() => void endPact()} disabled={busy}>
                  {busy ? "Ending…" : "Confirm: end pact"}
                </button>
                <button className="secondary" onClick={() => setConfirmEnd(false)}>
                  Keep going
                </button>
              </div>
            </div>
          ) : (
            <button className="danger" onClick={() => setConfirmEnd(true)}>
              End pact
            </button>
          )}
          <p className="muted" style={{ marginTop: "1rem", marginBottom: 0 }}>
            Something wrong? <Link to="/report">Report your partner</Link>
            {" or "}
            {confirmBlock ? (
              <>
                <button className="danger" onClick={() => void blockPartner()} disabled={busy}>
                  Confirm: block and end pact
                </button>{" "}
                <button className="ghost" onClick={() => setConfirmBlock(false)}>
                  Cancel
                </button>
              </>
            ) : (
              <button className="ghost" onClick={() => setConfirmBlock(true)}>
                block them
              </button>
            )}
            . Blocking ends the pact and you'll never be matched again.
          </p>
        </div>
      </div>
    </div>
  );
}
