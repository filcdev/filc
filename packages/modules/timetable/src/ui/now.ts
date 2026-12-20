import { getLessonGroupEmphasis, type GroupDisplay } from './helpers';
import type { LessonOverlayLookup } from './lesson-overlay';
import type { LessonItem, TimeSlot, TimetableViewModel } from './types';

export type TimetableNow = {
  dayKey: string;
  currentSlotStart: string | null;
  nextSlotStart: string | null;
};

export type AttendanceContext = {
  overlays?: LessonOverlayLookup;
  extraLessonIds?: ReadonlySet<string>;
  groupDisplay: GroupDisplay;
  selectedGroupIds?: Set<string>;
  selectedDivisionTags?: Set<string>;
};

/**
 * Whether a lesson belongs to the current view and is actually taking place:
 * filtered-out groups, cancelled lessons and lessons moved away are skipped;
 * moved-here and substituted lessons are shown and count.
 */
export function isAttendedLesson(
  lesson: LessonItem,
  context: AttendanceContext
): boolean {
  if (
    context.groupDisplay !== 'none' &&
    getLessonGroupEmphasis(
      lesson,
      context.selectedGroupIds,
      context.selectedDivisionTags
    ) === 'dim'
  ) {
    return false;
  }
  if (context.extraLessonIds?.has(lesson.id)) {
    return true;
  }
  return !(context.overlays?.get(lesson.id) ?? []).some(
    (overlay) => overlay.tone === 'cancelled' || overlay.tone === 'moved'
  );
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

const formatterFor = (timeZone: string): Intl.DateTimeFormat => {
  const cached = formatterCache.get(timeZone);
  if (cached) {
    return cached;
  }
  const formatter = new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
    minute: '2-digit',
    month: '2-digit',
    timeZone,
    year: 'numeric',
  });
  formatterCache.set(timeZone, formatter);
  return formatter;
};

export type ZonedNow = {
  /** Calendar date in the target timezone, `YYYY-MM-DD`. */
  dateKey: string;
  /** Weekday index, 0 = Monday … 6 = Sunday. */
  dayOrder: number;
  /** Minutes since midnight. */
  minutes: number;
};

/** Wall-clock date, weekday and time of `nowMs` in the server's timezone. */
export function getZonedNow(nowMs: number, timeZone: string): ZonedNow {
  const parts = formatterFor(timeZone).formatToParts(new Date(nowMs));
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';

  const year = get('year');
  const month = get('month');
  const day = get('day');
  const weekday = new Date(
    Date.UTC(Number(year), Number(month) - 1, Number(day))
  ).getUTCDay();

  return {
    dateKey: `${year}-${month}-${day}`,
    dayOrder: (weekday + 6) % 7,
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  };
}

const minutesOfDay = (time: TimeSlot['start']): number =>
  time.hour() * 60 + time.minute();

/**
 * Highlight state for the shown week: today's column and the running lesson,
 * or during a break the next lesson. Returns `null` when today is outside the
 * shown week or not a timetable day.
 */
export function getTimetableNow({
  attends = () => true,
  model,
  nowMs,
  timeZone,
  weekDates,
}: {
  attends?: (lesson: LessonItem) => boolean;
  model: TimetableViewModel;
  nowMs: number;
  timeZone: string;
  weekDates: ReadonlySet<string>;
}): TimetableNow | null {
  const zoned = getZonedNow(nowMs, timeZone);
  if (!weekDates.has(zoned.dateKey)) {
    return null;
  }

  const today = model.days.find((day) => day.sortOrder === zoned.dayOrder);
  if (!today) {
    return null;
  }

  const hasLesson = (slot: TimeSlot) =>
    model.grid
      .get(`${today.key}-${slot.start.format('HH:mm')}`)
      ?.lessons.some(attends) ?? false;

  const current = model.timeSlots.find(
    (slot) =>
      hasLesson(slot) &&
      minutesOfDay(slot.start) <= zoned.minutes &&
      zoned.minutes < minutesOfDay(slot.end)
  );
  const next = current
    ? undefined
    : model.timeSlots.find(
        (slot) => hasLesson(slot) && minutesOfDay(slot.start) > zoned.minutes
      );

  return {
    currentSlotStart: current?.start.format('HH:mm') ?? null,
    dayKey: today.key,
    nextSlotStart: next?.start.format('HH:mm') ?? null,
  };
}
