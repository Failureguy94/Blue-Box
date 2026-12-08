import { BadRequestException, PipeTransform } from '@nestjs/common';
import { isCalendarDate } from '../utils/date.util.js';

/** Route param that must be a real YYYY-MM-DD calendar date. */
export class ParseDatePipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isCalendarDate(value)) {
      throw new BadRequestException('Date must be a real date as YYYY-MM-DD');
    }
    return value;
  }
}
