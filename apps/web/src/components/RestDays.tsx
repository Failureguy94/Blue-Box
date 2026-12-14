import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import type { RestDays as RestDaysInfo } from "../lib/types";

/** YYYY-MM-DD shifted by whole days, without timezone drift. */
function shift(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function pretty(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC"
  });
}

function monthName(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString(undefined, {
    month: "long",
    timeZone: "UTC"
  });
}

/**
 * Plan rest days ahead of time. A rest day doesn't break your streak or
 * count as missed, and your partner sees it.
 */
export default function RestDays({ onChange }: { onChange?: () => void }) {
  const [info, setInfo] = useState<RestDaysInfo | null>(null);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const next = await api<RestDaysInfo>("/study/rest-days");
      setInfo(next);
      setDate((d) => d || shift(next.today, 1));
    } catch {
      setInfo(null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!info) return null;

  const min = shift(info.today, 1);
  const max = shift(info.today, info.maxDaysAhead);
  const month = (date || min).slice(0, 7);
  const left = info.remaining[month] ?? info.perMonth;

  async function plan() {
    setError("");
    setBusy(true);
    try {
      await api("/study/rest-days", { method: "POST", body: { date } });
      await load();
      onChange?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not plan rest day");
    } finally {
      setBusy(false);
    }
  }

  async function cancel(day: string) {
    setError("");
    try {
      await api(`/study/rest-days/${day}`, { method: "DELETE" });
      await load();
      onChange?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel");
    }
  }

  const futureDays = info.upcoming.filter((d) => d > info.today);
  const restingToday = info.upcoming.includes(info.today);

  return (
    <div className="card">
      <div className="card-head">
        <h2>Rest days</h2>
        <span className="muted small tnum">
          {left} of {info.perMonth} left in {monthName(month)}
        </span>
      </div>
      {restingToday && (
        <p className="success-text" style={{ marginBottom: "0.75rem" }}>
          Today is a rest day. Your streak is safe, and studying anyway is fine too.
        </p>
      )}
      <p className="muted small">
        Plan a day off by the end of the day before. It won't break your streak or count as missed,
        and your partner sees it.
      </p>
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <input
          type="date"
          value={date}
          min={min}
          max={max}
          onChange={(e) => setDate(e.target.value)}
          aria-label="Rest day date"
          style={{ minWidth: 0 }}
        />
        <button
          className="secondary"
          onClick={() => void plan()}
          disabled={busy || !date || left === 0}
          style={{ flex: "none" }}
        >
          {busy ? "Planning…" : "Plan it"}
        </button>
      </div>
      {futureDays.length > 0 && (
        <ul className="rows" style={{ marginTop: "0.75rem" }}>
          {futureDays.map((d) => (
            <li key={d}>
              <span>{pretty(d)}</span>
              <button className="link" onClick={() => void cancel(d)}>
                Cancel
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}
