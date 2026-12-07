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
import { dispatchPendingNotification } from '@/utils/notifications/engine';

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

/**
 * Card identity without its slot: a requirement, or subject + teachers for a
 * legacy card (the same fallback substitution remapping uses).
 */
const cardIdentity = (row: LessonIdentity): string =>
  row.requirementId
    ? `requirement|${row.requirementId}`
    : `card|${row.subjectId ?? ''}|${[...(row.teacherIds ?? [])].sort().join(',')}`;

const cardSlot = (row: LessonIdentity): string =>
  `${row.dayDefinitionId}|${row.periodId}|${row.weeksDefinitionId}`;

/**
 * The number of added, removed or moved cards per teacher (pipeline.md §6
 * step 5). Cards of the same identity are matched by slot first — those are
 * unchanged — then the leftovers pair up as moves, and whatever remains is an
 * added or removed card. A move counts once, not once per slot.
 */
export function countChangedCardsByTeacher(
  previous: LessonIdentity[],
  next: LessonIdentity[]
): Map<string, number> {
  const group = (rows: LessonIdentity[]) => {
    const byIdentity = new Map<string, Map<string, LessonIdentity[]>>();
    for (const row of rows) {
      const identity = cardIdentity(row);
      const slots = byIdentity.get(identity) ?? new Map();
      const slot = cardSlot(row);
      const bucket = slots.get(slot) ?? [];
      bucket.push(row);
      slots.set(slot, bucket);
      byIdentity.set(identity, slots);
    }
    return byIdentity;
  };

  const previousGroups = group(previous);
  const nextGroups = group(next);
  const counts = new Map<string, number>();

  const add = (teacherIds: string[] | null) => {
    for (const teacherId of new Set(teacherIds ?? [])) {
      counts.set(teacherId, (counts.get(teacherId) ?? 0) + 1);
    }
  };

  for (const identity of new Set([
    ...previousGroups.keys(),
    ...nextGroups.keys(),
  ])) {
    const previousSlots = previousGroups.get(identity) ?? new Map();
    const nextSlots = nextGroups.get(identity) ?? new Map();

    // Same identity, slot and teacher set: unchanged, cancel one card from
    // each side. A teacher change on the same card is not unchanged, so both
    // sides stay and pair up as one move below.
    for (const [slot, previousRows] of previousSlots) {
      const nextRows = nextSlots.get(slot);
      if (!nextRows) {
        continue;
      }
      for (let i = previousRows.length - 1; i >= 0; i--) {
        const previousRow = previousRows[i];
        if (!previousRow) {
          continue;
        }
        const matchIndex = nextRows.findIndex(
          (nextRow: LessonIdentity) =>
            [...(nextRow.teacherIds ?? [])].sort().join(',') ===
            [...(previousRow.teacherIds ?? [])].sort().join(',')
        );
        if (matchIndex < 0) {
          continue;
        }
        previousRows.splice(i, 1);
        nextRows.splice(matchIndex, 1);
      }
      if (previousRows.length === 0) {
        previousSlots.delete(slot);
      }
      if (nextRows.length === 0) {
        nextSlots.delete(slot);
      }
    }

    const previousLeft = [...previousSlots.values()].flat();
    const nextLeft = [...nextSlots.values()].flat();
    const moved = Math.min(previousLeft.length, nextLeft.length);

    for (let index = 0; index < moved; index++) {
      add([
        ...(previousLeft[index]?.teacherIds ?? []),
        ...(nextLeft[index]?.teacherIds ?? []),
      ]);
    }
    for (const row of previousLeft.slice(moved)) {
      add(row.teacherIds);
    }
    for (const row of nextLeft.slice(moved)) {
      add(row.teacherIds);
    }
  }

  return counts;
}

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
  .handler(async ({ context, input }) => {
    const result = await db.transaction(async (tx) => {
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

      const previousLessons = previous
        ? await tx
            .select(lessonIdentitySelection)
            .from(lesson)
            .where(eq(lesson.timetableId, previous.id))
        : [];
      const nextLessons = await tx
        .select(lessonIdentitySelection)
        .from(lesson)
        .where(eq(lesson.timetableId, input.id));
      const changedCardsByTeacher = countChangedCardsByTeacher(
        previousLessons,
        nextLessons
      );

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

      await recordActivity(
        context,
        {
          action: 'publish',
          entityId: input.id,
          entityType: 'timetable',
          metadata: {
            archivedTimetableId: previous?.id ?? null,
            forced: input.force === true,
            notifiedTeachers: changedCardsByTeacher.size,
            remappedSubstitutions,
            strictViolations: strict.length,
            validFrom,
          },
        },
        tx
      );

      return {
        archivedTimetableId: previous?.id ?? null,
        changedCardsByTeacher,
        forced: input.force === true,
        published,
        remappedSubstitutions,
        strictViolations: strict.length,
        validFrom,
      };
    });

    // pipeline.md §6 step 6: one notification per affected teacher, after the
    // publish has committed. The dedupe key is the engine's timer key, so two
    // raises for the same timetable and teacher collapse into one.
    for (const [teacherId, changedCards] of result.changedCardsByTeacher) {
      dispatchPendingNotification(
        `timetable:${result.published.id}:teacher:${teacherId}`,
        'timetable_published',
        {
          changedCards,
          teacherId,
          timetableId: result.published.id,
          timetableName: result.published.name,
          validFrom: result.validFrom,
        }
      );
    }

    logger.info('timetable published', {
      archivedTimetableId: result.archivedTimetableId,
      changedTeachers: result.changedCardsByTeacher.size,
      forced: result.forced,
      remappedSubstitutions: result.remappedSubstitutions,
      requestId: context.requestId,
      strictViolations: result.strictViolations,
      timetableId: input.id,
      validFrom: result.validFrom,
    });

    return result.published;
  });
