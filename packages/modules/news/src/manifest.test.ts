import { expect, test } from 'bun:test';

import { newsModule } from './manifest';

test('news manifest owns the news route key and depends on its lower layers', () => {
  expect(newsModule.id).toBe('news');
  expect(newsModule.required).toBe(false);
  expect(newsModule.dependsOn).toEqual(['kiosk', 'notifications', 'school']);
  expect(newsModule.routeKeys).toEqual(['news']);
});
