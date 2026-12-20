import { expect, test } from 'bun:test';

import { schoolModule } from './manifest';

test('school manifest owns the cohort route key', () => {
  expect(schoolModule.id).toBe('school');
  expect(schoolModule.routeKeys).toEqual(['cohort']);
});
