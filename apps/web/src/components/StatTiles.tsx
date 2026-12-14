import type { ReactNode } from "react";
import type { Stats } from "../lib/types";
import { useCountUp } from "../lib/motion";

/** Physical tally: groups of five (four strokes struck through). */
function Tally({ count }: { count: number }) {
  const n = Math.max(0, Math.min(count, 30)); // cap the drawn marks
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

function Item({
  label,
  value,
  unit,
  decimals = 0,
  children
}: {
  label: string;
  value: number;
  unit?: string;
  decimals?: number;
  children?: ReactNode;
}) {
  const n = useCountUp(value, { decimals });
  return (
    <div className="item">
      <dt>{label}</dt>
      <dd>
        {decimals ? n.toFixed(decimals) : n}
        {unit && <span className="unit">{unit}</span>}
      </dd>
      {children}
    </div>
  );
}

/** Your accountability numbers, as a ledger. */
export default function StatTiles({ stats }: { stats: Stats | null }) {
  const streak = stats?.currentStreak ?? 0;
  return (
    <dl className="ledger">
      <Item label="Current streak" value={streak} unit={streak === 1 ? "day" : "days"}>
        {streak > 0 && <Tally count={streak} />}
      </Item>
      <Item
        label="Longest streak"
        value={stats?.longestStreak ?? 0}
        unit={stats?.longestStreak === 1 ? "day" : "days"}
      />
      <Item label="Reliability" value={stats?.reliabilityScore ?? 100} unit="/ 100" />
      <Item
        label="Average a day"
        value={Math.round(((stats?.averageStudyMinutes ?? 0) / 60) * 10) / 10}
        decimals={1}
        unit="h"
      />
    </dl>
  );
}
