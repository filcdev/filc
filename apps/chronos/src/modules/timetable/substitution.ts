import type { Lesson } from '@filcdev/api/domains/timetable/lesson';
import { permissions } from '@filcdev/api/permissions';
import { getLogger } from '@logtape/logtape';
import { ORPCError } from '@orpc/server';
import { and, asc, eq, gte, inArray, isNull, ne, sql } from 'drizzle-orm';

import { db } from '@/database';
import { requireAuthorization } from '@/middleware/auth';
import { recordActivity } from '@/modules/activity-log/utils/record';
import {
  cohort,
  dayDefinition,
  lesson,
  lessonCohortMTM,
  period,
  subject,
  substitution,
  substitutionLessonMTM,
  teacher,
  termDefinition,
  weekDefinition,
} from '@/modules/timetable/schema';
import { getActiveTimetableId } from '@/modules/timetable/utils/active';
import {
  enrichLessons,
  loadLessonsByIds,
} from '@/modules/timetable/utils/enrich-lessons';
import { loadSubstitutionNotificationPayload } from '@/modules/timetable/utils/substitution-notifications';
import {
  getWeekdayInSchoolTimeZone,
  isMatchingWeekday,
} from '@/modules/timetable/utils/weekday';
import { base } from '@/orpc';
import { env } from '@/utils/environment';
import { badRequest, conflict, notFound } from '@/utils/http';
import {
  cancelPendingNotification,
  dispatchPendingNotification,
} from '@/utils/notifications/engine';
import { diffActivity } from '@/utils/values';

const logger = getLogger(['chronos', 'timetable', 'substitution']);

// Type for both database and transaction instances used by helpers
type TxOrDb = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

function areLessonsCompatible(
  aId: string,
  bId: string,
  lessonCohorts: Map<string, Set<string>>
): boolean {
  if (aId === bId) {
    return true;
  }
  const aCohorts = lessonCohorts.get(aId);
  const bCohorts = lessonCohorts.get(bId);
  if (!(aCohorts && bCohorts)) {
    return false;
  }
  for (const cohortId of aCohorts) {
    if (bCohorts.has(cohortId)) {
      return true;
    }
  }
  return false;
}

// A substituter may cover multiple lessons in the same period only when those
// lessons are the same lesson or share a cohort. Check the incoming lessons
// against each other before any of the existing-substitution early returns.
async function assertIncomingLessonsCompatible(
  dbOrTx: TxOrDb,
  incomingLessons: { id: string; periodId: string | null }[]
): Promise<void> {
  if (incomingLessons.length < 2) {
    return;
  }

  const cohortLinks = await dbOrTx
    .select({
      cohortId: lessonCohortMTM.cohortId,
      lessonId: lessonCohortMTM.lessonId,
    })
    .from(lessonCohortMTM)
    .where(
      inArray(
        lessonCohortMTM.lessonId,
        incomingLessons.map((l) => l.id)
      )
    );

  const lessonCohorts = new Map<string, Set<string>>();
  for (const link of cohortLinks) {
    const cohorts = lessonCohorts.get(link.lessonId) ?? new Set<string>();
    cohorts.add(link.cohortId);
    lessonCohorts.set(link.lessonId, cohorts);
  }

  const lessonsByPeriod = new Map<string, string[]>();
  for (const current of incomingLessons) {
    if (current.periodId == null) {
      continue;
    }
    const ids = lessonsByPeriod.get(current.periodId) ?? [];
    ids.push(current.id);
    lessonsByPeriod.set(current.periodId, ids);
  }

  assertPeriodsCompatible(lessonsByPeriod, lessonCohorts);
}

// Throw 409 CONFLICT when any two lessons sharing a period are unrelated.
function assertPeriodsCompatible(
  lessonsByPeriod: Map<string, string[]>,
  lessonCohorts: Map<string, Set<string>>
): void {
  for (const ids of lessonsByPeriod.values()) {
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        const a = ids[i];
        const b = ids[j];
        if (a === undefined || b === undefined) {
          continue;
        }
        if (!areLessonsCompatible(a, b, lessonCohorts)) {
          throw conflict(
            'Teacher already has a substitution in the same period on this date'
          );
        }
      }
    }
  }
}

// Check if a teacher already has a substitution in any of the same periods
// on the same date. Throws 409 CONFLICT if an overlap is detected.
async function checkTeacherSubstitutionConflict(
  dbOrTx: TxOrDb,
  date: Date,
  substituter: string | null | undefined,
  lessonIds: string[],
  excludeSubstitutionId?: string
): Promise<void> {
  // Early return if substituter is null or undefined (no conflict possible)
  if (substituter == null) {
    return;
  }

  // Early return if no lessons to check (empty array would produce invalid SQL)
  if (lessonIds.length === 0) {
    return;
  }

  // Get IDs and period IDs for the incoming lessons
  const incomingLessons = await dbOrTx
    .select({ id: lesson.id, periodId: lesson.periodId })
    .from(lesson)
    .where(inArray(lesson.id, lessonIds));

  const incomingPeriodIds = new Set(
    incomingLessons
      .map((l) => l.periodId)
      .filter((id): id is string => id != null)
  );

  // Reject assigning the substituter to unrelated incoming lessons in the same
  // period, even when there is no existing substitution to compare against.
  await assertIncomingLessonsCompatible(dbOrTx, incomingLessons);

  // Find existing substitutions for the same date and substituter
  const conditions = [
    eq(substitution.date, date),
    eq(substitution.substituter, substituter),
  ];
  if (excludeSubstitutionId) {
    conditions.push(ne(substitution.id, excludeSubstitutionId));
  }

  const existingSubstitutions = await dbOrTx
    .select({ id: substitution.id })
    .from(substitution)
    .where(and(...conditions));

  if (existingSubstitutions.length === 0) {
    return;
  }

  const existingSubIds = existingSubstitutions.map((s) => s.id);

  // Get lesson IDs linked to those existing substitutions
  const existingLessons = await dbOrTx
    .select({ lessonId: substitutionLessonMTM.lessonId })
    .from(substitutionLessonMTM)
    .where(inArray(substitutionLessonMTM.substitutionId, existingSubIds));

  const existingLessonIds = existingLessons.map((l) => l.lessonId);

  if (existingLessonIds.length === 0) {
    return;
  }

  // Get IDs and period IDs for those linked lessons
  const existingLessonPeriods = await dbOrTx
    .select({ id: lesson.id, periodId: lesson.periodId })
    .from(lesson)
    .where(inArray(lesson.id, existingLessonIds));

  const existingPeriodIds = new Set(
    existingLessonPeriods
      .map((l) => l.periodId)
      .filter((id): id is string => id != null)
  );

  // Compute the periods shared by incoming and existing lessons
  const overlappingPeriodIds = [...incomingPeriodIds].filter((periodId) =>
    existingPeriodIds.has(periodId)
  );

  if (overlappingPeriodIds.length === 0) {
    return;
  }

  // Fetch cohort links for every involved lesson in a single query so we can
  // allow overlaps where the lessons are the same or share a cohort.
  const allLessonIds = Array.from(
    new Set([
      ...incomingLessons.map((l) => l.id),
      ...existingLessonPeriods.map((l) => l.id),
    ])
  );

  const cohortLinks = await dbOrTx
    .select({
      cohortId: lessonCohortMTM.cohortId,
      lessonId: lessonCohortMTM.lessonId,
    })
    .from(lessonCohortMTM)
    .where(inArray(lessonCohortMTM.lessonId, allLessonIds));

  const lessonCohorts = new Map<string, Set<string>>();
  for (const link of cohortLinks) {
    if (!lessonCohorts.has(link.lessonId)) {
      lessonCohorts.set(link.lessonId, new Set());
    }
    lessonCohorts.get(link.lessonId)?.add(link.cohortId);
  }

  for (const periodId of overlappingPeriodIds) {
    const incomingInPeriod = incomingLessons.filter(
      (l) => l.periodId === periodId
    );
    const existingInPeriod = existingLessonPeriods.filter(
      (l) => l.periodId === periodId
    );

    // Only allow the overlap when every incoming/existing lesson pair in this
    // period is the same lesson or shares a cohort. A single unrelated pair
    // means the substituter would cover two different classes at once, which
    // is a real conflict.
    const allPairsCompatible = incomingInPeriod.every((incoming) =>
      existingInPeriod.every((existing) =>
        areLessonsCompatible(incoming.id, existing.id, lessonCohorts)
      )
    );

    if (allPairsCompatible) {
      continue;
    }

    throw conflict(
      'Teacher already has a substitution in the same period on this date'
    );
  }
}

// Resolve effective update values and delegate to checkTeacherSubstitutionConflict.
async function validateUpdateTeacherConflict(
  dbOrTx: TxOrDb,
  id: string,
  body: {
    date?: Date | undefined;
    substituter?: string | null | undefined;
    lessonIds?: string[] | null | undefined;
  },
  existing: { date: Date; substituter: string | null }
): Promise<void> {
  const effectiveSubstituter =
    'substituter' in body ? body.substituter : existing.substituter;
  if (effectiveSubstituter == null) {
    return;
  }

  const existingLessonRecords = await dbOrTx
    .select({ lessonId: substitutionLessonMTM.lessonId })
    .from(substitutionLessonMTM)
    .where(eq(substitutionLessonMTM.substitutionId, id));
  const existingLessonIds = existingLessonRecords.map((r) => r.lessonId);

  const effectiveLessonIds =
    body.lessonIds == null ? existingLessonIds : body.lessonIds;

  await checkTeacherSubstitutionConflict(
    dbOrTx,
    body.date ?? existing.date,
    effectiveSubstituter,
    effectiveLessonIds,
    id
  );
}

export const getAllSubstitutions = base.timetable.substitutions.list.handler(
  async () => {
    // First get all substitutions with their lesson IDs
    const substitutions = await db
      .select({
        lessonIds: sql<string[]>`COALESCE(
          ARRAY_AGG(DISTINCT ${substitutionLessonMTM.lessonId}) FILTER (WHERE ${substitutionLessonMTM.lessonId} IS NOT NULL),
          ARRAY[]::text[]
        )`.as('lessonIds'),
        substitution,
        // Public shape: these responses are unauthenticated and the substituter
        // is only ever displayed by name, so the email and linked user account
        // stay in the database. `id` must stay first — drizzle nulls a
        // left-joined nested object whose first selected column is NULL.
        // biome-ignore assist/source/useSortedKeys: see above
        teacher: {
          id: teacher.id,
          firstName: teacher.firstName,
          lastName: teacher.lastName,
          short: teacher.short,
        },
      })
      .from(substitution)
      .leftJoin(teacher, eq(substitution.substituter, teacher.id))
      .leftJoin(
        substitutionLessonMTM,
        eq(substitution.id, substitutionLessonMTM.substitutionId)
      )
      .groupBy(
        substitution.id,
        teacher.id,
        teacher.firstName,
        teacher.lastName,
        teacher.short
      );

    // Collect all unique lesson IDs
    const allLessonIds = Array.from(
      new Set(substitutions.flatMap((s) => s.lessonIds))
    );

    // Enrich every linked lesson. A substitution keeps pointing at the lesson
    // it was created for, even after that lesson's timetable is retired, so
    // this must not be scoped to the active timetable.
    const enrichedLessons = await enrichLessons(
      await loadLessonsByIds(allLessonIds)
    );
    const lessonMap = new Map(enrichedLessons.map((l) => [l.id, l]));

    // Map lessons back to substitutions
    const result = substitutions.map((s) => ({
      lessons: s.lessonIds
        .map((id) => lessonMap.get(id))
        .filter((l): l is Lesson => l !== undefined),
      substitution: s.substitution,
      teacher: s.teacher,
    }));

    // Sort by date ascending, then by lowest lesson period number ascending
    // so that e.g. 1st Period appears before 4th Period on the same day.
    result.sort((a, b) => {
      const dateDiff =
        new Date(a.substitution.date).getTime() -
        new Date(b.substitution.date).getTime();
      if (dateDiff !== 0) {
        return dateDiff;
      }

      const minPeriod = (entry: (typeof result)[number]) =>
        Math.min(
          ...entry.lessons.map(
            (l) => l?.period?.period ?? Number.MAX_SAFE_INTEGER
          )
        );
      return minPeriod(a) - minPeriod(b);
    });

    return { items: result, total: result.length };
  }
);

export const getRelevantSubstitutions =
  base.timetable.substitutions.relevant.handler(async () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const substitutions = await db
      .select({
        lessons: sql<string[]>`COALESCE(
          ARRAY_AGG(${substitutionLessonMTM.lessonId}) FILTER (WHERE ${substitutionLessonMTM.lessonId} IS NOT NULL),
          ARRAY[]::text[]
        )`.as('lessons'),
        substitution,
        // Public shape: unauthenticated response, name only (see `list`).
        // biome-ignore assist/source/useSortedKeys: `id` must be first — drizzle nulls a left-joined nested object whose first selected column is NULL
        teacher: {
          id: teacher.id,
          firstName: teacher.firstName,
          lastName: teacher.lastName,
          short: teacher.short,
        },
      })
      .from(substitution)
      .leftJoin(teacher, eq(substitution.substituter, teacher.id))
      .leftJoin(
        substitutionLessonMTM,
        eq(substitution.id, substitutionLessonMTM.substitutionId)
      )
      .leftJoin(lesson, eq(substitutionLessonMTM.lessonId, lesson.id))
      .leftJoin(period, eq(lesson.periodId, period.id))
      .where(gte(substitution.date, today))
      .groupBy(substitution.id, teacher.id)
      .orderBy(asc(substitution.date), asc(sql`MIN(${period.period})`));

    return { items: substitutions, total: substitutions.length };
  });

export const getRelevantSubstitutionsForCohort =
  base.timetable.substitutions.relevantForCohort.handler(async ({ input }) => {
    const { cohortId } = input;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const substitutions = await db
      .select({
        lessons: sql<string[]>`COALESCE(
          ARRAY_AGG(${substitutionLessonMTM.lessonId}) FILTER (WHERE ${substitutionLessonMTM.lessonId} IS NOT NULL),
          ARRAY[]::text[]
        )`.as('lessons'),
        substitution,
        // Public shape: unauthenticated response, name only (see `list`).
        // biome-ignore assist/source/useSortedKeys: `id` must be first — drizzle nulls a left-joined nested object whose first selected column is NULL
        teacher: {
          id: teacher.id,
          firstName: teacher.firstName,
          lastName: teacher.lastName,
          short: teacher.short,
        },
      })
      .from(substitution)
      .leftJoin(teacher, eq(substitution.substituter, teacher.id))
      .leftJoin(
        substitutionLessonMTM,
        eq(substitution.id, substitutionLessonMTM.substitutionId)
      )
      .leftJoin(lesson, eq(substitutionLessonMTM.lessonId, lesson.id))
      .leftJoin(period, eq(lesson.periodId, period.id))
      .leftJoin(lessonCohortMTM, eq(lesson.id, lessonCohortMTM.lessonId))
      .leftJoin(cohort, eq(lessonCohortMTM.cohortId, cohort.id))
      .where(and(gte(substitution.date, today), eq(cohort.id, cohortId)))
      .groupBy(substitution.id, teacher.id)
      .orderBy(asc(substitution.date), asc(sql`MIN(${period.period})`));

    return {
      cohortId,
      substitutions,
    };
  });

export const createSubstitution = base.timetable.substitutions.create
  .use(requireAuthorization(permissions.substitutionCreate))
  .handler(async ({ context, input }) => {
    const { lessonIds, date, substituter, comment } = input;

    const lessonCount = await db.$count(lesson, inArray(lesson.id, lessonIds));

    if (lessonCount !== lessonIds.length) {
      throw badRequest(
        `attempted to substitute non-existent lesson(s), wanted: ${lessonIds.length}, got: ${lessonCount}`
      );
    }

    const result = await db.transaction(
      async (tx) => {
        await checkTeacherSubstitutionConflict(
          tx,
          date,
          substituter,
          lessonIds
        );

        const [insertedSubstitution] = await tx
          .insert(substitution)
          .values({
            comment,
            date,
            id: crypto.randomUUID(),
            substituter,
          })
          .returning();

        if (!insertedSubstitution) {
          throw new ORPCError('INTERNAL', {
            cause:
              env.mode === 'development'
                ? 'No substitution returned from insert query'
                : undefined,
            message: 'Failed to create substitution.',
          });
        }

        // Insert the many-to-many relationships
        const mtmValues = lessonIds.map((lessonId) => ({
          lessonId,
          substitutionId: insertedSubstitution.id,
        }));

        await tx.insert(substitutionLessonMTM).values(mtmValues);

        await recordActivity(
          context,
          {
            action: 'create',
            entityId: insertedSubstitution.id,
            entityType: 'substitution',
            metadata: {
              comment: comment ?? null,
              date: date.toISOString(),
              lessonIds,
              substituter: substituter ?? null,
            },
          },
          tx
        );

        return insertedSubstitution;
      },
      { isolationLevel: 'serializable' }
    );

    const payload = await loadSubstitutionNotificationPayload(result.id);
    if (payload) {
      dispatchPendingNotification(result.id, 'substitution', payload);
      dispatchPendingNotification(result.id, 'substitution_teacher', payload);
    } else {
      logger.warning('substitution notification skipped', {
        requestId: context.requestId,
        substitutionId: result.id,
      });
    }

    return result;
  });

// Manual substitution creation.
//
// Unlike the regular create endpoint, this does not require the caller to know
// the IDs of existing lessons. Instead the caller supplies the teacher being
// replaced together with a manual lesson time (day + period), a subject and a
// cohort. We then find-or-create a lesson that matches that combination inside
// the active timetable and link the substitution to it.

// Find an existing lesson that matches the manual substitution parameters, or
// create one if none exists yet. Returns the lesson id.
export async function findOrCreateManualLesson(
  tx: TxOrDb,
  params: {
    cohortId: string;
    dayDefinitionId: string;
    periodId: string;
    subjectId: string | null;
    teacherId: string;
    timetableId: string;
    weeksDefinitionId: string;
    termDefinitionId: string | null;
  }
): Promise<string> {
  const {
    cohortId,
    dayDefinitionId,
    periodId,
    subjectId,
    teacherId,
    timetableId,
    weeksDefinitionId,
    termDefinitionId,
  } = params;

  const subjectCondition =
    subjectId === null
      ? isNull(lesson.subjectId)
      : eq(lesson.subjectId, subjectId);

  const existing = await tx
    .select({ lessonId: lessonCohortMTM.lessonId })
    .from(lessonCohortMTM)
    .innerJoin(lesson, eq(lessonCohortMTM.lessonId, lesson.id))
    .where(
      and(
        eq(lessonCohortMTM.cohortId, cohortId),
        eq(lesson.timetableId, timetableId),
        eq(lesson.dayDefinitionId, dayDefinitionId),
        eq(lesson.periodId, periodId),
        subjectCondition,
        // teacherIds is a text array; check it contains the teacher
        sql`${lesson.teacherIds} @> ARRAY[${teacherId}]::text[]`
      )
    )
    .limit(1);

  if (existing.length > 0) {
    return existing[0]?.lessonId ?? '';
  }

  // A manual substitution may leave the subject empty, or name a subject the
  // stored lesson does not carry. The slot itself is still the same lesson, so
  // match it by teacher + slot alone and prefer the row that has a subject.
  const sameSlot = await tx
    .select({ lessonId: lessonCohortMTM.lessonId })
    .from(lessonCohortMTM)
    .innerJoin(lesson, eq(lessonCohortMTM.lessonId, lesson.id))
    .where(
      and(
        eq(lessonCohortMTM.cohortId, cohortId),
        eq(lesson.timetableId, timetableId),
        eq(lesson.dayDefinitionId, dayDefinitionId),
        eq(lesson.periodId, periodId),
        ne(lesson.origin, 'manual'),
        sql`${lesson.teacherIds} @> ARRAY[${teacherId}]::text[]`
      )
    )
    .orderBy(sql`${lesson.subjectId} nulls last`, asc(lesson.id))
    .limit(1);

  if (sameSlot.length > 0) {
    return sameSlot[0]?.lessonId ?? '';
  }

  // A new lesson must reference a week and term. Copy them from the timetable's
  // own lessons — the same day/period first, then any lesson — and only fall
  // back to the caller's global rows when the timetable has no lessons at all.
  const [sameSlotDefinition] = await tx
    .select({
      termDefinitionId: lesson.termDefinitionId,
      weeksDefinitionId: lesson.weeksDefinitionId,
    })
    .from(lesson)
    .where(
      and(
        eq(lesson.timetableId, timetableId),
        eq(lesson.dayDefinitionId, dayDefinitionId),
        eq(lesson.periodId, periodId)
      )
    )
    .orderBy(asc(lesson.id))
    .limit(1);

  const [timetableDefinition] = sameSlotDefinition
    ? [sameSlotDefinition]
    : await tx
        .select({
          termDefinitionId: lesson.termDefinitionId,
          weeksDefinitionId: lesson.weeksDefinitionId,
        })
        .from(lesson)
        .where(eq(lesson.timetableId, timetableId))
        .orderBy(asc(lesson.id))
        .limit(1);

  const lessonId = crypto.randomUUID();
  await tx.insert(lesson).values({
    classroomIds: [],
    dayDefinitionId,
    groupsIds: [],
    id: lessonId,
    origin: 'manual',
    periodId,
    periodsPerWeek: 1,
    subjectId,
    teacherIds: [teacherId],
    termDefinitionId: timetableDefinition
      ? timetableDefinition.termDefinitionId
      : termDefinitionId,
    timetableId,
    weeksDefinitionId: timetableDefinition
      ? timetableDefinition.weeksDefinitionId
      : weeksDefinitionId,
  });
  await tx.insert(lessonCohortMTM).values({ cohortId, lessonId });
  return lessonId;
}

async function lockAndValidateTeachers(
  tx: TxOrDb,
  teacherId: string,
  substituter: string | null | undefined
): Promise<void> {
  // Lock the teacher and substituter rows (when set) in a deterministic
  // sorted order, so concurrent requests with reversed teacherId/substituter
  // values can't deadlock on the second FOR UPDATE. Locking before validating
  // either row also keeps a concurrent cleanup from deleting a referenced
  // teacher mid-flight.
  const teacherIdsToLock = Array.from(
    new Set([teacherId, ...(substituter ? [substituter] : [])])
  ).sort();

  for (const id of teacherIdsToLock) {
    const [lockedTeacher] = await tx
      .select({ id: teacher.id })
      .from(teacher)
      .where(eq(teacher.id, id))
      .for('update');

    if (!lockedTeacher) {
      throw badRequest(
        id === teacherId
          ? 'Invalid teacher provided'
          : 'Invalid substituter provided'
      );
    }
  }
}

// Manual substitution only takes a date; resolve the matching day definition
// from the standalone day-definition table via the date's weekday.
async function getDayDefinitionIdForDate(date: Date): Promise<string | null> {
  const weekday = getWeekdayInSchoolTimeZone(date);
  const rows = await db
    .select({
      id: dayDefinition.id,
      name: dayDefinition.name,
      short: dayDefinition.short,
    })
    .from(dayDefinition);

  const match = rows.find((row) =>
    isMatchingWeekday(weekday, row.name, row.short)
  );
  return match?.id ?? null;
}

export const createManualSubstitution = base.timetable.substitutions.manual
  .use(requireAuthorization(permissions.substitutionCreate))
  .handler(async ({ context, input }) => {
    const {
      cohortId,
      comment,
      date,
      periodId,
      subjectId,
      substituter,
      teacherId,
    } = input;

    // Validate that all referenced entities exist.
    const [[refTeacher], [refPeriod], [refCohort]] = await Promise.all([
      db
        .select({ id: teacher.id })
        .from(teacher)
        .where(eq(teacher.id, teacherId))
        .limit(1),
      db
        .select({ id: period.id })
        .from(period)
        .where(eq(period.id, periodId))
        .limit(1),
      db
        .select({ id: cohort.id })
        .from(cohort)
        .where(eq(cohort.id, cohortId))
        .limit(1),
    ]);

    if (!refTeacher) {
      throw badRequest('Invalid teacher provided');
    }
    if (!refPeriod) {
      throw badRequest('Invalid period provided');
    }
    if (!refCohort) {
      throw badRequest('Invalid cohort provided');
    }
    if (subjectId !== null) {
      const [refSubject] = await db
        .select({ id: subject.id })
        .from(subject)
        .where(eq(subject.id, subjectId))
        .limit(1);
      if (!refSubject) {
        throw badRequest('Invalid subject provided');
      }
    }

    if (substituter) {
      const [refSubstituter] = await db
        .select({ id: teacher.id })
        .from(teacher)
        .where(eq(teacher.id, substituter))
        .limit(1);
      if (!refSubstituter) {
        throw badRequest('Invalid substituter provided');
      }
    }

    const timetableId = await getActiveTimetableId();
    if (!timetableId) {
      throw new ORPCError('INTERNAL', {
        message: 'No active timetable found',
      });
    }

    const dayDefinitionId = await getDayDefinitionIdForDate(date);
    if (!dayDefinitionId) {
      throw badRequest('No day definition found for the given date');
    }

    const [[weekDef], [termDef]] = await Promise.all([
      db.select({ id: weekDefinition.id }).from(weekDefinition).limit(1),
      db.select({ id: termDefinition.id }).from(termDefinition).limit(1),
    ]);

    if (!weekDef) {
      throw new ORPCError('INTERNAL', {
        message: 'No week definition found',
      });
    }

    const result = await db.transaction(
      async (tx) => {
        await lockAndValidateTeachers(tx, teacherId, substituter);

        const lessonId = await findOrCreateManualLesson(tx, {
          cohortId,
          dayDefinitionId,
          periodId,
          subjectId,
          teacherId,
          termDefinitionId: termDef?.id ?? null,
          timetableId,
          weeksDefinitionId: weekDef.id,
        });

        await checkTeacherSubstitutionConflict(tx, date, substituter, [
          lessonId,
        ]);

        const [insertedSubstitution] = await tx
          .insert(substitution)
          .values({
            comment,
            date,
            id: crypto.randomUUID(),
            substituter,
          })
          .returning();

        if (!insertedSubstitution) {
          throw new ORPCError('INTERNAL', {
            cause:
              env.mode === 'development'
                ? 'No substitution returned from insert query'
                : undefined,
            message: 'Failed to create substitution.',
          });
        }

        await tx.insert(substitutionLessonMTM).values({
          lessonId,
          substitutionId: insertedSubstitution.id,
        });

        await recordActivity(
          context,
          {
            action: 'create',
            entityId: insertedSubstitution.id,
            entityType: 'substitution',
            metadata: {
              comment: comment ?? null,
              date: date.toISOString(),
              lessonIds: [lessonId],
              manual: true,
              substituter: substituter ?? null,
            },
          },
          tx
        );

        return insertedSubstitution;
      },
      { isolationLevel: 'serializable' }
    );

    const payload = await loadSubstitutionNotificationPayload(result.id);
    if (payload) {
      dispatchPendingNotification(result.id, 'substitution', payload);
      dispatchPendingNotification(result.id, 'substitution_teacher', payload);
    } else {
      logger.warning('substitution notification skipped', {
        requestId: context.requestId,
        substitutionId: result.id,
      });
    }

    return result;
  });

export const updateSubstitution = base.timetable.substitutions.update
  .use(requireAuthorization(permissions.substitutionUpdate))
  .handler(async ({ context, input }) => {
    const { id, ...body } = input;

    const [existing] = await db
      .select()
      .from(substitution)
      .where(eq(substitution.id, id))
      .limit(1);

    if (!existing) {
      throw notFound('Substitution not found');
    }

    if (body.lessonIds?.length) {
      const lessonCount = await db.$count(
        lesson,
        inArray(lesson.id, body.lessonIds)
      );
      if (lessonCount !== body.lessonIds.length) {
        throw badRequest(
          `Some lessons don't exist, wanted: ${body.lessonIds.length}, found: ${lessonCount}`
        );
      }
    }

    const updatedSubstitution = await db.transaction(
      async (tx) => {
        await validateUpdateTeacherConflict(tx, id, body, existing);

        const [updated] = await tx
          .update(substitution)
          .set({
            comment: body.comment,
            date: body.date ?? undefined,
            substituter: body.substituter,
          })
          .where(eq(substitution.id, id))
          .returning();

        let oldLessonIds: string[] = [];
        // If lessonIds were explicitly provided, replace MTM relationships
        if (body.lessonIds != null) {
          oldLessonIds = (
            await tx
              .select({ lessonId: substitutionLessonMTM.lessonId })
              .from(substitutionLessonMTM)
              .where(eq(substitutionLessonMTM.substitutionId, id))
          ).map((r) => r.lessonId);
          // Delete existing relationships
          await tx
            .delete(substitutionLessonMTM)
            .where(eq(substitutionLessonMTM.substitutionId, id));

          // Insert new relationships (if any — empty array clears all)
          if (body.lessonIds.length > 0) {
            const mtmValues = body.lessonIds.map((lessonId) => ({
              lessonId,
              substitutionId: id,
            }));

            await tx.insert(substitutionLessonMTM).values(mtmValues);
          }
        }

        // Only the fields this PATCH touched, judged against the pre-update row.
        const diff = diffActivity(
          {
            comment: existing.comment,
            date: existing.date.toISOString(),
            substituter: existing.substituter,
          },
          {
            comment: body.comment,
            date: body.date?.toISOString(),
            substituter: body.substituter,
          },
          ['comment', 'date', 'substituter'],
          body.lessonIds == null
            ? undefined
            : {
                after: { lessonIds: body.lessonIds },
                before: { lessonIds: oldLessonIds },
                unordered: ['lessonIds'],
              }
        );

        if (updated && diff) {
          await recordActivity(
            context,
            {
              action: 'update',
              entityId: id,
              entityType: 'substitution',
              metadata: diff,
            },
            tx
          );
        }

        return updated;
      },
      { isolationLevel: 'serializable' }
    );

    if (!updatedSubstitution) {
      throw notFound('Substitution not found');
    }

    cancelPendingNotification(id, 'substitution');
    cancelPendingNotification(id, 'substitution_teacher');

    const payload = await loadSubstitutionNotificationPayload(id);
    if (payload) {
      dispatchPendingNotification(id, 'substitution', payload);
      dispatchPendingNotification(id, 'substitution_teacher', payload);
    } else {
      logger.warning('substitution notification skipped', {
        requestId: context.requestId,
        substitutionId: id,
      });
    }

    return updatedSubstitution;
  });

export const deleteSubstitution = base.timetable.substitutions.delete
  .use(requireAuthorization(permissions.substitutionDelete))
  .handler(async ({ context, input }) => {
    const { id } = input;

    const [existingSubstitution] = await db
      .select()
      .from(substitution)
      .where(eq(substitution.id, id))
      .limit(1);

    if (!existingSubstitution) {
      throw notFound('Substitution not found');
    }

    const deletedSubstitution = await db.transaction(async (tx) => {
      const linkedLessons = await tx
        .select({ lessonId: substitutionLessonMTM.lessonId })
        .from(substitutionLessonMTM)
        .where(eq(substitutionLessonMTM.substitutionId, id));

      // The many-to-many relationships are automatically deleted due to the
      // CASCADE constraint.
      const [deleted] = await tx
        .delete(substitution)
        .where(eq(substitution.id, id))
        .returning();

      if (!deleted) {
        return null;
      }

      const lessonIds = linkedLessons.map((link) => link.lessonId);
      if (lessonIds.length > 0) {
        // A manual lesson exists only for its substitutions. Delete the ones
        // this delete orphaned, but keep any still linked elsewhere.
        const remainingLinks = await tx
          .select({ lessonId: substitutionLessonMTM.lessonId })
          .from(substitutionLessonMTM)
          .where(inArray(substitutionLessonMTM.lessonId, lessonIds));
        const stillLinked = new Set(
          remainingLinks.map((link) => link.lessonId)
        );
        const orphanedManualLessonIds = lessonIds.filter(
          (lessonId) => !stillLinked.has(lessonId)
        );

        if (orphanedManualLessonIds.length > 0) {
          await tx
            .delete(lesson)
            .where(
              and(
                inArray(lesson.id, orphanedManualLessonIds),
                eq(lesson.origin, 'manual')
              )
            );
        }
      }

      return deleted;
    });

    if (!deletedSubstitution) {
      throw notFound('Substitution not found');
    }

    await recordActivity(context, {
      action: 'delete',
      entityId: id,
      entityType: 'substitution',
    });

    cancelPendingNotification(id, 'substitution');
    cancelPendingNotification(id, 'substitution_teacher');

    return { id: deletedSubstitution.id };
  });
