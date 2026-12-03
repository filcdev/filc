import { beforeAll, beforeEach, describe, expect, test } from 'bun:test';

import type {
  placementInputSchema,
  savePlacementsSchema,
} from '@filcdev/api/domains/timetable/placement';
import { ERROR_CODE } from '@filcdev/api/errors';
import { call } from '@orpc/server';
import type { z } from 'zod';

import { REQ_A, REQ_B, USER_A, USER_B } from './test-ids';

type SaveChanges = z.infer<typeof savePlacementsSchema>['changes'];
type Change = SaveChanges[number];
type PlacementInput = z.infer<typeof placementInputSchema>;

const sourceUrl =
  process.env.DATABASE_URL ??
  process.env.CHRONOS_DATABASE_URL ??
  process.env.TEST_DATABASE_URL;
const suite = sourceUrl ? describe : describe.skip;

let support: typeof import('./test-support');
let placement: typeof import('./placement');

beforeAll(async () => {
  if (!sourceUrl) {
    return;
  }
  const { ensureTestDatabase, testDatabaseUrl } = await import('./test-db');
  await ensureTestDatabase(sourceUrl, 'filc_test_placement');
  process.env.CHRONOS_DATABASE_URL = testDatabaseUrl(
    sourceUrl,
    'filc_test_placement'
  );
  support = await import('./test-support');
  await support.migrate();
  placement = await import('./placement');
});

beforeEach(async () => {
  if (support) {
    await support.truncateAll();
  }
});

const ctxA = () => support.contextFor(USER_A, 'Alice');

const placementInput = (
  overrides: Partial<PlacementInput> = {}
): PlacementInput => ({
  classroomIds: [],
  cohortIds: ['c1'],
  dayDefinitionId: 'd1',
  groupIds: [],
  id: undefined,
  locked: false,
  periodId: 'p1',
  requirementId: REQ_A,
  subjectId: 's1',
  teacherIds: ['t1'],
  weekDefinitionId: 'w1',
  ...overrides,
});

const upsert = (overrides: Partial<PlacementInput> = {}): Change => ({
  op: 'upsert',
  placement: placementInput(overrides),
});

const expectConflict = async (promise: Promise<unknown>) => {
  await expect(promise).rejects.toMatchObject({ code: ERROR_CODE.CONFLICT });
};

suite('timetable placement save (W2.1)', () => {
  test('payload shape exposes the draft, its version and requirements', async () => {
    const ids = await support.seedMiniSchool();
    const payload = await call(
      placement.getForTimetable,
      { timetableId: ids.timetableId },
      { context: ctxA() }
    );

    expect(payload.version).toBe(0);
    expect(payload.placements).toEqual([]);
    expect(payload.requirements).toHaveLength(2);
    expect(payload.timetable.status).toBe('draft');
  });

  test('save without any lock is refused and writes nothing', async () => {
    const ids = await support.seedMiniSchool();

    await expectConflict(
      call(
        placement.save,
        { changes: [upsert()], timetableId: ids.timetableId, version: 0 },
        { context: ctxA() }
      )
    );

    const row = await support.readTimetable();
    expect(row.version).toBe(0);
    expect(row.editLockUserId).toBeNull();
    expect(await support.readLessons()).toHaveLength(0);
  });

  test("save with another user's live lock is refused", async () => {
    const ids = await support.seedMiniSchool();
    await support.setLock(USER_B, new Date());

    await expectConflict(
      call(
        placement.save,
        { changes: [upsert()], timetableId: ids.timetableId, version: 0 },
        { context: ctxA() }
      )
    );
    expect(await support.readLessons()).toHaveLength(0);
  });

  test('a stale version is refused and leaves the cards untouched', async () => {
    const ids = await support.seedMiniSchool();
    await support.setLock(USER_A, new Date());
    const first = await call(
      placement.save,
      { changes: [upsert()], timetableId: ids.timetableId, version: 0 },
      { context: ctxA() }
    );
    expect(first.version).toBe(1);

    await expectConflict(
      call(
        placement.save,
        {
          changes: [upsert({ periodId: 'p2' })],
          timetableId: ids.timetableId,
          version: 0,
        },
        { context: ctxA() }
      )
    );

    const lessons = await support.readLessons();
    expect(lessons).toHaveLength(1);
    expect(lessons[0]?.periodId).toBe('p1');
    expect((await support.readTimetable()).version).toBe(1);
  });

  test('a structural error writes nothing', async () => {
    const ids = await support.seedMiniSchool();
    await support.setLock(USER_A, new Date());

    await expect(
      call(
        placement.save,
        {
          changes: [upsert({ dayDefinitionId: 'missing-day' })],
          timetableId: ids.timetableId,
          version: 0,
        },
        { context: ctxA() }
      )
    ).rejects.toMatchObject({ code: ERROR_CODE.VALIDATION });

    expect(await support.readLessons()).toHaveLength(0);
    expect((await support.readTimetable()).version).toBe(0);
  });

  test('a clashing save succeeds and returns the violation', async () => {
    const ids = await support.seedMiniSchool();
    await support.setLock(USER_A, new Date());

    const result = await call(
      placement.save,
      {
        changes: [upsert(), upsert({ requirementId: REQ_B })],
        timetableId: ids.timetableId,
        version: 0,
      },
      { context: ctxA() }
    );

    expect(result.version).toBe(1);
    expect(await support.readLessons()).toHaveLength(2);
    expect(
      result.violations.some((violation) => violation.severity === 'hard')
    ).toBe(true);
  });

  test('a published timetable is never written', async () => {
    const ids = await support.seedMiniSchool({ status: 'published' });
    await support.setLock(USER_A, new Date());

    await expectConflict(
      call(
        placement.save,
        { changes: [upsert()], timetableId: ids.timetableId, version: 0 },
        { context: ctxA() }
      )
    );

    const row = await support.readTimetable();
    expect(row.status).toBe('published');
    expect(row.version).toBe(0);
    expect(await support.readLessons()).toHaveLength(0);
  });

  test('client supplied ids are preserved and upserted in place', async () => {
    const ids = await support.seedMiniSchool();
    await support.setLock(USER_A, new Date());
    const clientId = '00000000-0000-4000-8000-0000000000e1';

    const first = await call(
      placement.save,
      {
        changes: [upsert({ id: clientId })],
        timetableId: ids.timetableId,
        version: 0,
      },
      { context: ctxA() }
    );
    expect(first.version).toBe(1);

    const second = await call(
      placement.save,
      {
        changes: [upsert({ id: clientId, periodId: 'p2' })],
        timetableId: ids.timetableId,
        version: 1,
      },
      { context: ctxA() }
    );
    expect(second.version).toBe(2);

    let lessons = await support.readLessons();
    expect(lessons).toHaveLength(1);
    expect(lessons[0]?.id).toBe(clientId);
    expect(lessons[0]?.periodId).toBe('p2');

    const third = await call(
      placement.save,
      {
        changes: [upsert({ requirementId: REQ_B })],
        timetableId: ids.timetableId,
        version: 2,
      },
      { context: ctxA() }
    );
    expect(third.version).toBe(3);

    lessons = await support.readLessons();
    expect(lessons).toHaveLength(2);
    expect(lessons.some((lesson) => lesson.id === clientId)).toBe(true);
  });
});
