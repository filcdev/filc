import { describe, expect, test } from 'bun:test';

import { evaluate } from '../src/evaluate';
import { generate } from '../src/generator';
import type { GenerationResult } from '../src/generator/types';
import {
  card,
  constraint,
  DAY,
  mini,
  PERIOD,
  requirement,
  withWideBlock,
} from './helpers';

function withoutElapsed(
  result: GenerationResult
): Omit<GenerationResult, 'elapsedMs'> {
  const { elapsedMs: _elapsedMs, ...rest } = result;
  return rest;
}

describe('generator', () => {
  test('a fixed seed reproduces the same output', () => {
    const model = withWideBlock({
      requirements: [
        requirement({ id: 'r1', blockLengths: [2] }),
        requirement({
          id: 'r2',
          blockLengths: [1, 1],
          subjectId: 'subject-physics',
          teacherIds: ['teacher-2'],
        }),
        requirement({
          id: 'r3',
          blockLengths: [3],
          subjectId: 'subject-physics',
        }),
      ],
    });
    const options = {
      mode: 'normal' as const,
      subset: {},
      seed: 7,
      timeLimitMs: 1_000_000,
      maxGenerations: 6,
      populationSize: 10,
    };

    const first = generate(model, options);
    const second = generate(model, options);

    expect(withoutElapsed(second)).toEqual(withoutElapsed(first));
  });

  test('requirement ids do not change the result', () => {
    const make = (ids: [string, string]) =>
      withWideBlock({
        requirements: [
          requirement({ id: ids[0], blockLengths: [2] }),
          requirement({
            id: ids[1],
            blockLengths: [1, 1],
            subjectId: 'subject-physics',
            teacherIds: ['teacher-2'],
          }),
        ],
      });
    const options = {
      mode: 'normal' as const,
      subset: {},
      seed: 7,
      timeLimitMs: 1_000_000,
      maxGenerations: 2,
      populationSize: 4,
    };

    const shape = (
      model: ReturnType<typeof make>,
      result: GenerationResult
    ) => {
      const index = new Map(
        [...model.requirements.keys()].map((id, position) => [id, position])
      );
      return result.placements
        .map((placement) =>
          [
            index.get(placement.requirementId ?? ''),
            placement.dayDefinitionId,
            placement.periodId,
            placement.weekDefinitionId,
            placement.subjectId,
            [...placement.classroomIds].sort().join(','),
          ].join('|')
        )
        .sort();
    };

    const first = make(['req-a', 'req-b']);
    const second = make([
      'b2cdd848-2def-42fc-8acd-a0ee2cdf4e13',
      '6e96aa11-0a83-4efd-a1e0-ee8f64598bd6',
    ]);

    expect(shape(second, generate(second, options))).toEqual(
      shape(first, generate(first, options))
    );
  });

  test('locked cards never move and only the missing block is generated', () => {
    const lockedRequirement = requirement({
      id: 'locked',
      blockLengths: [1, 1],
    });
    const locked = card('locked-1', lockedRequirement, DAY.mon, PERIOD.p1);
    const model = withWideBlock({
      requirements: [lockedRequirement],
      placements: [locked],
    });

    const result = generate(model, {
      mode: 'normal',
      subset: {},
      seed: 3,
      timeLimitMs: 10_000,
      maxGenerations: 3,
      populationSize: 6,
      fixedPlacements: [locked],
    });

    const preserved = result.placements.find(
      (item) => item.key === 'fixed:locked-1'
    );
    expect(preserved).toMatchObject({
      dayDefinitionId: DAY.mon,
      periodId: PERIOD.p1,
      teacherIds: lockedRequirement.teacherIds,
    });
    expect(
      result.placements.filter((item) => item.key.startsWith('locked:'))
    ).toHaveLength(1);
    expect(result.placed).toBe(2);
    expect(result.total).toBe(2);
    expect(
      result.violations.filter((item) => item.severity === 'hard')
    ).toHaveLength(0);
  });

  test('out-of-subset cards are fixed and not counted in total', () => {
    const inside = requirement({
      id: 'inside',
      blockLengths: [1],
      cohortIds: ['cohort-a'],
    });
    const outside = requirement({
      id: 'outside',
      blockLengths: [1],
      cohortIds: ['cohort-b'],
      subjectId: 'subject-physics',
      teacherIds: ['teacher-2'],
    });
    const outsideCard = card('outside-1', outside, 'day-tue', PERIOD.p2);
    const model = withWideBlock({
      requirements: [inside, outside],
      placements: [outsideCard],
    });

    const result = generate(model, {
      mode: 'normal',
      subset: { cohortIds: ['cohort-a'] },
      seed: 11,
      timeLimitMs: 10_000,
      maxGenerations: 3,
      populationSize: 6,
    });

    expect(result.total).toBe(1);
    expect(result.placed).toBe(1);
    expect(
      result.placements.find((item) => item.key === 'fixed:outside-1')
    ).toMatchObject({ periodId: PERIOD.p2 });
    expect(
      result.placements.some((item) => item.key.startsWith('outside:'))
    ).toBe(false);
  });

  test('draft mode ignores and does not report configured constraints', () => {
    const model = mini({
      requirements: [requirement({ id: 'r1', blockLengths: [1, 1] })],
      constraints: [
        {
          id: 'strict-max',
          kind: 'subject.maxPerDay',
          scopeType: 'subject',
          scopeIds: ['subject-math'],
          params: { max: 0 },
          strict: true,
          enabled: true,
          weekDefinitionId: null,
        },
      ],
    });
    const options = {
      subset: {},
      seed: 5,
      timeLimitMs: 10_000,
      maxGenerations: 2,
      populationSize: 4,
    };

    const normal = generate(model, { ...options, mode: 'normal' });
    // Repair takes the cards off the grid rather than leave a strict violation.
    expect(
      normal.violations.some((item) => item.code === 'subject.maxPerDay')
    ).toBe(false);
    expect(
      normal.violations.find((item) => item.code === 'unplaced')?.severity
    ).toBe('hard');

    const draft = generate(model, { ...options, mode: 'draft' });
    expect(
      draft.violations.some((item) => item.code === 'subject.maxPerDay')
    ).toBe(false);
    expect(draft.placed).toBe(2);
    expect(draft.relaxedConstraintIds).toEqual([]);
  });

  test('cancellation returns the best result so far', () => {
    const model = withWideBlock({
      requirements: [requirement({ id: 'r1', blockLengths: [1] })],
    });
    const controller = new AbortController();
    controller.abort();

    const result = generate(model, {
      mode: 'normal',
      subset: {},
      seed: 2,
      timeLimitMs: 10_000,
      maxGenerations: 5,
      populationSize: 4,
      signal: controller.signal,
    });

    expect(result.stoppedBy).toBe('cancel');
  });

  test('a locked card in a double block leaves the rest to generate', () => {
    const double = requirement({ id: 'double', blockLengths: [2] });
    const locked = card('locked-double', double, DAY.mon, PERIOD.p1, {
      locked: true,
    });
    const model = withWideBlock({
      requirements: [double],
      placements: [locked],
    });

    const result = generate(model, {
      mode: 'normal',
      subset: {},
      seed: 2024,
      timeLimitMs: 10_000,
      maxGenerations: 5,
      populationSize: 8,
      fixedPlacements: [locked],
    });

    expect(result.total).toBe(2);
    expect(result.placed).toBe(2);
    expect(result.unplacedReasons).toEqual([]);
    expect(
      result.placements.filter((item) => item.key.startsWith('double:'))
    ).toHaveLength(1);
    expect(
      result.violations.filter((item) => item.severity === 'hard')
    ).toHaveLength(0);
  });

  test('repair moves a structurally legal card that breaks a strict rule', () => {
    const spread = requirement({ id: 'spread', blockLengths: [1, 1] });
    const model = withWideBlock({
      requirements: [spread],
      constraints: [
        constraint(
          'subject.maxPerDay',
          { max: 1 },
          {
            scopeIds: ['subject-math'],
            scopeType: 'subject',
            strict: true,
          }
        ),
      ],
    });

    const result = generate(model, {
      mode: 'normal',
      subset: {},
      seed: 2024,
      timeLimitMs: 10_000,
      maxGenerations: 6,
      populationSize: 10,
    });

    expect(result.placed).toBe(2);
    expect(
      result.violations.filter((item) => item.severity === 'hard')
    ).toHaveLength(0);
  });

  test('reports throttled progress while generations run', () => {
    const model = withWideBlock({
      requirements: [requirement({ id: 'progress', blockLengths: [1, 1] })],
    });
    const seen: { generation: number; progressPercent: number }[] = [];

    generate(model, {
      mode: 'normal',
      subset: {},
      seed: 2024,
      timeLimitMs: 10_000,
      maxGenerations: 20,
      populationSize: 4,
      onProgress: (progress) => seen.push(progress),
    });

    expect(seen.length).toBeGreaterThan(0);
    expect(seen.at(-1)?.generation).toBeGreaterThanOrEqual(10);
    expect(
      seen.every(
        (progress) =>
          progress.progressPercent > 0 && progress.progressPercent < 100
      )
    ).toBe(true);
  });

  test('unplaced blocks carry a reason and the missing count', () => {
    const model = withWideBlock({
      requirements: [requirement({ id: 'too-long', blockLengths: [8] })],
    });

    const result = generate(model, {
      mode: 'normal',
      subset: {},
      seed: 1,
      timeLimitMs: 1_000,
      maxGenerations: 1,
      populationSize: 2,
    });

    expect(result.placed).toBe(0);
    expect(result.total).toBe(8);
    expect(result.unplacedReasons).toEqual([
      { requirementId: 'too-long', missing: 8, reason: 'block' },
    ]);
    expect(
      result.violations.filter((item) => item.severity === 'hard').length
    ).toBeGreaterThan(0);
    expect(evaluate({ ...model, placements: [] }).length).toBeGreaterThan(0);
  });
});

describe('generator regressions', () => {
  const baseOptions = {
    mode: 'normal' as const,
    subset: {},
    seed: 3,
    timeLimitMs: 5_000,
    maxGenerations: 4,
    populationSize: 8,
  };

  test('an unlocked draft card does not narrow the derived education block', () => {
    const req = requirement({ blockLengths: [1, 1, 1, 1, 1, 1] });
    const model = mini({
      requirements: [req],
      placements: [card('draft', req, DAY.mon, PERIOD.p4)],
    });
    const result = generate(model, baseOptions);
    expect(result.placed).toBe(6);
    expect(result.violations.filter((v) => v.severity === 'hard')).toEqual([]);
  });

  test('a pin restricts one block, not every block of the requirement', () => {
    const req = requirement({
      blockLengths: [1, 1],
      pinnedDayId: DAY.mon,
      pinnedPeriodId: PERIOD.p1,
    });
    const model = mini({ requirements: [req] });
    const result = generate(model, baseOptions);
    expect(result.placed).toBe(2);
    expect(result.violations.filter((v) => v.severity === 'hard')).toEqual([]);
    expect(
      result.placements.some(
        (placement) =>
          placement.dayDefinitionId === DAY.mon &&
          placement.periodId === PERIOD.p1
      )
    ).toBe(true);
  });
});
