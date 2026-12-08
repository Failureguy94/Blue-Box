/**
 * Test-only, in-memory stand-in for the `dailyCheckIn` Prisma delegate.
 * Supports the where-clauses the study code uses: userId (value or {in}),
 * date (value or {lt, lte, gte, in, startsWith}) and status (value or {in, not}).
 */

export type CheckInRow = {
  id?: string;
  userId: string;
  date: string;
  status: string;
  pactId?: string | null;
  studyMinutes?: number;
};

type Where = {
  userId?: string | { in: string[] };
  date?:
    | string
    | {
        lt?: string;
        lte?: string;
        gte?: string;
        in?: string[];
        startsWith?: string;
      };
  status?: string | { in?: string[]; not?: string };
};

type Key = { userId_date: { userId: string; date: string } };

export function makeCheckInStore(rows: CheckInRow[] = []) {
  const key = (userId: string, date: string) => `${userId}|${date}`;
  let nextId = 1;
  const byKey = new Map(
    rows.map((r) => [
      key(r.userId, r.date),
      { id: `c${nextId++}`, studyMinutes: 0, ...r },
    ]),
  );

  const matches = (r: CheckInRow, where: Where = {}) => {
    const { userId, date, status } = where;
    if (typeof userId === 'string' && r.userId !== userId) return false;
    if (userId && typeof userId === 'object' && !userId.in.includes(r.userId))
      return false;
    if (typeof date === 'string' && r.date !== date) return false;
    if (date && typeof date === 'object') {
      if (date.lt !== undefined && !(r.date < date.lt)) return false;
      if (date.lte !== undefined && !(r.date <= date.lte)) return false;
      if (date.gte !== undefined && !(r.date >= date.gte)) return false;
      if (date.in && !date.in.includes(r.date)) return false;
      if (date.startsWith && !r.date.startsWith(date.startsWith)) return false;
    }
    if (typeof status === 'string' && r.status !== status) return false;
    if (status && typeof status === 'object') {
      if (status.in && !status.in.includes(r.status)) return false;
      if (status.not !== undefined && r.status === status.not) return false;
    }
    return true;
  };

  const sorted = (list: CheckInRow[], dir: 'asc' | 'desc' = 'asc') =>
    [...list].sort((a, b) =>
      dir === 'asc'
        ? a.date.localeCompare(b.date)
        : b.date.localeCompare(a.date),
    );

  const delegate = {
    findMany: jest.fn(
      ({
        where,
        orderBy,
      }: { where?: Where; orderBy?: { date: 'asc' | 'desc' } } = {}) =>
        Promise.resolve(
          sorted(
            [...byKey.values()].filter((r) => matches(r, where)),
            orderBy?.date,
          ),
        ),
    ),
    findFirst: jest.fn(
      ({
        where,
        orderBy,
      }: {
        where?: Where;
        orderBy?: { date: 'asc' | 'desc' };
      }) =>
        Promise.resolve(
          sorted(
            [...byKey.values()].filter((r) => matches(r, where)),
            orderBy?.date ?? 'asc',
          )[0] ?? null,
        ),
    ),
    findUnique: jest.fn(({ where }: { where: Key }) =>
      Promise.resolve(
        byKey.get(key(where.userId_date.userId, where.userId_date.date)) ??
          null,
      ),
    ),
    count: jest.fn(({ where }: { where?: Where }) =>
      Promise.resolve(
        [...byKey.values()].filter((r) => matches(r, where)).length,
      ),
    ),
    create: jest.fn(({ data }: { data: CheckInRow }) => {
      const row = { id: `c${nextId++}`, studyMinutes: 0, ...data };
      byKey.set(key(row.userId, row.date), row);
      return Promise.resolve(row);
    }),
    delete: jest.fn(({ where }: { where: { id: string } }) => {
      for (const [k, r] of byKey) {
        if (r.id === where.id) {
          byKey.delete(k);
          return Promise.resolve(r);
        }
      }
      return Promise.reject(new Error('not found'));
    }),
    upsert: jest.fn(
      ({
        where,
        create,
        update,
      }: {
        where: Key;
        create: CheckInRow;
        update: Partial<CheckInRow>;
      }) => {
        const k = key(where.userId_date.userId, where.userId_date.date);
        const existing = byKey.get(k);
        const next = existing
          ? { ...existing, ...update }
          : { id: `c${nextId++}`, studyMinutes: 0, ...create };
        byKey.set(k, next);
        return Promise.resolve(next);
      },
    ),
  };

  return {
    rows: byKey,
    delegate,
    statusOf: (userId: string, date: string) =>
      byKey.get(key(userId, date))?.status,
  };
}
