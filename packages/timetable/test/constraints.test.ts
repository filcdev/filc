import { describe, expect, test } from 'bun:test';

import { evaluate } from '../src/evaluate';
import type { Constraint, ConstraintKind } from '../src/types';
import {
  card,
  COHORT,
  constraint as c,
  DAY,
  GROUP,
  mini,
  PERIOD,
  PERIODS,
  requirement,
  ROOM,
  SUBJECT,
  TEACHER,
  WEEK,
} from './helpers';

type Scope = Partial<Pick<Constraint, 'scopeType' | 'scopeIds' | 'strict'>>;

const classScope: Scope = { scopeType: 'class', scopeIds: [COHORT.a] };
const subjectScope: Scope = { scopeType: 'subject', scopeIds: [SUBJECT.math] };
const teacherScope: Scope = { scopeType: 'teacher', scopeIds: [TEACHER.one] };
const roomOneScope: Scope = { scopeType: 'room', scopeIds: [ROOM.one] };
const roomTwoScope: Scope = { scopeType: 'room', scopeIds: [ROOM.two] };
const lessonScope: Scope = { scopeType: 'lesson', scopeIds: ['req-1'] };
const schoolScope: Scope = { scopeType: 'school', scopeIds: [] };

const base = (req = requirement(), extra: Parameters<typeof mini>[0] = {}) =>
  mini({ requirements: [req], ...extra });

function withRule(
  model: ReturnType<typeof mini>,
  kind: ConstraintKind,
  params: Record<string, unknown>,
  scope: Scope,
  strict: boolean
) {
  return mini({
    cohorts: [...model.cohorts.values()],
    divisions: [...model.divisions.values()],
    groups: [...model.groups.values()],
    teachers: [...model.teachers.values()],
    subjects: [...model.subjects.values()],
    classrooms: [...model.classrooms.values()],
    classroomTypes: [...model.classroomTypes.values()],
    days: [...model.days],
    periods: [...model.periods],
    weeks: [...model.weeks.values()],
    requirements: [...model.requirements.values()],
    placements: [...model.placements],
    settings: { longBreakMinutes: model.longBreakMinutes },
    timeOff: model.timeOff,
    constraints: [...model.constraints, c(kind, params, { ...scope, strict })],
  });
}

const ofKind = (model: ReturnType<typeof mini>, kind: ConstraintKind) =>
  evaluate(model).filter((item) => item.code === kind);

/** `testing.md`'s template: one violation + params, both severities, corrected → none. */
function expectRule(
  kind: ConstraintKind,
  params: Record<string, unknown>,
  scope: Scope,
  violating: ReturnType<typeof mini>,
  corrected: ReturnType<typeof mini>,
  expected: Record<string, string | number>
) {
  const soft = ofKind(withRule(violating, kind, params, scope, false), kind);
  expect(soft).toHaveLength(1);
  expect(soft[0]?.params).toEqual(expected);
  expect(soft[0]?.severity).toBe('soft');

  const hard = ofKind(withRule(violating, kind, params, scope, true), kind);
  expect(hard).toHaveLength(1);
  expect(hard[0]?.severity).toBe('hard');

  expect(ofKind(withRule(corrected, kind, params, scope, true), kind)).toEqual(
    []
  );
}

describe('teacher constraints', () => {
  test('teacher.maxPerDay', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
    });
    const corrected = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    expectRule(
      'teacher.maxPerDay',
      { max: 1 },
      teacherScope,
      model,
      corrected,
      { teacherName: 'Tanár Anna', day: 'Hétfő', count: 2, max: 1 }
    );
  });

  test('teacher.maxPerWeek', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.tue, PERIOD.p1),
      ],
    });
    const corrected = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    expectRule(
      'teacher.maxPerWeek',
      { max: 1 },
      teacherScope,
      model,
      corrected,
      { teacherName: 'Tanár Anna', count: 2, max: 1 }
    );
  });

  test('teacher.maxConsecutive', () => {
    const req = requirement({ blockLengths: [1, 1, 1] });
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
        card('c3', req, DAY.mon, PERIOD.p3),
      ],
    });
    const corrected = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
        card('c3', req, DAY.tue, PERIOD.p1),
      ],
    });
    expectRule(
      'teacher.maxConsecutive',
      { max: 2 },
      teacherScope,
      model,
      corrected,
      {
        teacherName: 'Tanár Anna',
        day: 'Hétfő',
        length: 3,
        max: 2,
        firstPeriod: 1,
      }
    );
  });

  test('teacher.maxDaysPerWeek', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.tue, PERIOD.p1),
      ],
    });
    const corrected = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    expectRule(
      'teacher.maxDaysPerWeek',
      { max: 1 },
      teacherScope,
      model,
      corrected,
      { teacherName: 'Tanár Anna', days: 2, max: 1 }
    );
  });

  test('teacher.maxWindowsPerDay', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p3),
      ],
    });
    const corrected = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
    });
    expectRule(
      'teacher.maxWindowsPerDay',
      { max: 0 },
      teacherScope,
      model,
      corrected,
      { teacherName: 'Tanár Anna', day: 'Hétfő', windows: 1, max: 0 }
    );
  });

  test('teacher.firstPeriodMax', () => {
    const req = requirement();
    const model = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p3)],
    });
    const corrected = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    expectRule(
      'teacher.firstPeriodMax',
      { period: 1 },
      teacherScope,
      model,
      corrected,
      { teacherName: 'Tanár Anna', day: 'Hétfő', firstPeriod: 3, max: 1 }
    );
  });

  test('teacher.lastPeriodMax', () => {
    const req = requirement();
    const model = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p3)],
    });
    const corrected = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p2)],
    });
    expectRule(
      'teacher.lastPeriodMax',
      { period: 2 },
      teacherScope,
      model,
      corrected,
      { teacherName: 'Tanár Anna', day: 'Hétfő', lastPeriod: 3, max: 2 }
    );
  });

  test('teacher.minFreePerPeriod', () => {
    const req = requirement();
    const model = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    const corrected = base(req, { placements: [] });
    expectRule(
      'teacher.minFreePerPeriod',
      { min: 2 },
      schoolScope,
      model,
      corrected,
      { day: 'Hétfő', period: 1, free: 1, min: 2 }
    );
  });
});

describe('class constraints', () => {
  test('class.educationBlock outside the window', () => {
    const req = requirement();
    const model = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p4)],
    });
    const corrected = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p2)],
    });
    expectRule(
      'class.educationBlock',
      { earliest: 1, latest: 2, minPerDay: 0, maxPerDay: 7 },
      classScope,
      model,
      corrected,
      {
        cohortName: '9.A',
        day: 'Hétfő',
        reason: 'outside',
        firstPeriod: 4,
        lastPeriod: 4,
      }
    );
  });

  test('class.educationBlock auto-derived too-many', () => {
    const req = requirement({ blockLengths: [1, 1, 1, 1, 1, 1] });
    const model = mini({
      requirements: [req],
      placements: PERIODS.slice(0, 6).map((period) =>
        card(`c-${period.id}`, req, DAY.mon, period.id)
      ),
    });
    const items = ofKind(model, 'class.educationBlock');
    expect(items.some((item) => item.params.reason === 'too-many')).toBe(true);
  });

  test('class.maxPerDay', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
    });
    const corrected = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    expectRule('class.maxPerDay', { max: 1 }, classScope, model, corrected, {
      cohortName: '9.A',
      day: 'Hétfő',
      count: 2,
      max: 1,
    });
  });

  test('class.maxGapsPerDay', () => {
    const req = requirement({ blockLengths: [1, 1] });
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p3),
      ],
    });
    const corrected = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
    });
    expectRule(
      'class.maxGapsPerDay',
      { max: 0 },
      classScope,
      model,
      corrected,
      { cohortName: '9.A', day: 'Hétfő', gaps: 1, max: 0 }
    );
  });

  test('class.groupsStartTogether', () => {
    const first = requirement({ id: 'r1', groupIds: [GROUP.one] });
    const second = requirement({ id: 'r2', groupIds: [GROUP.two] });
    const model = mini({
      requirements: [first, second],
      placements: [
        card('c1', first, DAY.mon, PERIOD.p1),
        card('c2', second, DAY.mon, PERIOD.p2),
      ],
    });
    const corrected = mini({
      requirements: [first, second],
      placements: [
        card('c1', first, DAY.mon, PERIOD.p1),
        card('c2', second, DAY.mon, PERIOD.p1),
      ],
    });
    expectRule('class.groupsStartTogether', {}, classScope, model, corrected, {
      cohortName: '9.A',
      divisionName: '1. csoport',
      day: 'Hétfő',
    });
  });

  test('class.groupsEndTogether', () => {
    const first = requirement({
      id: 'r1',
      groupIds: [GROUP.one],
      blockLengths: [1, 1],
    });
    const second = requirement({ id: 'r2', groupIds: [GROUP.two] });
    const model = mini({
      requirements: [first, second],
      placements: [
        card('c1', first, DAY.mon, PERIOD.p1),
        card('c2', first, DAY.mon, PERIOD.p2),
        card('c3', second, DAY.mon, PERIOD.p1),
      ],
    });
    const corrected = mini({
      requirements: [first, second],
      placements: [
        card('c1', first, DAY.mon, PERIOD.p1),
        card('c2', first, DAY.mon, PERIOD.p2),
        card('c3', second, DAY.mon, PERIOD.p2),
      ],
    });
    expectRule('class.groupsEndTogether', {}, classScope, model, corrected, {
      cohortName: '9.A',
      divisionName: '1. csoport',
      day: 'Hétfő',
    });
  });
});

describe('subject constraints', () => {
  test('subject.maxPerDay', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
    });
    const corrected = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    expectRule(
      'subject.maxPerDay',
      { max: 1 },
      subjectScope,
      model,
      corrected,
      {
        cohortName: '9.A',
        subjectName: 'Matematika',
        day: 'Hétfő',
        count: 2,
        max: 1,
      }
    );
  });

  test('subject.spreadOverWeek', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.tue, PERIOD.p1),
      ],
    });
    const corrected = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.thu, PERIOD.p1),
      ],
    });
    expectRule(
      'subject.spreadOverWeek',
      { minDayGap: 3 },
      subjectScope,
      model,
      corrected,
      {
        cohortName: '9.A',
        subjectName: 'Matematika',
        day1: 'Hétfő',
        day2: 'Kedd',
        minDayGap: 3,
      }
    );
  });

  test('subject.notOnConsecutiveDays', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.tue, PERIOD.p1),
      ],
    });
    const corrected = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.wed, PERIOD.p1),
      ],
    });
    expectRule(
      'subject.notOnConsecutiveDays',
      {},
      subjectScope,
      model,
      corrected,
      {
        cohortName: '9.A',
        subjectName: 'Matematika',
        day1: 'Hétfő',
        day2: 'Kedd',
        minDayGap: 2,
      }
    );

    expect(
      ofKind(
        withRule(
          model,
          'subject.spreadOverWeek',
          { minDayGap: 2 },
          subjectScope,
          true
        ),
        'subject.spreadOverWeek'
      ).map((item) => item.params)
    ).toEqual(
      ofKind(
        withRule(model, 'subject.notOnConsecutiveDays', {}, subjectScope, true),
        'subject.notOnConsecutiveDays'
      ).map((item) => item.params)
    );
  });

  test('subject.forbiddenDays', () => {
    const req = requirement();
    const model = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    const corrected = base(req, {
      placements: [card('c1', req, DAY.tue, PERIOD.p1)],
    });
    expectRule(
      'subject.forbiddenDays',
      { dayIds: [DAY.mon] },
      subjectScope,
      model,
      corrected,
      { cohortName: '9.A', subjectName: 'Matematika', day: 'Hétfő' }
    );
  });

  test('subject.timeWindow', () => {
    const req = requirement();
    const model = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    const corrected = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p2)],
    });
    expectRule(
      'subject.timeWindow',
      { first: 2, last: 4 },
      subjectScope,
      model,
      corrected,
      {
        cohortName: '9.A',
        subjectName: 'Matematika',
        day: 'Hétfő',
        period: 1,
        first: 2,
        last: 4,
      }
    );
  });

  test('subject.notAfterSubject', () => {
    const math = requirement({ id: 'r1' });
    const physics = requirement({
      id: 'r2',
      subjectId: SUBJECT.physics,
      teacherIds: [TEACHER.two],
    });
    const model = mini({
      requirements: [math, physics],
      placements: [
        card('c1', math, DAY.mon, PERIOD.p2),
        card('c2', physics, DAY.mon, PERIOD.p1),
      ],
    });
    const corrected = mini({
      requirements: [math, physics],
      placements: [
        card('c1', math, DAY.mon, PERIOD.p3),
        card('c2', physics, DAY.mon, PERIOD.p1),
      ],
    });
    expectRule(
      'subject.notAfterSubject',
      { otherSubjectId: SUBJECT.physics },
      subjectScope,
      model,
      corrected,
      {
        cohortName: '9.A',
        subjectName: 'Matematika',
        otherSubjectName: 'Fizika',
        day: 'Hétfő',
        period: 2,
      }
    );
  });

  test('subject.notSameDayAs', () => {
    const math = requirement({ id: 'r1' });
    const physics = requirement({
      id: 'r2',
      subjectId: SUBJECT.physics,
      teacherIds: [TEACHER.two],
    });
    const model = mini({
      requirements: [math, physics],
      placements: [
        card('c1', math, DAY.mon, PERIOD.p1),
        card('c2', physics, DAY.mon, PERIOD.p2),
      ],
    });
    const corrected = mini({
      requirements: [math, physics],
      placements: [
        card('c1', math, DAY.mon, PERIOD.p1),
        card('c2', physics, DAY.tue, PERIOD.p2),
      ],
    });
    expectRule(
      'subject.notSameDayAs',
      { otherSubjectId: SUBJECT.physics },
      subjectScope,
      model,
      corrected,
      {
        cohortName: '9.A',
        subjectName: 'Matematika',
        otherSubjectName: 'Fizika',
        day: 'Hétfő',
      }
    );
  });

  test('subject.parallelWith', () => {
    const math = requirement({ id: 'r1', blockLengths: [1, 1] });
    const physics = requirement({
      id: 'r2',
      subjectId: SUBJECT.physics,
      teacherIds: [TEACHER.two],
      blockLengths: [1],
    });
    const model = mini({
      requirements: [math, physics],
      placements: [
        card('c1', math, DAY.mon, PERIOD.p1),
        card('c2', math, DAY.mon, PERIOD.p2),
        card('c3', physics, DAY.mon, PERIOD.p1),
      ],
    });
    const corrected = mini({
      requirements: [math, physics],
      placements: [
        card('c1', math, DAY.mon, PERIOD.p1),
        card('c2', math, DAY.mon, PERIOD.p2),
        card('c3', physics, DAY.mon, PERIOD.p1),
        card('c4', physics, DAY.mon, PERIOD.p2),
      ],
    });
    expectRule(
      'subject.parallelWith',
      { otherSubjectId: SUBJECT.physics },
      subjectScope,
      model,
      corrected,
      {
        cohortName: '9.A',
        day: 'Hétfő',
        period: 2,
        missing: 'other',
      }
    );
  });

  test('subject.samePeriodAcrossClasses', () => {
    const a = requirement({ id: 'r1', cohortIds: [COHORT.a] });
    const b = requirement({
      id: 'r2',
      cohortIds: [COHORT.b],
      teacherIds: [TEACHER.two],
      blockLengths: [1, 1],
    });
    const model = mini({
      requirements: [a, b],
      placements: [
        card('c1', a, DAY.mon, PERIOD.p1),
        card('c2', b, DAY.mon, PERIOD.p1),
        card('c3', b, DAY.mon, PERIOD.p2),
      ],
    });
    const corrected = mini({
      requirements: [a, b],
      placements: [
        card('c1', a, DAY.mon, PERIOD.p1),
        card('c2', b, DAY.mon, PERIOD.p1),
      ],
    });
    expectRule(
      'subject.samePeriodAcrossClasses',
      { cohortIds: [COHORT.a, COHORT.b] },
      subjectScope,
      model,
      corrected,
      {
        day: 'Hétfő',
        period: 2,
        cohortName: '9.A',
        referenceCohortName: '9.B',
      }
    );
  });

  test('subject.blockNotOverBreak', () => {
    const periods = PERIODS.map((period) =>
      period.id === PERIOD.p2 ? { ...period, startTime: '09:15' } : period
    );
    const req = requirement({ blockLengths: [1, 1] });
    const model = mini({
      periods,
      requirements: [req],
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
    });
    const corrected = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
    });
    expectRule(
      'subject.blockNotOverBreak',
      {},
      subjectScope,
      model,
      corrected,
      {
        subjectName: 'Matematika',
        day: 'Hétfő',
        firstPeriod: 1,
        breakAfterPeriod: 1,
        breakMinutes: 30,
      }
    );
  });

  test('subject.blockNotOverBreak reads the configured long break', () => {
    const periods = PERIODS.map((period) =>
      period.id === PERIOD.p2 ? { ...period, startTime: '09:05' } : period
    );
    const req = requirement({ blockLengths: [1, 1] });
    const model = mini({
      periods,
      requirements: [req],
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
    });
    const defaults = ofKind(
      withRule(model, 'subject.blockNotOverBreak', {}, subjectScope, true),
      'subject.blockNotOverBreak'
    );
    // 08:45 → 09:05 is 20 minutes: over the default 15, under a 25-minute setting.
    expect(defaults).toHaveLength(1);
    expect(defaults[0]?.params.breakMinutes).toBe(20);

    const raised = mini({
      periods,
      requirements: [req],
      placements: [...model.placements],
      settings: { longBreakMinutes: 25 },
    });
    expect(
      ofKind(
        withRule(raised, 'subject.blockNotOverBreak', {}, subjectScope, true),
        'subject.blockNotOverBreak'
      )
    ).toEqual([]);
  });

  test('subject.maxInArea', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
    });
    const corrected = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    expectRule(
      'subject.maxInArea',
      { dayIds: [DAY.mon], first: 1, last: 3, max: 1 },
      subjectScope,
      model,
      corrected,
      { cohortName: '9.A', subjectName: 'Matematika', count: 2, max: 1 }
    );
  });
});

describe('room and building constraints', () => {
  test('room.maxDaysPerWeek', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1, { classroomIds: [ROOM.one] }),
        card('c2', req, DAY.tue, PERIOD.p1, { classroomIds: [ROOM.one] }),
      ],
    });
    const corrected = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1, { classroomIds: [ROOM.one] }),
      ],
    });
    expectRule(
      'room.maxDaysPerWeek',
      { max: 1 },
      roomOneScope,
      model,
      corrected,
      { classroomName: '101', days: 2, max: 1 }
    );
  });

  test('room.minCapacity', () => {
    const req = requirement({ groupIds: [GROUP.whole] });
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1, { classroomIds: [ROOM.two] }),
      ],
    });
    const noGroups = requirement({ groupIds: [] });
    const corrected = base(noGroups, {
      placements: [
        card('c1', noGroups, DAY.mon, PERIOD.p1, {
          classroomIds: [ROOM.two],
        }),
      ],
    });
    expectRule(
      'room.minCapacity',
      { capacity: 20 },
      roomTwoScope,
      model,
      corrected,
      { classroomName: '201', capacity: 20, students: 30 }
    );
  });

  test('building.maxPerDay', () => {
    const req = requirement({ blockLengths: [1, 1] });
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1, { classroomIds: [ROOM.one] }),
        card('c2', req, DAY.mon, PERIOD.p2, { classroomIds: [ROOM.two] }),
      ],
    });
    const corrected = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1, { classroomIds: [ROOM.one] }),
        card('c2', req, DAY.mon, PERIOD.p2, { classroomIds: [ROOM.one] }),
      ],
    });
    expectRule('building.maxPerDay', { max: 1 }, classScope, model, corrected, {
      name: '9.A',
      day: 'Hétfő',
      buildings: 2,
      max: 1,
    });
  });

  test('building.maxTransfersPerDay', () => {
    const req = requirement({ blockLengths: [1, 1] });
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1, { classroomIds: [ROOM.one] }),
        card('c2', req, DAY.mon, PERIOD.p2, { classroomIds: [ROOM.two] }),
      ],
    });
    const corrected = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1, { classroomIds: [ROOM.one] }),
        card('c2', req, DAY.mon, PERIOD.p2, { classroomIds: [ROOM.one] }),
      ],
    });
    expectRule(
      'building.maxTransfersPerDay',
      { max: 0 },
      classScope,
      model,
      corrected,
      { name: '9.A', day: 'Hétfő', transfers: 1, max: 0 }
    );
  });
});

describe('lesson constraints', () => {
  test('lesson.forbiddenDays', () => {
    const req = requirement();
    const model = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    const corrected = base(req, {
      placements: [card('c1', req, DAY.tue, PERIOD.p1)],
    });
    expectRule(
      'lesson.forbiddenDays',
      { dayIds: [DAY.mon] },
      lessonScope,
      model,
      corrected,
      { subjectName: 'Matematika', day: 'Hétfő' }
    );
  });

  test('lesson.sameRoomPerWeek', () => {
    const req = requirement({ blockLengths: [1, 1] });
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1, { classroomIds: [ROOM.one] }),
        card('c2', req, DAY.tue, PERIOD.p1, { classroomIds: [ROOM.two] }),
      ],
    });
    const corrected = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1, { classroomIds: [ROOM.one] }),
        card('c2', req, DAY.tue, PERIOD.p1, { classroomIds: [ROOM.one] }),
      ],
    });
    expectRule('lesson.sameRoomPerWeek', {}, lessonScope, model, corrected, {
      subjectName: 'Matematika',
      rooms: '101, 201',
    });
  });
});

describe('week-scoped relations', () => {
  test('subject.forbiddenDays only applies to its own week', () => {
    const req = requirement({
      blockLengths: [1],
      weekDefinitionId: WEEK.b,
    });
    const model = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
      constraints: [
        c(
          'subject.forbiddenDays',
          { dayIds: [DAY.mon] },
          {
            scopeIds: [SUBJECT.math],
            scopeType: 'subject',
            strict: true,
            weekDefinitionId: WEEK.a,
          }
        ),
      ],
    });
    expect(ofKind(model, 'subject.forbiddenDays')).toHaveLength(0);
  });

  test('teacher.maxPerDay counts only its own week', () => {
    const req = requirement({
      blockLengths: [2],
      weekDefinitionId: WEEK.a,
    });
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
      constraints: [
        c(
          'teacher.maxPerDay',
          { max: 1 },
          {
            scopeIds: [TEACHER.one],
            scopeType: 'teacher',
            strict: true,
            weekDefinitionId: WEEK.b,
          }
        ),
      ],
    });
    expect(ofKind(model, 'teacher.maxPerDay')).toHaveLength(0);
  });
});
