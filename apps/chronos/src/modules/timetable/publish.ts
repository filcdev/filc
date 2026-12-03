import { permissions } from '@filcdev/api/permissions';
import { buildModel, evaluate } from '@filcdev/timetable';
import { getLogger } from '@logtape/logtape';
import { ORPCError } from '@orpc/server';
import { and, eq, inArray, ne, sql } from 'drizzle-orm';

import type { db as Db } from '@/database';
import { db } from '@/database';
import { requireAuthorization } from '@/middleware/auth';
import { recordActivity } from '@/modules/activity-log/utils/record';
import {
  cohortTimetableMtm,
  lesson,
  substitution,
  substitutionLessonMTM,
  timetable,
} from '@/modules/timetable/schema';
import { base } from '@/orpc';
import { toDateOnlyString } from '@/utils/date';
import { badRequest, conflict, notFound } from '@/utils/http';

import { loadEditorPayload } from './editor-payload';

const logger = getLogger(['chronos', 'timetable', 'publish']);

type Tx = Parameters<Parameters<(typeof Db)['transaction']>[0]>[0];
type LessonIdentity = {
  dayDefinitionId: string;
  id: string;
  periodId: string;
  requirementId: string | null;
  subjectId: string | null;
  teacherIds: string[] | null;
  weeksDefinitionId: string;
};

const lessonIdentitySelection = {
  dayDefinitionId: lesson.dayDefinitionId,
  id: lesson.id,
  periodId: lesson.periodId,
  requirementId: lesson.requirementId,
  subjectId: lesson.subjectId,
  teacherIds: lesson.teacherIds,
  weeksDefinitionId: lesson.weeksDefinitionId,
};

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

const dayBefore = (date: string): string => {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() - 1);
  return value.toISOString().slice(0, 10);
};

/**
 * Substitution identity: `requirementId` + day + period + week. Legacy cards
 * without a requirement fall back to subject + teachers (validation.md V9).
 */
const cardKey = (row: LessonIdentity): string => {
  const slot = [row.dayDefinitionId, row.periodId, row.weeksDefinitionId];
  if (row.requirementId) {
    return ['requirement', row.requirementId, ...slot].join('|');
  }
  return [
    'card',
    row.subjectId ?? '',
    ...slot,
    [...(row.teacherIds ?? [])].sort().join(','),
  ].join('|');
};

const chunk = <T>(values: T[], size = 500): T[][] => {
  const result: T[][] = [];
  for (let index = 0; index < values.length; index += size) {
    result.push(values.slice(index, index + size));
  }
  return result;
};

/**
 * Re-link substitutions dated on or after `validFrom` from the archived
 * timetable to the newly published cards. An unmatched substitution aborts
 * the publish, so nothing is half-remapped.
 */
async function remapSubstitutions(
  tx: Tx,
  archivedTimetableId: string,
  publishedTimetableId: string,
  validFrom: string
): Promise<number> {
  const links = await tx
    .select({
      lessonId: substitutionLessonMTM.lessonId,
      substitutionId: substitutionLessonMTM.substitutionId,
    })
    .from(substitutionLessonMTM)
    .innerJoin(
      substitution,
      eq(substitution.id, substitutionLessonMTM.substitutionId)
    )
    .innerJoin(lesson, eq(lesson.id, substitutionLessonMTM.lessonId))
    .where(
      and(
        eq(lesson.timetableId, archivedTimetableId),
        sql`${substitution.date} >= ${validFrom}`
      )
    );

  if (links.length === 0) {
    return 0;
  }

  const sourceLessonIds = [...new Set(links.map((row) => row.lessonId))];
  const [sourceLessons, targetLessons] = await Promise.all([
    tx
      .select(lessonIdentitySelection)
      .from(lesson)
      .where(inArray(lesson.id, sourceLessonIds)),
    tx
      .select(lessonIdentitySelection)
      .from(lesson)
      .where(eq(lesson.timetableId, publishedTimetableId)),
  ]);

  const sourceById = new Map(sourceLessons.map((row) => [row.id, row]));
  const targetIdsByKey = new Map<string, string[]>();
  for (const target of targetLessons) {
    const key = cardKey(target);
    const ids = targetIdsByKey.get(key) ?? [];
    ids.push(target.id);
    targetIdsByKey.set(key, ids);
  }

  const targetBySourceId = new Map<string, string>();
  const substitutionIds = new Set<string>();
  for (const link of links) {
    substitutionIds.add(link.substitutionId);
    const source = sourceById.get(link.lessonId);
    if (!source) {
      throw conflict(
        `Cannot publish: substitution ${link.substitutionId} references a missing card`
      );
    }
    const candidates = targetIdsByKey.get(cardKey(source)) ?? [];
    if (candidates.length !== 1) {
      throw conflict(
        `Cannot publish: substitution ${link.substitutionId} has no unique card in the new timetable`
      );
    }
    targetBySourceId.set(link.lessonId, candidates[0] as string);
  }

  const newLinks = links.map((link) => ({
    lessonId: targetBySourceId.get(link.lessonId) as string,
    substitutionId: link.substitutionId,
  }));

  await tx
    .delete(substitutionLessonMTM)
    .where(
      and(
        inArray(substitutionLessonMTM.substitutionId, [...substitutionIds]),
        inArray(substitutionLessonMTM.lessonId, sourceLessonIds)
      )
    );
  for (const rows of chunk(newLinks)) {
    await tx.insert(substitutionLessonMTM).values(rows).onConflictDoNothing();
  }

  return substitutionIds.size;
}

export const publish = base.timetable.timetables.publish
  .use(requireAuthorization(permissions.timetablePublish))
  .handler(async ({ context, input }) =>
    db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(timetable)
        .where(eq(timetable.id, input.id))
        .for('update');

      if (!row) {
        throw notFound('Timetable not found');
      }
      if (row.status !== 'draft') {
        throw conflict('Only a draft timetable can be published');
      }

      const validFrom =
        input.validFrom ?? row.validFrom ?? toDateOnlyString(new Date());
      if (!DATE_ONLY.test(validFrom)) {
        throw badRequest('validFrom must be a YYYY-MM-DD date');
      }

      const payload = await loadEditorPayload(input.id, tx);
      const strict = evaluate(buildModel(payload)).filter(
        (violation) => violation.severity === 'hard'
      );
      if (strict.length > 0 && input.force !== true) {
        // The shared CONFLICT error schema carries no violation payload, so the
        // codes travel in the message; the client refetches the editor payload
        // for the full list.
        const codes = [...new Set(strict.map((violation) => violation.code))];
        throw new ORPCError('CONFLICT', {
          message: `Publish refused by ${strict.length} strict violation(s): ${codes.join(', ')}`,
        });
      }

      const previousRows = await tx
        .select()
        .from(timetable)
        .where(
          and(eq(timetable.status, 'published'), ne(timetable.id, input.id))
        )
        .for('update');
      const previous = previousRows[0];

      let remappedSubstitutions = 0;
      if (previous) {
        remappedSubstitutions = await remapSubstitutions(
          tx,
          previous.id,
          input.id,
          validFrom
        );

        await tx
          .update(timetable)
          .set({ status: 'archived', validTo: dayBefore(validFrom) })
          .where(eq(timetable.id, previous.id));
      }

      const [published] = await tx
        .update(timetable)
        .set({
          editLockAcquiredAt: null,
          editLockHeartbeatAt: null,
          editLockUserId: null,
          sourceTimetableId: null,
          status: 'published',
          validFrom,
          validTo: null,
        })
        .where(eq(timetable.id, input.id))
        .returning();

      if (!published) {
        throw notFound('Timetable not found');
      }

      const cohortIds = new Set(payload.cohorts.map((cohort) => cohort.id));
      for (const placement of payload.placements) {
        for (const cohortId of placement.cohortIds) {
          cohortIds.add(cohortId);
        }
      }
      if (cohortIds.size > 0) {
        await tx
          .insert(cohortTimetableMtm)
          .values(
            [...cohortIds].map((cohortId) => ({
              cohortId,
              timetableId: input.id,
            }))
          )
          .onConflictDoNothing();
      }

      // pipeline.md §6 step 6: `timetable_published` notifications land in a
      // later notification pass; this one records the publish only.
      await recordActivity(
        context,
        {
          action: 'publish',
          entityId: input.id,
          entityType: 'timetable',
          metadata: {
            archivedTimetableId: previous?.id ?? null,
            forced: input.force === true,
            notifiedTeachers: 0,
            remappedSubstitutions,
            strictViolations: strict.length,
            validFrom,
          },
        },
        tx
      );

      logger.info('timetable published', {
        archivedTimetableId: previous?.id ?? null,
        forced: input.force === true,
        remappedSubstitutions,
        requestId: context.requestId,
        strictViolations: strict.length,
        timetableId: input.id,
        validFrom,
      });

      return published;
    })
  );
