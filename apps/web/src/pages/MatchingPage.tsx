import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import type { QueueStatus } from '../lib/types';

const POLL_MS = 10_000;

export default function MatchingPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<QueueStatus | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const s = await api<QueueStatus>('/matching/queue/status');
      setStatus(s);
      if (s.status === 'MATCHED') navigate('/pact');
    } catch {
      // ignore transient poll errors
    }
  }, [navigate]);

  useEffect(() => {
    void loadStatus();

    const socket = getSocket();
    const onMatched = () => navigate('/pact');
    socket?.on('pact:created', onMatched);

    pollRef.current = setInterval(() => void loadStatus(), POLL_MS);
    return () => {
      socket?.off('pact:created', onMatched);
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [loadStatus, navigate]);

  async function joinQueue() {
    setError('');
    setBusy(true);
    try {
      const result = await api<{ status: string }>('/matching/queue', {
        method: 'POST',
      });
      if (result.status === 'MATCHED') {
        navigate('/pact');
        return;
      }
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join queue');
    } finally {
      setBusy(false);
    }
  }

  async function leaveQueue() {
    setBusy(true);
    try {
      await api('/matching/queue', { method: 'DELETE' });
      await loadStatus();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center-page">
      <div className="card auth-card" style={{ textAlign: 'center' }}>
        <h2>Find an accountability partner</h2>
        {status?.status === 'WAITING' ? (
          <>
            <p className="muted">
              Searching for a compatible partner… Matching considers timezone,
              study schedule, goal, and reliability. You can close this page —
              we'll pair you as soon as someone compatible joins.
            </p>
            <div
              className="timer-display"
              style={{ fontSize: '2rem' }}
              aria-hidden
            >
              🔍
            </div>
            <button className="danger" onClick={leaveQueue} disabled={busy}>
              Leave queue
            </button>
          </>
        ) : (
          <>
            <p className="muted">
              You'll be paired with one person working toward a similar goal on
              a similar schedule. No browsing, no choosing — just a pact to show
              up every day.
            </p>
            <button onClick={joinQueue} disabled={busy}>
              {busy ? 'Joining…' : 'Join the matching queue'}
            </button>
          </>
        )}
        {error && (
          <p className="error-text" style={{ marginTop: '0.7rem' }}>
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
