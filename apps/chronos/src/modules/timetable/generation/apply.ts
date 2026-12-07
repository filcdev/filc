import { permissions } from '@filcdev/api/permissions';
import type { PlannedPlacement, Violation } from '@filcdev/timetable';
import { buildModel, evaluate } from '@filcdev/timetable';
import { getLogger } from '@logtape/logtape';
import { and, eq, inArray } from 'drizzle-orm';

import { db } from '@/database';
import { requireAuthorization } from '@/middleware/auth';
import { recordActivity } from '@/modules/activity-log/utils/record';
import { isEditLockStale } from '@/modules/timetable/edit-lock';
import { loadEditorPayload } from '@/modules/timetable/editor-payload';
import {
  generationRun,
  lesson,
  lessonCohortMTM,
  lessonRequirement,
  timetable,
} from '@/modules/timetable/schema';
import { base } from '@/orpc';
import { conflict, notFound } from '@/utils/http';

import { recoverInterruptedRuns } from './state';

const logger = getLogger(['chronos', 'timetable', 'generation', 'apply']);

const chunk = <T>(items: readonly T[], size: number): T[][] => {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
};

const unique = (values: readonly string[]) => [...new Set(values)];

const toWireViolations = (violations: readonly Violation[]) =>
  violations.map((violation) => ({
    ...violation,
    params: { ...violation.params },
    placementIds: [...violation.placementIds],
  }));

type PlacementShape = {
  classroomIds: readonly string[];
  cohortIds: readonly string[];
  dayDefinitionId: string;
  groupIds: readonly string[];
  periodId: string;
  requirementId: string | null;
  teacherIds: readonly string[];
  weekDefinitionId: string;
};

/**
 * A card's identity as far as apply is concerned. The generator copies locked
 * cards into its result, so an exact slot match means "already kept".
 */
const slotKey = (placement: PlacementShape) =>
  [
    placement.requirementId ?? '',
    placement.dayDefinitionId,
    placement.periodId,
    placement.weekDefinitionId,
    [...placement.classroomIds].sort().join(','),
    [...placement.teacherIds].sort().join(','),
    [...placement.cohortIds].sort().join(','),
    [...placement.groupIds].sort().join(','),
  ].join('|');

export const apply = base.timetable.generation.apply
  .use(requireAuthorization(permissions.timetableGenerate))
  .handler(async ({ context, input }) => {
    await recoverInterruptedRuns();

    const userId = context.user?.id;
    if (!userId) {
      throw conflict('The edit lock is not held by you');
    }

    const result = await db.transaction(async (tx) => {
      const [run] = await tx
        .select()
        .from(generationRun)
        .where(eq(generationRun.id, input.id))
        .for('update');

      if (!run) {
        throw notFound('Generation run not found');
      }
      if (run.userId !== userId) {
        throw conflict('Only the run owner may apply its result');
      }
      if (run.status !== 'done') {
        throw conflict('Only a finished generation run can be applied');
      }

      const [row] = await tx
        .select()
        .from(timetable)
        .where(eq(timetable.id, run.timetableId))
        .for('update');

      if (!row) {
        throw notFound('Timetable not found');
      }
      if (row.status !== 'draft') {
        throw conflict('Only a draft timetable can be edited');
      }
      if (row.editLockUserId !== userId || isEditLockStale(row)) {
        throw conflict('The edit lock is not held by you');
      }
      if (row.version !== run.baseVersion) {
        throw conflict(
          'The timetable changed after this run started; generate again'
        );
      }

      const payload = await loadEditorPayload(run.timetableId, tx);
      const placements = run.result ?? [];

      const kept = payload.placements.filter(
        (placement) => placement.locked || placement.requirementId === null
      );
      const removed = payload.placements.filter(
        (placement) => !placement.locked && placement.requirementId !== null
      );

      const keptKeys = new Set(kept.map(slotKey));

      for (const ids of chunk(
        removed.map((placement) => placement.id),
        500
      )) {
        await tx
          .delete(lessonCohortMTM)
          .where(inArray(lessonCohortMTM.lessonId, ids));
        await tx
          .delete(lesson)
          .where(
            and(
              eq(lesson.timetableId, run.timetableId),
              inArray(lesson.id, ids)
            )
          );
      }

      const requirementIds = unique(
        placements
          .map((placement) => placement.requirementId)
          .filter((id): id is string => id !== null)
      );
      const requirementRows = requirementIds.length
        ? await tx
            .select({
              blockLengths: lessonRequirement.blockLengths,
              id: lessonRequirement.id,
            })
            .from(lessonRequirement)
            .where(inArray(lessonRequirement.id, requirementIds))
        : [];
      const periodsPerWeek = new Map(
        requirementRows.map((requirement) => [
          requirement.id,
          requirement.blockLengths.reduce((sum, length) => sum + length, 0),
        ])
      );

      const inserted: { id: string; placement: PlannedPlacement }[] = [];
      const seen = new Set<string>();

      for (const placement of placements) {
        const key = slotKey(placement);
        if (keptKeys.has(key) || seen.has(key)) {
          continue;
        }
        seen.add(key);

        const id = crypto.randomUUID();
        inserted.push({ id, placement });
      }

      for (const rows of chunk(inserted, 500)) {
        await tx.insert(lesson).values(
          rows.map(({ id, placement }) => ({
            classroomIds: [...placement.classroomIds],
            dayDefinitionId: placement.dayDefinitionId,
            groupsIds: [...placement.groupIds],
            id,
            locked: false,
            periodId: placement.periodId,
            periodsPerWeek: placement.requirementId
              ? (periodsPerWeek.get(placement.requirementId) ?? 1)
              : 1,
            requirementId: placement.requirementId,
            subjectId: placement.subjectId,
            teacherIds: [...placement.teacherIds],
            termDefinitionId: null,
            timetableId: run.timetableId,
            weeksDefinitionId: placement.weekDefinitionId,
          }))
        );
      }

      const links = inserted.flatMap(({ id, placement }) =>
        unique(placement.cohortIds).map((cohortId) => ({
          cohortId,
          lessonId: id,
        }))
      );
      for (const rows of chunk(links, 1000)) {
        await tx.insert(lessonCohortMTM).values(rows);
      }

      const [updated] = await tx
        .update(timetable)
        .set({ version: row.version + 1 })
        .where(eq(timetable.id, run.timetableId))
        .returning({ version: timetable.version });

      if (!updated) {
        throw notFound('Timetable not found');
      }

      const updatedPayload = await loadEditorPayload(run.timetableId, tx);
      const violations = toWireViolations(evaluate(buildModel(updatedPayload)));

      await recordActivity(
        context,
        {
          action: 'generation.apply',
          entityId: run.timetableId,
          entityType: 'timetable',
          metadata: {
            placed: inserted.length,
            runId: run.id,
            version: updated.version,
            violations: violations.length,
          },
        },
        tx
      );

      logger.info('generation result applied', {
        kept: kept.length,
        placed: inserted.length,
        requestId: context.requestId,
        removed: removed.length,
        runId: run.id,
        timetableId: run.timetableId,
        version: updated.version,
        violations: violations.length,
      });

      return {
        timetableId: run.timetableId,
        version: updated.version,
        violations,
      };
    });

    return result;
  });
