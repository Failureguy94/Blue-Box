import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  WeeklyReviewService,
  lastCompletedWeek,
  tallyWeek,
} from './weekly-review.service';
import { WeeklySummaryService } from '../jobs/weekly-summary.service';
import {
  makeCheckInStore,
  CheckInRow,
} from '../study/testing/in-memory-check-ins';

describe('lastCompletedWeek', () => {
  it('is null during the first week', () => {
    expect(lastCompletedWeek('2026-12-01', '2026-12-01')).toBeNull();
    expect(lastCompletedWeek('2026-12-01', '2026-12-07')).toBeNull();
  });

  it('week 1 completes on day 8', () => {
    expect(lastCompletedWeek('2026-12-01', '2026-12-08')).toEqual({
      weekIndex: 1,
      from: '2026-12-01',
      to: '2026-12-07',
      daysIntoNextWeek: 0,
    });
  });

  it('counts across a month and year boundary', () => {
    expect(lastCompletedWeek('2026-12-20', '2027-01-05')).toEqual({
      weekIndex: 2,
      from: '2026-12-27',
      to: '2027-01-02',
      daysIntoNextWeek: 2,
    });
  });
});

describe('tallyWeek', () => {
  it('counts rest days separately and days with no record as missed', () => {
    expect(
      tallyWeek([
        { status: 'COMPLETED', studyMinutes: 90 },
        { status: 'COMPLETED', studyMinutes: 30 },
        { status: 'REST', studyMinutes: 0 },
        { status: 'MISSED', studyMinutes: 0 },
        { status: 'PENDING', studyMinutes: 15 },
      ]),
    ).toEqual({ completed: 2, rested: 1, missed: 4, studyMinutes: 135 });
  });
});

// Pact started 2026-12-01 (UTC); week 1 is Dec 1–7.
const START = new Date('2026-12-01T09:00:00Z');
const DAY8 = new Date('2026-12-08T12:00:00Z');

function makeDb(rows: CheckInRow[] = [], status = 'ACTIVE') {
  const store = makeCheckInStore(rows);
  const reviews = new Map<string, { decision: string }>();
  const logs = new Set<string>();
  const events: { type: string; metadata?: { weekIndex: number } }[] = [];
  const pact = {
    id: 'p1',
    userAId: 'me',
    userBId: 'partner',
    status,
    startedAt: START,
  };
  return {
    pact: {
      findUnique: jest.fn(() => Promise.resolve(pact)),
      findMany: jest.fn(() => Promise.resolve([pact])),
    },
    anonymousProfile: {
      findUnique: jest.fn(() => Promise.resolve({ timezone: 'UTC' })),
    },
    dailyCheckIn: store.delegate,
    weeklyReview: {
      findUnique: jest.fn(
        ({
          where,
        }: {
          where: {
            pactId_weekIndex_userId: {
              pactId: string;
              weekIndex: number;
              userId: string;
            };
          };
        }) => {
          const w = where.pactId_weekIndex_userId;
          return Promise.resolve(
            reviews.get(`${w.pactId}|${w.weekIndex}|${w.userId}`) ?? null,
          );
        },
      ),
      create: jest.fn(
        ({
          data,
        }: {
          data: {
            pactId: string;
            weekIndex: number;
            userId: string;
            decision: string;
          };
        }) => {
          const k = `${data.pactId}|${data.weekIndex}|${data.userId}`;
          if (reviews.has(k)) {
            return Promise.reject(
              Object.assign(new Error('dup'), { code: 'P2002' }),
            );
          }
          reviews.set(k, data);
          return Promise.resolve(data);
        },
      ),
    },
    notificationLog: {
      createMany: jest.fn(
        ({
          data,
        }: {
          data: { userId: string; kind: string; date: string }[];
        }) => {
          const k = `${data[0].userId}|${data[0].kind}|${data[0].date}`;
          if (logs.has(k)) return Promise.resolve({ count: 0 });
          logs.add(k);
          return Promise.resolve({ count: 1 });
        },
      ),
    },
    pactEvent: {
      findFirst: jest.fn(
        ({
          where,
        }: {
          where: { type: string; metadata: { equals: number } };
        }) =>
          Promise.resolve(
            events.find(
              (e) =>
                e.type === where.type &&
                e.metadata?.weekIndex === where.metadata.equals,
            ) ?? null,
          ),
      ),
      create: jest.fn(({ data }: { data: (typeof events)[number] }) => {
        events.push(data);
        return Promise.resolve(data);
      }),
    },
    user: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve({
          email: `${where.id}@x.test`,
          anonymousProfile: { emailReminders: where.id !== 'partner' },
        }),
      ),
    },
    $transaction: jest.fn((fn: (tx: unknown) => Promise<unknown>) =>
      fn({ $queryRaw: () => Promise.resolve([{ locked: true }]) }),
    ),
    events,
  };
}

function makeReviews(db: ReturnType<typeof makeDb>) {
  const pacts = { endPact: jest.fn(() => Promise.resolve({})) };
  return {
    service: new WeeklyReviewService(db as never, pacts as never),
    pacts,
  };
}

describe('WeeklyReviewService', () => {
  const week1: CheckInRow[] = [
    { userId: 'me', date: '2026-12-01', status: 'COMPLETED', studyMinutes: 60 },
    { userId: 'me', date: '2026-12-02', status: 'REST' },
    {
      userId: 'partner',
      date: '2026-12-01',
      status: 'COMPLETED',
      studyMinutes: 45,
    },
    {
      userId: 'partner',
      date: '2026-12-07',
      status: 'COMPLETED',
      studyMinutes: 30,
    },
    // Outside week 1: must not be counted.
    { userId: 'me', date: '2026-12-08', status: 'COMPLETED', studyMinutes: 99 },
  ];

  it('summarises both partners for the last completed week', async () => {
    const { service } = makeReviews(makeDb(week1));

    const review = await service.getReview('me', 'p1', DAY8);

    expect(review).toMatchObject({
      weekIndex: 1,
      from: '2026-12-01',
      to: '2026-12-07',
      me: { completed: 1, rested: 1, missed: 5, studyMinutes: 60 },
      partner: { completed: 2, rested: 0, missed: 5, studyMinutes: 75 },
      decision: null,
      open: true,
    });
  });

  it('closes the card 3 days into the next week', async () => {
    const { service } = makeReviews(makeDb(week1));

    const review = await service.getReview(
      'me',
      'p1',
      new Date('2026-12-11T12:00:00Z'),
    );

    expect(review?.open).toBe(false);
  });

  it('END ends the pact through the normal leave path', async () => {
    const db = makeDb(week1);
    const { service, pacts } = makeReviews(db);
    jest.useFakeTimers({ now: DAY8 });
    try {
      const result = await service.decide('me', 'p1', 1, 'END');
      expect(result).toEqual({ weekIndex: 1, decision: 'END', ended: true });
      expect(pacts.endPact).toHaveBeenCalledWith('me', 'p1', 'NOT_A_FIT');
    } finally {
      jest.useRealTimers();
    }
  });

  it('CONTINUE records the decision and keeps the pact', async () => {
    const db = makeDb(week1);
    const { service, pacts } = makeReviews(db);
    jest.useFakeTimers({ now: DAY8 });
    try {
      await service.decide('me', 'p1', 1, 'CONTINUE');
      await expect(
        service.decide('me', 'p1', 1, 'CONTINUE'),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(pacts.endPact).not.toHaveBeenCalled();
      expect((await service.getReview('me', 'p1', DAY8))?.decision).toBe(
        'CONTINUE',
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('refuses a week that is not the open one', async () => {
    const { service } = makeReviews(makeDb(week1));
    jest.useFakeTimers({ now: DAY8 });
    try {
      await expect(
        service.decide('me', 'p1', 2, 'CONTINUE'),
      ).rejects.toBeInstanceOf(BadRequestException);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('WeeklySummaryService', () => {
  function makeJob(db: ReturnType<typeof makeDb>, mailEnabled = true) {
    const { service } = makeReviews(db);
    const notifications = { notifyUser: jest.fn() };
    const mail = {
      enabled: mailEnabled,
      sendWeeklySummary: jest.fn(() => Promise.resolve(true)),
    };
    return {
      job: new WeeklySummaryService(
        db as never,
        service,
        notifications as never,
        mail as never,
      ),
      notifications,
      mail,
    };
  }

  it('tells each partner once when a week ends, with one feed entry', async () => {
    const db = makeDb();
    const { job, notifications, mail } = makeJob(db);

    const first = await job.run(DAY8);
    const second = await job.run(new Date('2026-12-08T12:15:00Z'));

    expect(first).toEqual({ skipped: false, notified: 2, emailed: 1 });
    expect(second.notified).toBe(0);
    expect(notifications.notifyUser).toHaveBeenCalledWith(
      'me',
      'pact:week_completed',
      {
        weekIndex: 1,
      },
    );
    // The partner turned reminder emails off.
    expect(mail.sendWeeklySummary).toHaveBeenCalledTimes(1);
    expect(mail.sendWeeklySummary).toHaveBeenCalledWith(
      'me@x.test',
      expect.anything(),
    );
    expect(db.events.filter((e) => e.type === 'WEEK_COMPLETED')).toHaveLength(
      1,
    );
  });

  it('does nothing during week 1, or once the review window has passed', async () => {
    const db = makeDb();
    const { job } = makeJob(db);

    expect((await job.run(new Date('2026-12-05T12:00:00Z'))).notified).toBe(0);
    expect((await job.run(new Date('2026-12-12T12:00:00Z'))).notified).toBe(0);
  });

  it('still notifies in-app when mail is not configured', async () => {
    const db = makeDb();
    const { job, mail } = makeJob(db, false);

    const result = await job.run(DAY8);

    expect(result).toEqual({ skipped: false, notified: 2, emailed: 0 });
    expect(mail.sendWeeklySummary).not.toHaveBeenCalled();
  });
});
