import { StudyService } from './study.service';

type Row = { userId: string; date: string; status: string; pactId?: string };

/** In-memory stand-in for the Prisma calls backfillMissedDays makes. */
function makeDb(rows: Row[], pact: Record<string, unknown> | null) {
  const key = (w: { userId: string; date: string }) => `${w.userId}|${w.date}`;
  const byKey = new Map(rows.map((r) => [key(r), { ...r }]));

  const db = {
    rows: byKey,
    dailyCheckIn: {
      findFirst: jest.fn(
        ({ where }: { where: { userId: string; date?: { lt: string } } }) => {
          const candidates = [...byKey.values()]
            .filter((r) => r.userId === where.userId)
            .filter((r) => !where.date || r.date < where.date.lt)
            .sort((a, b) => (a.date < b.date ? 1 : -1));
          return Promise.resolve(candidates[0] ?? null);
        },
      ),
      findUnique: jest.fn(
        ({
          where,
        }: {
          where: { userId_date: { userId: string; date: string } };
        }) => Promise.resolve(byKey.get(key(where.userId_date)) ?? null),
      ),
      upsert: jest.fn(
        ({
          where,
          create,
          update,
        }: {
          where: { userId_date: { userId: string; date: string } };
          create: Row;
          update: Partial<Row>;
        }) => {
          const k = key(where.userId_date);
          const existing = byKey.get(k);
          const next = existing ? { ...existing, ...update } : { ...create };
          byKey.set(k, next);
          return Promise.resolve(next);
        },
      ),
    },
    pact: {
      findFirst: jest.fn(() => Promise.resolve(pact)),
      update: jest.fn(() => Promise.resolve(pact)),
    },
    pactEvent: { create: jest.fn(() => Promise.resolve({})) },
    anonymousProfile: {
      findUnique: jest.fn(() => Promise.resolve({ timezone: 'UTC' })),
    },
    $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  return db;
}

function makeService(db: ReturnType<typeof makeDb>) {
  const reliability = { recomputeStats: jest.fn(() => Promise.resolve({})) };
  const notifications = { notifyUser: jest.fn() };
  const service = new StudyService(
    db as never,
    reliability as never,
    notifications as never,
  );
  return { service, notifications };
}

describe('StudyService.backfillMissedDays', () => {
  it("marks gap days MISSED even when today's PENDING row already exists", async () => {
    // A focus session completed today creates today's PENDING row. The gap
    // between the last real record and today must still be backfilled.
    const db = makeDb(
      [
        { userId: 'u1', date: '2026-11-28', status: 'COMPLETED' },
        { userId: 'u1', date: '2026-12-04', status: 'PENDING' },
      ],
      null,
    );
    const { service } = makeService(db);

    await service.backfillMissedDays('u1', '2026-12-04');

    const statusOf = (date: string) => db.rows.get(`u1|${date}`)?.status;
    for (const d of [
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
    ]) {
      expect(statusOf(d)).toBe('MISSED');
    }
    expect(statusOf('2026-11-28')).toBe('COMPLETED');
    expect(statusOf('2026-12-04')).toBe('PENDING');
  });

  it('does not count misses from before the pact started toward ghosting', async () => {
    // Five misses that ended the previous pact, then a new pact formed
    // yesterday. Only yesterday's miss belongs to the new pact.
    const rows: Row[] = [
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ].map((date) => ({ userId: 'u1', date, status: 'MISSED' }));
    const pact = {
      id: 'p2',
      status: 'ACTIVE',
      userAId: 'u1',
      userBId: 'u2',
      startedAt: new Date('2026-12-03T10:00:00Z'),
    };
    const db = makeDb(rows, pact);
    const { service, notifications } = makeService(db);

    await service.backfillMissedDays('u1', '2026-12-04');

    expect(db.rows.get('u1|2026-12-03')?.status).toBe('MISSED');
    expect(db.pact.update).not.toHaveBeenCalled();
    expect(notifications.notifyUser).not.toHaveBeenCalled();
  });
});
