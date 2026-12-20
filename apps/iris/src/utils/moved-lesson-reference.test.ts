import { describe, expect, test } from 'bun:test';

import type { EnrichedLesson, MovedLessonItem } from '@/hooks/moved-lessons';
import type { SubstitutionItem } from '@/hooks/substitutions';

import {
  extractReferenceData,
  includeEditedMoveLessons,
} from './moved-lesson-reference';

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

const period = (n: number, order: number) => ({
  endTime: `${String(8 + order).padStart(2, '0')}:45`,
  id: uuid(n),
  period: order,
  startTime: `${String(7 + order).padStart(2, '0')}:00`,
});

const lesson = (overrides: Partial<EnrichedLesson> = {}): EnrichedLesson =>
  ({
    classrooms: [ref(50, '101')],
    cohorts: [ref(60, '10.a')],
    day: day(70, 'Monday'),
    groups: [],
    groupsIds: [],
    id: uuid(10),
    origin: 'import',
    period: period(40, 1),
    periodsPerWeek: 1,
    subject: ref(80, 'Math'),
    teachers: [ref(90, 'Original')],
    termDefinitionId: null,
    weekDefinition: null,
    weeksDefinitionId: uuid(100),
    ...overrides,
  }) as EnrichedLesson;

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
    dayDefinition: day(72, 'Wednesday'),
    lessons: [lesson()],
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
      ...period(40, 1),
      createdAt: new Date(2023, 0, 1),
      updatedAt: new Date(2023, 0, 1),
    },
    ...overrides,
  }) as MovedLessonItem;

// A lesson that only a retired timetable's substitution still references.
const retiredLesson = lesson({
  day: day(71, 'Tuesday'),
  id: uuid(11),
  period: period(41, 2),
});
const retiredSubstitution = substitution({ lessons: [retiredLesson] });

// The active timetable's lesson, as `getForCohort` answers it.
const activeLesson = lesson();

const referenceData = (
  overrides: Partial<{
    cohortLessons: Array<{ lessons: EnrichedLesson[] }>;
    movedLessons: MovedLessonItem[];
    subs: SubstitutionItem[];
  }> = {}
) =>
  extractReferenceData(
    overrides.movedLessons ?? [],
    overrides.subs ?? [retiredSubstitution],
    overrides.cohortLessons ?? [{ lessons: [activeLesson] }]
  );

describe('extractReferenceData', () => {
  test('never offers a retired timetable substitution lesson', () => {
    const { allLessons } = referenceData();

    expect(allLessons.map((item) => item.id)).toEqual([activeLesson.id]);
  });

  test('offers the active timetable cohort lesson', () => {
    const { allLessons } = referenceData({ cohortLessons: [] });

    expect(allLessons).toHaveLength(0);

    const { allLessons: withActive } = referenceData();
    expect(withActive.map((item) => item.id)).toContain(activeLesson.id);
  });

  test('never offers a manual substitution cover lesson', () => {
    const manualLesson = lesson({
      id: uuid(12),
      origin: 'manual',
    });
    const { allLessons } = referenceData({
      cohortLessons: [{ lessons: [activeLesson, manualLesson] }],
    });

    expect(allLessons.map((item) => item.id)).toEqual([activeLesson.id]);
  });

  test('still keeps the retired substitution period and day as reference', () => {
    const { periods, days } = referenceData();

    expect(periods.map((item) => item.period)).toEqual([1, 2]);
    expect(days.map((item) => item.name)).toEqual(['Monday', 'Tuesday']);
  });

  test('never offers a lesson that only an earlier move linked', () => {
    const { allLessons } = referenceData({
      cohortLessons: [],
      movedLessons: [movedLesson({ lessons: [retiredLesson] })],
    });

    expect(allLessons).toHaveLength(0);
  });
});

describe('includeEditedMoveLessons', () => {
  test('returns the pool unchanged without an edited item', () => {
    const { allLessons } = referenceData();

    expect(includeEditedMoveLessons(allLessons, null)).toBe(allLessons);
    expect(includeEditedMoveLessons(allLessons, undefined)).toBe(allLessons);
  });

  test("adds the edited move's own retired lesson", () => {
    const { allLessons } = referenceData();

    const merged = includeEditedMoveLessons(
      allLessons,
      movedLesson({ lessons: [retiredLesson] })
    );

    expect(merged.map((item) => item.id)).toEqual([
      activeLesson.id,
      retiredLesson.id,
    ]);
  });

  test('does not duplicate a lesson already in the pool', () => {
    const { allLessons } = referenceData();

    const merged = includeEditedMoveLessons(
      allLessons,
      movedLesson({ lessons: [activeLesson] })
    );

    expect(merged.map((item) => item.id)).toEqual([activeLesson.id]);
  });
});
