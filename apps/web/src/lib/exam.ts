/** Today's date in the browser's time zone, as YYYY-MM-DD. */
function localToday(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Whole days from today until `examDate` (negative once it has passed). */
export function daysUntil(examDate: string): number {
  const ms = Date.parse(`${examDate}T00:00:00Z`) - Date.parse(`${localToday()}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** "Exam in 63 days", "Exam tomorrow", "Exam today"; null once it's past. */
export function examCountdown(examDate: string | null | undefined): string | null {
  if (!examDate) return null;
  const days = daysUntil(examDate);
  if (days < 0) return null;
  if (days === 0) return "Exam today";
  if (days === 1) return "Exam tomorrow";
  return `Exam in ${days} days`;
}

/** The earliest and latest exam dates a user may pick. */
export function examDateBounds(): { min: string; max: string } {
  const min = localToday();
  const [y, m, d] = min.split("-");
  return { min, max: `${Number(y) + 3}-${m}-${d}` };
}
