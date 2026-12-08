/**
 * Cross-instance lock for scheduled jobs, so only one API instance runs a job
 * at a time.
 *
 * Uses a Postgres transaction-scoped advisory lock (pg_try_advisory_xact_lock)
 * held by an interactive transaction for the job's duration. Session-scoped
 * advisory locks are unsafe behind a transaction-mode pooler (Neon's pooler is
 * one), because the lock and unlock can land on different server connections.
 * A transaction pins one connection, and the lock is released when it ends,
 * even if the job throws.
 *
 * The job itself runs on the normal client, not inside the transaction.
 */

/** Stable lock ids, one per job. Keep them unique. */
export const JOB_LOCK_KEYS = {
  closeOut: 7_301_001,
  reminders: 7_301_002,
  weeklySummary: 7_301_003,
} as const;

/** Longest a job may hold its lock (and its pinned connection). */
const LOCK_TIMEOUT_MS = 10 * 60_000;

type LockClient = {
  $transaction<T>(
    fn: (tx: {
      $queryRaw<R = unknown>(
        query: TemplateStringsArray,
        ...values: unknown[]
      ): Promise<R>;
    }) => Promise<T>,
    options?: { maxWait?: number; timeout?: number },
  ): Promise<T>;
};

/**
 * Runs `fn` if no other instance holds `key`.
 * Returns `{ ran: false }` without running when the lock is taken.
 */
export async function withJobLock<T>(
  client: LockClient,
  key: number,
  fn: () => Promise<T>,
): Promise<{ ran: true; result: T } | { ran: false }> {
  return client.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw<{ locked: boolean }[]>`
        SELECT pg_try_advisory_xact_lock(${key}::bigint) AS locked`;
      if (!rows[0]?.locked) return { ran: false as const };
      return { ran: true as const, result: await fn() };
    },
    { maxWait: 5_000, timeout: LOCK_TIMEOUT_MS },
  );
}
