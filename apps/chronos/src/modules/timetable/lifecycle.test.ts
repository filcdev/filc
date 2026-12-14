import { beforeAll, beforeEach, describe, expect, test } from 'bun:test';

import { ERROR_CODE } from '@filcdev/api/errors';
import { call } from '@orpc/server';
import { and, eq } from 'drizzle-orm';

type ModuleSupport = typeof import('./test-support');

const sourceUrl =
  process.env.DATABASE_URL ??
  process.env.CHRONOS_DATABASE_URL ??
  process.env.TEST_DATABASE_URL;
const suite = sourceUrl ? describe : describe.skip;

let support: ModuleSupport;
let draft: typeof import('./draft');
let publish: typeof import('./publish');
let schema: typeof import('./schema');

beforeAll(async () => {
  if (!sourceUrl) {
    return;
  }
  const { ensureTestDatabase, testDatabaseUrl } = await import('./test-db');
  await ensureTestDatabase(sourceUrl, 'filc_test_lifecycle');
  process.env.CHRONOS_DATABASE_URL = testDatabaseUrl(
    sourceUrl,
    'filc_test_lifecycle'
  );
  support = await import('./test-support');
  await support.migrate();
  draft = await import('./draft');
  publish = await import('./publish');
  schema = await import('./schema');
});

beforeEach(async () => {
  if (support) {
    await support.truncateAll();
  }
});

const ctx = () => support.contextFor(support.USER_A, 'Alice');

const place = async (timetableId: string) => {
  const { db } = await import('@/database');
  await db.insert(schema.lesson).values({
    classroomIds: [],
    dayDefinitionId: 'd1',
    groupsIds: [],
    id: crypto.randomUUID(),
    periodId: 'p1',
    periodsPerWeek: 1,
    requirementId: support.REQ_A,
    subjectId: 's1',
    teacherIds: ['t1'],
    timetableId,
    weeksDefinitionId: 'w1',
  });
};

suite('timetable lifecycle (W5.2)', () => {
  test('createDraft forks a published timetable and links its cohorts', async () => {
    const ids = await support.seedMiniSchool();
    await place(ids.timetableId);
    await support.setStatus('published');

    const created = await call(
      draft.createDraft,
      { id: ids.timetableId },
      { context: ctx() }
    );

    expect(created.id).not.toBe(ids.timetableId);
    expect(created.status).toBe('draft');
    expect(created.version).toBe(0);
    expect(created.name).toBe('Teszt órarend (draft)');

    const { db } = await import('@/database');
    const lessons = await db
      .select()
      .from(schema.lesson)
      .where(eq(schema.lesson.timetableId, created.id));
    expect(lessons).toHaveLength(1);
    expect(lessons[0]?.requirementId).toBe(support.REQ_A);

    const links = await db
      .select()
      .from(schema.cohortTimetableMtm)
      .where(eq(schema.cohortTimetableMtm.timetableId, created.id));
    expect(links.map((row) => row.cohortId)).toEqual(['c1']);
  });

  test('a draft forked from a published timetable starts without a validity date', async () => {
    const ids = await support.seedMiniSchool();
    await support.setStatus('published');
    const { db } = await import('@/database');
    await db
      .update(schema.timetable)
      .set({ validFrom: '2025-09-01' })
      .where(eq(schema.timetable.id, ids.timetableId));

    const created = await call(
      draft.createDraft,
      { id: ids.timetableId },
      { context: ctx() }
    );
    expect(created.validFrom).toBeNull();
  });

  test('createDraft refuses a draft source', async () => {
    await support.seedMiniSchool();

    await expect(
      call(draft.createDraft, { id: support.TIMETABLE_ID }, { context: ctx() })
    ).rejects.toMatchObject({ code: ERROR_CODE.CONFLICT });
  });

  test('duplicate is an independent draft', async () => {
    const ids = await support.seedMiniSchool();
    await place(ids.timetableId);

    const copy = await call(
      draft.duplicate,
      { id: ids.timetableId },
      { context: ctx() }
    );
    expect(copy.id).not.toBe(ids.timetableId);
    expect(copy.status).toBe('draft');

    const { db } = await import('@/database');
    await db
      .delete(schema.lesson)
      .where(eq(schema.lesson.timetableId, copy.id));

    const original = await db
      .select()
      .from(schema.lesson)
      .where(eq(schema.lesson.timetableId, ids.timetableId));
    expect(original).toHaveLength(1);
  });

  test('publish without force refuses on a strict violation', async () => {
    await support.seedMiniSchool();

    const failure = (await call(
      publish.publish,
      { id: support.TIMETABLE_ID },
      { context: ctx() }
    ).catch((error: unknown) => error)) as {
      code?: string;
      message?: string;
    };

    expect(failure.code).toBe(ERROR_CODE.CONFLICT);
    expect(failure.message).toContain('strict violation');

    const row = await support.readTimetable();
    expect(row.status).toBe('draft');
  });

  test('publish archives the previous row and remaps substitutions', async () => {
    const ids = await support.seedMiniSchool();
    await place(ids.timetableId);
    await support.setStatus('published');

    const created = await call(
      draft.createDraft,
      { id: ids.timetableId },
      { context: ctx() }
    );

    const { db } = await import('@/database');
    const previousLesson = (
      await db
        .select()
        .from(schema.lesson)
        .where(eq(schema.lesson.timetableId, ids.timetableId))
    )[0];
    const newLesson = (
      await db
        .select()
        .from(schema.lesson)
        .where(eq(schema.lesson.timetableId, created.id))
    )[0];
    expect(previousLesson).toBeDefined();
    expect(newLesson).toBeDefined();

    await db.insert(schema.substitution).values({
      date: new Date('2026-09-10T00:00:00.000Z'),
      id: 'sub-1',
    });
    await db.insert(schema.substitutionLessonMTM).values({
      lessonId: previousLesson?.id ?? '',
      substitutionId: 'sub-1',
    });

    const published = await call(
      publish.publish,
      { force: true, id: created.id, validFrom: '2026-09-01' },
      { context: ctx() }
    );
    expect(published.status).toBe('published');
    expect(
      (await support.readTimetable(created.id)).sourceTimetableId
    ).toBeNull();

    const archived = await support.readTimetable(ids.timetableId);
    expect(archived.status).toBe('archived');
    expect(archived.validTo).toBe('2026-08-31');

    const links = await db
      .select()
      .from(schema.substitutionLessonMTM)
      .where(eq(schema.substitutionLessonMTM.substitutionId, 'sub-1'));
    expect(links).toHaveLength(1);

    const linkedLesson = await db
      .select()
      .from(schema.lesson)
      .where(
        and(
          eq(schema.lesson.id, links[0]?.lessonId ?? ''),
          eq(schema.lesson.timetableId, created.id)
        )
      );
    expect(linkedLesson).toHaveLength(1);

    const publishedRows = await db
      .select()
      .from(schema.timetable)
      .where(eq(schema.timetable.status, 'published'));
    expect(publishedRows).toHaveLength(1);
    expect(publishedRows[0]?.id).toBe(created.id);

    await expect(
      call(publish.publish, { force: true, id: created.id }, { context: ctx() })
    ).rejects.toMatchObject({ code: ERROR_CODE.CONFLICT });
  });

  test('publish aborts when a substitution card has no match', async () => {
    const ids = await support.seedMiniSchool();
    await place(ids.timetableId);
    await support.setStatus('published');

    const created = await call(
      draft.createDraft,
      { id: ids.timetableId },
      { context: ctx() }
    );

    const { db } = await import('@/database');
    await db.insert(schema.substitution).values({
      date: new Date('2026-09-10T00:00:00.000Z'),
      id: 'sub-zero',
    });
    const previousLesson = (
      await db
        .select()
        .from(schema.lesson)
        .where(eq(schema.lesson.timetableId, ids.timetableId))
    )[0];
    await db.insert(schema.substitutionLessonMTM).values({
      lessonId: previousLesson?.id ?? '',
      substitutionId: 'sub-zero',
    });
    await db
      .update(schema.lesson)
      .set({ requirementId: support.REQ_B })
      .where(eq(schema.lesson.timetableId, created.id));

    const failure = (await call(
      publish.publish,
      { force: true, id: created.id, validFrom: '2026-09-01' },
      { context: ctx() }
    ).catch((error: unknown) => error)) as { code?: string; message?: string };

    expect(failure.code).toBe(ERROR_CODE.CONFLICT);
    expect(failure.message).toContain('sub-zero');
    expect((await support.readTimetable(ids.timetableId)).status).toBe(
      'published'
    );
    expect((await support.readTimetable(created.id)).status).toBe('draft');
  });

  test('publish aborts when a substitution card matches twice', async () => {
    const ids = await support.seedMiniSchool();
    await place(ids.timetableId);
    await support.setStatus('published');

    const created = await call(
      draft.createDraft,
      { id: ids.timetableId },
      { context: ctx() }
    );

    const { db } = await import('@/database');
    await db.insert(schema.substitution).values({
      date: new Date('2026-09-10T00:00:00.000Z'),
      id: 'sub-two',
    });
    const previousLesson = (
      await db
        .select()
        .from(schema.lesson)
        .where(eq(schema.lesson.timetableId, ids.timetableId))
    )[0];
    await db.insert(schema.substitutionLessonMTM).values({
      lessonId: previousLesson?.id ?? '',
      substitutionId: 'sub-two',
    });
    await db.insert(schema.lesson).values({
      classroomIds: [],
      dayDefinitionId: 'd1',
      groupsIds: [],
      id: crypto.randomUUID(),
      periodId: 'p1',
      periodsPerWeek: 1,
      requirementId: support.REQ_A,
      subjectId: 's1',
      teacherIds: ['t1'],
      timetableId: created.id,
      weeksDefinitionId: 'w1',
    });

    const failure = (await call(
      publish.publish,
      { force: true, id: created.id, validFrom: '2026-09-01' },
      { context: ctx() }
    ).catch((error: unknown) => error)) as { code?: string; message?: string };

    expect(failure.code).toBe(ERROR_CODE.CONFLICT);
    expect(failure.message).toContain('sub-two');
    expect((await support.readTimetable(ids.timetableId)).status).toBe(
      'published'
    );
    expect((await support.readTimetable(created.id)).status).toBe('draft');
  });
});
