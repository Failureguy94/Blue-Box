import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ReportsService } from './reports.service';

function makeDb(opts: { pactStatus?: string } = {}) {
  const report = {
    id: 'r1',
    pactId: 'p1',
    reporterUserId: 'victim',
    reportedUserId: 'offender',
    status: 'OPEN',
  };
  const pact: {
    id: string;
    userAId: string;
    userBId: string;
    status: string;
    endReason?: string;
  } = {
    id: 'p1',
    userAId: 'victim',
    userBId: 'offender',
    status: opts.pactStatus ?? 'ACTIVE',
  };
  const db = {
    report: {
      findUnique: jest.fn(() => Promise.resolve({ ...report })),
      updateMany: jest.fn(
        ({
          where,
          data,
        }: {
          where: { status: string };
          data: Record<string, unknown>;
        }) => {
          if (report.status !== where.status)
            return Promise.resolve({ count: 0 });
          Object.assign(report, data);
          return Promise.resolve({ count: 1 });
        },
      ),
    },
    pact: {
      findUnique: jest.fn(() => Promise.resolve({ ...pact })),
      findMany: jest.fn(() =>
        Promise.resolve(
          ['ACTIVE', 'AT_RISK', 'REVEALED'].includes(pact.status)
            ? [{ id: 'p1' }]
            : [],
        ),
      ),
      updateMany: jest.fn(({ data }: { data: Record<string, unknown> }) => {
        if (!['ACTIVE', 'AT_RISK', 'REVEALED'].includes(pact.status)) {
          return Promise.resolve({ count: 0 });
        }
        Object.assign(pact, data);
        return Promise.resolve({ count: 1 });
      }),
    },
    pactEvent: { create: jest.fn(() => Promise.resolve({})) },
    user: {
      update: jest.fn(() => Promise.resolve({})),
      findUnique: jest.fn(() => Promise.resolve({ email: 'offender@x.test' })),
    },
    matchQueueEntry: {
      updateMany: jest.fn(() => Promise.resolve({ count: 1 })),
    },
    report_: report,
    pact_: pact,
  };
  return db;
}

function makeService(db: ReturnType<typeof makeDb>) {
  const notifications = { notifyUser: jest.fn() };
  const mail = {
    enabled: true,
    sendModerationWarning: jest.fn(() => Promise.resolve(true)),
  };
  return {
    service: new ReportsService(
      db as never,
      notifications as never,
      mail as never,
    ),
    notifications,
    mail,
  };
}

describe('ReportsService.review', () => {
  it('DISMISS closes the report and does nothing else', async () => {
    const db = makeDb();
    const { service, notifications } = makeService(db);

    expect(await service.review('mod', 'r1', 'DISMISS')).toEqual({
      id: 'r1',
      status: 'DISMISSED',
      action: 'DISMISS',
    });
    expect(db.report_).toMatchObject({
      status: 'DISMISSED',
      reviewerId: 'mod',
    });
    expect(notifications.notifyUser).not.toHaveBeenCalled();
  });

  it('WARN tells the reported user in-app and by email', async () => {
    const db = makeDb();
    const { service, notifications, mail } = makeService(db);

    await service.review('mod', 'r1', 'WARN');

    expect(db.report_.status).toBe('ACTIONED');
    expect(notifications.notifyUser).toHaveBeenCalledWith(
      'offender',
      'moderation:warning',
      {},
    );
    expect(mail.sendModerationWarning).toHaveBeenCalledWith('offender@x.test');
  });

  it('END_PACT ends the live pact as MODERATION and tells both sides', async () => {
    const db = makeDb();
    const { service, notifications } = makeService(db);

    await service.review('mod', 'r1', 'END_PACT');

    expect(db.pact_).toMatchObject({
      status: 'ENDED',
      endReason: 'MODERATION',
    });
    expect(notifications.notifyUser).toHaveBeenCalledWith(
      'victim',
      'pact:ended',
      {
        reason: 'MODERATION',
      },
    );
    expect(notifications.notifyUser).toHaveBeenCalledWith(
      'offender',
      'pact:ended',
      {
        reason: 'MODERATION',
      },
    );
  });

  it('SUSPEND suspends, drops them from the queue and ends their pact', async () => {
    const db = makeDb();
    const { service } = makeService(db);

    await service.review('mod', 'r1', 'SUSPEND');

    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: 'offender' },
      data: { status: 'SUSPENDED' },
    });
    expect(db.matchQueueEntry.updateMany).toHaveBeenCalledWith({
      where: { userId: 'offender', status: 'WAITING' },
      data: { status: 'CANCELLED' },
    });
    expect(db.pact_.endReason).toBe('MODERATION');
  });

  it('cannot be applied twice', async () => {
    const db = makeDb();
    const { service } = makeService(db);
    await service.review('mod', 'r1', 'WARN');

    // The second moderator still sees it as OPEN (stale read) but loses the race.
    db.report.findUnique.mockResolvedValueOnce({
      ...db.report_,
      status: 'OPEN',
    });
    await expect(
      service.review('mod2', 'r1', 'SUSPEND'),
    ).rejects.toBeInstanceOf(ConflictException);
    // And once the closed status is visible, the report is simply not open.
    await expect(
      service.review('mod2', 'r1', 'SUSPEND'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it('a moderator cannot act on a report they are part of', async () => {
    const { service } = makeService(makeDb());

    await expect(
      service.review('offender', 'r1', 'DISMISS'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('END_PACT on an already-ended pact changes nothing else', async () => {
    const db = makeDb({ pactStatus: 'ENDED' });
    const { service, notifications } = makeService(db);

    await service.review('mod', 'r1', 'END_PACT');

    expect(db.pactEvent.create).not.toHaveBeenCalled();
    expect(notifications.notifyUser).not.toHaveBeenCalled();
  });
});
