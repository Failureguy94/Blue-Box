/**
 * Once-per-day notification bookkeeping, backed by the NotificationLog table's
 * unique (userId, kind, date) index.
 */

export type NotificationKind =
  'STUDY_REMINDER' | 'NUDGE_SENT' | 'WEEKLY_SUMMARY';

type LogDelegate = {
  notificationLog: {
    createMany(args: {
      data: { userId: string; kind: NotificationKind; date: string }[];
      skipDuplicates: boolean;
    }): Promise<{ count: number }>;
    findUnique(args: {
      where: {
        userId_kind_date: {
          userId: string;
          kind: NotificationKind;
          date: string;
        };
      };
      select?: { id: true };
    }): Promise<{ id: string } | null>;
  };
};

/**
 * Records that `kind` happened for `userId` on local `date`.
 * Returns false if it was already recorded, so callers send at most once even
 * when two requests or job runs race.
 */
export async function claimNotification(
  db: LogDelegate,
  userId: string,
  kind: NotificationKind,
  date: string,
): Promise<boolean> {
  const { count } = await db.notificationLog.createMany({
    data: [{ userId, kind, date }],
    skipDuplicates: true,
  });
  return count === 1;
}

export async function hasNotification(
  db: LogDelegate,
  userId: string,
  kind: NotificationKind,
  date: string,
): Promise<boolean> {
  const row = await db.notificationLog.findUnique({
    where: { userId_kind_date: { userId, kind, date } },
    select: { id: true },
  });
  return row !== null;
}
