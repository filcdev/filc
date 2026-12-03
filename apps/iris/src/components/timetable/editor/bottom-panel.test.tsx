import { describe, expect, test } from 'bun:test';

import { buildModel } from '@filcdev/timetable';

import { matches } from './bottom-panel';
import { unplacedBlocks } from './editor-store';

const requirement = {
  allowedClassroomIds: [],
  blockLengths: [2, 1],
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
  weekDefinitionId: 'w1',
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
  ],
  cohorts: [
    { classroomIds: [], id: 'c1', name: '9.A', schoolYear: 2026, short: '9A' },
  ],
  constraints: [],
  days: [{ id: 'd1', index: 0, name: 'Hétfő', short: 'Hé' }],
  divisions: [],
  groups: [],
  periods: [1, 2, 3].map((period) => ({
    endTime: `0${7 + period}:45`,
    id: `p${period}`,
    period,
    startTime: `0${7 + period}:00`,
  })),
  placements: [],
  requirements: [
    requirement,
    {
      ...requirement,
      allowedClassroomIds: ['r1'],
      blockLengths: [1],
      id: '00000000-0000-4000-8000-000000000002',
      teacherIds: [],
    },
  ],
  subjects: [{ id: 's1', name: 'Matematika', short: 'Mat' }],
  teachers: [
    {
      color: null,
      firstName: 'Tanár',
      id: 't1',
      lastName: 'Egy',
      short: 'T1',
    },
  ],
  timeOff: [],
  weeks: [
    { id: 'w1', mask: '11', name: 'Minden hét', short: 'M' },
    { id: 'w2', mask: '10', name: 'A hét', short: 'A' },
    { id: 'w3', mask: '01', name: 'B hét', short: 'B' },
  ],
});

const chips = unplacedBlocks(model);

describe('timetable bottom panel', () => {
  test('derives one chip per missing block, longest first', () => {
    expect(chips.map((chip) => chip.blockLength)).toEqual([2, 1, 1]);
    expect(chips[0]).toMatchObject({ cohortLabel: '9A', subjectLabel: 'Mat' });
  });

  test('filters by kind and by only-double/single/no-teacher', () => {
    const double = chips[0];
    const single = chips[1];
    const noTeacher = chips[2];
    if (!double || !single || !noTeacher) {
      throw new Error('expected the fixture to leave three unplaced chips');
    }

    expect(matches(double, { kind: 'all', only: 'all', value: '' })).toBe(true);
    expect(matches(double, { kind: 'all', only: 'double', value: '' })).toBe(
      true
    );
    expect(matches(single, { kind: 'all', only: 'double', value: '' })).toBe(
      false
    );
    expect(matches(single, { kind: 'all', only: 'single', value: '' })).toBe(
      true
    );
    expect(
      matches(noTeacher, { kind: 'all', only: 'noTeacher', value: '' })
    ).toBe(true);
    expect(matches(double, { kind: 'all', only: 'noTeacher', value: '' })).toBe(
      false
    );
  });

  test('filters by class, teacher, subject and room', () => {
    const chip = chips[0];
    const roomChip = chips[2];
    if (!chip || !roomChip) {
      throw new Error('expected the fixture to leave unplaced chips');
    }
    expect(matches(chip, { kind: 'class', only: 'all', value: 'c1' })).toBe(
      true
    );
    expect(matches(chip, { kind: 'teacher', only: 'all', value: 't1' })).toBe(
      true
    );
    expect(matches(chip, { kind: 'subject', only: 'all', value: 's1' })).toBe(
      true
    );
    expect(matches(chip, { kind: 'room', only: 'all', value: 'r1' })).toBe(
      false
    );
    expect(matches(roomChip, { kind: 'room', only: 'all', value: 'r1' })).toBe(
      true
    );
  });
});
