import { describe, expect, test } from 'bun:test';

import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';

import { getSchoolWeekDates } from './lesson-overlay';
import type { LessonOverlay, LessonOverlayLookup } from './lesson-overlay';
import { getTimetableNow, isAttendedLesson } from './now';
import type { LessonItem, TimetableViewModel } from './types';

dayjs.extend(customParseFormat);

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const SLOTS: [string, string][] = [
  ['08:00', '08:45'],
  ['08:55', '09:40'],
  ['09:50', '10:35'],
];

const model: TimetableViewModel = {
  days: WEEKDAYS.map((name, sortOrder) => ({
    key: name,
    label: name,
    sortOrder,
  })),
  grid: new Map([
    ['Wednesday-08:00', { lessons: [{ id: 'a' } as LessonItem] }],
    ['Wednesday-09:50', { lessons: [{ id: 'b' } as LessonItem] }],
  ]),
  timeSlots: SLOTS.map(([start, end], i) => ({
    end: dayjs(end, 'HH:mm'),
    index: i + 1,
    start: dayjs(start, 'HH:mm'),
  })),
};

const weekDates = getSchoolWeekDates(new Date(2026, 11, 9));

const at = (day: number, hours: number, minutes: number) =>
  getTimetableNow({
    model,
    now: new Date(2026, 11, day, hours, minutes),
    weekDates,
  });

describe('getTimetableNow', () => {
  test('marks the running lesson', () => {
    expect(at(9, 8, 10)).toEqual({
      currentSlotStart: '08:00',
      dayKey: 'Wednesday',
      nextSlotStart: null,
    });
  });

  test('end minute is exclusive', () => {
    expect(at(9, 8, 45)).toEqual({
      currentSlotStart: null,
      dayKey: 'Wednesday',
      nextSlotStart: '09:50',
    });
  });

  test('free period points at next lesson', () => {
    expect(at(9, 9, 0)).toEqual({
      currentSlotStart: null,
      dayKey: 'Wednesday',
      nextSlotStart: '09:50',
    });
  });

  test('before school shows next', () => {
    expect(at(9, 7, 30)).toEqual({
      currentSlotStart: null,
      dayKey: 'Wednesday',
      nextSlotStart: '08:00',
    });
  });

  test('after school keeps only the day', () => {
    expect(at(9, 15, 0)).toEqual({
      currentSlotStart: null,
      dayKey: 'Wednesday',
      nextSlotStart: null,
    });
  });

  test('returns null on Saturday', () => {
    expect(at(12, 10, 0)).toBeNull();
  });

  test('returns null when today is outside the shown week', () => {
    expect(at(16, 8, 10)).toBeNull();
  });
});

describe('getTimetableNow with attendance', () => {
  const skipFirst = (lesson: LessonItem) => lesson.id !== 'a';

  test('skips an unattended lesson as now', () => {
    expect(
      getTimetableNow({
        attends: skipFirst,
        model,
        now: new Date(2026, 11, 9, 8, 10),
        weekDates,
      })
    ).toEqual({
      currentSlotStart: null,
      dayKey: 'Wednesday',
      nextSlotStart: '09:50',
    });
  });

  test('skips an unattended lesson as next', () => {
    expect(
      getTimetableNow({
        attends: skipFirst,
        model,
        now: new Date(2026, 11, 9, 7, 30),
        weekDates,
      })
    ).toMatchObject({ nextSlotStart: '09:50' });
  });
});

describe('isAttendedLesson', () => {
  const MINE = '00000000-0000-4000-8000-000000000001';
  const OTHER = '00000000-0000-4000-8000-000000000002';
  const lesson = (id: string, groupId?: string) =>
    ({
      groups: groupId
        ? [
            {
              divisionTag: 'angol',
              entireClass: false,
              id: groupId,
              name: groupId,
            },
          ]
        : [],
      id,
    }) as unknown as LessonItem;
  const overlay = (tone: LessonOverlay['tone']): LessonOverlay =>
    ({ id: `o-${tone}`, tone }) as LessonOverlay;
  const overlays: LessonOverlayLookup = new Map([
    ['cancelled', [overlay('cancelled')]],
    ['moved-away', [overlay('moved')]],
    ['move-target:x:y', [overlay('moved')]],
    ['substituted', [overlay('substitution')]],
  ]);
  const base = {
    extraLessonIds: new Set(['move-target:x:y']),
    groupDisplay: 'none' as const,
    overlays,
  };

  test('a cancelled lesson is not attended', () => {
    expect(isAttendedLesson(lesson('cancelled'), base)).toBe(false);
  });

  test('a lesson moved away is not attended', () => {
    expect(isAttendedLesson(lesson('moved-away'), base)).toBe(false);
  });

  test('a lesson moved here is attended', () => {
    expect(isAttendedLesson(lesson('move-target:x:y'), base)).toBe(true);
  });

  test('a substituted lesson is attended', () => {
    expect(isAttendedLesson(lesson('substituted'), base)).toBe(true);
  });

  test("another group's lesson is not attended when groups are shown", () => {
    expect(
      isAttendedLesson(lesson('other', OTHER), {
        ...base,
        groupDisplay: 'highlight',
        selectedDivisionTags: new Set(['angol']),
        selectedGroupIds: new Set([MINE]),
      })
    ).toBe(false);
  });

  test('group membership is ignored when group handling is off', () => {
    expect(
      isAttendedLesson(lesson('other', OTHER), {
        ...base,
        selectedDivisionTags: new Set(['angol']),
        selectedGroupIds: new Set([MINE]),
      })
    ).toBe(true);
  });
});
