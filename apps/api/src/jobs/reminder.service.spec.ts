import { ReminderService } from './reminder.service';

type Profile = {
  userId: string;
  timezone: string;
  scheduleStartMinutes: number;
  scheduleEndMinutes: number;
  emailReminders?: boolean;
};

function makeDb(opts: {
  profiles: Profile[];
  checkIns?: { userId: string; date: string; status: string }[];
}) {
  const logs = new Set<string>();
  const db = {
    logs,
    pact: {
      findMany: jest.fn(() =>
        Promise.resolve([{ userAId: 'a', userBId: 'b' }]),
      ),
    },
    anonymousProfile: {
      findMany: jest.fn(() =>
        Promise.resolve(
          opts.profiles.filter((p) => p.emailReminders !== false),
        ),
      ),
    },
    dailyCheckIn: {
      findMany: jest.fn(() => Promise.resolve(opts.checkIns ?? [])),
    },
    user: {
      findMany: jest.fn(({ where }: { where: { id: { in: string[] } } }) =>
        Promise.resolve(
          where.id.in.map((id) => ({ id, email: `${id}@x.test` })),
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
    $transaction: jest.fn((fn: (tx: unknown) => Promise<unknown>) =>
      fn({ $queryRaw: () => Promise.resolve([{ locked: true }]) }),
    ),
  };
  return db;
}

function makeJob(db: ReturnType<typeof makeDb>, enabled = true) {
  const mail = {
    enabled,
    sendStudyReminder: jest.fn(() => Promise.resolve(true)),
  };
  return { job: new ReminderService(db as never, mail as never), mail };
}

// Kolkata window 18:00–22:00 → reminder due from 21:00 IST (15:30 UTC).
const kolkata = (userId: string, extra: Partial<Profile> = {}): Profile => ({
  userId,
  timezone: 'Asia/Kolkata',
  scheduleStartMinutes: 18 * 60,
  scheduleEndMinutes: 22 * 60,
  ...extra,
});

describe('ReminderService', () => {
  it('does nothing before the reminder time', async () => {
    const db = makeDb({ profiles: [kolkata('a')] });
    const { job, mail } = makeJob(db);

    const result = await job.run(new Date('2026-12-08T15:00:00Z')); // 20:30 IST

    expect(result.sent).toBe(0);
    expect(mail.sendStudyReminder).not.toHaveBeenCalled();
  });

  it('reminds once the time passes in the user’s own zone (UTC+5:30)', async () => {
    const db = makeDb({ profiles: [kolkata('a')] });
    const { job, mail } = makeJob(db);

    const result = await job.run(new Date('2026-12-08T15:30:00Z')); // 21:00 IST

    expect(result.sent).toBe(1);
    expect(mail.sendStudyReminder).toHaveBeenCalledWith('a@x.test');
  });

  it('never sends the same reminder twice on one day', async () => {
    const db = makeDb({ profiles: [kolkata('a')] });
    const { job, mail } = makeJob(db);

    await job.run(new Date('2026-12-08T15:30:00Z'));
    await job.run(new Date('2026-12-08T15:45:00Z'));

    expect(mail.sendStudyReminder).toHaveBeenCalledTimes(1);
  });

  it('skips users who already checked in or are resting today', async () => {
    const db = makeDb({
      profiles: [kolkata('a'), kolkata('b')],
      checkIns: [
        { userId: 'a', date: '2026-12-08', status: 'COMPLETED' },
        { userId: 'b', date: '2026-12-08', status: 'REST' },
      ],
    });
    const { job, mail } = makeJob(db);

    await job.run(new Date('2026-12-08T15:30:00Z'));

    expect(mail.sendStudyReminder).not.toHaveBeenCalled();
  });

  it('still reminds a user who studied but has not checked in (PENDING)', async () => {
    const db = makeDb({
      profiles: [kolkata('a')],
      checkIns: [{ userId: 'a', date: '2026-12-08', status: 'PENDING' }],
    });
    const { job, mail } = makeJob(db);

    await job.run(new Date('2026-12-08T15:30:00Z'));

    expect(mail.sendStudyReminder).toHaveBeenCalledTimes(1);
  });

  it('skips users who turned reminder emails off', async () => {
    const db = makeDb({ profiles: [kolkata('a', { emailReminders: false })] });
    const { job, mail } = makeJob(db);

    await job.run(new Date('2026-12-08T15:30:00Z'));

    expect(mail.sendStudyReminder).not.toHaveBeenCalled();
  });

  it('skips the whole run when mail is not configured', async () => {
    const db = makeDb({ profiles: [kolkata('a')] });
    const { job } = makeJob(db, false);

    const result = await job.run(new Date('2026-12-08T15:30:00Z'));

    expect(result).toEqual({
      skipped: true,
      mailEnabled: false,
      due: 0,
      sent: 0,
    });
    expect(db.pact.findMany).not.toHaveBeenCalled();
  });
});
