import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

import { evaluate } from '../src/evaluate';
import { buildModel, type ModelInput } from '../src/model';

describe('full-week fixture', () => {
  test('the full-week fixture has no hard violations', () => {
    const { model } = JSON.parse(
      readFileSync(
        new URL('./fixtures/asc-full-week.json', import.meta.url),
        'utf8'
      )
    ) as { model: ModelInput };
    const hard = evaluate(buildModel(model)).filter(
      (item) => item.severity === 'hard'
    );
    expect(hard).toHaveLength(0);
  });
});
