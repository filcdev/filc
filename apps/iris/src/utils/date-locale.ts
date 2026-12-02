type DateInput = Date | number | string;

function getLanguageCode(language: string | undefined): string {
  return (language ?? 'hu').toLowerCase().split('-')[0] ?? 'hu';
}

export function getIntlLocale(language: string | undefined): string {
  return getLanguageCode(language) === 'en' ? 'en-US' : 'hu-HU';
}

type WeekdayFormat = 'long' | 'short' | 'narrow';

function toDate(value: DateInput): Date {
  return value instanceof Date ? value : new Date(value);
}

/**
 * Parse a date-only value as a local calendar day. Drizzle's `date()` columns
 * arrive as a `Date` (mode `'date'`, local midnight) or as a string
 * (`'2026-09-21'`, or the date part of an ISO timestamp).
 * `new Date('2026-09-21')` is UTC midnight, which is the previous local day in
 * negative UTC offsets, so calendar-day comparisons and labels must go through
 * this instead of `new Date`.
 */
export function parseDateOnly(value: string | Date): Date {
  if (value instanceof Date) {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }

  const [year = 0, month = 1, day = 1] = value
    .slice(0, 10)
    .split('-')
    .map(Number);
  return new Date(year, month - 1, day);
}

/**
 * `YYYY-MM-DD` for a local calendar day — an ISO date-only label with no
 * locale involved, for values the API or a picker keys on rather than shows.
 */
export function formatIsoDateOnly(value: string | Date): string {
  const date = parseDateOnly(value);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function formatLocalizedDate(
  value: DateInput,
  language: string | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  return new Intl.DateTimeFormat(getIntlLocale(language), options).format(
    toDate(value)
  );
}

/**
 * Canonical Hungarian weekday abbreviations used by the timetable, Monday
 * first. `Intl`'s Hungarian `short` form emits `H`, `K`, `Sz`, … which is too
 * terse for the change badges; the school timetable uses these two-letter
 * (where possible) labels instead.
 */
const HUNGARIAN_WEEKDAY_SHORT = [
  'Hé',
  'Ke',
  'Sze',
  'Csü',
  'Pé',
  'Szo',
  'Va',
] as const;

/** Short weekday label for a concrete calendar day. */
export function formatShortWeekday(
  value: DateInput,
  language: string | undefined
): string {
  if (getLanguageCode(language) !== 'hu') {
    return formatLocalizedDate(value, language, { weekday: 'short' });
  }

  const date = parseDateOnly(typeof value === 'string' ? value : toDate(value));
  return HUNGARIAN_WEEKDAY_SHORT[(date.getDay() + 6) % 7] ?? '';
}

/** Day-picker header formatter, which passes a Date already on the weekday. */
export function formatHungarianWeekdayName(weekday: Date): string {
  return HUNGARIAN_WEEKDAY_SHORT[(weekday.getDay() + 6) % 7] ?? '';
}

export function normalizeDayText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const weekdayAliases: Record<number, string[]> = {
  0: ['vasarnap', 'va', 'v', 'sunday', 'sun'],
  1: ['hetfo', 'he', 'h', 'monday', 'mon'],
  2: ['kedd', 'ke', 'k', 'tuesday', 'tue'],
  3: ['szerda', 'sze', 'sz', 'wednesday', 'wed'],
  4: ['csutortok', 'cs', 'thursday', 'thu'],
  5: ['pentek', 'pe', 'p', 'friday', 'fri'],
  6: ['szombat', 'szo', 'saturday', 'sat'],
};

export function isMatchingWeekday(
  weekdayIndex: number,
  dayName: string,
  dayShort?: string
): boolean {
  const aliases = (weekdayAliases[weekdayIndex] ?? []).map(normalizeDayText);
  const normalizedName = normalizeDayText(dayName);
  const normalizedShort = dayShort ? normalizeDayText(dayShort) : '';

  return aliases.some(
    (alias) =>
      normalizedName === alias ||
      normalizedShort === alias ||
      normalizedName.includes(alias)
  );
}

const dayOrderMap = new Map<string, number>([
  ['he', 0],
  ['hetfo', 0],
  ['mon', 0],
  ['monday', 0],
  ['ke', 1],
  ['kedd', 1],
  ['tue', 1],
  ['tuesday', 1],
  ['sz', 2],
  ['sze', 2],
  ['szerda', 2],
  ['wed', 2],
  ['wednesday', 2],
  ['cs', 3],
  ['csutortok', 3],
  ['thu', 3],
  ['thursday', 3],
  ['pe', 4],
  ['pentek', 4],
  ['fri', 4],
  ['friday', 4],
  ['szo', 5],
  ['szombat', 5],
  ['sat', 5],
  ['saturday', 5],
  ['va', 6],
  ['vasarnap', 6],
  ['sun', 6],
  ['sunday', 6],
]);

export function getDayOrder(dayName: string, dayShort?: string): number {
  const byShort = dayShort ? dayOrderMap.get(normalizeDayText(dayShort)) : null;
  if (byShort !== undefined && byShort !== null) {
    return byShort;
  }

  const byName = dayOrderMap.get(normalizeDayText(dayName));
  if (byName !== undefined) {
    return byName;
  }

  return 999;
}

export function getLocalizedWeekdayName(
  dayName: string,
  dayShort: string | undefined,
  language: string | undefined,
  format: WeekdayFormat = 'long'
): string {
  const order = getDayOrder(dayName, dayShort);
  if (order === 999) {
    return dayShort ?? dayName;
  }
  if (format === 'short' && getLanguageCode(language) === 'hu') {
    return HUNGARIAN_WEEKDAY_SHORT[order] ?? dayShort ?? dayName;
  }

  const jsWeekdayIndex = (order + 1) % 7; // Convert Monday-based order to JS Sunday-based order.
  const baseSundayUtc = Date.UTC(2024, 0, 7);
  const date = new Date(baseSundayUtc + jsWeekdayIndex * 24 * 60 * 60 * 1000);

  return new Intl.DateTimeFormat(getIntlLocale(language), {
    timeZone: 'UTC',
    weekday: format,
  }).format(date);
}
