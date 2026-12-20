import { env } from '@filcdev/kernel/env';
import { formatDateInTimeZone } from '@filcdev/kernel/time-zone';

/** A `Date` as `YYYY-MM-DD` in the configured school timezone. */
export const toDateOnlyString = (date: Date): string =>
  formatDateInTimeZone(date, env.timeZone);
