import { expect, test } from 'bun:test';

import { doorlockModule } from './manifest';

test('doorlock manifest owns the doorlock route key and depends on notifications', () => {
  expect(doorlockModule.id).toBe('doorlock');
  expect(doorlockModule.required).toBe(false);
  expect(doorlockModule.dependsOn).toEqual(['notifications']);
  expect(doorlockModule.routeKeys).toEqual(['doorlock']);
});
