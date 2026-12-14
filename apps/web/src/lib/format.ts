/** Human dates for the app: "23 min ago", "Yesterday, 7:33 pm", "27 Nov". */

const DAY = 86_400_000;

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** "27 Nov" (adds the year when it isn't this year). */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" })
  });
}

/** "Today", "Yesterday", or "Sat 12 Dec" — for grouping a timeline by day. */
export function dayLabel(iso: string): string {
  const diff = Math.round((startOfDay(new Date()) - startOfDay(new Date(iso))) / DAY);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short"
  });
}

/** "just now", "23 min ago", "3 h ago", then "Yesterday, 7:33 pm" / "12 Dec, 7:33 pm". */
export function relativeTime(iso: string): string {
  const then = new Date(iso);
  const mins = Math.round((Date.now() - then.getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const diff = Math.round((startOfDay(new Date()) - startOfDay(then)) / DAY);
  if (diff === 0) return `${Math.floor(mins / 60)} h ago`;
  if (diff === 1) return `Yesterday, ${clock(iso)}`;
  return `${shortDate(iso)}, ${clock(iso)}`;
}

/** 165 → "2h 45m", 120 → "2h", 40 → "40m". */
export function hoursMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** Whole days between two instants, counting the start day as day 1. */
export function dayNumber(startIso: string, now = new Date()): number {
  return Math.max(1, Math.floor((startOfDay(now) - startOfDay(new Date(startIso))) / DAY) + 1);
}
