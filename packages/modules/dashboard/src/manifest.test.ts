import { describe, expect, test } from 'bun:test';

import { dashboardModule } from './manifest';

describe('dashboard module manifest', () => {
  test('declares the canonical fields', () => {
    expect(dashboardModule.id).toBe('dashboard');
    expect(dashboardModule.required).toBe(false);
    expect(dashboardModule.routeKeys).toEqual(['dashboard']);
  });
});
