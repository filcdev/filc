import { describe, expect, test } from 'bun:test';

import {
  buildCells,
  cellCount,
  cellKey,
  cohortTotal,
  partKey,
  subjectTotal,
  teacherColor,
} from './helpers';
import type { GridData } from './helpers';

const requirement = (
  id: string,
  cohortIds: string[],
  blockLengths: number[],
  groupIds: string[] = []
) => ({
  allowedClassroomIds: [],
  blockLengths,
  cohortIds,
  createdAt: new Date(0),
  groupIds,
  id,
  minCapacity: null,
  notes: null,
  pinnedDayId: null,
  pinnedPeriodId: null,
  priority: 0,
  requiredRoomTypeId: null,
  schoolYear: 2026,
  subjectId: 's1',
  teacherIds: [],
  updatedAt: new Date(0),
  weekDefinitionId: 'w-common',
});

const grid = {
  cohorts: [
    { classroomIds: [], id: 'c1', name: '1A', schoolYear: 2026, short: '1A' },
    { classroomIds: [], id: 'c2', name: '1B', schoolYear: 2026, short: '1B' },
  ],
  divisions: [{ cohortId: 'c1', id: 'd1', name: 'English', order: 1 }],
  groups: [
    {
      cohortId: 'c1',
      divisionId: 'd1',
      entireClass: false,
      id: 'g1',
      name: 'Group 1',
      order: 1,
      studentCount: 10,
    },
  ],
  requirements: [
    requirement('r1', ['c1'], [1, 1, 1]),
    requirement('r2', ['c1', 'c2'], [2]),
    requirement('r3', ['c1'], [2], ['g1']),
  ],
  schoolYear: 2026,
  subjects: [{ id: 's1', name: 'Math', short: 'M' }],
} as unknown as GridData;

describe('lesson grid helpers', () => {
  test('builds whole, joined and divided parts in every cell', () => {
    const cells = buildCells(grid);
    const c1 = cells.get(cellKey('s1', 'c1'));
    const c2 = cells.get(cellKey('s1', 'c2'));
    expect(c1?.parts).toHaveLength(3);
    expect(c2?.parts).toHaveLength(1);
    expect(c2?.parts[0]?.cohortIds).toEqual(['c1', 'c2']);
  });

  test('totals count joined lessons once per subject and once per class', () => {
    const cells = buildCells(grid);
    expect(cohortTotal(cells, 'c1')).toBe(7);
    expect(cohortTotal(cells, 'c2')).toBe(2);
    expect(subjectTotal(cells, 's1')).toBe(7);
    expect(cellCount(cells.get(cellKey('s1', 'c1')))).toBe(7);
  });

  test('a requirement split into two groups keeps distinct part keys', () => {
    const splitGrid = {
      ...grid,
      groups: [
        ...grid.groups,
        {
          cohortId: 'c1',
          divisionId: 'd1',
          entireClass: false,
          id: 'g2',
          name: 'Group 2',
          order: 2,
          studentCount: 10,
        },
      ],
      requirements: [requirement('r4', ['c1'], [1], ['g1', 'g2'])],
    } as unknown as GridData;
    const parts = buildCells(splitGrid).get(cellKey('s1', 'c1'))?.parts ?? [];
    expect(parts).toHaveLength(2);
    expect(new Set(parts.map(partKey)).size).toBe(2);
  });

  test('teacher strip colour is deterministic per short name', () => {
    expect(teacherColor('A')).toBe(teacherColor('A'));
    expect(teacherColor('A')).not.toBe(teacherColor('B'));
  });
});
