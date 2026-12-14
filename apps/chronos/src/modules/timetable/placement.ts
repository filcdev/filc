import type { savePlacementsSchema } from '@filcdev/api/domains/timetable/placement';
import { permissions } from '@filcdev/api/permissions';
import {
  blockPlacementIds,
  buildModel,
  evaluate,
  legalSlots,
  type Placement,
  placementCandidates,
  type SlotCandidate,
  type Violation,
} from '@filcdev/timetable';
import { getLogger } from '@logtape/logtape';
import { and, eq, inArray } from 'drizzle-orm';
import type { z } from 'zod';

import { db } from '@/database';
import { requireAuthorization } from '@/middleware/auth';
import { recordActivity } from '@/modules/activity-log/utils/record';
import {
  classroom,
  cohort,
  cohortGroup,
  dayDefinition,
  lesson,
  lessonCohortMTM,
  lessonRequirement,
  period,
  subject,
  teacher,
  timetable,
  weekDefinition,
} from '@/modules/timetable/schema';
import { base } from '@/orpc';
import { badRequest, conflict, notFound } from '@/utils/http';

import { isEditLockStale } from './edit-lock';
import { loadEditorPayload } from './editor-payload';

const logger = getLogger(['chronos', 'timetable', 'placement']);

type SaveChanges = z.infer<typeof savePlacementsSchema>['changes'];
type TxOrDb =
  typeof db | Parameters<Parameters<(typeof db)['transaction']>[0]>[0];

const unique = (values: readonly string[]) => [...new Set(values)];
const valuesOf = <T>(rows: readonly T[], pick: (row: T) => string) =>
  rows.map(pick);

/** The core's violations carry readonly arrays; the wire shape is mutable. */
const toWireViolations = (violations: readonly Violation[]) =>
  violations.map((violation) => ({
    ...violation,
    params: { ...violation.params },
    placementIds: [...violation.placementIds],
  }));

function assertFound(
  found: readonly string[],
  wanted: readonly string[],
  label: string
) {
  const present = new Set(found);
  const missing = unique(wanted).find((id) => !present.has(id));
  if (missing !== undefined) {
    throw badRequest(`Unknown ${label}: ${missing}`);
  }
}

/**
 * Reject every change that references an id not in the database, or a card
 * that belongs to another timetable. Runs before a single write so a broken
 * payload leaves the stored timetable untouched.
 */
async function assertStructural(
  executor: TxOrDb,
  timetableId: string,
  changes: SaveChanges
) {
  const upserts = changes
    .filter(
      (change): change is Extract<typeof change, { op: 'upsert' }> =>
        change.op === 'upsert'
    )
    .map((change) => change.placement);
  const deletes = changes
    .filter(
      (change): change is Extract<typeof change, { op: 'delete' }> =>
        change.op === 'delete'
    )
    .map((change) => change.id);

  const providedIds = upserts
    .map((placement) => placement.id)
    .filter((id): id is string => id !== undefined);
  const duplicate = providedIds.find(
    (id, index) => providedIds.indexOf(id) !== index
  );
  if (duplicate !== undefined) {
    throw badRequest(`Duplicate placement id: ${duplicate}`);
  }
  if (
    unique(providedIds.concat(deletes)).length !==
    providedIds.length + deletes.length
  ) {
    throw badRequest('A placement cannot be both updated and deleted');
  }

  const affectedIds = unique(providedIds.concat(deletes));
  const existing = affectedIds.length
    ? await executor
        .select({ id: lesson.id, timetableId: lesson.timetableId })
        .from(lesson)
        .where(inArray(lesson.id, affectedIds))
    : [];
  const existingById = new Map(existing.map((row) => [row.id, row]));

  for (const id of deletes) {
    const row = existingById.get(id);
    if (!row || row.timetableId !== timetableId) {
      throw badRequest(`Unknown placement id: ${id}`);
    }
  }
  for (const id of providedIds) {
    const row = existingById.get(id);
    if (row && row.timetableId !== timetableId) {
      throw badRequest(`Placement ${id} belongs to another timetable`);
    }
  }

  const dayIds = unique(upserts.map((row) => row.dayDefinitionId));
  const periodIds = unique(upserts.map((row) => row.periodId));
  const weekIds = unique(upserts.map((row) => row.weekDefinitionId));
  const requirementIds = unique(
    upserts
      .map((row) => row.requirementId)
      .filter((id): id is string => id !== null)
  );
  const subjectIds = unique(
    upserts
      .map((row) => row.subjectId)
      .filter((id): id is string => id !== null)
  );
  const teacherIds = unique(upserts.flatMap((row) => row.teacherIds));
  const cohortIds = unique(upserts.flatMap((row) => row.cohortIds));
  const groupIds = unique(upserts.flatMap((row) => row.groupIds));
  const classroomIds = unique(upserts.flatMap((row) => row.classroomIds));

  const [
    days,
    periods,
    weeks,
    requirements,
    subjects,
    teachers,
    cohorts,
    groups,
    classrooms,
  ] = await Promise.all([
    dayIds.length
      ? executor
          .select({ id: dayDefinition.id })
          .from(dayDefinition)
          .where(inArray(dayDefinition.id, dayIds))
      : Promise.resolve([] as { id: string }[]),
    periodIds.length
      ? executor
          .select({ id: period.id })
          .from(period)
          .where(inArray(period.id, periodIds))
      : Promise.resolve([] as { id: string }[]),
    weekIds.length
      ? executor
          .select({ id: weekDefinition.id })
          .from(weekDefinition)
          .where(inArray(weekDefinition.id, weekIds))
      : Promise.resolve([] as { id: string }[]),
    requirementIds.length
      ? executor
          .select({
            blockLengths: lessonRequirement.blockLengths,
            id: lessonRequirement.id,
          })
          .from(lessonRequirement)
          .where(inArray(lessonRequirement.id, requirementIds))
      : Promise.resolve([] as { blockLengths: number[]; id: string }[]),
    subjectIds.length
      ? executor
          .select({ id: subject.id })
          .from(subject)
          .where(inArray(subject.id, subjectIds))
      : Promise.resolve([] as { id: string }[]),
    teacherIds.length
      ? executor
          .select({ id: teacher.id })
          .from(teacher)
          .where(inArray(teacher.id, teacherIds))
      : Promise.resolve([] as { id: string }[]),
    cohortIds.length
      ? executor
          .select({ id: cohort.id })
          .from(cohort)
          .where(inArray(cohort.id, cohortIds))
      : Promise.resolve([] as { id: string }[]),
    groupIds.length
      ? executor
          .select({ cohortId: cohortGroup.cohortId, id: cohortGroup.id })
          .from(cohortGroup)
          .where(inArray(cohortGroup.id, groupIds))
      : Promise.resolve([] as { cohortId: string | null; id: string }[]),
    classroomIds.length
      ? executor
          .select({ id: classroom.id })
          .from(classroom)
          .where(inArray(classroom.id, classroomIds))
      : Promise.resolve([] as { id: string }[]),
  ]);

  assertFound(
    valuesOf(days, (row) => row.id),
    dayIds,
    'dayDefinitionId'
  );
  assertFound(
    valuesOf(periods, (row) => row.id),
    periodIds,
    'periodId'
  );
  assertFound(
    valuesOf(weeks, (row) => row.id),
    weekIds,
    'weekDefinitionId'
  );
  assertFound(
    valuesOf(requirements, (row) => row.id),
    requirementIds,
    'requirementId'
  );
  assertFound(
    valuesOf(subjects, (row) => row.id),
    subjectIds,
    'subjectId'
  );
  assertFound(
    valuesOf(teachers, (row) => row.id),
    teacherIds,
    'teacherIds'
  );
  assertFound(
    valuesOf(cohorts, (row) => row.id),
    cohortIds,
    'cohortIds'
  );
  assertFound(
    valuesOf(groups, (row) => row.id),
    groupIds,
    'groupIds'
  );
  assertFound(
    valuesOf(classrooms, (row) => row.id),
    classroomIds,
    'classroomIds'
  );

  const groupCohorts = new Map(groups.map((row) => [row.id, row.cohortId]));
  for (const placement of upserts) {
    const selected = new Set(placement.cohortIds);
    const invalid = placement.groupIds.find((id) => {
      const groupCohortId = groupCohorts.get(id);
      return groupCohortId !== null && !selected.has(groupCohortId ?? '');
    });
    if (invalid !== undefined) {
      throw badRequest(
        `Group ${invalid} does not belong to the placement's cohorts`
      );
    }
  }

  return new Map(
    requirements.map((row) => [
      row.id,
      row.blockLengths.reduce((sum, length) => sum + length, 0),
    ])
  );
}

function applyToPlacements(
  placements: readonly Placement[],
  changes: SaveChanges
): Placement[] {
  const byId = new Map(
    placements.map((placement) => [placement.id, placement])
  );

  for (const change of changes) {
    if (change.op === 'delete') {
      byId.delete(change.id);
    }
  }
  for (const change of changes) {
    if (change.op === 'upsert') {
      const placement = change.placement;
      const id = placement.id ?? crypto.randomUUID();
      byId.set(id, { ...placement, id });
    }
  }

  return [...byId.values()];
}

async function applyToDatabase(
  executor: TxOrDb,
  timetableId: string,
  changes: SaveChanges,
  requirementTotals: Map<string, number>
) {
  const deletes = changes
    .filter(
      (change): change is Extract<typeof change, { op: 'delete' }> =>
        change.op === 'delete'
    )
    .map((change) => change.id);

  if (deletes.length) {
    await executor
      .delete(lessonCohortMTM)
      .where(inArray(lessonCohortMTM.lessonId, deletes));
    await executor
      .delete(lesson)
      .where(
        and(eq(lesson.timetableId, timetableId), inArray(lesson.id, deletes))
      );
  }

  for (const change of changes) {
    if (change.op !== 'upsert') {
      continue;
    }

    const placement = change.placement;
    const id = placement.id ?? crypto.randomUUID();
    const values = {
      classroomIds: placement.classroomIds,
      dayDefinitionId: placement.dayDefinitionId,
      groupsIds: placement.groupIds,
      id,
      locked: placement.locked,
      periodId: placement.periodId,
      periodsPerWeek: placement.requirementId
        ? (requirementTotals.get(placement.requirementId) ?? 1)
        : 1,
      requirementId: placement.requirementId,
      subjectId: placement.subjectId,
      teacherIds: placement.teacherIds,
      termDefinitionId: null,
      timetableId,
      weeksDefinitionId: placement.weekDefinitionId,
    };

    await executor
      .insert(lesson)
      .values(values)
      .onConflictDoUpdate({
        target: lesson.id,
        set: {
          classroomIds: values.classroomIds,
          dayDefinitionId: values.dayDefinitionId,
          groupsIds: values.groupsIds,
          locked: values.locked,
          periodId: values.periodId,
          periodsPerWeek: values.periodsPerWeek,
          requirementId: values.requirementId,
          subjectId: values.subjectId,
          teacherIds: values.teacherIds,
          termDefinitionId: null,
          weeksDefinitionId: values.weeksDefinitionId,
        },
      });

    await executor
      .delete(lessonCohortMTM)
      .where(eq(lessonCohortMTM.lessonId, id));
    if (placement.cohortIds.length) {
      await executor.insert(lessonCohortMTM).values(
        unique(placement.cohortIds).map((cohortId) => ({
          cohortId,
          lessonId: id,
        }))
      );
    }
  }
}

export const getForTimetable = base.timetable.placements.getForTimetable
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) => {
    logger.debug('loading editor payload', {
      requestId: context.requestId,
      timetableId: input.timetableId,
    });
    return loadEditorPayload(input.timetableId);
  });

export const save = base.timetable.placements.save
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) => {
    const userId = context.user?.id;
    if (!userId) {
      throw conflict('The edit lock is not held by you');
    }

    const result = await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(timetable)
        .where(eq(timetable.id, input.timetableId))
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
      if (row.version !== input.version) {
        throw conflict('The timetable changed since it was loaded');
      }

      const requirementTotals = await assertStructural(
        tx,
        input.timetableId,
        input.changes
      );
      await applyToDatabase(
        tx,
        input.timetableId,
        input.changes,
        requirementTotals
      );

      const [updated] = await tx
        .update(timetable)
        .set({ version: row.version + 1 })
        .where(eq(timetable.id, input.timetableId))
        .returning({ version: timetable.version });

      if (!updated) {
        throw notFound('Timetable not found');
      }

      const payload = await loadEditorPayload(input.timetableId, tx);
      const violations = toWireViolations(evaluate(buildModel(payload)));

      await recordActivity(
        context,
        {
          action: 'save',
          entityId: input.timetableId,
          entityType: 'timetable',
          metadata: {
            changed: input.changes.length,
            version: updated.version,
            violations: violations.length,
          },
        },
        tx
      );

      logger.info('placements saved', {
        changes: input.changes.length,
        requestId: context.requestId,
        timetableId: input.timetableId,
        version: updated.version,
        violations: violations.length,
      });

      return {
        timetableId: input.timetableId,
        version: updated.version,
        violations,
      };
    });

    return result;
  });

export const validate = base.timetable.placements.validate
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) => {
    const payload = await loadEditorPayload(input.timetableId);
    await assertStructural(db, input.timetableId, input.changes);

    const violations = toWireViolations(
      evaluate(
        buildModel({
          ...payload,
          placements: applyToPlacements(payload.placements, input.changes),
        })
      )
    );

    logger.debug('placements validated', {
      changes: input.changes.length,
      requestId: context.requestId,
      timetableId: input.timetableId,
      violations: violations.length,
    });

    return { violations };
  });

export const suggestSlots = base.timetable.placements.suggestSlots
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) => {
    const payload = await loadEditorPayload(input.timetableId);
    const model = buildModel(payload);
    const requirement = model.requirements.get(input.requirementId);
    if (!requirement) {
      throw badRequest(`Unknown requirementId: ${input.requirementId}`);
    }

    const excludePlacementIds = input.placementId
      ? blockPlacementIds(model, input.placementId)
      : [];
    const items = legalSlots(model, requirement, {
      blockLength: input.blockLength,
      excludePlacementIds,
      limit: input.limit,
    }).map((slot) => ({ ...slot, classroomIds: [...slot.classroomIds] }));
    logger.debug('slots suggested', {
      requestId: context.requestId,
      requirementId: input.requirementId,
      timetableId: input.timetableId,
      total: items.length,
    });
    return { items, total: items.length };
  });

export const whatFits = base.timetable.placements.whatFits
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) => {
    const payload = await loadEditorPayload(input.timetableId);
    const model = buildModel(payload);
    if (!model.days.some((day) => day.id === input.dayDefinitionId)) {
      throw badRequest(`Unknown dayDefinitionId: ${input.dayDefinitionId}`);
    }
    if (!model.periods.some((row) => row.id === input.periodId)) {
      throw badRequest(`Unknown periodId: ${input.periodId}`);
    }
    if (!model.weeks.has(input.weekDefinitionId)) {
      throw badRequest(`Unknown weekDefinitionId: ${input.weekDefinitionId}`);
    }
    const slot: SlotCandidate = {
      classroomIds: [],
      dayDefinitionId: input.dayDefinitionId,
      hardViolations: 0,
      periodId: input.periodId,
      softScore: 0,
      weekDefinitionId: input.weekDefinitionId,
    };

    const requirementsById = new Map(
      payload.requirements.map((requirement) => [requirement.id, requirement])
    );
    const items = placementCandidates(model, slot, input.limit)
      .map((requirement) => requirementsById.get(requirement.id))
      .filter((requirement) => requirement !== undefined);

    logger.debug('requirements that fit', {
      requestId: context.requestId,
      timetableId: input.timetableId,
      total: items.length,
    });
    return { items, total: items.length };
  });
