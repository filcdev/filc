import { expect, test } from 'bun:test';

import { notificationsModule } from './manifest';

test('notifications manifest owns the notifications route key', () => {
  expect(notificationsModule.id).toBe('notifications');
  expect(notificationsModule.required).toBe(false);
  expect(notificationsModule.dependsOn).toEqual([]);
  expect(notificationsModule.routeKeys).toEqual(['notifications']);
});
