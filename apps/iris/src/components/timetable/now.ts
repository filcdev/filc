import type dayjs from 'dayjs';

import { formatIsoDateOnly } from '@/utils/date-locale';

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

const minutesOfDay = (time: dayjs.Dayjs): number =>
  time.hour() * 60 + time.minute();

export function getTimetableNow({
  attends = () => true,
  model,
  now,
  weekDates,
}: {
  attends?: (lesson: LessonItem) => boolean;
  model: TimetableViewModel;
  now: Date;
  weekDates: Set<string>;
}): TimetableNow | null {
  if (!weekDates.has(formatIsoDateOnly(now))) {
    return null;
  }

  const todayOrder = (now.getDay() + 6) % 7;
  const today = model.days.find((day) => day.sortOrder === todayOrder);
  if (!today) {
    return null;
  }

  const minutes = now.getHours() * 60 + now.getMinutes();
  const hasLesson = (slot: TimeSlot) =>
    model.grid
      .get(`${today.key}-${slot.start.format('HH:mm')}`)
      ?.lessons.some(attends) ?? false;

  const current = model.timeSlots.find(
    (slot) =>
      hasLesson(slot) &&
      minutesOfDay(slot.start) <= minutes &&
      minutes < minutesOfDay(slot.end)
  );
  const next = current
    ? undefined
    : model.timeSlots.find(
        (slot) => hasLesson(slot) && minutesOfDay(slot.start) > minutes
      );

  return {
    currentSlotStart: current?.start.format('HH:mm') ?? null,
    dayKey: today.key,
    nextSlotStart: next?.start.format('HH:mm') ?? null,
  };
}
