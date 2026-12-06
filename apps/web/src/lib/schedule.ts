/** "HH:MM" for minutes from midnight; 1440 (end of day) shows as 00:00. */
export function minutesToTime(min: number): string {
  const m = min % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/** "22:00–01:00 (next day)" when the window runs past midnight. */
export function formatWindow(start: number, end: number): string {
  const crosses = end % 1440 <= start && !(start === 0 && end === 1440);
  return `${minutesToTime(start)}–${minutesToTime(end)}${crosses ? " (next day)" : ""}`;
}
