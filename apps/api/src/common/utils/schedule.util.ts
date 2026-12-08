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

/** Remind this many minutes before the study window ends. */
export const REMINDER_LEAD_MINUTES = 60;
/** Latest local minute a reminder may go out (23:00); the day closes at midnight. */
export const LATEST_REMINDER_MINUTE = 23 * 60;

/**
 * Local minute-of-day at which the "you haven't checked in" reminder is due.
 *
 * Normally one hour before the window ends, but never before it starts. A
 * window that runs past midnight would end on the next calendar day, after
 * today has already closed, so it is reminded at 23:00 (or at its start, if
 * that is later).
 */
export function reminderMinute(
  startMinutes: number,
  endMinutes: number,
): number {
  const wraps = endMinutes <= startMinutes;
  if (wraps) return Math.max(startMinutes, LATEST_REMINDER_MINUTE);
  return Math.min(
    Math.max(startMinutes, endMinutes - REMINDER_LEAD_MINUTES),
    LATEST_REMINDER_MINUTE,
  );
}

/** Local minute-of-day (0–1439) for a UTC offset in minutes (local − UTC). */
export function localMinuteOfDay(now: Date, utcOffsetMinutes: number): number {
  const utc = now.getUTCHours() * 60 + now.getUTCMinutes();
  return mod(utc + utcOffsetMinutes, MINUTES_PER_DAY);
}
