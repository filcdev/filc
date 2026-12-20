import { expect, test } from 'bun:test';

import { timetableModule } from './manifest';

test('timetable manifest owns the timetable route key and its lower layers', () => {
  expect(timetableModule.id).toBe('timetable');
  expect(timetableModule.required).toBe(false);
  expect(timetableModule.dependsOn).toEqual(['notifications', 'school']);
  expect(timetableModule.routeKeys).toEqual(['timetable']);
});
