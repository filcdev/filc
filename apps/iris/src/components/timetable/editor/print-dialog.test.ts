import { describe, expect, test } from 'bun:test';

import { buildModel, type ModelInput } from '@filcdev/timetable';

import { buildPrintSheets, type PrintOptions } from './print-dialog';

const requirement = {
  allowedClassroomIds: [],
  blockLengths: [1],
  cohortIds: ['c1'],
  createdAt: new Date(0),
  groupIds: [],
  id: '00000000-0000-4000-8000-000000000001',
  minCapacity: null,
  notes: null,
  pinnedDayId: null,
  pinnedPeriodId: null,
  priority: 0,
  requiredRoomTypeId: null,
  schoolYear: 2026,
  subjectId: 's1',
  teacherIds: ['t1'],
  updatedAt: new Date(0),
  weekDefinitionId: 'w-all',
};

const model = buildModel({
  classroomTypes: [],
  classrooms: [
    {
      building_id: 'b1',
      capacity: 30,
      id: 'r1',
      name: 'Room 1',
      short: 'R1',
      type_id: null,
    },
    {
      building_id: 'b1',
      capacity: 30,
      id: 'r2',
      name: 'Room 2',
      short: 'R2',
      type_id: null,
    },
  ],
  cohorts: [
    { classroomIds: [], id: 'c1', name: '9.A', schoolYear: 2026, short: '9A' },
    { classroomIds: [], id: 'c2', name: '9.B', schoolYear: 2026, short: '9B' },
  ],
  constraints: [],
  days: [
    { id: 'd1', index: 0, name: 'Hétfő', short: 'Hé' },
    { id: 'd2', index: 1, name: 'Kedd', short: 'Ke' },
  ],
  divisions: [],
  groups: [],
  periods: [1, 2].map((period) => ({
    endTime: `${8 + period}:45`,
    id: `p${period}`,
    period,
    startTime: `${7 + period}:00`,
  })),
  placements: [
    {
      classroomIds: ['r1'],
      cohortIds: ['c1'],
      dayDefinitionId: 'd1',
      groupIds: [],
      id: 'a',
      locked: false,
      periodId: 'p1',
      requirementId: requirement.id,
      subjectId: 's1',
      teacherIds: ['t1'],
      weekDefinitionId: 'w-all',
    },
  ],
  requirements: [requirement],
  subjects: [{ id: 's1', name: 'Matematika', short: 'Mat' }],
  teachers: [
    {
      color: null,
      firstName: 'Anna',
      id: 't1',
      lastName: 'Kiss',
      short: 'KissA',
    },
    {
      color: null,
      firstName: 'Béla',
      id: 't2',
      lastName: 'Nagy',
      short: 'NagyB',
    },
  ],
  timeOff: [],
  weeks: [
    { id: 'w-a', mask: '10', name: 'A hét', short: 'A' },
    { id: 'w-b', mask: '01', name: 'B hét', short: 'B' },
    { id: 'w-all', mask: '11', name: 'Minden hét', short: 'M' },
  ],
} satisfies ModelInput);

const options = (
  scope: PrintOptions['scope'],
  ids: string[]
): PrintOptions => ({
  color: false,
  entityIds: ids,
  scope,
  showBells: true,
  showRoom: true,
  showTeacher: true,
  week: '0',
});

describe('timetable print sheets', () => {
  test('every sheet prints one page per selected entity', () => {
    expect(
      buildPrintSheets(model, options('class', ['c1', 'c2']))
    ).toHaveLength(2);
    expect(
      buildPrintSheets(model, options('teacher', ['t1', 't2']))
    ).toHaveLength(2);
    expect(buildPrintSheets(model, options('room', ['r1', 'r2']))).toHaveLength(
      2
    );
    expect(buildPrintSheets(model, options('subject', ['s1']))).toHaveLength(1);
    expect(buildPrintSheets(model, options('whole', []))).toHaveLength(2);
  });

  test('a card lands in its own day cell', () => {
    const [page] = buildPrintSheets(model, options('class', ['c1']));
    expect(page?.cells[0]?.[0]?.[0]?.subject).toBe('Mat');
    expect(page?.cells[1]?.[0]).toEqual([]);
  });
});
