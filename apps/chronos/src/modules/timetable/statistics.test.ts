import { beforeAll, beforeEach, describe, expect, test } from 'bun:test';

const sourceUrl =
  process.env.DATABASE_URL ??
  process.env.CHRONOS_DATABASE_URL ??
  process.env.TEST_DATABASE_URL;
const suite = sourceUrl ? describe : describe.skip;

let support: typeof import('./test-support');
let statistics: typeof import('./statistics');
let payloadLoader: typeof import('./editor-payload');

beforeAll(async () => {
  if (!sourceUrl) {
    return;
  }
  const { ensureTestDatabase, testDatabaseUrl } = await import('./test-db');
  await ensureTestDatabase(sourceUrl, 'filc_test_statistics');
  process.env.CHRONOS_DATABASE_URL = testDatabaseUrl(
    sourceUrl,
    'filc_test_statistics'
  );
  support = await import('./test-support');
  await support.migrate();
  statistics = await import('./statistics');
  payloadLoader = await import('./editor-payload');
});

beforeEach(async () => {
  if (support) {
    await support.truncateAll();
  }
});

suite('timetable statistics (W3.3)', () => {
  test('counts match a manual tally on the mini school', async () => {
    const ids = await support.seedMiniSchool();
    const { db } = await import('@/database');
    const schema = await import('./schema');

    await db.insert(schema.cohort).values({
      classroomIds: [],
      id: 'c2',
      name: '9.B',
      schoolYear: 2026,
      short: '9B',
    });
    await db.insert(schema.cohortTimetableMtm).values({
      cohortId: 'c2',
      timetableId: ids.timetableId,
    });
    await db.insert(schema.timetableConstraint).values({
      enabled: true,
      kind: 'class.educationBlock',
      params: { earliest: 1, latest: 4, minPerDay: 0, maxPerDay: 4 },
      scopeIds: ['c1'],
      scopeType: 'class',
      strict: false,
    });

    // REQ_A: full placement. REQ_B: no teacher/cohort links and no room, so
    // its row must fall back to the requirement's own teacher and cohort.
    await db.insert(schema.lesson).values([
      {
        classroomIds: ['r1'],
        dayDefinitionId: 'd1',
        groupsIds: [],
        id: 'lesson-a',
        locked: false,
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
        id: 'lesson-b',
        locked: false,
        periodId: 'p2',
        periodsPerWeek: 1,
        requirementId: ids.requirementB,
        subjectId: 's1',
        teacherIds: [],
        timetableId: ids.timetableId,
        weeksDefinitionId: 'w1',
      },
    ]);
    await db.insert(schema.lessonCohortMTM).values({
      cohortId: 'c1',
      lessonId: 'lesson-a',
    });

    const payload = await payloadLoader.loadEditorPayload(ids.timetableId);
    const result = statistics.computeStatistics(payload);

    const teacher = result.teachers.find((row) => row.id === 't1');
    expect(teacher).toMatchObject({
      buildings: 1,
      cards: 2,
      days: 1,
      firstPeriod: 1,
      gaps: 0,
      lastPeriod: 2,
      longestRun: 2,
    });

    const classA = result.classes.find((row) => row.id === 'c1');
    expect(classA).toMatchObject({
      buildings: 1,
      cards: 2,
      days: 1,
      firstPeriod: 1,
      gaps: 0,
      lastPeriod: 2,
      longestRun: 2,
    });
    const classB = result.classes.find((row) => row.id === 'c2');
    expect(classB).toMatchObject({
      cards: 0,
      days: 0,
      firstPeriod: null,
      gaps: 0,
      lastPeriod: null,
      longestRun: 0,
    });

    expect(result.rooms).toEqual([
      expect.objectContaining({
        cards: 1,
        freePeriods: 0,
        id: 'r1',
        usedPeriods: 1,
        utilisation: 100,
      }),
    ]);

    expect(result.subjects).toEqual([
      expect.objectContaining({
        classes: 1,
        id: 's1',
        periods: 2,
        teachers: 1,
        perClass: [{ cohortId: 'c1', periods: 2 }],
      }),
    ]);

    expect(result.totals).toEqual({
      cards: 2,
      periods: 2,
      unplaced: 0,
      violationsHard: 0,
      violationsSoft: 0,
    });
  });
});
