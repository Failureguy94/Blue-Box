import {
  dailyOverlapMinutes,
  localMinuteOfDay,
  reminderMinute,
  windowLength,
} from './schedule.util';

const IST = 330;
const UTC = 0;
const EST = -300;

const w = (start: string, end: string, utcOffsetMinutes: number) => {
  const toMin = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };
  return {
    startMinutes: toMin(start),
    endMinutes: toMin(end),
    utcOffsetMinutes,
  };
};

describe('windowLength', () => {
  it('measures a same-day window', () => {
    expect(windowLength(18 * 60, 22 * 60)).toBe(240);
  });

  it('measures a window that runs past midnight', () => {
    expect(windowLength(22 * 60, 60)).toBe(180);
    expect(windowLength(20 * 60, 0)).toBe(240);
  });

  it('treats 00:00–24:00 as the whole day', () => {
    expect(windowLength(0, 1440)).toBe(1440);
  });
});

describe('dailyOverlapMinutes', () => {
  it('compares windows in the same timezone directly', () => {
    expect(
      dailyOverlapMinutes(w('18:00', '22:00', IST), w('20:00', '23:00', IST)),
    ).toBe(120);
  });

  it('finds no overlap when the same clock times are hours apart in real time', () => {
    // 18:00–22:00 IST is 12:30–16:30 UTC; 18:00–22:00 EST is 23:00–03:00 UTC.
    expect(
      dailyOverlapMinutes(w('18:00', '22:00', IST), w('18:00', '22:00', EST)),
    ).toBe(0);
  });

  it('lines up different clock times that are the same moment', () => {
    // 20:00–22:00 IST is 14:30–16:30 UTC.
    expect(
      dailyOverlapMinutes(w('20:00', '22:00', IST), w('14:30', '16:30', UTC)),
    ).toBe(120);
  });

  it('overlaps windows that cross midnight', () => {
    expect(
      dailyOverlapMinutes(w('22:00', '01:00', IST), w('23:00', '02:00', IST)),
    ).toBe(120);
    expect(
      dailyOverlapMinutes(w('22:00', '01:00', IST), w('00:00', '06:00', IST)),
    ).toBe(60);
  });

  it('overlaps a window pushed past midnight by the timezone shift', () => {
    // 04:00–06:00 IST is 22:30–00:30 UTC the previous day.
    expect(
      dailyOverlapMinutes(w('04:00', '06:00', IST), w('23:00', '23:30', UTC)),
    ).toBe(30);
  });

  it('is symmetric', () => {
    const a = w('21:00', '02:00', IST);
    const b = w('15:00', '19:00', UTC);
    expect(dailyOverlapMinutes(a, b)).toBe(dailyOverlapMinutes(b, a));
  });
});

describe('reminderMinute', () => {
  it('is one hour before the window ends', () => {
    expect(reminderMinute(18 * 60, 22 * 60)).toBe(21 * 60);
  });

  it('never fires before the window starts', () => {
    expect(reminderMinute(21 * 60 + 30, 22 * 60)).toBe(21 * 60 + 30);
  });

  it('is capped at 23:00 for a window ending at midnight', () => {
    expect(reminderMinute(20 * 60, 1440)).toBe(23 * 60);
  });

  it('uses 23:00 for a window that runs past midnight', () => {
    expect(reminderMinute(22 * 60, 60)).toBe(23 * 60);
    expect(reminderMinute(23 * 60 + 30, 2 * 60)).toBe(23 * 60 + 30);
  });
});

describe('localMinuteOfDay', () => {
  it('handles a half-hour offset (India, UTC+5:30)', () => {
    // 15:30 UTC is 21:00 in Kolkata
    expect(localMinuteOfDay(new Date('2026-12-08T15:30:00Z'), 330)).toBe(
      21 * 60,
    );
  });

  it('wraps across midnight', () => {
    // 20:00 UTC is 01:30 the next day in Kolkata
    expect(localMinuteOfDay(new Date('2026-12-08T20:00:00Z'), 330)).toBe(90);
    // 02:00 UTC is 21:00 the previous day in New York (UTC−5)
    expect(localMinuteOfDay(new Date('2026-12-08T02:00:00Z'), -300)).toBe(
      21 * 60,
    );
  });
});
