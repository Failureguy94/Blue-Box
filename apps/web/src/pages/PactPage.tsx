import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import {
  REACTION_LABELS,
  type ActivePact,
  type PactEvent,
  type Reaction,
  type ReactionType,
} from '../lib/types';
import { useAuth } from '../context/AuthContext';

function minutesToTime(min: number): string {
  const h = String(Math.floor(min / 60)).padStart(2, '0');
  const m = String(min % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function describeEvent(e: PactEvent): string {
  switch (e.type) {
    case 'PACT_CREATED':
      return 'Pact started';
    case 'SESSION_STARTED':
      return `Focus session started (${(e.metadata?.plannedMinutes as number) ?? '?'} min planned)`;
    case 'SESSION_COMPLETED':
      return `Focus session completed (${(e.metadata?.completedMinutes as number) ?? '?'} min)`;
    case 'CHECK_IN_COMPLETED':
      return 'Daily check-in completed';
    case 'CHECK_IN_MISSED':
      return 'A day was missed';
    case 'REACTION_SENT':
      return `Reaction: ${
        REACTION_LABELS[e.metadata?.reactionType as ReactionType] ??
        String(e.metadata?.reactionType ?? '')
      }`;
    case 'REVEAL_REQUESTED':
      return 'A reveal decision was made privately';
    case 'REVEAL_COMPLETED':
      return 'Identities revealed 🎉';
    case 'PACT_AT_RISK':
      return 'Pact marked at-risk';
    case 'PACT_ENDED':
      return 'Pact ended';
    default:
      return e.type;
  }
}

export default function PactPage() {
  const { user } = useAuth();
  const [pact, setPact] = useState<ActivePact | null | undefined>(undefined);
  const [events, setEvents] = useState<PactEvent[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const p = await api<ActivePact | null>('/pacts/active');
      setPact(p);
      if (p) {
        const [ev, re] = await Promise.allSettled([
          api<PactEvent[]>(`/pacts/${p.id}/events?limit=30`),
          api<Reaction[]>(`/pacts/${p.id}/reactions?limit=20`),
        ]);
        if (ev.status === 'fulfilled') setEvents(ev.value);
        if (re.status === 'fulfilled') setReactions(re.value);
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
      'partner:session_started',
      'partner:session_completed',
      'partner:check_in_completed',
      'partner:reaction',
      'pact:at_risk',
      'pact:ended',
      'pact:revealed',
    ];
    evts.forEach((e) => socket.on(e, refresh));
    return () => {
      evts.forEach((e) => socket.off(e, refresh));
    };
  }, [loadAll]);

  async function sendReaction(type: ReactionType) {
    if (!pact) return;
    setError('');
    try {
      await api(`/pacts/${pact.id}/reactions`, {
        method: 'POST',
        body: { type },
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reaction');
    }
  }

  async function setConsent(consent: boolean) {
    if (!pact) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const result = await api<{ revealed: boolean }>(
        `/pacts/${pact.id}/reveal-consent`,
        { method: 'POST', body: { consent } },
      );
      setNotice(
        result.revealed
          ? 'You both chose to reveal — identities are now visible.'
          : 'Your choice was recorded privately. Nothing is shared unless you both say yes.',
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record choice');
    } finally {
      setBusy(false);
    }
  }

  async function endPact() {
    if (!pact) return;
    setBusy(true);
    try {
      await api(`/pacts/${pact.id}/end`, { method: 'POST' });
      await loadAll();
    } finally {
      setBusy(false);
      setConfirmEnd(false);
    }
  }

  if (pact === undefined) {
    return <p className="muted">Loading pact…</p>;
  }

  if (pact === null) {
    return (
      <div className="center-page">
        <div className="card auth-card" style={{ textAlign: 'center' }}>
          <h2>No active pact</h2>
          <p className="muted">
            Join the queue to get matched with an accountability partner.
          </p>
          <Link to="/matching">
            <button>Find a partner</button>
          </Link>
        </div>
      </div>
    );
  }

  const p = pact.partner;
  const revealed = pact.status === 'REVEALED';

  return (
    <div>
      <div className="spread" style={{ marginBottom: '1rem' }}>
        <h1 style={{ fontSize: '1.4rem', margin: 0 }}>
          Pact with {revealed && p.displayName ? p.displayName : p.anonymousCode}
        </h1>
        <span
          className={`badge ${
            pact.status === 'AT_RISK'
              ? 'warning'
              : pact.status === 'REVEALED'
                ? 'neutral'
                : 'success'
          }`}
        >
          {pact.status.replace('_', ' ')}
        </span>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2>Partner</h2>
          <p className="muted" style={{ marginBottom: '0.9rem' }}>
            {p.bio || 'No bio.'}
          </p>
          <div className="grid-2" style={{ gap: '0.6rem' }}>
            <div className="stat-tile">
              <div className="value">{p.currentStreak}🔥</div>
              <div className="label">Streak</div>
            </div>
            <div className="stat-tile">
              <div className="value">{p.reliabilityScore}</div>
              <div className="label">Reliability</div>
            </div>
          </div>
          <p className="muted" style={{ marginTop: '0.9rem' }}>
            🎯 {p.studyGoal}
            <br />
            🕐 Studies {minutesToTime(p.scheduleStartMinutes)}–
            {minutesToTime(p.scheduleEndMinutes)} ({p.timezone})
            <br />
            📅 Since {new Date(pact.startedAt).toLocaleDateString()}
          </p>
          <p style={{ marginTop: '0.6rem' }}>
            {p.todayStatus === 'COMPLETED' ? (
              <span className="badge success">
                Checked in today · {p.todayStudyMinutes} min
              </span>
            ) : p.activeSession ? (
              <span className="badge neutral">Studying right now 📖</span>
            ) : (
              <span className="badge warning">Not checked in yet today</span>
            )}
          </p>
        </div>

        <div className="card">
          <h2>Send encouragement</h2>
          <p className="muted">
            Predefined reactions only — Blue-Box has no chat by design.
          </p>
          <div className="row">
            {(Object.keys(REACTION_LABELS) as ReactionType[]).map((type) => (
              <button
                key={type}
                className="chip"
                onClick={() => void sendReaction(type)}
              >
                {REACTION_LABELS[type]}
              </button>
            ))}
          </div>
          {reactions.length > 0 && (
            <>
              <h2 style={{ marginTop: '1.2rem' }}>Recent reactions</h2>
              <ul className="event-feed">
                {reactions.slice(0, 6).map((r) => (
                  <li key={r.id}>
                    <span>
                      {r.senderUserId === user?.id ? 'You' : 'Partner'}:{' '}
                      {REACTION_LABELS[r.type]}
                    </span>
                    <span className="when">
                      {new Date(r.createdAt).toLocaleString()}
                    </span>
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
            You both revealed. Your partner is{' '}
            <strong>{p.displayName ?? p.anonymousCode}</strong>.
          </p>
        ) : pact.revealEligible ? (
          <>
            <p className="muted">
              Your pact has earned the trust threshold. Would you like to reveal
              your identity? Your choice is private — identities are shown only
              if you both say yes.
            </p>
            {pact.myRevealConsent !== null && (
              <p className="muted">
                Your current choice:{' '}
                <strong>
                  {pact.myRevealConsent ? 'Reveal' : 'Stay anonymous'}
                </strong>{' '}
                (you can change it until reveal completes)
              </p>
            )}
            <div className="row">
              <button onClick={() => void setConsent(true)} disabled={busy}>
                Yes, reveal my identity
              </button>
              <button
                className="secondary"
                onClick={() => void setConsent(false)}
                disabled={busy}
              >
                No, stay anonymous
              </button>
            </div>
          </>
        ) : (
          <p className="muted">
            Reveal unlocks{' '}
            {pact.revealEligibleAt
              ? `on ${new Date(pact.revealEligibleAt).toLocaleDateString()}`
              : 'after enough consistent days'}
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
                  {e.actorUserId === user?.id
                    ? 'You'
                    : e.actorUserId
                      ? 'Partner'
                      : '•'}{' '}
                  — {describeEvent(e)}
                </span>
                <span className="when">
                  {new Date(e.createdAt).toLocaleString()}
                </span>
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
            Ending the pact is permanent. Your reliability history is preserved
            and you can re-enter matching afterwards.
          </p>
          {confirmEnd ? (
            <div className="row">
              <button className="danger" onClick={endPact} disabled={busy}>
                Confirm: end pact
              </button>
              <button
                className="secondary"
                onClick={() => setConfirmEnd(false)}
              >
                Keep going
              </button>
            </div>
          ) : (
            <button className="danger" onClick={() => setConfirmEnd(true)}>
              End pact
            </button>
          )}
          <p className="muted" style={{ marginTop: '1rem' }}>
            Something wrong? <Link to="/report">Report your partner</Link>.
          </p>
        </div>
      </div>
    </div>
  );
}
