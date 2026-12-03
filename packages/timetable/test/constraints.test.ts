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
} from './helpers';

type Scope = Partial<Pick<Constraint, 'scopeType' | 'scopeIds' | 'strict'>>;

function check(
  kind: ConstraintKind,
  params: Record<string, unknown>,
  scope: Scope,
  model: ReturnType<typeof mini>
) {
  const withRule = mini({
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
    timeOff: model.timeOff,
    constraints: [...model.constraints, c(kind, params, scope)],
  });
  return evaluate(withRule).find((item) => item.code === kind);
}

const base = (req = requirement(), extra: Parameters<typeof mini>[0] = {}) =>
  mini({ requirements: [req], ...extra });

const classScope: Scope = { scopeType: 'class', scopeIds: [COHORT.a] };
const subjectScope: Scope = { scopeType: 'subject', scopeIds: [SUBJECT.math] };
const teacherScope: Scope = { scopeType: 'teacher', scopeIds: [TEACHER.one] };
const roomScope: Scope = { scopeType: 'room', scopeIds: [ROOM.one] };
const lessonScope: Scope = { scopeType: 'lesson', scopeIds: ['req-1'] };
const schoolScope: Scope = { scopeType: 'school', scopeIds: [] };

describe('teacher constraints', () => {
  test('teacher.maxPerDay', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
    });
    expect(
      check('teacher.maxPerDay', { max: 1 }, teacherScope, model)
    ).toBeDefined();
  });

  test('teacher.maxPerWeek', () => {
    const req = requirement({ weekDefinitionId: 'week-a' });
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.tue, PERIOD.p1),
      ],
    });
    expect(
      check('teacher.maxPerWeek', { max: 1 }, teacherScope, model)
    ).toBeDefined();
  });

  test('teacher.maxConsecutive', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
        card('c3', req, DAY.mon, PERIOD.p3),
      ],
    });
    expect(
      check('teacher.maxConsecutive', { max: 2 }, teacherScope, model)
    ).toBeDefined();
  });

  test('teacher.maxDaysPerWeek', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.tue, PERIOD.p1),
      ],
    });
    expect(
      check('teacher.maxDaysPerWeek', { max: 1 }, teacherScope, model)
    ).toBeDefined();
  });

  test('teacher.maxWindowsPerDay', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p3),
      ],
    });
    expect(
      check('teacher.maxWindowsPerDay', { max: 0 }, teacherScope, model)
    ).toBeDefined();
  });

  test('teacher.firstPeriodMax', () => {
    const req = requirement();
    const model = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p3)],
    });
    expect(
      check('teacher.firstPeriodMax', { period: 1 }, teacherScope, model)
    ).toBeDefined();
  });

  test('teacher.lastPeriodMax', () => {
    const req = requirement();
    const model = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p3)],
    });
    expect(
      check('teacher.lastPeriodMax', { period: 2 }, teacherScope, model)
    ).toBeDefined();
  });

  test('teacher.minFreePerPeriod', () => {
    const req = requirement();
    const model = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    expect(
      check('teacher.minFreePerPeriod', { min: 2 }, schoolScope, model)
    ).toBeDefined();
  });
});

describe('class constraints', () => {
  test('class.educationBlock outside the window', () => {
    const req = requirement();
    const model = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p4)],
    });
    expect(
      check(
        'class.educationBlock',
        { earliest: 1, latest: 2, minPerDay: 0, maxPerDay: 7 },
        classScope,
        model
      )
    ).toBeDefined();
  });

  test('class.maxPerDay', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
    });
    expect(
      check('class.maxPerDay', { max: 1 }, classScope, model)
    ).toBeDefined();
  });

  test('class.maxGapsPerDay', () => {
    const req = requirement({ blockLengths: [1, 1] });
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p3),
      ],
    });
    expect(
      check('class.maxGapsPerDay', { max: 0 }, classScope, model)
    ).toBeDefined();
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
    expect(
      check('class.groupsStartTogether', {}, classScope, model)
    ).toBeDefined();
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
    expect(
      check('class.groupsEndTogether', {}, classScope, model)
    ).toBeDefined();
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
    expect(
      check('subject.maxPerDay', { max: 1 }, subjectScope, model)
    ).toBeDefined();
  });

  test('subject.spreadOverWeek', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.tue, PERIOD.p1),
      ],
    });
    expect(
      check('subject.spreadOverWeek', { minDayGap: 3 }, subjectScope, model)
    ).toBeDefined();
  });

  test('subject.notOnConsecutiveDays', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.tue, PERIOD.p1),
      ],
    });
    expect(
      check('subject.notOnConsecutiveDays', {}, subjectScope, model)
    ).toBeDefined();
  });

  test('subject.forbiddenDays', () => {
    const req = requirement();
    const model = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    expect(
      check('subject.forbiddenDays', { dayIds: [DAY.mon] }, subjectScope, model)
    ).toBeDefined();
  });

  test('subject.timeWindow', () => {
    const req = requirement();
    const model = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    expect(
      check('subject.timeWindow', { first: 2, last: 4 }, subjectScope, model)
    ).toBeDefined();
  });

  test('subject.notAfterSubject', () => {
    const math = requirement({ id: 'r1' });
    const physics = requirement({ id: 'r2', subjectId: SUBJECT.physics });
    const model = mini({
      requirements: [math, physics],
      placements: [
        card('c1', math, DAY.mon, PERIOD.p2),
        card('c2', physics, DAY.mon, PERIOD.p1),
      ],
    });
    expect(
      check(
        'subject.notAfterSubject',
        { otherSubjectId: SUBJECT.physics },
        subjectScope,
        model
      )
    ).toBeDefined();
  });

  test('subject.notSameDayAs', () => {
    const math = requirement({ id: 'r1' });
    const physics = requirement({ id: 'r2', subjectId: SUBJECT.physics });
    const model = mini({
      requirements: [math, physics],
      placements: [
        card('c1', math, DAY.mon, PERIOD.p1),
        card('c2', physics, DAY.mon, PERIOD.p2),
      ],
    });
    expect(
      check(
        'subject.notSameDayAs',
        { otherSubjectId: SUBJECT.physics },
        subjectScope,
        model
      )
    ).toBeDefined();
  });

  test('subject.parallelWith', () => {
    const math = requirement({ id: 'r1' });
    const physics = requirement({ id: 'r2', subjectId: SUBJECT.physics });
    const model = mini({
      requirements: [math, physics],
      placements: [
        card('c1', math, DAY.mon, PERIOD.p1),
        card('c2', physics, DAY.mon, PERIOD.p2),
      ],
    });
    expect(
      check(
        'subject.parallelWith',
        { otherSubjectId: SUBJECT.physics },
        subjectScope,
        model
      )
    ).toBeDefined();
  });

  test('subject.samePeriodAcrossClasses', () => {
    const a = requirement({ id: 'r1', cohortIds: [COHORT.a] });
    const b = requirement({ id: 'r2', cohortIds: [COHORT.b] });
    const model = mini({
      requirements: [a, b],
      placements: [
        card('c1', a, DAY.mon, PERIOD.p1),
        card('c2', b, DAY.mon, PERIOD.p2),
      ],
    });
    expect(
      check(
        'subject.samePeriodAcrossClasses',
        { cohortIds: [COHORT.a, COHORT.b] },
        subjectScope,
        model
      )
    ).toBeDefined();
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
    expect(
      check('subject.blockNotOverBreak', {}, subjectScope, model)
    ).toBeDefined();
  });

  test('subject.maxInArea', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
    });
    expect(
      check(
        'subject.maxInArea',
        { dayIds: [DAY.mon], first: 1, last: 3, max: 1 },
        subjectScope,
        model
      )
    ).toBeDefined();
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
    expect(
      check('room.maxDaysPerWeek', { max: 1 }, roomScope, model)
    ).toBeDefined();
  });

  test('room.minCapacity', () => {
    const req = requirement({ groupIds: [GROUP.whole] });
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1, { classroomIds: [ROOM.two] }),
      ],
    });
    expect(
      check(
        'room.minCapacity',
        { capacity: 20 },
        { scopeType: 'room', scopeIds: [ROOM.two] },
        model
      )
    ).toBeDefined();
  });

  test('building.maxPerDay', () => {
    const req = requirement({ blockLengths: [1, 1] });
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1, { classroomIds: [ROOM.one] }),
        card('c2', req, DAY.mon, PERIOD.p2, { classroomIds: [ROOM.two] }),
      ],
    });
    expect(
      check('building.maxPerDay', { max: 1 }, classScope, model)
    ).toBeDefined();
  });

  test('building.maxTransfersPerDay', () => {
    const req = requirement({ blockLengths: [1, 1] });
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1, { classroomIds: [ROOM.one] }),
        card('c2', req, DAY.mon, PERIOD.p2, { classroomIds: [ROOM.two] }),
      ],
    });
    expect(
      check('building.maxTransfersPerDay', { max: 0 }, classScope, model)
    ).toBeDefined();
  });
});

describe('lesson constraints', () => {
  test('lesson.forbiddenDays', () => {
    const req = requirement();
    const model = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    expect(
      check('lesson.forbiddenDays', { dayIds: [DAY.mon] }, lessonScope, model)
    ).toBeDefined();
  });

  test('lesson.sameRoomPerWeek', () => {
    const req = requirement({ blockLengths: [1, 1] });
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1, { classroomIds: [ROOM.one] }),
        card('c2', req, DAY.tue, PERIOD.p1, { classroomIds: [ROOM.two] }),
      ],
    });
    expect(
      check('lesson.sameRoomPerWeek', {}, lessonScope, model)
    ).toBeDefined();
  });
});

describe('strictness', () => {
  test('strict turns the same rule hard', () => {
    const req = requirement();
    const model = base(req, {
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
    });
    const item = check(
      'class.maxPerDay',
      { max: 1 },
      { ...classScope, strict: true },
      model
    );
    expect(item?.severity).toBe('hard');
  });

  test('a corrected schedule has no violation', () => {
    const req = requirement();
    const model = base(req, {
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    expect(
      check('class.maxPerDay', { max: 1 }, classScope, model)
    ).toBeUndefined();
  });
});
