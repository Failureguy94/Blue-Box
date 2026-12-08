import { ValidateBy, ValidationOptions } from 'class-validator';
import { isCalendarDate } from '../utils/date.util.js';

/** How far ahead an exam date may be set. */
export const MAX_EXAM_YEARS_AHEAD = 3;

/**
 * A real YYYY-MM-DD date from today (with a day of slack for time zones)
 * up to MAX_EXAM_YEARS_AHEAD years out.
 */
export function isExamDate(value: unknown, now: Date = new Date()): boolean {
  if (!isCalendarDate(value)) return false;
  const day = Date.parse(`${value}T00:00:00Z`);
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const latest = Date.UTC(
    now.getUTCFullYear() + MAX_EXAM_YEARS_AHEAD,
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  return day >= today - 24 * 60 * 60_000 && day <= latest;
}

export function IsExamDate(options?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'isExamDate',
      validator: {
        validate: (value) => isExamDate(value),
        defaultMessage: () =>
          `examDate must be a date (YYYY-MM-DD) between today and ${MAX_EXAM_YEARS_AHEAD} years from now`,
      },
    },
    options,
  );
}
