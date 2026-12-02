import { describe, expect, test } from 'bun:test';

import type { TFunction } from 'i18next';

import type { MovedLessonItem } from '@/hooks/moved-lessons';
import type { SubstitutionItem } from '@/hooks/substitutions';

import {
  buildLessonOverlayLookup,
  buildOverlayLessonExtras,
  dominantOverlayTone,
  getSchoolWeekDates,
} from './lesson-overlay';
import type { LessonItem } from './types';

const t = ((key: string, options?: { name?: string; target?: string }) =>
  options?.name ?? options?.target ?? key) as unknown as TFunction;

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const ref = (n: number, name = `ref-${n}`) => ({
  id: uuid(n),
  name,
  short: name,
});

const day = (n: number, name: string) => ({
  createdAt: new Date(2023, 0, 1),
  days: null,
  id: uuid(n),
  name,
  short: name.slice(0, 3),
  updatedAt: new Date(2023, 0, 1),
});

const period = {
  endTime: '08:45',
  id: uuid(40),
  period: 1,
  startTime: '08:00',
};

const lesson = (overrides: Partial<LessonItem> = {}): LessonItem =>
  ({
    classrooms: [ref(50, '101')],
    cohorts: [ref(60, '10.a')],
    day: day(70, 'Monday'),
    groups: [],
    groupsIds: [],
    id: uuid(10),
    origin: 'import',
    period: { ...period },
    periodsPerWeek: 1,
    subject: ref(80, 'Math'),
    teachers: [ref(90, 'Original')],
    termDefinitionId: null,
    weekDefinition: null,
    weeksDefinitionId: uuid(100),
    ...overrides,
  }) as LessonItem;

const substitution = (
  overrides: Partial<SubstitutionItem> = {}
): SubstitutionItem =>
  ({
    lessons: [lesson()],
    substitution: {
      comment: null,
      date: new Date(2026, 9, 28),
      id: uuid(20),
      substituter: uuid(91),
    },
    teacher: {
      firstName: 'Sub',
      id: uuid(91),
      lastName: 'Titute',
      short: 'Sub',
    },
    ...overrides,
  }) as SubstitutionItem;

const movedLesson = (
  overrides: Partial<MovedLessonItem> = {}
): MovedLessonItem =>
  ({
    classroom: null,
    dayDefinition: day(72, 'Tuesday'),
    lessons: [
      lesson({
        day: day(70, 'Monday'),
        period: { ...period },
      }),
    ],
    manual: null,
    movedLesson: {
      comment: null,
      date: new Date(2026, 9, 28),
      id: uuid(30),
      manualCohortIds: [],
      manualSourceRoomId: null,
      manualSubjectId: null,
      manualTeacherIds: [],
      room: null,
      startingDay: null,
      startingPeriod: null,
    },
    period: {
      ...period,
      createdAt: new Date(2023, 0, 1),
      updatedAt: new Date(2023, 0, 1),
    },
    ...overrides,
  }) as MovedLessonItem;

const weekOf = (date: Date) => getSchoolWeekDates(date);
const inWeek = new Date(2026, 9, 28); // Wednesday, 28 October 2026

describe('getSchoolWeekDates', () => {
  test('covers all seven days from Monday, including Saturday', () => {
    const dates = weekOf(inWeek);
    expect(dates.size).toBe(7);
    expect(dates.has('2026-10-26')).toBe(true);
    expect(dates.has('2026-10-31')).toBe(true);
    expect(dates.has('2026-11-01')).toBe(true);
  });
});

describe('buildLessonOverlayLookup', () => {
  test('attaches a change to the linked lesson id', () => {
    const lookup = buildLessonOverlayLookup(
      [substitution()],
      [],
      weekOf(inWeek),
      'en',
      t
    );
    expect(lookup.get(uuid(10))?.[0]?.tone).toBe('substitution');
  });

  test('ignores a change dated outside the selected week', () => {
    const lookup = buildLessonOverlayLookup(
      [
        substitution({
          substitution: {
            ...substitution().substitution,
            date: new Date(2026, 9, 5),
          },
        }),
      ],
      [],
      weekOf(inWeek),
      'en',
      t
    );
    expect(lookup.size).toBe(0);
  });

  test('keeps the strongest tone when several changes hit one lesson', () => {
    const lookup = buildLessonOverlayLookup(
      [
        substitution({
          teacher: null,
        }),
      ],
      [movedLesson()],
      weekOf(inWeek),
      'en',
      t
    );
    expect(dominantOverlayTone(lookup.get(uuid(10)))).toBe('cancelled');
  });
});

describe('buildOverlayLessonExtras', () => {
  const cohortId = uuid(60);
  const teacherId = uuid(91);
  const scope = new Set([cohortId]);

  const base = {
    activeFilter: 'teacher' as const,
    activeSelectionId: teacherId,
    language: 'en',
    t,
    timetableCohortIds: scope,
    weekDates: weekOf(inWeek),
  };

  test('places a substitute on their own timetable with the original name', () => {
    const extras = buildOverlayLessonExtras({
      ...base,
      substitutions: [substitution()],
    });
    const extra = extras.lessons.find((item) =>
      item.id.startsWith('substitute:')
    );
    expect(extra).toBeDefined();
    expect(extras.overlays.get(extra?.id ?? '')?.[0]?.label).toContain(
      'Original'
    );
  });

  test('does not add a substitute from another timetable', () => {
    const extras = buildOverlayLessonExtras({
      ...base,
      substitutions: [substitution()],
      timetableCohortIds: new Set([uuid(61)]),
    });
    expect(extras.lessons).toHaveLength(0);
  });

  test('places a moved lesson at its target slot in the class view', () => {
    const extras = buildOverlayLessonExtras({
      ...base,
      activeFilter: 'class',
      activeSelectionId: cohortId,
      movedLessons: [movedLesson()],
    });
    const extra = extras.lessons.find((item) =>
      item.id.startsWith('move-target:')
    );
    expect(extra?.day?.id).toBe(uuid(72));
    expect(extra?.period?.id).toBe(uuid(40));
    expect(extras.overlays.get(extra?.id ?? '')?.[0]?.tone).toBe('moved');
  });

  test('places a manual move on the target class timetable', () => {
    const extras = buildOverlayLessonExtras({
      ...base,
      activeFilter: 'class',
      activeSelectionId: cohortId,
      movedLessons: [
        movedLesson({
          lessons: [],
          manual: {
            cohorts: [ref(60, '10.a')],
            sourceRoom: ref(50, '101'),
            subject: ref(80, 'Math'),
            teachers: [ref(90, 'Original')],
          } as MovedLessonItem['manual'],
        }),
      ],
    });
    expect(
      extras.lessons.some((item) => item.id.startsWith('move-manual-target:'))
    ).toBe(true);
  });

  test('adds a target-room card when only the room changes', () => {
    const targetRoom = { ...ref(51, '102'), capacity: null } as never;
    const extras = buildOverlayLessonExtras({
      ...base,
      activeFilter: 'classroom',
      activeSelectionId: uuid(51),
      movedLessons: [
        movedLesson({
          classroom: targetRoom,
          dayDefinition: day(70, 'Monday'),
        }),
      ],
    });
    expect(
      extras.lessons.some((item) => item.id.startsWith('move-target:'))
    ).toBe(true);
  });
});
