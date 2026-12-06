/**
 * Daily study windows are stored as minutes from local midnight. A window
 * whose end is at or before its start runs past midnight (22:00–01:00).
 */

export const MINUTES_PER_DAY = 1440;

export interface DailyWindow {
  startMinutes: number;
  endMinutes: number;
  /** The window owner's current UTC offset in minutes (local − UTC). */
  utcOffsetMinutes: number;
}

/** Length in minutes of a daily window, allowing it to cross midnight. */
export function windowLength(startMinutes: number, endMinutes: number) {
  return endMinutes > startMinutes
    ? endMinutes - startMinutes
    : endMinutes + MINUTES_PER_DAY - startMinutes;
}

/**
 * Minutes per day that two windows overlap in real time. Each window is
 * moved from its owner's local time to UTC, then compared on the 24-hour
 * clock so windows that wrap past midnight still line up.
 */
export function dailyOverlapMinutes(a: DailyWindow, b: DailyWindow): number {
  const toUtc = (w: DailyWindow): [number, number] => {
    const start = mod(w.startMinutes - w.utcOffsetMinutes, MINUTES_PER_DAY);
    return [start, start + windowLength(w.startMinutes, w.endMinutes)];
  };
  const [aStart, aEnd] = toUtc(a);
  const [bStart, bEnd] = toUtc(b);

  // Both intervals start within [0, 1440) and last at most a day, so
  // comparing against b shifted by one day either way covers every wrap.
  let overlap = 0;
  for (const shift of [-MINUTES_PER_DAY, 0, MINUTES_PER_DAY]) {
    overlap += Math.max(
      0,
      Math.min(aEnd, bEnd + shift) - Math.max(aStart, bStart + shift),
    );
  }
  return overlap;
}

function mod(n: number, m: number) {
  return ((n % m) + m) % m;
}
