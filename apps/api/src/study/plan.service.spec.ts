import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PlanService, PlanTaskInput } from './plan.service';

type Task = PlanTaskInput & {
  id: string;
  userId: string;
  date: string;
  position: number;
  done: boolean;
  pactId: string | null;
};

const today = () => new Date().toISOString().slice(0, 10); // UTC profile

function makeDb(opts: { checkedIn?: boolean; pact?: boolean } = {}) {
  let tasks: Task[] = [];
  let nextId = 1;
  const events: { type: string; metadata?: unknown }[] = [];
  const pick = (t: Task) => ({
    id: t.id,
    subject: t.subject,
    kind: t.kind,
    quantity: t.quantity,
    done: t.done,
  });
  const db = {
    get tasks() {
      return tasks;
    },
    events,
    anonymousProfile: {
      findUnique: jest.fn(() => Promise.resolve({ timezone: 'UTC' })),
    },
    dailyCheckIn: {
      findUnique: jest.fn(() =>
        Promise.resolve(opts.checkedIn ? { status: 'COMPLETED' } : null),
      ),
    },
    pact: {
      findFirst: jest.fn(() =>
        Promise.resolve(
          opts.pact === false
            ? null
            : { id: 'p1', userAId: 'me', userBId: 'partner' },
        ),
      ),
    },
    pactEvent: {
      create: jest.fn(({ data }: { data: (typeof events)[number] }) => {
        events.push(data);
        return Promise.resolve(data);
      }),
    },
    dailyPlanTask: {
      findMany: jest.fn(
        ({
          where,
          select,
        }: {
          where: { userId: string; date: string };
          select: Record<string, boolean>;
        }) =>
          Promise.resolve(
            tasks
              .filter((t) => t.userId === where.userId && t.date === where.date)
              .sort((a, b) => a.position - b.position)
              .map((t) =>
                Object.fromEntries(
                  Object.keys(select).map((k) => [k, t[k as keyof Task]]),
                ),
              ),
          ),
      ),
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(tasks.find((t) => t.id === where.id) ?? null),
      ),
      update: jest.fn(
        ({
          where,
          data,
        }: {
          where: { id: string };
          data: { done: boolean };
        }) => {
          const t = tasks.find((x) => x.id === where.id)!;
          t.done = data.done;
          return Promise.resolve(pick(t));
        },
      ),
      deleteMany: jest.fn(
        ({ where }: { where: { userId: string; date: string } }) => {
          tasks = tasks.filter(
            (t) => !(t.userId === where.userId && t.date === where.date),
          );
          return Promise.resolve({});
        },
      ),
      createMany: jest.fn(({ data }: { data: Omit<Task, 'id'>[] }) => {
        tasks.push(...data.map((d) => ({ ...d, id: `t${nextId++}` })));
        return Promise.resolve({ count: data.length });
      }),
    },
    // Ops are already-started promises here; run them in order.
    $transaction: jest.fn(async (ops: Promise<unknown>[]) => {
      const out: unknown[] = [];
      for (const op of ops) out.push(await op);
      return out;
    }),
  };
  return db;
}

function makeService(db: ReturnType<typeof makeDb>) {
  const notifications = { notifyUser: jest.fn() };
  return {
    service: new PlanService(db as never, notifications as never),
    notifications,
  };
}

const physics: PlanTaskInput = {
  subject: 'Thermodynamics',
  kind: 'QUESTIONS',
  quantity: 30,
};

describe('PlanService', () => {
  it('sets today’s plan, logs PLAN_SET once, and tells the partner', async () => {
    const db = makeDb();
    const { service, notifications } = makeService(db);

    const plan = await service.setToday('me', [
      physics,
      { subject: ' Organic chem ', kind: 'CHAPTERS', quantity: 2 },
    ]);
    await service.setToday('me', [physics]);

    expect(plan.date).toBe(today());
    expect(plan.tasks.map((t) => t.subject)).toEqual([
      'Thermodynamics',
      'Organic chem',
    ]);
    expect(db.events.filter((e) => e.type === 'PLAN_SET')).toHaveLength(1);
    expect(notifications.notifyUser).toHaveBeenCalledWith(
      'partner',
      'partner:plan_updated',
      {},
    );
  });

  it('allows at most 3 tasks', async () => {
    const { service } = makeService(makeDb());

    await expect(
      service.setToday('me', [physics, physics, physics, physics]),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each(['insta @abc', '98xxxxxxx0', 'dm me on telegram'])(
    'rejects contact details in a subject (%p)',
    async (subject) => {
      const db = makeDb();
      const { service } = makeService(db);

      await expect(
        service.setToday('me', [{ ...physics, subject }]),
      ).rejects.toThrow(/contact details/);
      expect(db.tasks).toHaveLength(0);
    },
  );

  it('locks the plan once today is checked in', async () => {
    const { service } = makeService(makeDb({ checkedIn: true }));

    await expect(service.setToday('me', [physics])).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('keeps ticks on tasks that did not change', async () => {
    const db = makeDb();
    const { service } = makeService(db);
    const first = await service.setToday('me', [physics]);
    await service.setDone('me', first.tasks[0].id, true);

    const edited = await service.setToday('me', [
      physics,
      { subject: 'Optics', kind: 'PAGES', quantity: 10 },
    ]);

    expect(edited.tasks.map((t) => t.done)).toEqual([true, false]);
  });

  it('ticks a task, logs PLAN_TASK_DONE, and refuses someone else’s task', async () => {
    const db = makeDb();
    const { service } = makeService(db);
    const plan = await service.setToday('me', [physics]);

    const ticked = await service.setDone('me', plan.tasks[0].id, true);

    expect(ticked.tasks[0].done).toBe(true);
    expect(db.events).toContainEqual(
      expect.objectContaining({
        type: 'PLAN_TASK_DONE',
        metadata: {
          subject: 'Thermodynamics',
          kind: 'QUESTIONS',
          quantity: 30,
        },
      }),
    );
    await expect(
      service.setDone('partner', plan.tasks[0].id, true),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('exposes only subject, kind, quantity and done (plus id)', async () => {
    const db = makeDb();
    const { service } = makeService(db);
    await service.setToday('me', [physics]);

    const [task] = await service.tasksFor('me', today());

    expect(Object.keys(task).sort()).toEqual([
      'done',
      'id',
      'kind',
      'quantity',
      'subject',
    ]);
  });

  it('works without a pact (no events, no partner message)', async () => {
    const db = makeDb({ pact: false });
    const { service, notifications } = makeService(db);

    await service.setToday('me', [physics]);

    expect(db.events).toHaveLength(0);
    expect(notifications.notifyUser).not.toHaveBeenCalled();
  });
});
