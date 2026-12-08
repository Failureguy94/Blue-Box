/** A time span in epoch milliseconds, end exclusive. */
export type Span = { start: number; end: number };

/**
 * Whole minutes of `span` covered by any of `others` (overlapping `others`
 * are merged first, so shared time is never counted twice).
 */
export function overlapMinutes(span: Span, others: Span[]): number {
  const clipped = others
    .map((o) => ({
      start: Math.max(o.start, span.start),
      end: Math.min(o.end, span.end),
    }))
    .filter((o) => o.end > o.start)
    .sort((a, b) => a.start - b.start);

  let total = 0;
  let current: Span | null = null;
  for (const o of clipped) {
    if (current && o.start <= current.end) {
      current.end = Math.max(current.end, o.end);
    } else {
      if (current) total += current.end - current.start;
      current = { ...o };
    }
  }
  if (current) total += current.end - current.start;
  return Math.floor(total / 60_000);
}
