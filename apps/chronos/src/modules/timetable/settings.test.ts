import { beforeAll, beforeEach, describe, expect, test } from 'bun:test';

import { call } from '@orpc/server';

import { USER_A } from './test-ids';

const sourceUrl =
  process.env.DATABASE_URL ??
  process.env.CHRONOS_DATABASE_URL ??
  process.env.TEST_DATABASE_URL;
const suite = sourceUrl ? describe : describe.skip;

let support: typeof import('./test-support');
let settings: typeof import('./settings');

beforeAll(async () => {
  if (!sourceUrl) {
    return;
  }
  const { ensureTestDatabase, testDatabaseUrl } = await import('./test-db');
  await ensureTestDatabase(sourceUrl, 'filc_test_settings');
  process.env.CHRONOS_DATABASE_URL = testDatabaseUrl(
    sourceUrl,
    'filc_test_settings'
  );
  support = await import('./test-support');
  await support.migrate();
  settings = await import('./settings');
});

beforeEach(async () => {
  if (support) {
    await support.truncateAll();
  }
});

const ctx = () => support.contextFor(USER_A, 'Alice');

const replace = (periods: unknown[]) =>
  call(settings.replacePeriods, { periods } as never, { context: ctx() });

suite('timetable settings (W3.3)', () => {
  test('saves a valid non-overlapping bell list', async () => {
    await support.seedMiniSchool();
    const saved = await replace([
      { id: 'p1', period: 1, startTime: '08:00:00', endTime: '08:45:00' },
      { id: 'p2', period: 2, startTime: '08:55:00', endTime: '09:40:00' },
    ]);
    expect(saved.items.map((row) => row.period)).toEqual([1, 2]);
  });

  test('rejects duplicate period numbers', async () => {
    await support.seedMiniSchool();
    await expect(
      replace([
        { period: 1, startTime: '08:00:00', endTime: '08:45:00' },
        { period: 1, startTime: '08:55:00', endTime: '09:40:00' },
      ])
    ).rejects.toMatchObject({ status: 400 });
  });

  test('rejects a negative period number', async () => {
    await support.seedMiniSchool();
    await expect(
      replace([{ period: -1, startTime: '08:00:00', endTime: '08:45:00' }])
    ).rejects.toMatchObject({ status: 400 });
  });

  test('rejects an unparseable time', async () => {
    await support.seedMiniSchool();
    await expect(
      replace([{ period: 1, startTime: 'nope', endTime: '08:45:00' }])
    ).rejects.toMatchObject({ status: 400 });
  });

  test('rejects a period that ends before it starts', async () => {
    await support.seedMiniSchool();
    await expect(
      replace([{ period: 1, startTime: '09:00:00', endTime: '08:45:00' }])
    ).rejects.toMatchObject({ status: 400 });
  });

  test('rejects overlapping periods', async () => {
    await support.seedMiniSchool();
    await expect(
      replace([
        { period: 1, startTime: '08:00:00', endTime: '09:00:00' },
        { period: 2, startTime: '08:30:00', endTime: '09:30:00' },
      ])
    ).rejects.toMatchObject({ status: 400 });
  });
});
