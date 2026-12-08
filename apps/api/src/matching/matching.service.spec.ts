import { MatchingService } from './matching.service';

const candidate = (userId: string, entryId: string) => ({
  userId,
  entryId,
  profile: {},
  reliabilityScore: 100,
});

function makeService(claimedCount: number) {
  const tx = {
    matchQueueEntry: {
      updateMany: jest.fn(() => Promise.resolve({ count: claimedCount })),
    },
    pact: { create: jest.fn(() => Promise.resolve({ id: 'pact-1' })) },
    pactEvent: { create: jest.fn(() => Promise.resolve({})) },
  };
  const db = {
    $transaction: jest.fn((fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  const notifications = { notifyUser: jest.fn() };
  const service = new MatchingService(db as never, notifications as never);
  const createPact = (
    service as unknown as {
      createPact: (a: unknown, b: unknown, s: number) => Promise<unknown>;
    }
  ).createPact.bind(service);
  return { createPact, tx, notifications };
}

describe('MatchingService.createPact', () => {
  it('creates the pact when both queue entries are still WAITING', async () => {
    const { createPact, tx, notifications } = makeService(2);

    const pact = await createPact(
      candidate('a', 'ea'),
      candidate('b', 'eb'),
      80,
    );

    expect(pact).toEqual({ id: 'pact-1' });
    expect(tx.matchQueueEntry.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['ea', 'eb'] }, status: 'WAITING' },
      data: { status: 'MATCHED' },
    });
    expect(notifications.notifyUser).toHaveBeenCalledTimes(2);
  });

  it('backs off without creating a pact when a concurrent match claimed an entry', async () => {
    const { createPact, tx, notifications } = makeService(1);

    const pact = await createPact(
      candidate('a', 'ea'),
      candidate('b', 'eb'),
      80,
    );

    expect(pact).toBeNull();
    expect(tx.pact.create).not.toHaveBeenCalled();
    expect(notifications.notifyUser).not.toHaveBeenCalled();
  });
});

describe('MatchingService.joinQueue', () => {
  it('expires a stale waiting entry before reusing one, so a rejoin creates a visible entry', async () => {
    const calls: string[] = [];
    const db = {
      anonymousProfile: {
        findUnique: jest.fn(() =>
          Promise.resolve({ userId: 'u1', gender: 'MALE' }),
        ),
      },
      identityVerification: {
        findUnique: jest.fn(() => Promise.resolve({ status: 'APPROVED' })),
      },
      accountabilityStats: { findUnique: jest.fn(() => Promise.resolve(null)) },
      pact: {
        findFirst: jest.fn(() => Promise.resolve(null)),
        findMany: jest.fn(() => Promise.resolve([])),
      },
      report: { findMany: jest.fn(() => Promise.resolve([])) },
      block: { findMany: jest.fn(() => Promise.resolve([])) },
      matchQueueEntry: {
        updateMany: jest.fn(() => {
          calls.push('expire');
          return Promise.resolve({ count: 1 });
        }),
        findFirst: jest.fn(() => {
          calls.push('find');
          return Promise.resolve(null);
        }),
        create: jest.fn(() => Promise.resolve({ id: 'new-entry' })),
        findMany: jest.fn(() => Promise.resolve([])),
      },
    };
    const service = new MatchingService(
      db as never,
      {
        notifyUser: jest.fn(),
      } as never,
    );

    const result = await service.joinQueue('u1');

    expect(calls.slice(0, 2)).toEqual(['expire', 'find']);
    expect(db.matchQueueEntry.updateMany).toHaveBeenCalledWith({
      where: {
        userId: 'u1',
        status: 'WAITING',
        expiresAt: { lte: expect.any(Date) },
      },
      data: { status: 'EXPIRED' },
    });
    expect(db.matchQueueEntry.create).toHaveBeenCalled();
    expect(result).toEqual({ status: 'WAITING', entry: { id: 'new-entry' } });
  });
});

describe('MatchingService.assessPair', () => {
  const person = (timezone: string, start: string, end: string, age = 20) => {
    const toMin = (t: string) => {
      const [h, m] = t.split(':').map(Number);
      return h * 60 + m;
    };
    return {
      userId: timezone,
      entryId: timezone,
      reliabilityScore: 100,
      profile: {
        age,
        timezone,
        scheduleStartMinutes: toMin(start),
        scheduleEndMinutes: toMin(end),
        studyGoal: 'JEE Advanced 2027',
      },
    };
  };
  const assess = (a: unknown, b: unknown) =>
    (
      new MatchingService({} as never, {} as never) as unknown as {
        assessPair: (
          a: unknown,
          b: unknown,
        ) => { score: number; eligible: boolean };
      }
    ).assessPair(a, b);

  it('accepts partners in the same timezone who share study time', () => {
    const fit = assess(
      person('Asia/Kolkata', '18:00', '22:00'),
      person('Asia/Kolkata', '19:00', '23:00'),
    );
    expect(fit.eligible).toBe(true);
  });

  it('rejects partners with no shared study time, however high the score', () => {
    const fit = assess(
      person('Asia/Kolkata', '06:00', '09:00'),
      person('Asia/Kolkata', '18:00', '22:00'),
    );
    expect(fit.score).toBeGreaterThanOrEqual(40);
    expect(fit.eligible).toBe(false);
  });

  it('rejects partners who share under an hour', () => {
    const fit = assess(
      person('Asia/Kolkata', '18:00', '20:30'),
      person('Asia/Kolkata', '20:00', '23:00'),
    );
    expect(fit.eligible).toBe(false);
  });

  it('accepts a short window wholly inside the partner’s window', () => {
    const fit = assess(
      person('Asia/Kolkata', '20:00', '20:45'),
      person('Asia/Kolkata', '18:00', '23:00'),
    );
    expect(fit.eligible).toBe(true);
  });

  it('accepts a nearby timezone when the real times overlap', () => {
    // 18:00–22:00 IST is 16:30–20:30 in Dubai (UTC+4).
    const fit = assess(
      person('Asia/Kolkata', '18:00', '22:00'),
      person('Asia/Dubai', '17:00', '21:00'),
    );
    expect(fit.eligible).toBe(true);
  });

  it('rejects partners more than 3 hours apart even if the times overlap', () => {
    // 18:00–22:00 IST is 21:30–01:30 in Tokyo (UTC+9), 3.5 hours ahead.
    const fit = assess(
      person('Asia/Kolkata', '18:00', '22:00'),
      person('Asia/Tokyo', '21:00', '01:00'),
    );
    expect(fit.eligible).toBe(false);
  });

  it('accepts partners up to 4 years apart in age', () => {
    const fit = assess(
      person('Asia/Kolkata', '18:00', '22:00', 19),
      person('Asia/Kolkata', '18:00', '22:00', 23),
    );
    expect(fit.eligible).toBe(true);
  });

  it('rejects partners more than 4 years apart in age', () => {
    const fit = assess(
      person('Asia/Kolkata', '18:00', '22:00', 18),
      person('Asia/Kolkata', '18:00', '22:00', 23),
    );
    expect(fit.eligible).toBe(false);
  });
});

describe('MatchingService exam-date bonus', () => {
  const person = (examDate: string | null, goal = 'JEE Advanced 2027') => ({
    userId: examDate ?? 'none',
    entryId: examDate ?? 'none',
    reliabilityScore: 100,
    profile: {
      age: 20,
      timezone: 'Asia/Kolkata',
      scheduleStartMinutes: 18 * 60,
      scheduleEndMinutes: 22 * 60,
      studyGoal: goal,
      examDate,
    },
  });
  const assess = (a: unknown, b: unknown) =>
    (
      new MatchingService({} as never, {} as never) as unknown as {
        assessPair: (
          a: unknown,
          b: unknown,
        ) => { score: number; eligible: boolean };
      }
    ).assessPair(a, b);

  // Different goals keep the base score below 100 so the bonus is visible.
  const base = assess(
    person(null, 'GATE CSE'),
    person(null, 'UPSC prelims'),
  ).score;

  it('adds 10 when both exams are within 30 days of each other', () => {
    expect(
      assess(
        person('2027-02-01', 'GATE CSE'),
        person('2027-03-03', 'UPSC prelims'),
      ).score,
    ).toBe(base + 10);
  });

  it('adds nothing when the exams are further apart, or one is missing', () => {
    expect(
      assess(
        person('2027-02-01', 'GATE CSE'),
        person('2027-03-04', 'UPSC prelims'),
      ).score,
    ).toBe(base);
    expect(
      assess(person('2027-02-01', 'GATE CSE'), person(null, 'UPSC prelims'))
        .score,
    ).toBe(base);
  });

  it('never goes above 100', () => {
    expect(assess(person('2027-05-20'), person('2027-05-20')).score).toBe(100);
  });
});

describe('MatchingService excluded partners', () => {
  it('never offers a past partner, anyone either side reported, or anyone either side blocked', async () => {
    const db = {
      identityVerification: {
        findUnique: jest.fn(() => Promise.resolve({ status: 'APPROVED' })),
      },
      anonymousProfile: { findUnique: jest.fn(() => Promise.resolve({})) },
      accountabilityStats: { findUnique: jest.fn(() => Promise.resolve(null)) },
      pact: {
        findMany: jest.fn(() =>
          Promise.resolve([
            { userAId: 'me', userBId: 'ex-partner' },
            { userAId: 'old-partner', userBId: 'me' },
          ]),
        ),
      },
      report: {
        findMany: jest.fn(() =>
          Promise.resolve([
            { reporterUserId: 'me', reportedUserId: 'harasser' },
            { reporterUserId: 'accuser', reportedUserId: 'me' },
          ]),
        ),
      },
      block: {
        findMany: jest.fn(() =>
          Promise.resolve([
            { blockerId: 'me', blockedId: 'blocked-by-me' },
            { blockerId: 'blocked-me', blockedId: 'me' },
          ]),
        ),
      },
      matchQueueEntry: { findMany: jest.fn(() => Promise.resolve([])) },
    };
    const service = new MatchingService(db as never, {} as never);
    const tryMatch = (
      service as unknown as {
        tryMatch: (userId: string, entryId: string) => Promise<unknown>;
      }
    ).tryMatch.bind(service);

    await tryMatch('me', 'my-entry');

    const where = (
      db.matchQueueEntry.findMany.mock.calls[0] as unknown as [
        { where: { userId: { notIn: string[] } } },
      ]
    )[0].where;
    expect([...where.userId.notIn].sort()).toEqual(
      [
        'accuser',
        'blocked-by-me',
        'blocked-me',
        'ex-partner',
        'harasser',
        'me',
        'old-partner',
      ].sort(),
    );
  });
});
