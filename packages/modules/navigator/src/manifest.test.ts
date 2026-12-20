import { expect, test } from 'bun:test';

import { navigatorModule } from './manifest';

test('navigator manifest depends on school, kiosk and timetable and owns the navigator route key', () => {
  expect(navigatorModule.id).toBe('navigator');
  expect(navigatorModule.required).toBe(false);
  expect(navigatorModule.dependsOn).toEqual(['school', 'kiosk', 'timetable']);
  expect(navigatorModule.routeKeys).toEqual(['navigator']);
});
