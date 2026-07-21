import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import FocusTimer from '../components/FocusTimer';
import StatTiles from '../components/StatTiles';
import type {
  Stats,
  TodayCheckIn,
  CheckInRecord,
  ActivePact,
} from '../lib/types';

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [today, setToday] = useState<TodayCheckIn | null>(null);
  const [history, setHistory] = useState<CheckInRecord[]>([]);
  const [pact, setPact] = useState<ActivePact | null>(null);
  const [checkInBusy, setCheckInBusy] = useState(false);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    const [s, t, h, p] = await Promise.allSettled([
      api<Stats>('/users/me/stats'),
      api<TodayCheckIn>('/study/check-in/today'),
      api<CheckInRecord[]>('/study/check-in/history?limit=30'),
      api<ActivePact | null>('/pacts/active'),
    ]);
    if (s.status === 'fulfilled') setStats(s.value);
    if (t.status === 'fulfilled') setToday(t.value);
    if (h.status === 'fulfilled') setHistory(h.value);
    if (p.status === 'fulfilled') setPact(p.value);
  }, []);

  useEffect(() => {
    void loadAll();
    const socket = getSocket();
    if (!socket) return;
    const refresh = () => void loadAll();
    const events = [
      'partner:session_started',
      'partner:session_completed',
      'partner:check_in_completed',
      'pact:created',
      'pact:at_risk',
      'pact:ended',
      'pact:revealed',
    ];
    events.forEach((e) => socket.on(e, refresh));
    return () => {
      events.forEach((e) => socket.off(e, refresh));
    };
  }, [loadAll]);

  async function completeCheckIn() {
    setError('');
    setCheckInBusy(true);
    try {
      await api('/study/check-in', { method: 'POST' });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check-in failed');
    } finally {
      setCheckInBusy(false);
    }
  }

  const targetMet =
    today !== null &&
    today.dailyTargetMinutes > 0 &&
    today.studyMinutes >= today.dailyTargetMinutes;

  return (
    <div>
      <h1 style={{ fontSize: '1.4rem' }}>Today</h1>
      <StatTiles stats={stats} />

      <div className="grid-2" style={{ marginTop: '1.1rem' }}>
        <div className="card">
          <div className="spread">
            <h2>Focus session</h2>
            {today && (
              <span className="muted">
                {today.studyMinutes}/{today.dailyTargetMinutes} min today
              </span>
            )}
          </div>
          <FocusTimer onSessionChange={() => void loadAll()} />
        </div>

        <div className="card">
          <h2>Daily check-in</h2>
          {today?.status === 'COMPLETED' ? (
            <>
              <span className="badge success">Checked in for {today.date}</span>
              <p className="muted" style={{ marginTop: '0.7rem' }}>
                You showed up today. Your partner can see it.
              </p>
            </>
          ) : (
            <>
              <p className="muted">
                {targetMet
                  ? 'Target reached — lock in your day.'
                  : 'Complete study time, then check in to keep your streak.'}
              </p>
              <button
                className={targetMet ? 'success' : undefined}
                onClick={completeCheckIn}
                disabled={checkInBusy}
              >
                {checkInBusy ? 'Checking in…' : 'Mark today complete'}
              </button>
              {error && (
                <p className="error-text" style={{ marginTop: '0.5rem' }}>
                  {error}
                </p>
              )}
            </>
          )}

          <h2 style={{ marginTop: '1.3rem' }}>Last 30 days</h2>
          <div className="checkin-strip">
            {[...history].reverse().map((c) => (
              <div
                key={c.id}
                className={`day ${c.status.toLowerCase()}`}
                title={`${c.date}: ${c.status} (${c.studyMinutes} min)`}
              />
            ))}
            {history.length === 0 && (
              <span className="muted">No history yet — today is day one.</span>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="spread">
          <h2>Accountability partner</h2>
          {pact && (
            <span
              className={`badge ${
                pact.status === 'AT_RISK' ? 'warning' : 'success'
              }`}
            >
              {pact.status.replace('_', ' ')}
            </span>
          )}
        </div>
        {pact ? (
          <div className="spread">
            <div>
              <p style={{ marginBottom: '0.25rem', fontWeight: 700 }}>
                {pact.partner.displayName ?? pact.partner.anonymousCode}
              </p>
              <p className="muted" style={{ margin: 0 }}>
                {pact.partner.todayStatus === 'COMPLETED'
                  ? `✅ Checked in today (${pact.partner.todayStudyMinutes} min)`
                  : pact.partner.activeSession
                    ? '📖 Studying right now'
                    : '⏳ Not checked in yet today'}
              </p>
            </div>
            <Link to="/pact">
              <button className="secondary">Open pact</button>
            </Link>
          </div>
        ) : (
          <div className="spread">
            <p className="muted" style={{ margin: 0 }}>
              You don't have a partner yet.
            </p>
            <Link to="/matching">
              <button>Find a partner</button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
