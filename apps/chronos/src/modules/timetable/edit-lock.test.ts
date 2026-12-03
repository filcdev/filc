import { beforeAll, beforeEach, describe, expect, test } from 'bun:test';

import { ERROR_CODE } from '@filcdev/api/errors';
import { call } from '@orpc/server';

import { USER_A, USER_B } from './test-ids';

const sourceUrl =
  process.env.DATABASE_URL ??
  process.env.CHRONOS_DATABASE_URL ??
  process.env.TEST_DATABASE_URL;
const suite = sourceUrl ? describe : describe.skip;

let support: typeof import('./test-support');
let editLock: typeof import('./edit-lock');
let timetableId: string;

beforeAll(async () => {
  if (!sourceUrl) {
    return;
  }
  const { ensureTestDatabase, testDatabaseUrl } = await import('./test-db');
  await ensureTestDatabase(sourceUrl, 'filc_test_edit_lock');
  process.env.CHRONOS_DATABASE_URL = testDatabaseUrl(
    sourceUrl,
    'filc_test_edit_lock'
  );
  support = await import('./test-support');
  await support.migrate();
  editLock = await import('./edit-lock');
});

beforeEach(async () => {
  if (!support) {
    return;
  }
  await support.truncateAll();
  const ids = await support.seedMiniSchool();
  timetableId = ids.timetableId;
});

const ctxA = () => support.contextFor(USER_A, 'Alice');
const ctxB = () => support.contextFor(USER_B, 'Bob');

suite('timetable edit lock (W2.1)', () => {
  test('staleness boundary is two minutes and treats a missing heartbeat as stale', () => {
    const at = (secondsAgo: number) => {
      const heartbeatAt = new Date(Date.now() - secondsAgo * 1000);
      return editLock.isEditLockStale({
        editLockAcquiredAt: null,
        editLockHeartbeatAt: heartbeatAt,
        editLockUserId: USER_A,
      });
    };

    expect(at(0)).toBe(false);
    expect(at(119)).toBe(false);
    expect(at(120)).toBe(false);
    expect(at(121)).toBe(true);
    expect(
      editLock.isEditLockStale({
        editLockAcquiredAt: null,
        editLockHeartbeatAt: null,
        editLockUserId: USER_A,
      })
    ).toBe(true);
    expect(
      editLock.isEditLockStale({
        editLockAcquiredAt: null,
        editLockHeartbeatAt: null,
        editLockUserId: null,
      })
    ).toBe(false);
  });

  test('acquire reports the holder and second user is refused with its name', async () => {
    const held = await call(
      editLock.lock,
      { id: timetableId },
      { context: ctxA() }
    );
    expect(held.locked).toBe(true);
    expect(held.userId).toBe(USER_A);
    expect(held.userName).toBe('Alice');

    await expect(
      call(editLock.lock, { id: timetableId }, { context: ctxB() })
    ).rejects.toMatchObject({
      code: ERROR_CODE.CONFLICT,
      data: { userName: 'Alice' },
    });
  });

  test('heartbeat refreshes the timestamp only for the holder', async () => {
    await call(editLock.lock, { id: timetableId }, { context: ctxA() });
    const old = new Date(Date.now() - 60_000);
    await support.setLock(USER_A, old, old);

    const state = await call(
      editLock.heartbeat,
      { id: timetableId },
      { context: ctxA() }
    );
    expect(state.userId).toBe(USER_A);

    const row = await support.readTimetable();
    expect(row.editLockHeartbeatAt?.getTime()).toBeGreaterThan(old.getTime());

    await expect(
      call(editLock.heartbeat, { id: timetableId }, { context: ctxB() })
    ).rejects.toMatchObject({ code: ERROR_CODE.CONFLICT });
  });

  test('another user takes over a lock abandoned for more than two minutes', async () => {
    const old = new Date(Date.now() - 121_000);
    await support.setLock(USER_A, old, old);

    const taken = await call(
      editLock.lock,
      { id: timetableId },
      { context: ctxB() }
    );
    expect(taken.userId).toBe(USER_B);

    await expect(
      call(editLock.heartbeat, { id: timetableId }, { context: ctxA() })
    ).rejects.toMatchObject({ code: ERROR_CODE.CONFLICT });
  });

  test('force unlock releases the lock and unlock only releases an owned lock', async () => {
    await support.setLock(USER_A, new Date());

    const released = await call(
      editLock.forceUnlock,
      { id: timetableId },
      { context: ctxB() }
    );
    expect(released.locked).toBe(false);

    await call(editLock.lock, { id: timetableId }, { context: ctxA() });
    await expect(
      call(editLock.unlock, { id: timetableId }, { context: ctxB() })
    ).resolves.toMatchObject({ locked: true, userId: USER_A });

    const unlocked = await call(
      editLock.unlock,
      { id: timetableId },
      { context: ctxA() }
    );
    expect(unlocked.locked).toBe(false);
  });

  test('lock and heartbeat refuse a published timetable', async () => {
    await support.setLock(USER_A, new Date());
    await support.setStatus('published');

    await expect(
      call(editLock.lock, { id: timetableId }, { context: ctxA() })
    ).rejects.toMatchObject({ code: ERROR_CODE.CONFLICT });

    await expect(
      call(editLock.heartbeat, { id: timetableId }, { context: ctxA() })
    ).rejects.toMatchObject({ code: ERROR_CODE.CONFLICT });
  });
});
