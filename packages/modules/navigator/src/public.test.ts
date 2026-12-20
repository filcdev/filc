import { expect, mock, test } from 'bun:test';

import { getTableName } from 'drizzle-orm';

await mock.module('@filcdev/kernel/db', () => ({
  db: {},
}));

const navigatorPublic = await import('./public');

test('public exports the navigator-owned tables', () => {
  expect(getTableName(navigatorPublic.navigatorCorridor)).toBe(
    'navigator_corridor'
  );
  expect(getTableName(navigatorPublic.navigatorLift)).toBe('navigator_lift');
  expect(getTableName(navigatorPublic.navigatorStair)).toBe('navigator_stair');
  expect(getTableName(navigatorPublic.navigatorTranslation)).toBe(
    'navigator_translation'
  );
  expect(Object.keys(navigatorPublic.navigatorSchema).sort()).toEqual([
    'navigatorCorridor',
    'navigatorLift',
    'navigatorStair',
    'navigatorTranslation',
  ]);
});
