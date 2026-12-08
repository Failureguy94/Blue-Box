import { overlapMinutes } from './overlap.util';

const t = (hhmm: string) => Date.parse(`2026-12-08T${hhmm}:00Z`);
const span = (a: string, b: string) => ({ start: t(a), end: t(b) });

describe('overlapMinutes', () => {
  const mine = span('18:00', '19:00');

  it('is 0 with no overlap', () => {
    expect(
      overlapMinutes(mine, [span('19:00', '20:00'), span('16:00', '17:30')]),
    ).toBe(0);
  });

  it('counts a partial overlap', () => {
    expect(overlapMinutes(mine, [span('18:40', '19:30')])).toBe(20);
  });

  it('caps at the session when fully covered', () => {
    expect(overlapMinutes(mine, [span('17:00', '20:00')])).toBe(60);
  });

  it('never double counts overlapping partner sessions', () => {
    expect(
      overlapMinutes(mine, [span('18:00', '18:30'), span('18:15', '18:45')]),
    ).toBe(45);
  });

  it('adds separate stretches', () => {
    expect(
      overlapMinutes(mine, [span('18:00', '18:10'), span('18:50', '19:00')]),
    ).toBe(20);
  });
});
