import { StudyService } from './study.service';
import { makeCheckInStore } from './testing/in-memory-check-ins';

type Row = { userId: string; date: string; status: string; pactId?: string };

/** In-memory stand-in for the Prisma calls the study code makes. */
function makeDb(rows: Row[], pact: Record<string, unknown> | null) {
  const store = makeCheckInStore(rows);
  const events: { type: string; actorUserId: string; metadata?: unknown }[] =
    [];
  const db = {
    rows: store.rows,
    statusOf: store.statusOf,
    events,
    dailyCheckIn: store.delegate,
    pact: {
      findFirst: jest.fn(() => Promise.resolve(pact)),
      update: jest.fn(({ data }: { data: Record<string, unknown> }) => {
        if (pact) Object.assign(pact, data);
        return Promise.resolve(pact);
      }),
    },
    pactEvent: {
      create: jest.fn(({ data }: { data: (typeof events)[number] }) => {
        events.push(data);
        return Promise.resolve(data);
      }),
    },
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

describe('rest days in backfill and risk escalation', () => {
  const pact = () => ({
    id: 'p1',
    status: 'ACTIVE',
    userAId: 'u1',
    userBId: 'u2',
    startedAt: new Date('2026-11-01T10:00:00Z'),
  });

  it('never overwrites a declared rest day with MISSED', async () => {
    const db = makeDb(
      [
        { userId: 'u1', date: '2026-12-01', status: 'COMPLETED' },
        { userId: 'u1', date: '2026-12-02', status: 'REST' },
      ],
      pact(),
    );
    const { service } = makeService(db);

    await service.backfillMissedDays('u1', '2026-12-04');

    expect(db.statusOf('u1', '2026-12-02')).toBe('REST');
    expect(db.statusOf('u1', '2026-12-03')).toBe('MISSED');
  });

  it('still marks a silent gap before an advance-declared rest day', async () => {
    // The rest day on the 3rd was declared days ago; it must not hide the
    // missed 2nd behind it.
    const db = makeDb(
      [
        { userId: 'u1', date: '2026-12-01', status: 'COMPLETED' },
        { userId: 'u1', date: '2026-12-03', status: 'REST' },
      ],
      pact(),
    );
    const { service } = makeService(db);

    await service.backfillMissedDays('u1', '2026-12-04');

    expect(db.statusOf('u1', '2026-12-02')).toBe('MISSED');
    expect(db.statusOf('u1', '2026-12-03')).toBe('REST');
  });

  it('treats rest days as transparent: MISSED, REST, MISSED is at risk', async () => {
    const p = pact();
    const db = makeDb(
      [
        { userId: 'u1', date: '2026-12-01', status: 'MISSED' },
        { userId: 'u1', date: '2026-12-02', status: 'REST' },
        { userId: 'u1', date: '2026-12-03', status: 'MISSED' },
      ],
      p,
    );
    const { service, notifications } = makeService(db);

    await service.backfillMissedDays('u1', '2026-12-04');

    expect(p.status).toBe('AT_RISK');
    expect(notifications.notifyUser).toHaveBeenCalledWith(
      'u2',
      'pact:at_risk',
      {},
    );
  });

  it('never puts a pact at risk for rest days alone', async () => {
    const p = pact();
    const db = makeDb(
      [
        { userId: 'u1', date: '2026-12-01', status: 'COMPLETED' },
        { userId: 'u1', date: '2026-12-02', status: 'REST' },
        { userId: 'u1', date: '2026-12-03', status: 'REST' },
      ],
      p,
    );
    const { service, notifications } = makeService(db);

    await service.backfillMissedDays('u1', '2026-12-04');

    expect(p.status).toBe('ACTIVE');
    expect(notifications.notifyUser).not.toHaveBeenCalled();
  });
});

describe('StudyService rest days', () => {
  // Fake "today" is whatever the real clock says in UTC; build dates from it.
  const today = new Date().toISOString().slice(0, 10);
  const plus = (n: number) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const livePact = () => ({
    id: 'p1',
    status: 'ACTIVE',
    userAId: 'u1',
    userBId: 'u2',
    startedAt: new Date('2026-01-01T00:00:00Z'),
  });

  it('declares a future rest day and tells the partner', async () => {
    const db = makeDb([], livePact());
    const { service, notifications } = makeService(db);

    await service.declareRestDay('u1', plus(2));

    expect(db.statusOf('u1', plus(2))).toBe('REST');
    expect(db.events).toContainEqual(
      expect.objectContaining({ type: 'REST_DAY_DECLARED' }),
    );
    expect(notifications.notifyUser).toHaveBeenCalledWith(
      'u2',
      'partner:rest_day',
      { date: plus(2) },
    );
  });

  it.each([
    ['today', 0],
    ['a past day', -1],
    ['more than 14 days ahead', 15],
  ])('refuses %s', async (_label, offset) => {
    const db = makeDb([], livePact());
    const { service } = makeService(db);

    await expect(service.declareRestDay('u1', plus(offset))).rejects.toThrow();
    expect(db.rows.size).toBe(0);
  });

  it('allows at most 4 per calendar month', async () => {
    const target = plus(3);
    const month = target.slice(0, 7);
    // Four other days in the target's month are already rest days.
    const used = ['01', '02', '03', '04', '05']
      .map((d) => `${month}-${d}`)
      .filter((d) => d !== target)
      .slice(0, 4)
      .map((date) => ({ userId: 'u1', date, status: 'REST' }));
    const db = makeDb(used, livePact());
    const { service } = makeService(db);

    await expect(service.declareRestDay('u1', target)).rejects.toThrow(
      /all 4 rest days/,
    );
  });

  it('refuses a day that already has a record', async () => {
    const db = makeDb(
      [{ userId: 'u1', date: plus(1), status: 'REST' }],
      livePact(),
    );
    const { service } = makeService(db);

    await expect(service.declareRestDay('u1', plus(1))).rejects.toThrow(
      /already has a record/,
    );
  });

  it('cancels a future rest day but not today’s', async () => {
    const db = makeDb(
      [
        { userId: 'u1', date: today, status: 'REST' },
        { userId: 'u1', date: plus(1), status: 'REST' },
      ],
      livePact(),
    );
    const { service } = makeService(db);

    await service.cancelRestDay('u1', plus(1));
    expect(db.statusOf('u1', plus(1))).toBeUndefined();

    await expect(service.cancelRestDay('u1', today)).rejects.toThrow(/future/);
  });

  it('reports how many rest days are left', async () => {
    const db = makeDb(
      [{ userId: 'u1', date: plus(1), status: 'REST' }],
      livePact(),
    );
    const { service } = makeService(db);

    const result = await service.getRestDays('u1');

    expect(result.upcoming).toEqual([plus(1)]);
    expect(result.remaining[plus(1).slice(0, 7)]).toBe(3);
  });
});
