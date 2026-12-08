import { CloseOutService } from './close-out.service';
import { StudyService } from '../study/study.service';

type Row = { userId: string; date: string; status: string; pactId?: string };
type Pact = {
  id: string;
  userAId: string;
  userBId: string;
  status: string;
  startedAt: Date;
  endReason?: string;
};

/**
 * In-memory stand-in for the Prisma calls the close-out job and
 * StudyService.backfillMissedDays make. `lockHeld` simulates another
 * instance holding the advisory lock.
 */
function makeDb(rows: Row[], pacts: Pact[], opts: { lockHeld?: boolean } = {}) {
  const key = (w: { userId: string; date: string }) => `${w.userId}|${w.date}`;
  const byKey = new Map(rows.map((r) => [key(r), { ...r }]));
  const events: { pactId: string; actorUserId: string; type: string }[] = [];
  const live = (p: Pact) =>
    ['ACTIVE', 'AT_RISK', 'REVEALED'].includes(p.status);

  const db = {
    rows: byKey,
    pacts,
    events,
    pact: {
      findMany: jest.fn(() => Promise.resolve(pacts.filter(live))),
      findFirst: jest.fn(
        ({
          where,
        }: {
          where: { OR: { userAId?: string; userBId?: string }[] };
        }) => {
          const userId = where.OR[0].userAId;
          return Promise.resolve(
            pacts.find(
              (p) => live(p) && (p.userAId === userId || p.userBId === userId),
            ) ?? null,
          );
        },
      ),
      update: jest.fn(
        ({ where, data }: { where: { id: string }; data: Partial<Pact> }) => {
          const p = pacts.find((x) => x.id === where.id)!;
          Object.assign(p, data);
          return Promise.resolve(p);
        },
      ),
    },
    anonymousProfile: {
      findMany: jest.fn(({ where }: { where: { userId: { in: string[] } } }) =>
        Promise.resolve(
          where.userId.in.map((userId) => ({
            userId,
            timezone: 'Asia/Kolkata',
          })),
        ),
      ),
      findUnique: jest.fn(() => Promise.resolve({ timezone: 'Asia/Kolkata' })),
    },
    dailyCheckIn: {
      findMany: jest.fn(
        ({
          where,
        }: {
          where: { userId: { in: string[] }; date: { gte: string } };
        }) =>
          Promise.resolve(
            [...byKey.values()].filter(
              (r) =>
                where.userId.in.includes(r.userId) && r.date >= where.date.gte,
            ),
          ),
      ),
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
    pactEvent: {
      create: jest.fn(({ data }: { data: (typeof events)[number] }) => {
        events.push(data);
        return Promise.resolve(data);
      }),
    },
    // Array form: backfill's batched upserts. Function form: the job lock.
    $transaction: jest.fn((arg: unknown) => {
      if (Array.isArray(arg)) return Promise.all(arg);
      const tx = {
        $queryRaw: jest.fn(() => Promise.resolve([{ locked: !opts.lockHeld }])),
      };
      return (arg as (t: typeof tx) => Promise<unknown>)(tx);
    }),
  };
  return db;
}

function makeJob(db: ReturnType<typeof makeDb>) {
  const reliability = { recomputeStats: jest.fn(() => Promise.resolve({})) };
  const notifications = { notifyUser: jest.fn() };
  const study = new StudyService(
    db as never,
    reliability as never,
    notifications as never,
  );
  const job = new CloseOutService(db as never, study);
  return { job, notifications, reliability };
}

// 2026-12-10 03:00 IST (21:30 UTC on the 9th): "today" in Kolkata is the 10th.
const NOW = new Date('2026-12-09T21:30:00Z');

function pactStartedOn(date: string): Pact {
  return {
    id: 'p1',
    userAId: 'silent',
    userBId: 'steady',
    status: 'ACTIVE',
    startedAt: new Date(`${date}T06:00:00Z`),
  };
}

describe('CloseOutService', () => {
  it('marks a silent user missed without them opening the app', async () => {
    const db = makeDb(
      [
        { userId: 'silent', date: '2026-12-08', status: 'COMPLETED' },
        { userId: 'steady', date: '2026-12-09', status: 'COMPLETED' },
      ],
      [pactStartedOn('2026-12-01')],
    );
    const { job } = makeJob(db);

    const result = await job.run(NOW);

    expect(db.rows.get('silent|2026-12-09')?.status).toBe('MISSED');
    expect(result).toMatchObject({ skipped: false, checked: 2, processed: 1 });
  });

  it('flags the pact at risk after 2 missed days and tells the partner', async () => {
    const db = makeDb(
      [
        { userId: 'silent', date: '2026-12-07', status: 'COMPLETED' },
        { userId: 'steady', date: '2026-12-09', status: 'COMPLETED' },
      ],
      [pactStartedOn('2026-12-01')],
    );
    const { job, notifications } = makeJob(db);

    await job.run(NOW);

    expect(db.pacts[0].status).toBe('AT_RISK');
    expect(notifications.notifyUser).toHaveBeenCalledWith(
      'steady',
      'pact:at_risk',
      {},
    );
  });

  it('ends the pact as ghosted after 5 missed days, with the silent user as actor', async () => {
    const db = makeDb(
      [
        { userId: 'silent', date: '2026-12-04', status: 'COMPLETED' },
        { userId: 'steady', date: '2026-12-09', status: 'COMPLETED' },
      ],
      [pactStartedOn('2026-12-01')],
    );
    const { job, notifications } = makeJob(db);

    await job.run(NOW);

    expect(db.pacts[0]).toMatchObject({
      status: 'ENDED',
      endReason: 'GHOSTED',
    });
    expect(db.events).toContainEqual(
      expect.objectContaining({ type: 'PACT_ENDED', actorUserId: 'silent' }),
    );
    expect(notifications.notifyUser).toHaveBeenCalledWith(
      'steady',
      'pact:ended',
      {
        reason: 'GHOSTED',
      },
    );
  });

  it('leaves a user whose yesterday is already settled untouched', async () => {
    const db = makeDb(
      [
        { userId: 'silent', date: '2026-12-09', status: 'COMPLETED' },
        { userId: 'steady', date: '2026-12-09', status: 'COMPLETED' },
      ],
      [pactStartedOn('2026-12-01')],
    );
    const { job } = makeJob(db);

    const result = await job.run(NOW);

    expect(result.processed).toBe(0);
    expect(db.dailyCheckIn.upsert).not.toHaveBeenCalled();
    expect(db.pacts[0].status).toBe('ACTIVE');
  });

  it('is idempotent across runs', async () => {
    const db = makeDb(
      [
        { userId: 'silent', date: '2026-12-08', status: 'COMPLETED' },
        { userId: 'steady', date: '2026-12-09', status: 'COMPLETED' },
      ],
      [pactStartedOn('2026-12-01')],
    );
    const { job } = makeJob(db);

    await job.run(NOW);
    const second = await job.run(NOW);

    expect(second.processed).toBe(0);
    expect(db.events.filter((e) => e.type === 'CHECK_IN_MISSED')).toHaveLength(
      1,
    );
  });

  it('skips the run when another instance holds the lock', async () => {
    const db = makeDb(
      [{ userId: 'silent', date: '2026-12-01', status: 'COMPLETED' }],
      [pactStartedOn('2026-12-01')],
      { lockHeld: true },
    );
    const { job } = makeJob(db);

    const result = await job.run(NOW);

    expect(result).toEqual({
      skipped: true,
      checked: 0,
      processed: 0,
      failed: 0,
    });
    expect(db.pact.findMany).not.toHaveBeenCalled();
  });
});
