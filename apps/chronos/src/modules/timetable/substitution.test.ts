import { afterAll, beforeAll, describe, expect, it, mock } from 'bun:test';
import process from 'node:process';

import { eq, inArray } from 'drizzle-orm';

import type { ChronosContext } from '@/_types/globals';

/**
 * Manual substitutions over the real helpers and handlers: a manual lesson is
 * reused when the slot already has one, created as `origin = 'manual'` when it
 * does not, and removed with its last substitution. The database tests skip
 * when the app has no database configured, and the modules are imported lazily
 * because `@/database` parses the env at import time.
 */
const hasDatabase = Boolean(process.env.CHRONOS_DATABASE_URL);

const noop = () => undefined;

// The guards and the audit/notification side effects are not what these tests
// prove, and the notification dispatcher arms timers that would keep the test
// process alive.
mock.module('@/utils/authorization', () => ({
  getUserPermissions: async () => [],
  getUserPermissionsBulk: async () => new Map(),
  rbac: { can: () => true, registerPermission: noop },
  userHasPermission: async () => true,
}));
mock.module('@/utils/notifications/engine', () => ({
  cancelPendingNotification: noop,
  dispatchPendingNotification: noop,
  enrichUsersWithLanguage: async (users: unknown) => users,
}));
mock.module('@/modules/activity-log/utils/record', () => ({
  recordActivity: async () => undefined,
}));

const loadModules = async () => {
  const [database, schema, substitution, movedLesson] = await Promise.all([
    import('@/database'),
    import('@/modules/timetable/schema'),
    import('@/modules/timetable/substitution'),
    import('@/modules/timetable/moved-lesson'),
  ]);
  return { ...database, ...schema, ...substitution, ...movedLesson };
};

type Modules = Awaited<ReturnType<typeof loadModules>>;
type World = {
  cohortId: string;
  cohortIds: string[];
  substitutionIds: string[];
  timetableId: string;
};

describe.skipIf(!hasDatabase)('manual substitutions', () => {
  let modules: Modules;
  let dayDefinitionId: string;
  let otherDayDefinitionId: string;
  let periodId: string;
  let otherPeriodId: string;
  let subjectId: string;
  let teacherId: string;
  let termAId: string;
  let termBId: string;
  let weekAId: string;
  let weekBId: string;

  const context = {
    anonymousId: null,
    clientIp: '127.0.0.1',
    reqHeaders: new Headers(),
    requestId: crypto.randomUUID(),
    resHeaders: new Headers(),
    session: { id: crypto.randomUUID(), userId: crypto.randomUUID() },
    user: { id: crypto.randomUUID() },
  } as unknown as ChronosContext;

  const createWorld = async (validFrom = '2020-01-01'): Promise<World> => {
    const { cohort, db, timetable } = modules;
    const timetableId = crypto.randomUUID();
    const cohortId = crypto.randomUUID();

    await db.insert(timetable).values({
      id: timetableId,
      name: `manual-${timetableId.slice(0, 8)}`,
      validFrom,
      validTo: '2099-01-01',
    });
    await db.insert(cohort).values({
      id: cohortId,
      name: '10.a',
      short: '10a',
      timetableId,
    });

    return {
      cohortId,
      cohortIds: [cohortId],
      substitutionIds: [],
      timetableId,
    };
  };

  const cleanUpWorld = async (world: World): Promise<void> => {
    const { cohort, db, lesson, substitution, timetable } = modules;

    if (world.substitutionIds.length > 0) {
      await db
        .delete(substitution)
        .where(inArray(substitution.id, world.substitutionIds));
    }
    await db.delete(lesson).where(eq(lesson.timetableId, world.timetableId));
    await db.delete(timetable).where(eq(timetable.id, world.timetableId));
    await db.delete(cohort).where(inArray(cohort.id, world.cohortIds));
  };

  const insertLesson = async (
    world: World,
    values: {
      dayDefinitionId?: string;
      id: string;
      origin?: 'import' | 'manual';
      periodId?: string;
      subjectId?: string | null;
      termDefinitionId?: string | null;
      weeksDefinitionId?: string;
    }
  ) => {
    await modules.db.insert(modules.lesson).values({
      classroomIds: [],
      dayDefinitionId: values.dayDefinitionId ?? dayDefinitionId,
      groupsIds: [],
      id: values.id,
      origin: values.origin ?? 'import',
      periodId: values.periodId ?? periodId,
      periodsPerWeek: 1,
      subjectId: values.subjectId === undefined ? subjectId : values.subjectId,
      teacherIds: [teacherId],
      termDefinitionId: values.termDefinitionId ?? termAId,
      timetableId: world.timetableId,
      weeksDefinitionId: values.weeksDefinitionId ?? weekAId,
    });
    await modules.db
      .insert(modules.lessonCohortMTM)
      .values({ cohortId: world.cohortId, lessonId: values.id });
  };

  beforeAll(async () => {
    modules = await loadModules();
    const {
      dayDefinition,
      db,
      period,
      subject,
      teacher,
      termDefinition,
      weekDefinition,
    } = modules;

    dayDefinitionId = crypto.randomUUID();
    otherDayDefinitionId = crypto.randomUUID();
    periodId = crypto.randomUUID();
    otherPeriodId = crypto.randomUUID();
    subjectId = crypto.randomUUID();
    teacherId = crypto.randomUUID();
    weekAId = crypto.randomUUID();
    weekBId = crypto.randomUUID();
    termAId = crypto.randomUUID();
    termBId = crypto.randomUUID();

    await db.insert(weekDefinition).values([
      { id: weekAId, name: 'Week A', short: 'A', weeks: [] },
      { id: weekBId, name: 'Week B', short: 'B', weeks: [] },
    ]);
    await db.insert(termDefinition).values([
      { id: termAId, name: 'Term A', short: 'TA', terms: [] },
      { id: termBId, name: 'Term B', short: 'TB', terms: [] },
    ]);
    await db.insert(dayDefinition).values([
      { days: [], id: dayDefinitionId, name: 'Monday', short: 'Mon' },
      {
        days: [],
        id: otherDayDefinitionId,
        name: 'Tuesday',
        short: 'Tue',
      },
    ]);
    await db.insert(period).values([
      {
        endTime: '08:45:00',
        id: periodId,
        period: 1,
        startTime: '08:00:00',
      },
      {
        endTime: '09:45:00',
        id: otherPeriodId,
        period: 2,
        startTime: '09:00:00',
      },
    ]);
    await db.insert(subject).values({
      id: subjectId,
      name: 'Mathematics',
      short: 'MATH',
    });
    await db.insert(teacher).values({
      firstName: 'Original',
      id: teacherId,
      lastName: 'Teacher',
      short: 'OT',
    });
  });

  afterAll(async () => {
    if (!modules) {
      return;
    }
    const {
      dayDefinition,
      db,
      period,
      subject,
      teacher,
      termDefinition,
      weekDefinition,
    } = modules;

    await db
      .delete(dayDefinition)
      .where(
        inArray(dayDefinition.id, [dayDefinitionId, otherDayDefinitionId])
      );
    await db
      .delete(period)
      .where(inArray(period.id, [periodId, otherPeriodId]));
    await db.delete(subject).where(eq(subject.id, subjectId));
    await db.delete(teacher).where(eq(teacher.id, teacherId));
    await db
      .delete(weekDefinition)
      .where(inArray(weekDefinition.id, [weekAId, weekBId]));
    await db
      .delete(termDefinition)
      .where(inArray(termDefinition.id, [termAId, termBId]));
  });

  it('reuses an existing lesson when the subject is left empty', async () => {
    const world = await createWorld();

    try {
      const existingId = crypto.randomUUID();
      await insertLesson(world, {
        id: existingId,
        origin: 'import',
        subjectId,
        termDefinitionId: termBId,
        weeksDefinitionId: weekBId,
      });

      const lessonId = await modules.findOrCreateManualLesson(modules.db, {
        cohortId: world.cohortId,
        dayDefinitionId,
        periodId,
        subjectId: null,
        teacherId,
        termDefinitionId: termAId,
        timetableId: world.timetableId,
        weeksDefinitionId: weekAId,
      });

      expect(lessonId).toBe(existingId);

      const lessonIds = await modules.db
        .select({ id: modules.lesson.id })
        .from(modules.lesson)
        .where(eq(modules.lesson.timetableId, world.timetableId));
      expect(lessonIds).toHaveLength(1);
      expect(lessonIds[0]?.id).toBe(existingId);
    } finally {
      await cleanUpWorld(world);
    }
  });

  it('creates one manual lesson and copies its week and term from the timetable', async () => {
    const world = await createWorld();

    try {
      // A lesson in the same slot but another cohort: it must win over the
      // timetable's other lessons as the source of the week and term.
      const otherCohortId = crypto.randomUUID();
      world.cohortIds.push(otherCohortId);
      await modules.db.insert(modules.cohort).values({
        id: otherCohortId,
        name: '10.b',
        short: '10b',
        timetableId: world.timetableId,
      });

      const sameSlotId = crypto.randomUUID();
      await modules.db.insert(modules.lesson).values({
        classroomIds: [],
        dayDefinitionId,
        groupsIds: [],
        id: sameSlotId,
        periodId,
        periodsPerWeek: 1,
        subjectId,
        teacherIds: [teacherId],
        termDefinitionId: termBId,
        timetableId: world.timetableId,
        weeksDefinitionId: weekBId,
      });
      await modules.db
        .insert(modules.lessonCohortMTM)
        .values({ cohortId: otherCohortId, lessonId: sameSlotId });

      // Any other lesson of the timetable, carrying the global fallback values.
      const otherLessonId = crypto.randomUUID();
      await insertLesson(world, {
        dayDefinitionId: otherDayDefinitionId,
        id: otherLessonId,
        origin: 'import',
        periodId: otherPeriodId,
        subjectId,
        termDefinitionId: termAId,
        weeksDefinitionId: weekAId,
      });

      const lessonId = await modules.findOrCreateManualLesson(modules.db, {
        cohortId: world.cohortId,
        dayDefinitionId,
        periodId,
        subjectId: null,
        teacherId,
        termDefinitionId: termAId,
        timetableId: world.timetableId,
        weeksDefinitionId: weekAId,
      });

      expect(lessonId).not.toBe(sameSlotId);
      expect(lessonId).not.toBe(otherLessonId);

      const [created] = await modules.db
        .select()
        .from(modules.lesson)
        .where(eq(modules.lesson.id, lessonId));

      expect(created?.origin).toBe('manual');
      expect(created?.subjectId).toBeNull();
      expect(created?.weeksDefinitionId).toBe(weekBId);
      expect(created?.termDefinitionId).toBe(termBId);
      expect(created?.classroomIds).toEqual([]);
      expect(created?.groupsIds).toEqual([]);

      const lessons = await modules.db
        .select({ id: modules.lesson.id })
        .from(modules.lesson)
        .where(eq(modules.lesson.timetableId, world.timetableId));
      expect(lessons).toHaveLength(3);
    } finally {
      await cleanUpWorld(world);
    }
  });

  it('deletes the manual lesson with its last substitution', async () => {
    const world = await createWorld();

    try {
      const lessonId = crypto.randomUUID();
      await insertLesson(world, {
        id: lessonId,
        origin: 'manual',
        subjectId: null,
      });

      const substitutionId = crypto.randomUUID();
      world.substitutionIds.push(substitutionId);
      await modules.db.insert(modules.substitution).values({
        date: new Date('2026-12-07T00:00:00Z'),
        id: substitutionId,
        substituter: null,
      });
      await modules.db
        .insert(modules.substitutionLessonMTM)
        .values({ lessonId, substitutionId });

      await modules.deleteSubstitution.callable({ context })({
        id: substitutionId,
      });

      const substitutions = await modules.db
        .select({ id: modules.substitution.id })
        .from(modules.substitution)
        .where(eq(modules.substitution.id, substitutionId));
      expect(substitutions).toHaveLength(0);

      const lessons = await modules.db
        .select({ id: modules.lesson.id })
        .from(modules.lesson)
        .where(eq(modules.lesson.id, lessonId));
      expect(lessons).toHaveLength(0);
    } finally {
      await cleanUpWorld(world);
    }
  });

  it('deletes the manual lesson when an update unlinks it', async () => {
    const world = await createWorld();

    try {
      const lessonId = crypto.randomUUID();
      await insertLesson(world, {
        id: lessonId,
        origin: 'manual',
        subjectId: null,
      });

      const substitutionId = crypto.randomUUID();
      world.substitutionIds.push(substitutionId);
      await modules.db.insert(modules.substitution).values({
        date: new Date('2026-12-07T00:00:00Z'),
        id: substitutionId,
        substituter: null,
      });
      await modules.db
        .insert(modules.substitutionLessonMTM)
        .values({ lessonId, substitutionId });

      await modules.updateSubstitution.callable({ context })({
        comment: null,
        id: substitutionId,
        lessonIds: [],
      });

      const lessons = await modules.db
        .select({ id: modules.lesson.id })
        .from(modules.lesson)
        .where(eq(modules.lesson.id, lessonId));
      expect(lessons).toHaveLength(0);
    } finally {
      await cleanUpWorld(world);
    }
  });

  it('keeps a manual lesson still linked by another substitution', async () => {
    const world = await createWorld();

    try {
      const lessonId = crypto.randomUUID();
      await insertLesson(world, {
        id: lessonId,
        origin: 'manual',
        subjectId: null,
      });

      const firstId = crypto.randomUUID();
      const secondId = crypto.randomUUID();
      world.substitutionIds.push(firstId, secondId);
      await modules.db.insert(modules.substitution).values([
        {
          date: new Date('2026-12-07T00:00:00Z'),
          id: firstId,
          substituter: null,
        },
        {
          date: new Date('2026-12-14T00:00:00Z'),
          id: secondId,
          substituter: null,
        },
      ]);
      await modules.db.insert(modules.substitutionLessonMTM).values([
        { lessonId, substitutionId: firstId },
        { lessonId, substitutionId: secondId },
      ]);

      await modules.deleteSubstitution.callable({ context })({ id: firstId });

      const lessons = await modules.db
        .select({ id: modules.lesson.id })
        .from(modules.lesson)
        .where(eq(modules.lesson.id, lessonId));
      expect(lessons).toHaveLength(1);

      const remainingLinks = await modules.db
        .select({
          substitutionId: modules.substitutionLessonMTM.substitutionId,
        })
        .from(modules.substitutionLessonMTM)
        .where(eq(modules.substitutionLessonMTM.lessonId, lessonId));
      expect(remainingLinks).toEqual([{ substitutionId: secondId }]);
    } finally {
      await cleanUpWorld(world);
    }
  });

  it('rejects a manual lesson as a moved-lesson source', async () => {
    // A moved lesson only accepts lessons from the active timetable, so make
    // this world the active one.
    const { toDateOnlyString } = await import('@/utils/date');
    const world = await createWorld(toDateOnlyString(new Date()));

    try {
      const lessonId = crypto.randomUUID();
      await insertLesson(world, {
        id: lessonId,
        origin: 'manual',
        subjectId: null,
      });

      await expect(
        modules.createMovedLesson.callable({ context })({
          date: new Date('2026-12-07T12:00:00Z'),
          lessonIds: [lessonId],
        })
      ).rejects.toMatchObject({
        code: 'VALIDATION',
        message: expect.stringContaining('Invalid lesson ids provided'),
      });
    } finally {
      await cleanUpWorld(world);
    }
  });
});
