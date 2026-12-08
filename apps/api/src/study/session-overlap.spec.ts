import { StudyService } from './study.service';
import { PactsService } from '../pacts/pacts.service';

const at = (hhmm: string) => new Date(`2026-12-08T${hhmm}:00Z`);
const PACT = { id: 'p1', userAId: 'me', userBId: 'partner', status: 'ACTIVE' };

type Session = {
  id: string;
  userId: string;
  pactId: string | null;
  status: string;
  startedAt: Date;
  endedAt: Date | null;
  plannedMinutes: number;
  completedMinutes?: number;
  overlapMinutes?: number;
};

function makeStudy(sessions: Session[]) {
  const updates: Record<string, unknown>[] = [];
  const events: { type: string; metadata?: unknown }[] = [];
  const db = {
    studySession: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(sessions.find((s) => s.id === where.id) ?? null),
      ),
      // Mirrors the partner-session query: other user, same pact, not cancelled.
      findMany: jest.fn(({ where }: { where: { userId: string } }) =>
        Promise.resolve(
          sessions.filter(
            (s) =>
              s.userId === where.userId &&
              ['ACTIVE', 'COMPLETED'].includes(s.status),
          ),
        ),
      ),
      updateMany: jest.fn(({ data }: { data: Record<string, unknown> }) => {
        updates.push(data);
        return Promise.resolve({ count: 1 });
      }),
    },
    pact: { findUnique: jest.fn(() => Promise.resolve(PACT)) },
    anonymousProfile: {
      findUnique: jest.fn(() => Promise.resolve({ timezone: 'UTC' })),
    },
    dailyCheckIn: { upsert: jest.fn(() => Promise.resolve({})) },
    pactEvent: {
      create: jest.fn(({ data }: { data: (typeof events)[number] }) => {
        events.push(data);
        return Promise.resolve(data);
      }),
    },
  };
  const service = new StudyService(
    db as never,
    { recomputeStats: jest.fn(() => Promise.resolve({})) } as never,
    { notifyUser: jest.fn() } as never,
  );
  return { service, updates, events };
}

const mine = (overrides: Partial<Session> = {}): Session => ({
  id: 's-me',
  userId: 'me',
  pactId: 'p1',
  status: 'ACTIVE',
  startedAt: at('18:00'),
  endedAt: null,
  plannedMinutes: 120,
  ...overrides,
});

describe('StudyService.completeSession overlap', () => {
  afterEach(() => jest.useRealTimers());

  it('counts time the partner was in a session that is still running', async () => {
    jest.useFakeTimers({ now: at('19:00') });
    const { service, updates, events } = makeStudy([
      mine(),
      {
        id: 's-p',
        userId: 'partner',
        pactId: 'p1',
        status: 'ACTIVE',
        startedAt: at('18:20'),
        endedAt: null,
        plannedMinutes: 60,
      },
    ]);

    await service.completeSession('me', 's-me', {});

    expect(updates[0]).toMatchObject({
      completedMinutes: 60,
      overlapMinutes: 40,
    });
    expect(events[0].metadata).toMatchObject({ overlapMinutes: 40 });
  });

  it('counts a completed partner session that partly overlapped', async () => {
    jest.useFakeTimers({ now: at('19:00') });
    const { service, updates } = makeStudy([
      mine(),
      {
        id: 's-p',
        userId: 'partner',
        pactId: 'p1',
        status: 'COMPLETED',
        startedAt: at('17:30'),
        endedAt: at('18:15'),
        plannedMinutes: 45,
      },
    ]);

    await service.completeSession('me', 's-me', {});

    expect(updates[0]).toMatchObject({ overlapMinutes: 15 });
  });

  it('never claims more overlap than the minutes studied', async () => {
    jest.useFakeTimers({ now: at('19:00') });
    const { service, updates } = makeStudy([
      mine(),
      {
        id: 's-p',
        userId: 'partner',
        pactId: 'p1',
        status: 'ACTIVE',
        startedAt: at('17:00'),
        endedAt: null,
        plannedMinutes: 180,
      },
    ]);

    await service.completeSession('me', 's-me', { completedMinutes: 25 });

    expect(updates[0]).toMatchObject({
      completedMinutes: 25,
      overlapMinutes: 25,
    });
  });

  it('is 0 without a partner session or without a pact', async () => {
    jest.useFakeTimers({ now: at('19:00') });
    const alone = makeStudy([mine()]);
    await alone.service.completeSession('me', 's-me', {});
    expect(alone.updates[0]).toMatchObject({ overlapMinutes: 0 });

    const noPact = makeStudy([mine({ pactId: null })]);
    await noPact.service.completeSession('me', 's-me', {});
    expect(noPact.updates[0]).toMatchObject({ overlapMinutes: 0 });
  });
});

describe('PactsService.getActivePact together minutes', () => {
  function makePacts(sums: Record<string, number>, myActive = false) {
    const db = {
      pact: { findFirst: jest.fn(() => Promise.resolve(PACT)) },
      anonymousProfile: {
        findUnique: jest.fn(() => Promise.resolve({ timezone: 'UTC' })),
      },
      dailyCheckIn: { findUnique: jest.fn(() => Promise.resolve(null)) },
      dailyPlanTask: { findMany: jest.fn(() => Promise.resolve([])) },
      studySession: {
        findFirst: jest.fn(({ where }: { where: { userId: string } }) =>
          Promise.resolve(
            where.userId === 'me' && myActive ? { id: 's' } : null,
          ),
        ),
        groupBy: jest.fn(() =>
          Promise.resolve(
            Object.entries(sums).map(([userId, m]) => ({
              userId,
              _sum: { overlapMinutes: m },
            })),
          ),
        ),
      },
      revealConsent: { findUnique: jest.fn(() => Promise.resolve(null)) },
      notificationLog: { findUnique: jest.fn(() => Promise.resolve(null)) },
      user: { findUnique: jest.fn(() => Promise.resolve(null)) },
    };
    const users = { getPartnerView: jest.fn(() => Promise.resolve({})) };
    return new PactsService(
      db as never,
      users as never,
      { notifyUser: jest.fn() } as never,
      {} as never,
    );
  }

  it('reports the shared time once, from the side that recorded more', async () => {
    const view = await makePacts({ me: 40, partner: 55 }).getActivePact('me');
    expect(view?.togetherMinutesThisWeek).toBe(55);
  });

  it('is 0 with no shared sessions, and flags my own running session', async () => {
    const view = await makePacts({}, true).getActivePact('me');
    expect(view?.togetherMinutesThisWeek).toBe(0);
    expect(view?.myActiveSession).toBe(true);
  });
});
