import { beforeAll, beforeEach, describe, expect, mock, test } from 'bun:test';

import { call } from '@orpc/server';
import { and, eq } from 'drizzle-orm';

import type { DeliveryJob } from '@/utils/notifications/types';

type ModuleSupport = typeof import('./test-support');

const sourceUrl =
  process.env.DATABASE_URL ??
  process.env.CHRONOS_DATABASE_URL ??
  process.env.TEST_DATABASE_URL;
const suite = sourceUrl ? describe : describe.skip;

const jobs: DeliveryJob[] = [];

const noop = () => undefined;
mock.module('@logtape/logtape', () => ({
  getLogger: () => ({
    debug: noop,
    error: noop,
    info: noop,
    trace: noop,
    warn: noop,
    warning: noop,
  }),
}));
// The inbox row is what the test reads; the delivery queue would reach SMTP
// and FCM, so it only records the jobs the engine hands it.
mock.module('@/utils/notifications/queue', () => ({
  enqueue: (job: DeliveryJob) => {
    jobs.push(job);
  },
}));

let support: ModuleSupport;
let draft: typeof import('./draft');
let publish: typeof import('./publish');
let schema: typeof import('./schema');

beforeAll(async () => {
  if (!sourceUrl) {
    return;
  }
  const { ensureTestDatabase, testDatabaseUrl } = await import('./test-db');
  await ensureTestDatabase(sourceUrl, 'filc_test_publish_notifications');
  process.env.CHRONOS_DATABASE_URL = testDatabaseUrl(
    sourceUrl,
    'filc_test_publish_notifications'
  );
  support = await import('./test-support');
  await support.migrate();
  draft = await import('./draft');
  publish = await import('./publish');
  schema = await import('./schema');

  const { registerHandler } = await import('@/utils/notifications/engine');
  const { timetableNotifications } =
    await import('@/modules/timetable/_notifications');
  for (const handler of timetableNotifications) {
    registerHandler(handler);
  }
});

beforeEach(async () => {
  jobs.length = 0;
  if (support) {
    await support.truncateAll();
  }
});

const ctx = () => support.contextFor(support.USER_A, 'Alice');

const place = async (
  timetableId: string,
  requirementId: string,
  teacherId: string,
  periodId: string
) => {
  const { db } = await import('@/database');
  await db.insert(schema.lesson).values({
    classroomIds: [],
    dayDefinitionId: 'd1',
    groupsIds: [],
    id: crypto.randomUUID(),
    periodId,
    periodsPerWeek: 1,
    requirementId,
    subjectId: 's1',
    teacherIds: [teacherId],
    timetableId,
    weeksDefinitionId: 'w1',
  });
};

const linkTeachers = async () => {
  const { db } = await import('@/database');
  await db.insert(schema.teacher).values({
    firstName: 'Tanár',
    id: 't2',
    lastName: 'Kettő',
    short: 'T2',
    userId: support.USER_B,
  });
  await db
    .update(schema.teacher)
    .set({ userId: support.USER_A })
    .where(eq(schema.teacher.id, 't1'));
};

const settle = async (ms = 100) => {
  await new Promise((resolve) => setTimeout(resolve, ms));
};

const seedPublishedWeek = async () => {
  const ids = await support.seedMiniSchool();
  await linkTeachers();
  await place(ids.timetableId, ids.requirementA, 't1', 'p1');
  await place(ids.timetableId, ids.requirementB, 't2', 'p2');
  await support.setStatus('published');
  return ids;
};

suite('timetable publish notifications', () => {
  test('a publish with one moved card notifies exactly the affected teacher', async () => {
    const ids = await seedPublishedWeek();
    const created = await call(
      draft.createDraft,
      { id: ids.timetableId },
      { context: ctx() }
    );

    const { db } = await import('@/database');
    await db
      .update(schema.lesson)
      .set({ dayDefinitionId: 'd2' })
      .where(
        and(
          eq(schema.lesson.timetableId, created.id),
          eq(schema.lesson.requirementId, ids.requirementA)
        )
      );

    await call(
      publish.publish,
      { force: true, id: created.id, validFrom: '2026-09-01' },
      { context: ctx() }
    );
    await settle();

    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.userId).toBe(support.USER_A);
    expect(jobs[0]?.type).toBe('timetable_published');
    expect(jobs[0]?.title).toBe('Órarend publikálva');
    expect(jobs[0]?.content).toContain('1 órád változott.');
  });

  test('notifies each affected teacher exactly once', async () => {
    const ids = await seedPublishedWeek();
    const created = await call(
      draft.createDraft,
      { id: ids.timetableId },
      { context: ctx() }
    );

    const { db } = await import('@/database');
    await db
      .update(schema.lesson)
      .set({ dayDefinitionId: 'd2' })
      .where(eq(schema.lesson.timetableId, created.id));

    await call(
      publish.publish,
      { force: true, id: created.id, validFrom: '2026-09-01' },
      { context: ctx() }
    );
    await settle();

    expect(jobs).toHaveLength(2);
    expect(new Set(jobs.map((job) => job.userId))).toEqual(
      new Set([support.USER_A, support.USER_B])
    );
  });

  test('a teacher who opted out gets no notification', async () => {
    const ids = await seedPublishedWeek();
    const { db } = await import('@/database');
    const { userPreferences } = await import('@/modules/notifications/schema');
    await db.insert(userPreferences).values({
      notificationPreferences: { timetablePublished: false },
      userId: support.USER_A,
    });

    const created = await call(
      draft.createDraft,
      { id: ids.timetableId },
      { context: ctx() }
    );
    await db
      .update(schema.lesson)
      .set({ dayDefinitionId: 'd2' })
      .where(
        and(
          eq(schema.lesson.timetableId, created.id),
          eq(schema.lesson.requirementId, ids.requirementA)
        )
      );

    await call(
      publish.publish,
      { force: true, id: created.id, validFrom: '2026-09-01' },
      { context: ctx() }
    );
    await settle();

    expect(jobs).toHaveLength(0);
  });

  test('a repeated raise under the same dedupe key delivers once', async () => {
    const ids = await seedPublishedWeek();
    const { dispatchPendingNotification } =
      await import('@/utils/notifications/engine');
    const payload = {
      changedCards: 1,
      teacherId: 't1',
      timetableId: ids.timetableId,
      timetableName: 'Teszt órarend',
      validFrom: '2026-09-01',
    };
    const key = `timetable:${ids.timetableId}:teacher:t1`;
    dispatchPendingNotification(key, 'timetable_published', payload);
    dispatchPendingNotification(key, 'timetable_published', payload);
    await settle();

    expect(jobs).toHaveLength(1);
  });

  test('a publish with no changes notifies nobody', async () => {
    const ids = await seedPublishedWeek();
    const created = await call(
      draft.createDraft,
      { id: ids.timetableId },
      { context: ctx() }
    );

    await call(
      publish.publish,
      { force: true, id: created.id, validFrom: '2026-09-01' },
      { context: ctx() }
    );
    await settle();

    expect(jobs).toHaveLength(0);
  });
});
