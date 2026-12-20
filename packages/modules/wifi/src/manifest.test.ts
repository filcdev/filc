import { expect, test } from 'bun:test';

import { wifiModule } from './manifest';

test('wifi manifest owns the wifi route key and has no dependencies', () => {
  expect(wifiModule.id).toBe('wifi');
  expect(wifiModule.required).toBe(false);
  expect(wifiModule.dependsOn).toEqual([]);
  expect(wifiModule.routeKeys).toEqual(['wifi']);
});
