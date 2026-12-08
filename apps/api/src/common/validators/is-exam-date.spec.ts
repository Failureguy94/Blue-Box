import { isExamDate } from './is-exam-date';

const NOW = new Date('2026-12-08T10:00:00Z');

describe('isExamDate', () => {
  it.each(['2026-12-08', '2026-12-07', '2027-05-20', '2029-12-08'])(
    'accepts %s',
    (d) => expect(isExamDate(d, NOW)).toBe(true),
  );

  it.each([
    '2026-12-06',
    '2029-12-09',
    '2027-02-30',
    '27-05-20',
    '2027/05/20',
    '',
    null,
    20270520,
  ])('rejects %p', (d) => expect(isExamDate(d, NOW)).toBe(false));
});
