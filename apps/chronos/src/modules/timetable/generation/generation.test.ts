import { beforeAll, beforeEach, describe, expect, mock, test } from 'bun:test';

import { ERROR_CODE } from '@filcdev/api/errors';
import type { GenerationProgress, GenerationResult } from '@filcdev/timetable';
import { call } from '@orpc/server';
import { eq } from 'drizzle-orm';

type Support = typeof import('../test-support');
type Lifecycle = typeof import('./lifecycle');
type Apply = typeof import('./apply');
type State = typeof import('./state');
type Schema = typeof import('../schema');

const sourceUrl =
  process.env.DATABASE_URL ??
  process.env.CHRONOS_DATABASE_URL ??
  process.env.TEST_DATABASE_URL;
const suite = sourceUrl ? describe : describe.skip;

let support: Support;
let lifecycle: Lifecycle;
let applyHandler: Apply;
let state: State;
let schema: Schema;

let generateImpl: (
  onProgress?: (progress: GenerationProgress) => void,
  signal?: AbortSignal
) => GenerationResult | Promise<GenerationResult> = () => emptyResult();

function emptyResult(): GenerationResult {
  return {
    elapsedMs: 0,
    fitness: { fitness: 0, hardPenalty: 0, softScore: 0 },
    generations: 0,
    placed: 0,
    placements: [],
    relaxedConstraintIds: [],
    seed: 1,
    stoppedBy: 'generations',
    total: 0,
    trace: [],
    unplacedReasons: [],
    violations: [],
  };
}

let release: (() => void) | null = null;

function gateGeneration(emitProgress = false) {
  let resolve: (() => void) | null = null;
  const gate = new Promise<void>((done) => {
    resolve = done;
  });
  generateImpl = (onProgress) => {
    if (emitProgress) {
      onProgress?.({ bestFitness: 42, generation: 10, progressPercent: 37 });
    }
    return gate.then(emptyResult);
  };
  release = () => resolve?.();
}

beforeAll(async () => {
  if (!sourceUrl) {
    return;
  }

  mock.module('@/modules/timetable/generation/generator-runner', () => ({
    runGenerator: (
      _model: unknown,
      _options: unknown,
      signal: AbortSignal,
      onProgress?: (progress: GenerationProgress) => void
    ) => generateImpl(onProgress, signal),
  }));

  const { ensureTestDatabase, testDatabaseUrl } = await import('../test-db');
  await ensureTestDatabase(sourceUrl, 'filc_test_generation');
  process.env.CHRONOS_DATABASE_URL = testDatabaseUrl(
    sourceUrl,
    'filc_test_generation'
  );

  support = await import('../test-support');
  await support.migrate();
  lifecycle = await import('./lifecycle');
  applyHandler = await import('./apply');
  state = await import('./state');
  schema = await import('../schema');
});

beforeEach(async () => {
  if (support) {
    await support.truncateAll();
    release = null;
    generateImpl = () => emptyResult();
  }
});

const ctx = () => support.contextFor(support.USER_A, 'Alice');

async function readRun(id: string) {
  const { db } = await import('@/database');
  const [row] = await db
    .select()
    .from(schema.generationRun)
    .where(eq(schema.generationRun.id, id));
  return row;
}

async function waitFor(
  id: string,
  predicate: (row: Awaited<ReturnType<typeof readRun>>) => boolean
) {
  const started = Date.now();
  while (Date.now() - started < 3000) {
    const row = await readRun(id);
    if (row && predicate(row)) {
      return row;
    }
    await Bun.sleep(10);
  }
  throw new Error(`Timed out waiting for generation run ${id}`);
}

suite('generation lifecycle (W4.2)', () => {
  test('start without the edit lock is a conflict', async () => {
    await support.seedMiniSchool();

    const failure = await call(
      lifecycle.start,
      {
        complexity: 'normal',
        mode: 'normal',
        subset: {},
        timetableId: support.TIMETABLE_ID,
      },
      { context: ctx() }
    ).catch((error: unknown) => error);

    expect(failure).toMatchObject({ code: ERROR_CODE.CONFLICT });
  });

  test('a second run is refused while one is in progress', async () => {
    await support.seedMiniSchool();
    await support.setLock(support.USER_A, new Date());
    gateGeneration();

    const run = await call(
      lifecycle.start,
      {
        complexity: 'normal',
        mode: 'normal',
        subset: {},
        timetableId: support.TIMETABLE_ID,
      },
      { context: ctx() }
    );
    await waitFor(run.id, (row) => row.status === 'running');

    const failure = await call(
      lifecycle.start,
      {
        complexity: 'normal',
        mode: 'normal',
        subset: {},
        timetableId: support.TIMETABLE_ID,
      },
      { context: ctx() }
    ).catch((error: unknown) => error);

    expect(failure).toMatchObject({ code: ERROR_CODE.CONFLICT });

    release?.();
    await waitFor(run.id, (row) => row.status === 'done');
  });

  test('progress moves queued → running → done', async () => {
    await support.seedMiniSchool();
    await support.setLock(support.USER_A, new Date());
    gateGeneration(true);

    const run = await call(
      lifecycle.start,
      {
        complexity: 'normal',
        mode: 'normal',
        subset: {},
        timetableId: support.TIMETABLE_ID,
      },
      { context: ctx() }
    );
    expect(['queued', 'running']).toContain(run.status);

    const running = await waitFor(run.id, (row) => row.status === 'running');
    expect(running.progress).toBeGreaterThanOrEqual(1);
    expect(running.startedAt).not.toBeNull();

    const intermediate = await waitFor(
      run.id,
      (row) => row.status === 'running' && row.progress > 1
    );
    expect(intermediate.progress).toBe(37);
    expect(intermediate.bestFitness).toBe(42);

    release?.();
    const done = await waitFor(run.id, (row) => row.status === 'done');
    expect(done.progress).toBe(100);
    expect(done.finishedAt).not.toBeNull();
  });

  test('cancel marks the run cancelled and keeps it cancelled', async () => {
    await support.seedMiniSchool();
    await support.setLock(support.USER_A, new Date());
    gateGeneration();

    const run = await call(
      lifecycle.start,
      {
        complexity: 'normal',
        mode: 'normal',
        subset: {},
        timetableId: support.TIMETABLE_ID,
      },
      { context: ctx() }
    );
    await waitFor(run.id, (row) => row.status === 'running');

    const cancelled = await call(
      lifecycle.cancel,
      { id: run.id },
      { context: ctx() }
    );
    expect(cancelled.status).toBe('cancelled');

    release?.();
    await Bun.sleep(20);
    expect((await readRun(run.id))?.status).toBe('cancelled');
  });

  test('cancel while generating stores the best result so far', async () => {
    const ids = await support.seedMiniSchool();
    await support.setLock(support.USER_A, new Date());

    generateImpl = async (_onProgress, signal) => {
      await new Promise<void>((resolve) => {
        if (signal?.aborted) {
          resolve();
          return;
        }
        signal?.addEventListener('abort', () => resolve(), { once: true });
      });
      return {
        ...emptyResult(),
        placed: 1,
        placements: [
          {
            classroomIds: [],
            cohortIds: ['c1'],
            dayDefinitionId: 'd1',
            groupIds: [],
            key: `${ids.requirementA}:0:0`,
            locked: false,
            periodId: 'p1',
            requirementId: ids.requirementA,
            subjectId: 's1',
            teacherIds: ['t1'],
            weekDefinitionId: 'w1',
          },
        ],
        stoppedBy: 'cancel',
        total: 1,
      };
    };

    const run = await call(
      lifecycle.start,
      {
        complexity: 'normal',
        mode: 'normal',
        subset: {},
        timetableId: support.TIMETABLE_ID,
      },
      { context: ctx() }
    );
    await waitFor(run.id, (row) => row.status === 'running');

    await call(lifecycle.cancel, { id: run.id }, { context: ctx() });

    const stored = await waitFor(
      run.id,
      (row) =>
        row.status === 'cancelled' &&
        Array.isArray(row.result) &&
        row.result.length > 0
    );
    expect(stored.result).toHaveLength(1);
    expect(stored.progress).toBeLessThan(100);
  });

  test('apply keeps locked and legacy cards and writes the result', async () => {
    const ids = await support.seedMiniSchool();
    await support.setLock(support.USER_A, new Date());

    const lockedId = crypto.randomUUID();
    const legacyId = crypto.randomUUID();
    const { db } = await import('@/database');
    await db.insert(schema.lesson).values([
      {
        classroomIds: [],
        dayDefinitionId: 'd1',
        groupsIds: [],
        id: lockedId,
        locked: true,
        periodId: 'p1',
        periodsPerWeek: 1,
        requirementId: ids.requirementA,
        subjectId: 's1',
        teacherIds: ['t1'],
        timetableId: ids.timetableId,
        weeksDefinitionId: 'w1',
      },
      {
        classroomIds: [],
        dayDefinitionId: 'd1',
        groupsIds: [],
        id: legacyId,
        locked: false,
        periodId: 'p3',
        periodsPerWeek: 1,
        requirementId: null,
        subjectId: 's1',
        teacherIds: ['t1'],
        timetableId: ids.timetableId,
        weeksDefinitionId: 'w1',
      },
    ]);

    await db.insert(schema.lessonCohortMTM).values([
      { cohortId: 'c1', lessonId: lockedId },
      { cohortId: 'c1', lessonId: legacyId },
    ]);

    const [run] = await db
      .insert(schema.generationRun)
      .values({
        baseVersion: 0,
        complexity: 'normal',
        mode: 'normal',
        result: [
          {
            classroomIds: [],
            cohortIds: ['c1'],
            dayDefinitionId: 'd1',
            groupIds: [],
            key: `${ids.requirementA}:0:0`,
            locked: true,
            periodId: 'p1',
            requirementId: ids.requirementA,
            subjectId: 's1',
            teacherIds: ['t1'],
            weekDefinitionId: 'w1',
          },
          {
            classroomIds: [],
            cohortIds: ['c1'],
            dayDefinitionId: 'd1',
            groupIds: [],
            key: `${ids.requirementB}:0:0`,
            locked: false,
            periodId: 'p2',
            requirementId: ids.requirementB,
            subjectId: 's1',
            teacherIds: ['t1'],
            weekDefinitionId: 'w1',
          },
        ],
        seed: 1,
        status: 'done',
        subset: {},
        timetableId: ids.timetableId,
        userId: support.USER_A,
      })
      .returning();

    if (!run) {
      throw new Error('Failed to insert generation run');
    }

    const result = await call(
      applyHandler.apply,
      { id: run.id },
      { context: ctx() }
    );
    expect(result.version).toBe(1);

    const lessons = await db
      .select()
      .from(schema.lesson)
      .where(eq(schema.lesson.timetableId, ids.timetableId));

    expect(lessons).toHaveLength(3);
    expect(lessons.find((lesson) => lesson.id === lockedId)?.locked).toBe(true);
    expect(lessons.find((lesson) => lesson.id === legacyId)).toBeDefined();
    expect(
      lessons.some((lesson) => lesson.requirementId === ids.requirementB)
    ).toBe(true);
  });

  test('apply refuses a result generated from an older draft version', async () => {
    const ids = await support.seedMiniSchool();
    await support.setLock(support.USER_A, new Date());

    const { db } = await import('@/database');
    const [run] = await db
      .insert(schema.generationRun)
      .values({
        baseVersion: 0,
        complexity: 'normal',
        mode: 'normal',
        result: [],
        seed: 1,
        status: 'done',
        subset: {},
        timetableId: ids.timetableId,
        userId: support.USER_A,
      })
      .returning();

    if (!run) {
      throw new Error('Failed to insert generation run');
    }

    await db
      .update(schema.timetable)
      .set({ version: 1 })
      .where(eq(schema.timetable.id, ids.timetableId));

    const failure = await call(
      applyHandler.apply,
      { id: run.id },
      { context: ctx() }
    ).catch((error: unknown) => error);

    expect(failure).toMatchObject({ code: ERROR_CODE.CONFLICT });
  });

  test('apply on a run that is not done is a conflict', async () => {
    await support.seedMiniSchool();
    await support.setLock(support.USER_A, new Date());

    const { db } = await import('@/database');
    const [run] = await db
      .insert(schema.generationRun)
      .values({
        baseVersion: 0,
        complexity: 'normal',
        mode: 'normal',
        seed: 1,
        status: 'running',
        subset: {},
        timetableId: support.TIMETABLE_ID,
        userId: support.USER_A,
      })
      .returning();

    if (!run) {
      throw new Error('Failed to insert generation run');
    }

    const failure = await call(
      applyHandler.apply,
      { id: run.id },
      { context: ctx() }
    ).catch((error: unknown) => error);

    expect(failure).toMatchObject({ code: ERROR_CODE.CONFLICT });
  });

  test('the result endpoint previews a finished run only', async () => {
    const ids = await support.seedMiniSchool();
    const { db } = await import('@/database');

    const placements = [
      {
        classroomIds: [],
        cohortIds: ['c1'],
        dayDefinitionId: 'd1',
        groupIds: [],
        key: `${ids.requirementA}:0:0`,
        locked: false,
        periodId: 'p1',
        requirementId: ids.requirementA,
        subjectId: 's1',
        teacherIds: ['t1'],
        weekDefinitionId: 'w1',
      },
    ];

    const [done] = await db
      .insert(schema.generationRun)
      .values({
        baseVersion: 0,
        complexity: 'normal',
        mode: 'normal',
        result: placements,
        seed: 1,
        status: 'done',
        subset: {},
        timetableId: ids.timetableId,
        unplacedReasons: [
          { missing: 1, reason: 'no-slot', requirementId: ids.requirementB },
        ],
        userId: support.USER_A,
      })
      .returning();
    const [cancelled] = await db
      .insert(schema.generationRun)
      .values({
        baseVersion: 0,
        complexity: 'normal',
        mode: 'normal',
        result: placements,
        seed: 1,
        status: 'cancelled',
        subset: {},
        timetableId: ids.timetableId,
        userId: support.USER_A,
      })
      .returning();

    if (!done || !cancelled) {
      throw new Error('Failed to insert generation runs');
    }

    const draftLessonId = crypto.randomUUID();
    await db.insert(schema.lesson).values({
      classroomIds: [],
      dayDefinitionId: 'd1',
      groupsIds: [],
      id: draftLessonId,
      locked: false,
      periodId: 'p3',
      periodsPerWeek: 1,
      requirementId: ids.requirementB,
      subjectId: 's1',
      teacherIds: ['t1'],
      timetableId: ids.timetableId,
      weeksDefinitionId: 'w1',
    });
    const beforeLessons = await db
      .select()
      .from(schema.lesson)
      .where(eq(schema.lesson.timetableId, ids.timetableId));

    const finished = await call(
      lifecycle.result,
      { id: done.id },
      { context: ctx() }
    );
    expect(finished.placements).toHaveLength(1);
    expect(finished.placements[0]).toMatchObject({
      id: placements[0]?.key,
      requirementId: ids.requirementA,
    });

    const afterLessons = await db
      .select()
      .from(schema.lesson)
      .where(eq(schema.lesson.timetableId, ids.timetableId));
    expect(afterLessons).toEqual(beforeLessons);

    const interrupted = await call(
      lifecycle.result,
      { id: cancelled.id },
      { context: ctx() }
    );
    expect(interrupted.placements).toEqual([]);

    const wire = await call(lifecycle.get, { id: done.id }, { context: ctx() });
    expect(wire.unplacedReasons).toEqual([
      { missing: 1, reason: 'no-slot', requirementId: ids.requirementB },
    ]);
  });

  test('restart fails a stale running row', async () => {
    await support.seedMiniSchool();

    const { db } = await import('@/database');
    const [run] = await db
      .insert(schema.generationRun)
      .values({
        baseVersion: 0,
        complexity: 'normal',
        mode: 'normal',
        seed: 1,
        status: 'running',
        subset: {},
        timetableId: support.TIMETABLE_ID,
        userId: support.USER_A,
      })
      .returning();

    if (!run) {
      throw new Error('Failed to insert generation run');
    }

    await state.recoverInterruptedRuns();

    const stale = await readRun(run.id);
    expect(stale?.status).toBe('failed');
    expect(stale?.error).toBe('restarted');
  });
});
