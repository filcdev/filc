import { describe, expect, test } from 'bun:test';

import {
  canPlace,
  legalSlots,
  placementCandidates,
  suggestRooms,
} from '../src/slots';
import type { TimeOff } from '../src/types';
import {
  card,
  COHORT,
  constraint,
  DAY,
  GROUP,
  mini,
  PERIOD,
  requirement,
  ROOM,
  SUBJECT,
  TEACHER,
} from './helpers';

const rangeConstraint = constraint(
  'class.educationBlock',
  { earliest: 2, latest: 4, minPerDay: 0, maxPerDay: 7 },
  { scopeType: 'class', scopeIds: [COHORT.a] }
);

describe('legalSlots', () => {
  test('respects the class education block', () => {
    const req = requirement();
    const model = mini({ requirements: [req], constraints: [rangeConstraint] });
    const slots = legalSlots(model, req);
    expect(slots.length).toBe(5 * 3 * 2);
    for (const slot of slots) {
      const period = model.periods.find((item) => item.id === slot.periodId);
      if (!period) {
        throw new Error('unknown period');
      }
      expect([2, 3, 4]).toContain(period.period);
    }
  });

  test('excludes a forbidden teacher slot', () => {
    const req = requirement();
    const off: TimeOff[] = [
      {
        scope: 'teacher',
        scopeId: TEACHER.one,
        dayDefinitionId: DAY.mon,
        periodId: PERIOD.p1,
        weekDefinitionId: 'week-all',
        state: 'forbidden',
      },
    ];
    const model = mini({ requirements: [req], timeOff: off });
    const slots = legalSlots(model, req);
    expect(
      slots.some(
        (slot) =>
          slot.dayDefinitionId === DAY.mon && slot.periodId === PERIOD.p1
      )
    ).toBe(false);
  });

  test('only offers rooms that satisfy the rule', () => {
    const req = requirement({ minCapacity: 25 });
    const model = mini({ requirements: [req] });
    const slots = legalSlots(model, req);
    expect(slots.length).toBeGreaterThan(0);
    for (const slot of slots) {
      expect(slot.classroomIds).toEqual([ROOM.one]);
    }
  });

  test('skips slots occupied by the teacher', () => {
    const req = requirement();
    const other = requirement({ id: 'r2', cohortIds: [COHORT.b] });
    const model = mini({
      requirements: [req, other],
      placements: [card('c1', other, DAY.mon, PERIOD.p2)],
    });
    expect(
      legalSlots(model, req).some(
        (slot) =>
          slot.dayDefinitionId === DAY.mon && slot.periodId === PERIOD.p2
      )
    ).toBe(false);
  });
});

describe('legalSlots division overlap', () => {
  test('offers a slot held by a disjoint division of the same cohort', () => {
    const req = requirement({ groupIds: [GROUP.one] });
    const other = requirement({
      id: 'r2',
      groupIds: [GROUP.two],
      teacherIds: [TEACHER.two],
    });
    const model = mini({
      requirements: [req, other],
      placements: [card('c1', other, DAY.mon, PERIOD.p2)],
    });
    expect(
      legalSlots(model, req).some(
        (slot) =>
          slot.dayDefinitionId === DAY.mon && slot.periodId === PERIOD.p2
      )
    ).toBe(true);
  });
});

describe('canPlace division overlap', () => {
  test('does not report a clash for a group in the same division', () => {
    const req = requirement({ groupIds: [GROUP.one] });
    const other = requirement({
      id: 'r2',
      groupIds: [GROUP.two],
      teacherIds: [TEACHER.two],
    });
    const model = mini({
      requirements: [req, other],
      placements: [card('c1', other, DAY.mon, PERIOD.p2)],
    });
    const found = canPlace(
      model,
      {
        dayDefinitionId: DAY.mon,
        periodId: PERIOD.p2,
        weekDefinitionId: 'week-all',
        classroomIds: [],
        hardViolations: 0,
        softScore: 0,
      },
      { requirementId: req.id }
    );
    expect(found.some((item) => item.code === 'clash.cohort')).toBe(false);
  });
});

describe('canPlace', () => {
  test('a free slot produces no violation', () => {
    const req = requirement();
    const model = mini({ requirements: [req] });
    const slot = legalSlots(model, req)[0];
    if (!slot) {
      throw new Error('expected a legal slot');
    }
    expect(canPlace(model, slot, { requirementId: req.id })).toEqual([]);
  });

  test('a teacher clash is reported', () => {
    const req = requirement();
    const other = requirement({ id: 'r2', cohortIds: [COHORT.b] });
    const model = mini({
      requirements: [req, other],
      placements: [card('c1', other, DAY.mon, PERIOD.p1)],
    });
    const slot = legalSlots(model, req).find(
      (item) => item.dayDefinitionId === DAY.mon && item.periodId === PERIOD.p1
    );
    // legalSlots would not offer it; build the slot by hand.
    const candidate = slot ?? {
      dayDefinitionId: DAY.mon,
      periodId: PERIOD.p1,
      weekDefinitionId: 'week-all',
      classroomIds: [],
      hardViolations: 0,
      softScore: 0,
    };
    const found = canPlace(model, candidate, { requirementId: req.id });
    expect(found.some((item) => item.code === 'clash.teacher')).toBe(true);
  });
});

describe('suggestRooms', () => {
  test('skips a room with forbidden time-off at the slot', () => {
    const req = requirement({ minCapacity: 25 });
    const off: TimeOff[] = [
      {
        scope: 'room',
        scopeId: ROOM.one,
        dayDefinitionId: DAY.mon,
        periodId: PERIOD.p1,
        weekDefinitionId: 'week-all',
        state: 'forbidden',
      },
    ];
    const model = mini({ requirements: [req], timeOff: off });
    const slot = {
      dayDefinitionId: DAY.mon,
      periodId: PERIOD.p1,
      weekDefinitionId: 'week-all',
      classroomIds: [],
      hardViolations: 0,
      softScore: 0,
    };
    expect(suggestRooms(model, req.id, slot)).toEqual([]);
    expect(
      legalSlots(model, req).some(
        (item) =>
          item.dayDefinitionId === DAY.mon && item.periodId === PERIOD.p1
      )
    ).toBe(false);
  });

  test('returns matching rooms ordered by name', () => {
    const req = requirement({ minCapacity: 25 });
    const model = mini({ requirements: [req] });
    const rooms = suggestRooms(model, req.id, {
      dayDefinitionId: DAY.mon,
      periodId: PERIOD.p1,
      weekDefinitionId: 'week-all',
      classroomIds: [],
      hardViolations: 0,
      softScore: 0,
    });
    expect(rooms.map((room) => room.id)).toEqual([ROOM.one]);
  });
});

describe('placementCandidates', () => {
  test('lists unplaced requirements for a slot', () => {
    const math = requirement({ id: 'r1', subjectId: SUBJECT.math });
    const physics = requirement({ id: 'r2', subjectId: SUBJECT.physics });
    const model = mini({ requirements: [math, physics] });
    const found = placementCandidates(model, {
      dayDefinitionId: DAY.mon,
      periodId: PERIOD.p1,
      weekDefinitionId: 'week-all',
      classroomIds: [],
      hardViolations: 0,
      softScore: 0,
    });
    expect(found.map((req) => req.id).sort()).toEqual(['r1', 'r2']);
  });

  test('drops a requirement that is already complete', () => {
    const math = requirement();
    const model = mini({
      requirements: [math],
      placements: [card('c1', math, DAY.tue, PERIOD.p1)],
    });
    expect(
      placementCandidates(model, {
        dayDefinitionId: DAY.mon,
        periodId: PERIOD.p1,
        weekDefinitionId: 'week-all',
        classroomIds: [],
        hardViolations: 0,
        softScore: 0,
      })
    ).toEqual([]);
  });
});

describe('legalSlots block length', () => {
  test('does not offer a double-period block at the last period', () => {
    const req = requirement({ blockLengths: [2] });
    const model = mini({ requirements: [req] });
    const slots = legalSlots(model, req);
    expect(slots.length).toBeGreaterThan(0);
    expect(slots.some((slot) => slot.periodId === PERIOD.p7)).toBe(false);
  });

  test("does not offer a slot occupied by the requirement's own card", () => {
    const req = requirement({ blockLengths: [1, 1] });
    const model = mini({
      requirements: [req],
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    expect(
      legalSlots(model, req).some(
        (slot) =>
          slot.dayDefinitionId === DAY.mon && slot.periodId === PERIOD.p1
      )
    ).toBe(false);
  });
});
