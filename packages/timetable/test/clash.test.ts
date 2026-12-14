import { describe, expect, test } from 'bun:test';

import { evaluate } from '../src/evaluate';
import {
  card,
  COHORT,
  DAY,
  DIVISION,
  GROUP,
  mini,
  PERIOD,
  requirement,
  ROOM,
  SUBJECT,
  TEACHER,
} from './helpers';

const clashes = (model: ReturnType<typeof mini>, code: string) =>
  evaluate(model).filter((item) => item.code === code);

describe('clash.teacher', () => {
  test('two cards of one teacher in one slot clash', () => {
    const first = requirement({ id: 'r1' });
    const second = requirement({ id: 'r2', cohortIds: [COHORT.b] });
    const model = mini({
      requirements: [first, second],
      placements: [
        card('c1', first, DAY.mon, PERIOD.p1),
        card('c2', second, DAY.mon, PERIOD.p1),
      ],
    });
    const found = clashes(model, 'clash.teacher');
    expect(found).toHaveLength(1);
    expect(found[0]?.params.teacherId).toBe(TEACHER.one);
    expect(found[0]?.placementIds).toEqual(['c1', 'c2']);
    expect(found[0]?.severity).toBe('hard');
  });

  test('non-overlapping weeks do not clash', () => {
    const first = requirement({ id: 'r1', weekDefinitionId: 'week-a' });
    const second = requirement({
      id: 'r2',
      cohortIds: [COHORT.b],
      weekDefinitionId: 'week-b',
    });
    const model = mini({
      requirements: [first, second],
      placements: [
        card('c1', first, DAY.mon, PERIOD.p1),
        card('c2', second, DAY.mon, PERIOD.p1),
      ],
    });
    expect(clashes(model, 'clash.teacher')).toHaveLength(0);
  });

  test('supervising two groups of one class and subject is not a clash', () => {
    // Two lab halves of one class with the same teacher and subject: the aSc
    // export models room supervision this way.
    const first = requirement({ id: 'r1', groupIds: [GROUP.one] });
    const second = requirement({ id: 'r2', groupIds: [GROUP.two] });
    const model = mini({
      requirements: [first, second],
      placements: [
        card('c1', first, DAY.mon, PERIOD.p1),
        card('c2', second, DAY.mon, PERIOD.p1),
      ],
    });
    expect(clashes(model, 'clash.teacher')).toHaveLength(0);
  });
});

describe('clash.room', () => {
  test('two cards in one room clash', () => {
    const first = requirement({ id: 'r1' });
    const second = requirement({ id: 'r2', cohortIds: [COHORT.b] });
    const model = mini({
      requirements: [first, second],
      placements: [
        card('c1', first, DAY.mon, PERIOD.p1, { classroomIds: [ROOM.one] }),
        card('c2', second, DAY.mon, PERIOD.p1, { classroomIds: [ROOM.one] }),
      ],
    });
    const found = clashes(model, 'clash.room');
    expect(found).toHaveLength(1);
    expect(found[0]?.params.classroomId).toBe(ROOM.one);
  });
});

describe('clash.cohort', () => {
  const split = (groupsA: string[], groupsB: string[], cohort = COHORT.a) => {
    const first = requirement({ id: 'r1', groupIds: groupsA });
    const second = requirement({ id: 'r2', groupIds: groupsB });
    return mini({
      requirements: [first, second],
      placements: [
        card('c1', first, DAY.mon, PERIOD.p1),
        card('c2', second, DAY.mon, PERIOD.p1),
      ],
      cohorts: [
        {
          id: cohort,
          name: '9.A',
          short: '9A',
          schoolYear: 2024,
          classroomIds: [],
        },
      ],
    });
  };

  test('same division, different groups do not clash', () => {
    // group-1 and group-2 both live in division-1 in the fixture.
    expect(
      clashes(split([GROUP.one], [GROUP.two]), 'clash.cohort')
    ).toHaveLength(0);
  });

  test('different divisions clash', () => {
    const first = requirement({ id: 'r1', groupIds: [GROUP.one] });
    const second = requirement({ id: 'r2', groupIds: ['group-3'] });
    const model = mini({
      divisions: [
        { id: 'division-1', cohortId: COHORT.a, name: '1', order: 1 },
        { id: 'division-2', cohortId: COHORT.a, name: '2', order: 2 },
      ],
      groups: [
        {
          id: GROUP.one,
          cohortId: COHORT.a,
          divisionId: 'division-1',
          name: '1',
          order: 1,
          entireClass: false,
          studentCount: 15,
        },
        {
          id: 'group-3',
          cohortId: COHORT.a,
          divisionId: 'division-2',
          name: '3',
          order: 1,
          entireClass: false,
          studentCount: 15,
        },
      ],
      requirements: [first, second],
      placements: [
        card('c1', first, DAY.mon, PERIOD.p1),
        card('c2', second, DAY.mon, PERIOD.p1),
      ],
    });
    expect(clashes(model, 'clash.cohort')).toHaveLength(1);
  });

  test('a whole-class group clashes', () => {
    expect(
      clashes(split([GROUP.whole], [GROUP.one]), 'clash.cohort')
    ).toHaveLength(1);
  });

  test('different divisions without student counts do not clash', () => {
    const group = (id: string, divisionId: string) => ({
      id,
      cohortId: COHORT.a,
      divisionId,
      name: id,
      order: 1,
      entireClass: false,
      studentCount: 0,
    });
    const first = requirement({ id: 'r1', groupIds: [GROUP.one] });
    const second = requirement({ id: 'r2', groupIds: ['group-3'] });
    const model = mini({
      groups: [group(GROUP.one, DIVISION.one), group('group-3', DIVISION.two)],
      requirements: [first, second],
      placements: [
        card('c1', first, DAY.mon, PERIOD.p1),
        card('c2', second, DAY.mon, PERIOD.p1),
      ],
    });
    expect(clashes(model, 'clash.cohort')).toHaveLength(0);
  });

  test('cards without groups clash', () => {
    expect(clashes(split([], []), 'clash.cohort')).toHaveLength(1);
  });
});

describe('co-taught cards', () => {
  test('rows of one lesson with disjoint teachers are one placement', () => {
    const req = requirement({ id: 'r1' });
    const model = mini({
      requirements: [req],
      placements: [
        { ...card('c1', req, DAY.mon, PERIOD.p1), teacherIds: [TEACHER.one] },
        { ...card('c2', req, DAY.mon, PERIOD.p1), teacherIds: [TEACHER.two] },
      ],
    });
    expect(model.placements).toHaveLength(1);
    expect(model.placements[0]?.teacherIds).toEqual([TEACHER.one, TEACHER.two]);
    expect(clashes(model, 'clash.teacher')).toHaveLength(0);
    expect(clashes(model, 'clash.cohort')).toHaveLength(0);
  });

  test('the same teacher in two different lessons at one slot clashes', () => {
    const first = requirement({ id: 'r1', subjectId: SUBJECT.math });
    const second = requirement({ id: 'r2', subjectId: SUBJECT.physics });
    const model = mini({
      requirements: [first, second],
      placements: [
        { ...card('c1', first, DAY.mon, PERIOD.p1), teacherIds: [TEACHER.one] },
        {
          ...card('c2', second, DAY.mon, PERIOD.p1),
          teacherIds: [TEACHER.one],
        },
      ],
    });
    expect(model.placements).toHaveLength(2);
    expect(clashes(model, 'clash.teacher')).toHaveLength(1);
  });
});

describe('co-taught rows vs distinct requirements', () => {
  test('separate requirements with different teachers still clash', () => {
    const first = requirement({ id: 'r1', subjectId: SUBJECT.math });
    const second = requirement({
      cohortIds: [COHORT.b],
      id: 'r2',
      subjectId: SUBJECT.math,
    });
    const model = mini({
      cohorts: [
        {
          classroomIds: [],
          id: COHORT.a,
          name: '9.A',
          schoolYear: 2024,
          short: '9A',
        },
        {
          classroomIds: [],
          id: COHORT.b,
          name: '9.B',
          schoolYear: 2024,
          short: '9B',
        },
      ],
      placements: [
        { ...card('c1', first, DAY.mon, PERIOD.p1), teacherIds: [TEACHER.one] },
        {
          ...card('c2', second, DAY.mon, PERIOD.p1),
          teacherIds: [TEACHER.two],
        },
      ],
      requirements: [first, second],
    });
    expect(model.placements).toHaveLength(2);
  });
});
