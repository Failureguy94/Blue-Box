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
