import { describe, expect, test } from 'bun:test';

import { modulesModule } from './manifest';

describe('modules module manifest', () => {
  test('declares the canonical fields', () => {
    expect(modulesModule.id).toBe('modules');
    expect(modulesModule.required).toBe(true);
    expect(modulesModule.routeKeys).toEqual(['modules']);
  });
});
