import { BadRequestException, ConflictException } from '@nestjs/common';
import { PactsService } from './pacts.service';

const PACT = {
  id: 'p1',
  userAId: 'me',
  userBId: 'partner',
  status: 'ACTIVE',
};

function makeDb(opts: {
  partnerToday?: string | null;
  partnerEmailReminders?: boolean;
  pact?: Record<string, unknown>;
}) {
  const logs = new Set<string>();
  return {
    logs,
    pact: { findUnique: jest.fn(() => Promise.resolve(opts.pact ?? PACT)) },
    anonymousProfile: {
      findUnique: jest.fn(() => Promise.resolve({ timezone: 'Asia/Kolkata' })),
    },
    dailyCheckIn: {
      findUnique: jest.fn(() =>
        Promise.resolve(
          opts.partnerToday ? { status: opts.partnerToday } : null,
        ),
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
    pactEvent: { create: jest.fn(() => Promise.resolve({})) },
    user: {
      findUnique: jest.fn(() =>
        Promise.resolve({
          email: 'partner@x.test',
          anonymousProfile: {
            emailReminders: opts.partnerEmailReminders ?? true,
          },
        }),
      ),
    },
  };
}

function makeService(db: ReturnType<typeof makeDb>) {
  const notifications = { notifyUser: jest.fn() };
  const mail = { sendNudge: jest.fn(() => Promise.resolve(true)) };
  const service = new PactsService(
    db as never,
    {} as never,
    notifications as never,
    mail as never,
  );
  return { service, notifications, mail };
}

describe('PactsService.nudgePartner', () => {
  it('nudges a partner who still owes today, in-app and by email', async () => {
    const db = makeDb({ partnerToday: null });
    const { service, notifications, mail } = makeService(db);

    const result = await service.nudgePartner('me', 'p1');

    expect(result).toEqual({ nudged: true, emailed: true });
    expect(notifications.notifyUser).toHaveBeenCalledWith(
      'partner',
      'partner:nudge',
      {},
    );
    expect(mail.sendNudge).toHaveBeenCalledWith('partner@x.test');
    expect(db.pactEvent.create).toHaveBeenCalledWith({
      data: { pactId: 'p1', actorUserId: 'me', type: 'NUDGE_SENT' },
    });
  });

  it('allows only one nudge per day', async () => {
    const db = makeDb({ partnerToday: 'PENDING' });
    const { service } = makeService(db);

    await service.nudgePartner('me', 'p1');

    await expect(service.nudgePartner('me', 'p1')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it.each(['COMPLETED', 'REST'])(
    'refuses when the partner is already %s today',
    async (status) => {
      const db = makeDb({ partnerToday: status });
      const { service, notifications } = makeService(db);

      await expect(service.nudgePartner('me', 'p1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(notifications.notifyUser).not.toHaveBeenCalled();
      expect(db.logs.size).toBe(0);
    },
  );

  it('skips the email when the partner turned reminders off', async () => {
    const db = makeDb({ partnerToday: null, partnerEmailReminders: false });
    const { service, mail } = makeService(db);

    const result = await service.nudgePartner('me', 'p1');

    expect(result).toEqual({ nudged: true, emailed: false });
    expect(mail.sendNudge).not.toHaveBeenCalled();
  });

  it('refuses on an ended pact', async () => {
    const db = makeDb({ pact: { ...PACT, status: 'ENDED' } });
    const { service } = makeService(db);

    await expect(service.nudgePartner('me', 'p1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

describe('PactsService.endPact', () => {
  function makeEndDb() {
    return {
      pact: {
        findUnique: jest.fn(() => Promise.resolve({ ...PACT })),
        update: jest.fn(({ data }: { data: Record<string, unknown> }) =>
          Promise.resolve({ ...PACT, ...data }),
        ),
      },
      pactEvent: { create: jest.fn(() => Promise.resolve({})) },
    };
  }

  it('keeps the leave reason privately in the event, not in the partner message', async () => {
    const db = makeEndDb();
    const notifications = { notifyUser: jest.fn() };
    const service = new PactsService(
      db as never,
      {} as never,
      notifications as never,
      {} as never,
    );

    const ended = await service.endPact('me', 'p1', 'SAFETY' as never);

    expect(ended.endReason).toBe('USER_LEFT');
    expect(db.pactEvent.create).toHaveBeenCalledWith({
      data: {
        pactId: 'p1',
        actorUserId: 'me',
        type: 'PACT_ENDED',
        metadata: { reason: 'USER_LEFT', leaveReason: 'SAFETY' },
      },
    });
    expect(notifications.notifyUser).toHaveBeenCalledWith(
      'partner',
      'pact:ended',
      {
        reason: 'PARTNER_LEFT',
      },
    );
  });

  it('still works without a reason (older clients send no body)', async () => {
    const db = makeEndDb();
    const service = new PactsService(
      db as never,
      {} as never,
      { notifyUser: jest.fn() } as never,
      {} as never,
    );

    await service.endPact('me', 'p1');

    expect(db.pactEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          metadata: { reason: 'USER_LEFT', leaveReason: null },
        }),
      }),
    );
  });

  it('never records leaving as a ghost (reliability only penalises ghosting)', async () => {
    const db = makeEndDb();
    const service = new PactsService(
      db as never,
      {} as never,
      { notifyUser: jest.fn() } as never,
      {} as never,
    );

    const ended = await service.endPact('me', 'p1', 'NOT_A_FIT' as never);

    expect(ended.endReason).not.toBe('GHOSTED');
  });
});
