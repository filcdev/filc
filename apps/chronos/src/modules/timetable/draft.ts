import { permissions } from '@filcdev/api/permissions';
import { getLogger } from '@logtape/logtape';
import { eq, inArray } from 'drizzle-orm';

import type { db as Db } from '@/database';
import { db } from '@/database';
import { requireAuthorization } from '@/middleware/auth';
import { recordActivity } from '@/modules/activity-log/utils/record';
import {
  cohortTimetableMtm,
  lesson,
  lessonCohortMTM,
  timetable,
} from '@/modules/timetable/schema';
import { base } from '@/orpc';
import { conflict, notFound } from '@/utils/http';

const logger = getLogger(['chronos', 'timetable', 'draft']);

type Tx = Parameters<Parameters<(typeof Db)['transaction']>[0]>[0];
type TimetableRow = typeof timetable.$inferSelect;

const chunk = <T>(values: T[], size = 500): T[][] => {
  const result: T[][] = [];
  for (let index = 0; index < values.length; index += size) {
    result.push(values.slice(index, index + size));
  }
  return result;
};

/**
 * Fork a timetable's own rows: the header, its cards and the card/cohort
 * links. Requirements, time-off, constraints and settings are school-wide
 * (they carry no timetable id), so the new draft reads the same rows rather
 * than duplicating them — publish remaps substitutions by `requirementId`,
 * which requires both timetables to point at the same requirements.
 */
async function forkTimetable(
  tx: Tx,
  source: TimetableRow,
  name: string
): Promise<TimetableRow> {
  const [created] = await tx
    .insert(timetable)
    .values({
      id: crypto.randomUUID(),
      name,
      sourceTimetableId: source.id,
      status: 'draft',
      // Validity is a publish-time choice; inheriting the archived/current
      // timetable's start date would archive the previous row before it
      // even started and remap old substitutions retroactively.
      validFrom: null,
      validTo: null,
      version: 0,
    })
    .returning();

  if (!created) {
    throw notFound('Timetable not found');
  }

  const sourceLessons = await tx
    .select()
    .from(lesson)
    .where(eq(lesson.timetableId, source.id));

  const lessonIds = sourceLessons.map((row) => row.id);
  const idBySourceLesson = new Map<string, string>();
  const copiedLessons = sourceLessons.map((row) => {
    const id = crypto.randomUUID();
    idBySourceLesson.set(row.id, id);
    return { ...row, id, timetableId: created.id };
  });

  for (const rows of chunk(copiedLessons)) {
    await tx.insert(lesson).values(rows);
  }

  const sourceLessonCohorts = lessonIds.length
    ? await tx
        .select()
        .from(lessonCohortMTM)
        .where(inArray(lessonCohortMTM.lessonId, lessonIds))
    : [];

  const copiedCohortLinks = sourceLessonCohorts.flatMap((row) => {
    const lessonId = idBySourceLesson.get(row.lessonId);
    return lessonId ? [{ cohortId: row.cohortId, lessonId }] : [];
  });
  for (const rows of chunk(copiedCohortLinks)) {
    await tx.insert(lessonCohortMTM).values(rows).onConflictDoNothing();
  }

  const timetableCohorts = await tx
    .select({ cohortId: cohortTimetableMtm.cohortId })
    .from(cohortTimetableMtm)
    .where(eq(cohortTimetableMtm.timetableId, source.id));

  const linkedCohortIds = new Set([
    ...timetableCohorts.map((row) => row.cohortId),
    ...sourceLessonCohorts.map((row) => row.cohortId),
  ]);
  if (linkedCohortIds.size > 0) {
    await tx
      .insert(cohortTimetableMtm)
      .values(
        [...linkedCohortIds].map((cohortId) => ({
          cohortId,
          timetableId: created.id,
        }))
      )
      .onConflictDoNothing();
  }

  return created;
}

async function loadSource(tx: Tx, id: string): Promise<TimetableRow> {
  const [source] = await tx
    .select()
    .from(timetable)
    .where(eq(timetable.id, id))
    .for('update');

  if (!source) {
    throw notFound('Timetable not found');
  }
  return source;
}

export const createDraft = base.timetable.timetables.createDraft
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) =>
    db.transaction(async (tx) => {
      const source = await loadSource(tx, input.id);
      if (source.status === 'draft') {
        throw conflict('The source is already a draft; duplicate it instead');
      }

      const created = await forkTimetable(tx, source, `${source.name} (draft)`);

      await recordActivity(
        context,
        {
          action: 'create-draft',
          entityId: created.id,
          entityType: 'timetable',
          metadata: { sourceTimetableId: source.id },
        },
        tx
      );

      logger.info('timetable draft created', {
        requestId: context.requestId,
        sourceTimetableId: source.id,
        timetableId: created.id,
      });

      return created;
    })
  );

export const duplicate = base.timetable.timetables.duplicate
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) =>
    db.transaction(async (tx) => {
      const source = await loadSource(tx, input.id);
      const created = await forkTimetable(
        tx,
        source,
        input.name ?? `${source.name} (copy)`
      );

      await recordActivity(
        context,
        {
          action: 'duplicate',
          entityId: created.id,
          entityType: 'timetable',
          metadata: { sourceTimetableId: source.id },
        },
        tx
      );

      logger.info('timetable duplicated', {
        requestId: context.requestId,
        sourceTimetableId: source.id,
        timetableId: created.id,
      });

      return created;
    })
  );
