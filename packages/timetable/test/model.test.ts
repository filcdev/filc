import { describe, expect, test } from 'bun:test';

import {
  capacityNeed,
  dayIndexOf,
  periodIndexOf,
  periodNumberOf,
  periodsPerWeek,
  weekIdForMask,
  weekMaskOf,
} from '../src/model';
import {
  card,
  DAY,
  DAYS,
  mini,
  PERIOD,
  PERIODS,
  requirement,
  WEEK,
  WEEKS,
} from './helpers';

describe('buildModel', () => {
  test('sorts days and periods', () => {
    const model = mini({
      days: [...DAYS].reverse(),
      periods: [...PERIODS].reverse(),
    });
    expect(model.days.map((day) => day.index)).toEqual([0, 1, 2, 3, 4]);
    expect(model.periods.map((period) => period.period)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
  });

  test('maps week ids to masks both ways', () => {
    const model = mini();
    expect(weekMaskOf(model, WEEK.a)).toBe('10');
    expect(weekMaskOf(model, WEEK.b)).toBe('01');
    expect(weekMaskOf(model, WEEK.all)).toBe('11');
    expect(weekIdForMask(model, '11')).toBe(WEEK.all);
  });

  test('throws when a canonical week is missing', () => {
    expect(() => mini({ weeks: WEEKS.slice(0, 2) })).toThrow();
  });

  test('indexes entities by id', () => {
    const model = mini();
    expect(model.cohorts.get('cohort-a')?.name).toBe('9.A');
    expect(model.classrooms.size).toBe(2);
  });

  test('derives the education block from load and placements', () => {
    const req = requirement({ blockLengths: [1, 1, 1, 1, 1] });
    const model = mini({
      requirements: [req],
      placements: [
        card('c1', req, DAY.mon, PERIOD.p2),
        card('c2', req, DAY.tue, PERIOD.p6),
      ],
    });
    expect(model.educationBlock.get('cohort-a')).toEqual({
      earliest: 2,
      latest: 6,
      minPerDay: 1,
      maxPerDay: 1,
    });
  });

  test('defaults education block to the full day when there are no cards', () => {
    const model = mini();
    expect(model.educationBlock.get('cohort-a')).toEqual({
      earliest: 1,
      latest: 7,
      minPerDay: 0,
      maxPerDay: 0,
    });
  });

  test('derived helpers throw on unknown ids', () => {
    const model = mini();
    expect(() => weekMaskOf(model, 'nope')).toThrow();
    expect(() => dayIndexOf(model, 'nope')).toThrow();
    expect(() => periodIndexOf(model, 'nope')).toThrow();
  });
});

describe('derived helpers', () => {
  test('periodsPerWeek sums block lengths', () => {
    expect(periodsPerWeek(requirement({ blockLengths: [2, 1, 2] }))).toBe(5);
  });

  test('periodNumberOf and dayIndexOf resolve ids', () => {
    const model = mini();
    expect(periodNumberOf(model, PERIOD.p4)).toBe(4);
    expect(dayIndexOf(model, DAY.wed)).toBe(2);
  });

  test('capacityNeed sums group sizes and returns null when unknown', () => {
    const model = mini();
    expect(
      capacityNeed(model, requirement({ groupIds: ['group-whole'] }))
    ).toBe(30);
    expect(capacityNeed(model, requirement())).toBeNull();
  });
});
