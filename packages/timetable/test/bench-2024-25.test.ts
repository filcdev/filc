import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

import { generate } from '../src/generator';
import { buildModel, type ModelInput } from '../src/model';

/**
 * The committed aSc export collapses every day row to `day-0`; its cards still
 * carry `day-1`..`day-5`. Rebuild the five real days the cards use so a scratch
 * run has somewhere to place them.
 */
function fixtureModel(): ReturnType<typeof buildModel> {
  const { model } = JSON.parse(
    readFileSync(
      new URL('./fixtures/asc-full-week.json', import.meta.url),
      'utf8'
    )
  ) as { model: ModelInput };
  const dayIds = [
    ...new Set(model.placements.map((card) => card.dayDefinitionId)),
  ].sort((a, b) => Number(a.split('-').at(-1)) - Number(b.split('-').at(-1)));
  const days = dayIds.map((id, index) => ({
    id,
    name: model.days[index]?.name ?? id,
    short: model.days[index]?.short ?? id,
    index,
  }));
  return buildModel({ ...model, days });
}

describe('2024/25 benchmark', () => {
  test('fixture cards evaluate clean', () => {
    const model = fixtureModel();
    const result = generate(model, {
      mode: 'normal',
      subset: {},
      seed: 2024,
      timeLimitMs: 5_000,
      maxGenerations: 0,
      fixedPlacements: model.placements,
    });

    expect(
      result.violations.filter((item) => item.severity === 'hard')
    ).toHaveLength(0);
    expect(result.placed).toBe(model.placements.length);
    expect(result.total).toBe(model.placements.length);
  }, 15_000);

  test('gate 1: a seeded normal-preset run has no hard violations', () => {
    const model = fixtureModel();
    const result = generate(model, {
      mode: 'normal',
      subset: {},
      seed: 2024,
      timeLimitMs: 60_000,
      maxGenerations: 300,
    });

    expect(
      result.violations.filter((item) => item.severity === 'hard')
    ).toHaveLength(0);
  }, 90_000);

  test('gate 2: a scratch run is zero hard and zero unplaced within the budget', () => {
    const budget = Number(process.env.TIMETABLE_BENCH_MS ?? 15_000);
    const model = fixtureModel();
    const result = generate(model, {
      mode: 'normal',
      subset: {},
      seed: 2024,
      timeLimitMs: budget,
      maxGenerations: 300,
    });

    const hard = result.violations.filter((item) => item.severity === 'hard');
    expect(hard).toHaveLength(0);
    expect(result.unplacedReasons).toHaveLength(0);
    expect(result.placed).toBe(result.total);
    expect(result.elapsedMs).toBeLessThanOrEqual(budget);
  }, 30_000);
});
