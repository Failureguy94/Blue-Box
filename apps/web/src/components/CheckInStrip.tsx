import type { CheckInRecord } from "../lib/types";

/**
 * The 30-day commitment ledger.
 *
 * Not a habit-tracker heatmap: completed days deepen in ink with the minutes
 * actually studied (earned, not binary on/off), and a missed day is rendered
 * as a genuinely broken thing — torn corner + struck X — not a red tint.
 */

function intensity(minutes: number, target: number): 1 | 2 | 3 | 4 {
  const base = target > 0 ? target : 120;
  const ratio = minutes / base;
  if (ratio >= 1) return 4;
  if (ratio >= 0.66) return 3;
  if (ratio >= 0.33) return 2;
  return 1;
}

interface Props {
  history: CheckInRecord[];
  targetMinutes: number;
  todayDate?: string;
}

export default function CheckInStrip({ history, targetMinutes, todayDate }: Props) {
  if (history.length === 0) {
    return <span className="muted">No history yet — today is day one.</span>;
  }

  // API returns newest-first; render oldest → newest, left to right.
  const ordered = [...history].reverse();

  return (
    <>
      <div className="checkin-strip">
        {ordered.map((c) => {
          const done = c.status === "COMPLETED";
          const lvl = done ? intensity(c.studyMinutes, targetMinutes) : 0;
          const isToday = todayDate ? c.date === todayDate : false;
          const label = `${c.date}: ${c.status.toLowerCase()}${
            done ? ` · ${c.studyMinutes} min` : ""
          }`;
          return (
            <div
              key={c.id}
              className={[
                "day",
                c.status.toLowerCase(),
                done ? `lvl-${lvl}` : "",
                isToday ? "today" : ""
              ]
                .filter(Boolean)
                .join(" ")}
              title={label}
              aria-label={label}
            />
          );
        })}
      </div>
      <div className="strip-legend" aria-hidden>
        <span>
          <span
            className="swatch"
            style={{
              background: "color-mix(in srgb, var(--ink) 30%, var(--card))",
              border: "1px solid var(--ink)"
            }}
          />
          light day
        </span>
        <span>
          <span
            className="swatch"
            style={{ background: "var(--ink)", border: "1px solid var(--ink)" }}
          />
          full target
        </span>
        <span>
          <span
            className="swatch"
            style={{
              background: "var(--bad-wash)",
              border: "1px dashed var(--bad)"
            }}
          />
          missed
        </span>
        <span>
          <span className="swatch rest-swatch" />
          rest day
        </span>
      </div>
    </>
  );
}
