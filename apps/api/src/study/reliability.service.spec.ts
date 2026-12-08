import { ReliabilityService } from './reliability.service';

function streaks(rows: { date: string; status: string }[]) {
  const service = new ReliabilityService({} as never);
  return (
    service as unknown as {
      computeStreaks: (r: typeof rows) => {
        currentStreak: number;
        longestStreak: number;
      };
    }
  ).computeStreaks(rows);
}

describe('ReliabilityService streaks', () => {
  it('bridges a rest day without counting it', () => {
    expect(
      streaks([
        { date: '2026-12-01', status: 'COMPLETED' },
        { date: '2026-12-02', status: 'COMPLETED' },
        { date: '2026-12-03', status: 'REST' },
        { date: '2026-12-04', status: 'COMPLETED' },
      ]),
    ).toEqual({ currentStreak: 3, longestStreak: 3 });
  });

  it('keeps the streak across consecutive rest days', () => {
    expect(
      streaks([
        { date: '2026-12-01', status: 'COMPLETED' },
        { date: '2026-12-02', status: 'REST' },
        { date: '2026-12-03', status: 'REST' },
        { date: '2026-12-04', status: 'COMPLETED' },
      ]).currentStreak,
    ).toBe(2);
  });

  it('a missed day still resets, even next to a rest day', () => {
    expect(
      streaks([
        { date: '2026-12-01', status: 'COMPLETED' },
        { date: '2026-12-02', status: 'REST' },
        { date: '2026-12-03', status: 'MISSED' },
        { date: '2026-12-04', status: 'COMPLETED' },
      ]),
    ).toEqual({ currentStreak: 1, longestStreak: 1 });
  });

  it('a gap with no record before a rest day still breaks the chain', () => {
    expect(
      streaks([
        { date: '2026-12-01', status: 'COMPLETED' },
        { date: '2026-12-03', status: 'REST' },
        { date: '2026-12-04', status: 'COMPLETED' },
      ]).currentStreak,
    ).toBe(1);
  });

  it('an upcoming rest day does not change the current streak', () => {
    expect(
      streaks([
        { date: '2026-12-01', status: 'COMPLETED' },
        { date: '2026-12-02', status: 'COMPLETED' },
        { date: '2026-12-06', status: 'REST' },
      ]).currentStreak,
    ).toBe(2);
  });
});
