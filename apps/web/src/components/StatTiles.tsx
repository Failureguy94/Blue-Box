import type { Stats } from "../lib/types";
import { useCountUp } from "../lib/motion";

/**
 * Accountability numbers rendered as a ledger, not a "Total Users / Revenue"
 * admin grid. Figures are stamped in the serif with tabular figures; the
 * streak carries a physical tally, reliability a struck meter. Numbers
 * count up on load so they feel accumulated rather than assigned.
 */

/** Physical tally: groups of five (four strokes struck through). */
function Tally({ count }: { count: number }) {
  const n = Math.max(0, Math.min(count, 60)); // cap the drawn marks
  const fullGroups = Math.floor(n / 5);
  const remainder = n % 5;
  const groups: number[] = [];
  for (let i = 0; i < fullGroups; i++) groups.push(5);
  if (remainder) groups.push(remainder);
  if (groups.length === 0) groups.push(0);

  return (
    <div className="tally" aria-hidden>
      {groups.map((g, i) => (
        <span key={i} className={`grp ${g === 5 ? "five" : ""}`}>
          {Array.from({ length: 4 }).map((_, m) => (
            <span key={m} className={`mark ${m < Math.min(g, 4) ? "" : "faint"}`} />
          ))}
        </span>
      ))}
    </div>
  );
}

function CurrentStreak({ value }: { value: number }) {
  const n = useCountUp(value);
  return (
    <div className="stat-tile accent">
      <div className="stat-value">
        {n}
        <span className="unit">days</span>
      </div>
      <Tally count={value} />
      <div className="label">Current streak</div>
    </div>
  );
}

function LongestStreak({ value }: { value: number }) {
  const n = useCountUp(value);
  return (
    <div className="stat-tile">
      <div className="stat-value">
        {n}
        <span className="unit">days</span>
      </div>
      <div className="label">Longest streak</div>
    </div>
  );
}

function Reliability({ value }: { value: number }) {
  const n = useCountUp(value);
  return (
    <div className="stat-tile">
      <div className="stat-value">{n}</div>
      <div className="meter" aria-hidden>
        <div className="fill" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
      <div className="label">Reliability</div>
    </div>
  );
}

function AvgStudy({ minutes }: { minutes: number }) {
  const hours = Math.round((minutes / 60) * 10) / 10;
  const n = useCountUp(hours, { decimals: 1 });
  return (
    <div className="stat-tile">
      <div className="stat-value">
        {n.toFixed(1)}
        <span className="unit">h / day</span>
      </div>
      <div className="label">Average effort</div>
    </div>
  );
}

export default function StatTiles({ stats }: { stats: Stats | null }) {
  return (
    <div className="grid-4">
      <CurrentStreak value={stats?.currentStreak ?? 0} />
      <LongestStreak value={stats?.longestStreak ?? 0} />
      <Reliability value={stats?.reliabilityScore ?? 100} />
      <AvgStudy minutes={stats?.averageStudyMinutes ?? 0} />
    </div>
  );
}
