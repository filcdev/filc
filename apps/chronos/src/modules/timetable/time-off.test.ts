import { beforeAll, beforeEach, describe, expect, test } from 'bun:test';

import { call } from '@orpc/server';

import { USER_A } from './test-ids';

const sourceUrl =
  process.env.DATABASE_URL ??
  process.env.CHRONOS_DATABASE_URL ??
  process.env.TEST_DATABASE_URL;
const suite = sourceUrl ? describe : describe.skip;

let support: typeof import('./test-support');
let timeOff: typeof import('./time-off');

beforeAll(async () => {
  if (!sourceUrl) {
    return;
  }
  const { ensureTestDatabase, testDatabaseUrl } = await import('./test-db');
  await ensureTestDatabase(sourceUrl, 'filc_test_time_off');
  process.env.CHRONOS_DATABASE_URL = testDatabaseUrl(
    sourceUrl,
    'filc_test_time_off'
  );
  support = await import('./test-support');
  await support.migrate();
  timeOff = await import('./time-off');
});

beforeEach(async () => {
  if (support) {
    await support.truncateAll();
  }
});

const ctx = () => support.contextFor(USER_A, 'Alice');

const cells = [
  { dayDefinitionId: 'd1', periodId: 'p1', weekDefinitionId: 'w1' },
  { dayDefinitionId: 'd2', periodId: 'p2', weekDefinitionId: 'w1' },
];

suite('timetable time-off (W3.1)', () => {
  test('upsert, bulk set and clear work for all four scopes', async () => {
    await support.seedMiniSchool();

    const scopes = [
      ['class', 'c1'],
      ['teacher', 't1'],
      ['subject', 's1'],
      ['room', 'r1'],
    ] as const;

    for (const [scope, scopeId] of scopes) {
      await call(
        timeOff.setTimeOff,
        { cells, scope, scopeId, state: 'forbidden' },
        { context: ctx() }
      );

      const saved = await call(
        timeOff.getTimeOff,
        { scope, scopeId, weekDefinitionId: 'w1' },
        { context: ctx() }
      );
      expect(saved.items).toHaveLength(2);
      expect(saved.items.every((item) => item.state === 'forbidden')).toBe(
        true
      );

      await call(
        timeOff.setTimeOff,
        {
          cells: [cells[0]],
          scope,
          scopeId,
          state: 'maybe',
        },
        { context: ctx() }
      );
      const updated = await call(
        timeOff.getTimeOff,
        { scope, scopeId, weekDefinitionId: 'w1' },
        { context: ctx() }
      );
      expect(updated.items).toHaveLength(2);
      expect(
        updated.items.find(
          (item) => item.dayDefinitionId === 'd1' && item.periodId === 'p1'
        )?.state
      ).toBe('maybe');

      await call(
        timeOff.setTimeOff,
        { cells: [cells[0]], scope, scopeId, state: null },
        { context: ctx() }
      );
      const clearedOne = await call(
        timeOff.getTimeOff,
        { scope, scopeId, weekDefinitionId: 'w1' },
        { context: ctx() }
      );
      expect(clearedOne.items).toHaveLength(1);

      await call(timeOff.clearTimeOff, { scope, scopeId }, { context: ctx() });
      const cleared = await call(
        timeOff.getTimeOff,
        { scope, scopeId },
        { context: ctx() }
      );
      expect(cleared.items).toHaveLength(0);
    }
  });

  test('unknown scope ids are refused', async () => {
    await support.seedMiniSchool();

    await expect(
      call(
        timeOff.setTimeOff,
        { cells, scope: 'teacher', scopeId: 'missing', state: 'maybe' },
        { context: ctx() }
      )
    ).rejects.toMatchObject({ status: 400 });
  });
});
