import { describe, expect, test } from 'bun:test';

import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';

import type { LessonOverlay, LessonOverlayLookup } from './lesson-overlay';
import { getTimetableNow, getZonedNow, isAttendedLesson } from './now';
import type { LessonItem, TimetableViewModel } from './types';

dayjs.extend(customParseFormat);

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const SLOTS: [string, string][] = [
  ['08:00', '08:45'],
  ['08:55', '09:40'],
  ['09:50', '10:35'],
];

const lesson = (id: string) => ({ id }) as unknown as LessonItem;

const model: TimetableViewModel = {
  days: WEEKDAYS.map((name, sortOrder) => ({
    key: name,
    label: name,
    sortOrder,
  })),
  grid: new Map([
    ['Wednesday-08:00', { lessons: [lesson('a')] }],
    ['Wednesday-09:50', { lessons: [lesson('b')] }],
    ['Thursday-08:00', { lessons: [lesson('c')] }],
  ]),
  timeSlots: SLOTS.map(([start, end], i) => ({
    end: dayjs(end, 'HH:mm'),
    index: i + 1,
    start: dayjs(start, 'HH:mm'),
  })),
};

const WEEK_DATES = new Set([
  '2026-12-07',
  '2026-12-08',
  '2026-12-09',
  '2026-12-10',
  '2026-12-11',
  '2026-12-12',
  '2026-12-13',
]);

const BUDAPEST = 'Europe/Budapest';

const atBudapest = (hours: number, minutes: number, day = 9) =>
  getTimetableNow({
    model,
    nowMs: Date.UTC(2026, 11, day, hours - 1, minutes),
    timeZone: BUDAPEST,
    weekDates: WEEK_DATES,
  });

describe('getZonedNow', () => {
  test('uses the configured timezone, not the machine timezone', () => {
    const instant = Date.UTC(2026, 11, 9, 23, 30);
    expect(getZonedNow(instant, BUDAPEST)).toEqual({
      dateKey: '2026-12-10',
      dayOrder: 3,
      minutes: 30,
    });
    expect(getZonedNow(instant, 'America/New_York')).toEqual({
      dateKey: '2026-12-09',
      dayOrder: 2,
      minutes: 18 * 60 + 30,
    });
  });
});

describe('getTimetableNow', () => {
  test('marks the running lesson', () => {
    expect(atBudapest(8, 10)).toEqual({
      currentSlotStart: '08:00',
      dayKey: 'Wednesday',
      nextSlotStart: null,
    });
  });

  test('end minute is exclusive', () => {
    expect(atBudapest(8, 45)).toEqual({
      currentSlotStart: null,
      dayKey: 'Wednesday',
      nextSlotStart: '09:50',
    });
  });

  test('free period points at the next lesson', () => {
    expect(atBudapest(9, 0)).toEqual({
      currentSlotStart: null,
      dayKey: 'Wednesday',
      nextSlotStart: '09:50',
    });
  });

  test('before school shows the next lesson', () => {
    expect(atBudapest(7, 30)).toEqual({
      currentSlotStart: null,
      dayKey: 'Wednesday',
      nextSlotStart: '08:00',
    });
  });

  test('after school keeps only the day', () => {
    expect(atBudapest(15, 0)).toEqual({
      currentSlotStart: null,
      dayKey: 'Wednesday',
      nextSlotStart: null,
    });
  });

  test('returns null on Saturday', () => {
    expect(atBudapest(10, 0, 12)).toBeNull();
  });

  test('returns null when today is outside the shown week', () => {
    expect(
      getTimetableNow({
        model,
        nowMs: Date.UTC(2026, 11, 9, 7, 10),
        timeZone: BUDAPEST,
        weekDates: new Set(['2026-11-30', '2026-12-01']),
      })
    ).toBeNull();
  });

  test('respects the configured timezone at the day boundary', () => {
    const instant = Date.UTC(2026, 11, 9, 23, 30);
    expect(
      getTimetableNow({
        model,
        nowMs: instant,
        timeZone: BUDAPEST,
        weekDates: WEEK_DATES,
      })
    ).toEqual({
      currentSlotStart: null,
      dayKey: 'Thursday',
      nextSlotStart: '08:00',
    });
    expect(
      getTimetableNow({
        model,
        nowMs: instant,
        timeZone: 'America/New_York',
        weekDates: WEEK_DATES,
      })
    ).toEqual({
      currentSlotStart: null,
      dayKey: 'Wednesday',
      nextSlotStart: null,
    });
  });
});

describe('getTimetableNow with attendance', () => {
  const skipFirst = (item: LessonItem) => item.id !== 'a';

  test('skips an unattended lesson as now', () => {
    expect(
      getTimetableNow({
        attends: skipFirst,
        model,
        nowMs: Date.UTC(2026, 11, 9, 7, 10),
        timeZone: BUDAPEST,
        weekDates: WEEK_DATES,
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
        nowMs: Date.UTC(2026, 11, 9, 6, 30),
        timeZone: BUDAPEST,
        weekDates: WEEK_DATES,
      })
    ).toMatchObject({ nextSlotStart: '09:50' });
  });
});

describe('isAttendedLesson', () => {
  const MINE = '00000000-0000-4000-8000-000000000001';
  const OTHER = '00000000-0000-4000-8000-000000000002';
  const groupedLesson = (id: string, groupId?: string) =>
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
    expect(isAttendedLesson(groupedLesson('cancelled'), base)).toBe(false);
  });

  test('a lesson moved away is not attended', () => {
    expect(isAttendedLesson(groupedLesson('moved-away'), base)).toBe(false);
  });

  test('a lesson moved here is attended', () => {
    expect(isAttendedLesson(groupedLesson('move-target:x:y'), base)).toBe(true);
  });

  test('a substituted lesson is attended', () => {
    expect(isAttendedLesson(groupedLesson('substituted'), base)).toBe(true);
  });

  test("another group's lesson is not attended when groups are shown", () => {
    expect(
      isAttendedLesson(groupedLesson('other', OTHER), {
        ...base,
        groupDisplay: 'highlight',
        selectedDivisionTags: new Set(['angol']),
        selectedGroupIds: new Set([MINE]),
      })
    ).toBe(false);
  });

  test('group membership is ignored when group handling is off', () => {
    expect(
      isAttendedLesson(groupedLesson('other', OTHER), {
        ...base,
        selectedDivisionTags: new Set(['angol']),
        selectedGroupIds: new Set([MINE]),
      })
    ).toBe(true);
  });
});
