import { describe, expect, test } from 'bun:test';

import { filterLessonsForWeek, isLessonDisplayable } from './helpers';
import type { LessonOverlay, LessonOverlayLookup } from './lesson-overlay';
import type { LessonItem } from './types';

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const weekA = {
  id: uuid(100),
  name: 'Week A',
  short: 'A',
  weeks: [] as string[],
};

const lesson = (overrides: Partial<LessonItem> = {}): LessonItem => ({
  classrooms: [],
  cohorts: [],
  day: {
    createdAt: new Date(2023, 0, 1),
    days: null,
    id: uuid(70),
    name: 'Monday',
    short: 'Mon',
    updatedAt: new Date(2023, 0, 1),
  },
  groups: [],
  groupsIds: [],
  id: uuid(10),
  origin: 'import',
  period: null,
  periodsPerWeek: 1,
  subject: null,
  teachers: [],
  termDefinitionId: null,
  weekDefinition: weekA,
  weeksDefinitionId: uuid(100),
  ...overrides,
});

const overlay: LessonOverlay = {
  day: 'Mon',
  detail: 'Substituted by X',
  id: uuid(20),
  label: '→ X',
  tone: 'substitution',
};

describe('manual lessons in the timetable', () => {
  test('survive the A/B week filter', () => {
    const result = filterLessonsForWeek(
      [
        lesson({ id: uuid(10), origin: 'manual', weekDefinition: weekA }),
        lesson({ id: uuid(11), origin: 'import', weekDefinition: weekA }),
      ],
      'B'
    );

    expect(result.map((item) => item.id)).toEqual([uuid(10)]);
  });

  test('show only when a change overlays them', () => {
    const manual = lesson({ id: uuid(10), origin: 'manual' });

    expect(isLessonDisplayable(manual, new Map())).toBe(false);

    const overlays: LessonOverlayLookup = new Map([[manual.id, [overlay]]]);
    expect(isLessonDisplayable(manual, overlays)).toBe(true);

    expect(isLessonDisplayable(lesson(), new Map())).toBe(true);
  });
});
