/**
 * Normalises a `?limit=` query value. `parseInt` of a bad string yields NaN,
 * and Prisma rejects `take: NaN` (500) and treats a negative `take` as
 * "paginate backwards", so anything that is not a positive number falls back.
 */
export function clampLimit(
  limit: number | undefined,
  fallback: number,
  max: number,
): number {
  if (limit === undefined || !Number.isFinite(limit) || limit < 1) {
    return fallback;
  }
  return Math.min(Math.floor(limit), max);
}
