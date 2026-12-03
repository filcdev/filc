import { describe, expect, test } from 'bun:test';

import { evaluate, score } from '../src/evaluate';
import type { TimeOff } from '../src/types';
import {
  card,
  COHORT,
  constraint,
  DAY,
  mini,
  PERIOD,
  requirement,
  ROOM,
  TEACHER,
} from './helpers';

const codes = (model: ReturnType<typeof mini>) =>
  evaluate(model).map((item) => item.code);

describe('inherent rules', () => {
  test('a complete model has no violations', () => {
    const req = requirement();
    const model = mini({
      requirements: [req],
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    expect(evaluate(model)).toEqual([]);
  });

  test('unplaced reports the missing period count', () => {
    const req = requirement({ blockLengths: [2, 1] });
    const model = mini({
      requirements: [req],
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    const item = evaluate(model).find((v) => v.code === 'unplaced');
    expect(item?.params).toEqual({ missing: 2 });
    expect(item?.requirementId).toBe(req.id);
  });

  test('overplaced reports the extra card count', () => {
    const req = requirement();
    const model = mini({
      requirements: [req],
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.tue, PERIOD.p1),
      ],
    });
    const item = evaluate(model).find((v) => v.code === 'overplaced');
    expect(item?.params).toEqual({ extra: 1 });
  });

  test('a run that cannot be partitioned is broken', () => {
    const req = requirement({ blockLengths: [2] });
    // Two separate cards, not adjacent, are two runs of 1.
    const model = mini({
      requirements: [req],
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p3),
      ],
    });
    expect(codes(model)).toContain('block.broken');
  });

  test('a run that merges blocks is legal', () => {
    const req = requirement({ blockLengths: [2, 2] });
    const model = mini({
      requirements: [req],
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
        card('c3', req, DAY.mon, PERIOD.p3),
        card('c4', req, DAY.mon, PERIOD.p4),
      ],
    });
    expect(codes(model)).not.toContain('block.broken');
  });

  test('a run partitions by exact subset, not greedy largest-first', () => {
    const req = requirement({ blockLengths: [3, 2, 2] });
    const model = mini({
      requirements: [req],
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
        card('c3', req, DAY.mon, PERIOD.p3),
        card('c4', req, DAY.mon, PERIOD.p4),
      ],
    });
    expect(codes(model)).not.toContain('block.broken');
  });

  test('a pin without a card is unsatisfied', () => {
    const req = requirement({
      pinnedDayId: DAY.mon,
      pinnedPeriodId: PERIOD.p1,
    });
    const model = mini({
      requirements: [req],
      placements: [card('c1', req, DAY.tue, PERIOD.p1)],
    });
    const item = evaluate(model).find((v) => v.code === 'pin.unsatisfied');
    expect(item).toBeDefined();
    expect(item?.params.period).toBe(1);
  });

  test('room.unsuitable reports a missing required room', () => {
    const req = requirement({ requiredRoomTypeId: 'type-lab' });
    const model = mini({
      requirements: [req],
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    const item = evaluate(model).find((v) => v.code === 'room.unsuitable');
    expect(item?.params.reason).toBe('missing');
  });

  test('room.unsuitable reports a wrong room', () => {
    const req = requirement({ allowedClassroomIds: [ROOM.two] });
    const model = mini({
      requirements: [req],
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1, { classroomIds: [ROOM.one] }),
      ],
    });
    const item = evaluate(model).find((v) => v.code === 'room.unsuitable');
    expect(item?.params.reason).toBe('not-allowed');
    expect(item?.params.classroomId).toBe(ROOM.one);
  });

  test('forbidden and maybe time-off become hard and soft', () => {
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
      {
        scope: 'class',
        scopeId: COHORT.a,
        dayDefinitionId: DAY.mon,
        periodId: PERIOD.p1,
        weekDefinitionId: 'week-all',
        state: 'maybe',
      },
    ];
    const model = mini({
      requirements: [req],
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
      timeOff: off,
    });
    const found = evaluate(model);
    expect(found.find((v) => v.code === 'timeOff.forbidden')?.severity).toBe(
      'hard'
    );
    expect(found.find((v) => v.code === 'timeOff.maybe')?.severity).toBe(
      'soft'
    );
  });

  test('constraint severity follows strict', () => {
    const req = requirement();
    const soft = mini({
      requirements: [req],
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
      constraints: [
        constraint(
          'class.maxPerDay',
          { max: 1 },
          { scopeType: 'class', scopeIds: [COHORT.a] }
        ),
      ],
    });
    expect(
      evaluate(soft).find((v) => v.code === 'class.maxPerDay')?.severity
    ).toBe('soft');

    const hard = mini({
      requirements: [req],
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
      constraints: [
        constraint(
          'class.maxPerDay',
          { max: 1 },
          { scopeType: 'class', scopeIds: [COHORT.a], strict: true }
        ),
      ],
    });
    const item = evaluate(hard).find((v) => v.code === 'class.maxPerDay');
    expect(item?.severity).toBe('hard');
    expect(item?.constraintId).toBe('constraint-class.maxPerDay');
  });

  test('weight override is honoured', () => {
    const req = requirement();
    const model = mini({
      requirements: [req],
      placements: [
        card('c1', req, DAY.mon, PERIOD.p1),
        card('c2', req, DAY.mon, PERIOD.p2),
      ],
      constraints: [
        constraint(
          'class.maxPerDay',
          { max: 1 },
          { scopeType: 'class', scopeIds: [COHORT.a] }
        ),
      ],
    });
    const item = evaluate(model, { 'class.maxPerDay': 7 }).find(
      (v) => v.code === 'class.maxPerDay'
    );
    expect(item?.weight).toBe(7);
  });
});

describe('ordering and score', () => {
  test('violations are sorted hard first, then by code', () => {
    const req = requirement({ requiredRoomTypeId: 'type-lab' });
    const model = mini({
      requirements: [req],
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    const ranked = { hard: 0, soft: 1, info: 2 } as const;
    const items = evaluate(model);
    for (let i = 1; i < items.length; i += 1) {
      const previous = items[i - 1];
      const current = items[i];
      if (previous === undefined || current === undefined) {
        continue;
      }
      expect(ranked[previous.severity]).toBeLessThanOrEqual(
        ranked[current.severity]
      );
      if (previous.severity === current.severity) {
        expect(previous.code.localeCompare(current.code)).toBeLessThanOrEqual(
          0
        );
      }
    }
  });

  test('duplicate violations are removed', () => {
    const req = requirement();
    const model = mini({
      requirements: [req],
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
      constraints: [
        constraint(
          'class.maxPerDay',
          { max: 0 },
          { scopeType: 'class', scopeIds: [COHORT.a] }
        ),
      ],
    });
    const items = evaluate(model).filter(
      (item) => item.code === 'class.maxPerDay'
    );
    expect(items).toHaveLength(1);
  });

  test('score adds hard into the high band', () => {
    const summary = score([
      {
        code: 'a',
        severity: 'hard',
        weight: 2,
        params: {},
        placementIds: [],
        requirementId: null,
        constraintId: null,
      },
      {
        code: 'b',
        severity: 'soft',
        weight: 5,
        params: {},
        placementIds: [],
        requirementId: null,
        constraintId: null,
      },
      {
        code: 'c',
        severity: 'info',
        weight: 99,
        params: {},
        placementIds: [],
        requirementId: null,
        constraintId: null,
      },
    ]);
    expect(summary).toEqual({ hardPenalty: 2, softScore: 5, fitness: 2005 });
  });
});
