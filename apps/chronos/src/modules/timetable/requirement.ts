import type { requirementWriteSchema } from '@filcdev/api/domains/timetable/requirement';
import { permissions } from '@filcdev/api/permissions';
import { getLogger } from '@logtape/logtape';
import {
  and,
  arrayContains,
  arrayOverlaps,
  asc,
  count,
  eq,
  inArray,
  max,
  notInArray,
} from 'drizzle-orm';
import type { z } from 'zod';

import { db } from '@/database';
import { requireAuthorization } from '@/middleware/auth';
import { recordActivity } from '@/modules/activity-log/utils/record';
import {
  classroom,
  classroomType,
  cohort,
  cohortGroup,
  dayDefinition,
  division,
  lesson,
  lessonRequirement,
  period,
  subject,
  teacher,
  weekDefinition,
} from '@/modules/timetable/schema';
import { base } from '@/orpc';
import { badRequest, conflict, notFound } from '@/utils/http';

const logger = getLogger(['chronos', 'timetable', 'curriculum']);

type RequirementRow = typeof lessonRequirement.$inferSelect;
type RequirementWrite = z.infer<typeof requirementWriteSchema>;

/** The newest year that has cohorts; the calendar year only on a fresh school. */
const defaultSchoolYear = async (): Promise<number> => {
  const [row] = await db.select({ year: max(cohort.schoolYear) }).from(cohort);
  return row?.year ?? new Date().getFullYear();
};

const sorted = (ids: readonly string[]) => [...new Set(ids)].sort();
const unique = (ids: readonly string[]) => [...new Set(ids)];

function toRequirement(row: RequirementRow) {
  return {
    allowedClassroomIds: row.allowedClassroomIds,
    blockLengths: row.blockLengths,
    cohortIds: row.cohortIds,
    createdAt: row.createdAt,
    groupIds: row.groupIds,
    id: row.id,
    minCapacity: row.minCapacity,
    notes: row.notes,
    pinnedDayId: row.pinnedDayId,
    pinnedPeriodId: row.pinnedPeriodId,
    priority: row.priority,
    requiredRoomTypeId: row.requiredRoomTypeId,
    schoolYear: row.schoolYear,
    subjectId: row.subjectId,
    teacherIds: row.teacherIds,
    updatedAt: row.updatedAt,
    weekDefinitionId: row.weeksDefinitionId,
  };
}

function assertBlockLengths(blockLengths: readonly number[]) {
  const sum = blockLengths.reduce((total, value) => total + value, 0);
  if (
    blockLengths.length < 1 ||
    blockLengths.length > 12 ||
    blockLengths.some((value) => value < 1 || value > 8) ||
    sum > 50
  ) {
    throw badRequest('Invalid blockLengths');
  }
}

function assertPinPair(dayId: string | null, periodId: string | null) {
  if ((dayId === null) !== (periodId === null)) {
    throw badRequest(
      'pinnedDayId and pinnedPeriodId must both be set or unset'
    );
  }
}

type ReferenceInput = {
  schoolYear: number;
  subjectId: string;
  cohortIds: readonly string[];
  groupIds: readonly string[];
  teacherIds: readonly string[];
  weekDefinitionId: string;
  allowedClassroomIds: readonly string[];
  requiredRoomTypeId: string | null;
};

/** Reject unknown ids and groups that do not belong to the requirement's cohorts. */
async function assertReferences(input: ReferenceInput) {
  if (new Set(input.cohortIds).size !== input.cohortIds.length) {
    throw badRequest('cohortIds contains a duplicate');
  }
  if (new Set(input.groupIds).size !== input.groupIds.length) {
    throw badRequest('groupIds contains a duplicate');
  }

  const teacherIds = [...new Set(input.teacherIds)];
  const allowedClassroomIds = [...new Set(input.allowedClassroomIds)];
  if (input.groupIds.some((id) => input.cohortIds.includes(id))) {
    throw badRequest('groupIds and cohortIds must be disjoint');
  }

  const [
    subjectRow,
    weekRow,
    cohortRows,
    groupRows,
    teacherRows,
    classroomRows,
  ] = await Promise.all([
    db
      .select({ id: subject.id })
      .from(subject)
      .where(eq(subject.id, input.subjectId))
      .limit(1),
    db
      .select({ id: weekDefinition.id })
      .from(weekDefinition)
      .where(eq(weekDefinition.id, input.weekDefinitionId))
      .limit(1),
    db
      .select({ id: cohort.id, schoolYear: cohort.schoolYear })
      .from(cohort)
      .where(inArray(cohort.id, [...input.cohortIds])),
    input.groupIds.length
      ? db
          .select({ cohortId: cohortGroup.cohortId, id: cohortGroup.id })
          .from(cohortGroup)
          .where(inArray(cohortGroup.id, [...input.groupIds]))
      : Promise.resolve([] as { cohortId: string | null; id: string }[]),
    teacherIds.length
      ? db
          .select({ id: teacher.id })
          .from(teacher)
          .where(inArray(teacher.id, teacherIds))
      : Promise.resolve([] as { id: string }[]),
    allowedClassroomIds.length
      ? db
          .select({ id: classroom.id })
          .from(classroom)
          .where(inArray(classroom.id, allowedClassroomIds))
      : Promise.resolve([] as { id: string }[]),
  ]);

  if (!subjectRow[0]) {
    throw badRequest(`Unknown subjectId: ${input.subjectId}`);
  }
  if (!weekRow[0]) {
    throw badRequest(`Unknown weekDefinitionId: ${input.weekDefinitionId}`);
  }
  if (cohortRows.length !== input.cohortIds.length) {
    const found = new Set(cohortRows.map((row) => row.id));
    const missing = input.cohortIds.find((id) => !found.has(id));
    throw badRequest(`Unknown cohortIds: ${missing ?? '?'}`);
  }
  const wrongYear = cohortRows.find(
    (row) => row.schoolYear !== input.schoolYear
  );
  if (wrongYear) {
    throw badRequest(
      `Cohort ${wrongYear.id} belongs to school year ${wrongYear.schoolYear}, not ${input.schoolYear}`
    );
  }
  if (groupRows.length !== input.groupIds.length) {
    const found = new Set(groupRows.map((row) => row.id));
    const missing = input.groupIds.find((id) => !found.has(id));
    throw badRequest(`Unknown groupIds: ${missing ?? '?'}`);
  }
  const cohortSet = new Set(input.cohortIds);
  for (const group of groupRows) {
    if (!group.cohortId || !cohortSet.has(group.cohortId)) {
      throw badRequest(
        `Group ${group.id} does not belong to the selected cohorts`
      );
    }
  }
  if (teacherRows.length !== teacherIds.length) {
    const found = new Set(teacherRows.map((row) => row.id));
    const missing = teacherIds.find((id) => !found.has(id));
    throw badRequest(`Unknown teacherIds: ${missing ?? '?'}`);
  }
  if (classroomRows.length !== allowedClassroomIds.length) {
    const found = new Set(classroomRows.map((row) => row.id));
    const missing = allowedClassroomIds.find((id) => !found.has(id));
    throw badRequest(`Unknown allowedClassroomIds: ${missing ?? '?'}`);
  }
  if (input.requiredRoomTypeId) {
    const [roomType] = await db
      .select({ id: classroomType.id })
      .from(classroomType)
      .where(eq(classroomType.id, input.requiredRoomTypeId))
      .limit(1);
    if (!roomType) {
      throw badRequest(
        `Unknown requiredRoomTypeId: ${input.requiredRoomTypeId}`
      );
    }
  }
}

/** Validate a full write payload (create, or an update after merging). */
async function assertWrite(input: RequirementWrite) {
  assertBlockLengths(input.blockLengths);
  assertPinPair(input.pinnedDayId, input.pinnedPeriodId);
  if (input.pinnedDayId) {
    const [day] = await db
      .select({ id: dayDefinition.id })
      .from(dayDefinition)
      .where(eq(dayDefinition.id, input.pinnedDayId))
      .limit(1);
    if (!day) {
      throw badRequest(`Unknown pinnedDayId: ${input.pinnedDayId}`);
    }
  }
  if (input.pinnedPeriodId) {
    const [periodRow] = await db
      .select({ id: period.id })
      .from(period)
      .where(eq(period.id, input.pinnedPeriodId))
      .limit(1);
    if (!periodRow) {
      throw badRequest(`Unknown pinnedPeriodId: ${input.pinnedPeriodId}`);
    }
  }
  await assertReferences(input);
}

function writeValues(input: RequirementWrite) {
  return {
    allowedClassroomIds: unique(input.allowedClassroomIds),
    blockLengths: input.blockLengths,
    cohortIds: sorted(input.cohortIds),
    groupIds: sorted(input.groupIds),
    minCapacity: input.minCapacity,
    notes: input.notes,
    pinnedDayId: input.pinnedDayId,
    pinnedPeriodId: input.pinnedPeriodId,
    priority: input.priority,
    requiredRoomTypeId: input.requiredRoomTypeId,
    schoolYear: input.schoolYear,
    subjectId: input.subjectId,
    teacherIds: unique(input.teacherIds),
    weeksDefinitionId: input.weekDefinitionId,
  };
}

export const getCurriculumGrid = base.timetable.curriculum.grid
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ input }) => {
    const schoolYear = input.schoolYear ?? (await defaultSchoolYear());

    const cohorts = await db
      .select()
      .from(cohort)
      .where(eq(cohort.schoolYear, schoolYear))
      .orderBy(asc(cohort.name));
    const cohortIds = cohorts.map((row) => row.id);

    const [subjects, divisions, groups, requirements] = await Promise.all([
      db.select().from(subject).orderBy(asc(subject.name)),
      cohortIds.length
        ? db
            .select()
            .from(division)
            .where(inArray(division.cohortId, cohortIds))
            .orderBy(asc(division.order), asc(division.name))
        : Promise.resolve([] as (typeof division.$inferSelect)[]),
      cohortIds.length
        ? db
            .select()
            .from(cohortGroup)
            .where(inArray(cohortGroup.cohortId, cohortIds))
            .orderBy(asc(cohortGroup.order), asc(cohortGroup.name))
        : Promise.resolve([] as (typeof cohortGroup.$inferSelect)[]),
      db
        .select()
        .from(lessonRequirement)
        .where(eq(lessonRequirement.schoolYear, schoolYear)),
    ]);

    return {
      cohorts: cohorts.map((row) => ({
        classroomIds: row.classroomIds ?? [],
        id: row.id,
        name: row.name,
        schoolYear: row.schoolYear,
        short: row.short,
      })),
      divisions,
      groups: groups.map((group) => ({
        cohortId: group.cohortId ?? '',
        divisionId: group.divisionId,
        entireClass: group.entireClass,
        id: group.id,
        name: group.name,
        order: group.order,
        studentCount: group.studentCount,
      })),
      requirements: requirements.map(toRequirement),
      schoolYear,
      subjects,
    };
  });

export const listRequirements = base.timetable.curriculum.list
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ input }) => {
    const schoolYear = input.schoolYear ?? (await defaultSchoolYear());
    const conditions = [eq(lessonRequirement.schoolYear, schoolYear)];
    if (input.cohortId) {
      conditions.push(
        arrayContains(lessonRequirement.cohortIds, [input.cohortId])
      );
    }
    if (input.subjectId) {
      conditions.push(eq(lessonRequirement.subjectId, input.subjectId));
    }
    if (input.teacherId) {
      conditions.push(
        arrayContains(lessonRequirement.teacherIds, [input.teacherId])
      );
    }
    const where = and(...conditions);

    const [rows, [totalRow]] = await Promise.all([
      db
        .select()
        .from(lessonRequirement)
        .where(where)
        .orderBy(asc(lessonRequirement.createdAt))
        .limit(input.limit)
        .offset(input.offset),
      db.select({ value: count() }).from(lessonRequirement).where(where),
    ]);

    return {
      items: rows.map(toRequirement),
      total: totalRow?.value ?? 0,
    };
  });

export const upsertCell = base.timetable.curriculum.upsertCell
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) => {
    const schoolYear = input.schoolYear ?? (await defaultSchoolYear());
    const cohortIds = sorted(input.cohortIds);
    const groupIds = sorted(input.groupIds);

    assertBlockLengths(input.blockLengths);
    await assertReferences({
      allowedClassroomIds: input.allowedClassroomIds ?? [],
      cohortIds,
      groupIds,
      requiredRoomTypeId: input.requiredRoomTypeId ?? null,
      schoolYear,
      subjectId: input.subjectId,
      teacherIds: input.teacherIds ?? [],
      weekDefinitionId: input.weekDefinitionId,
    });

    const existing = await db
      .select()
      .from(lessonRequirement)
      .where(
        and(
          eq(lessonRequirement.schoolYear, schoolYear),
          eq(lessonRequirement.subjectId, input.subjectId),
          eq(lessonRequirement.weeksDefinitionId, input.weekDefinitionId)
        )
      );

    const match = existing.find(
      (row) =>
        sorted(row.cohortIds).join(',') === cohortIds.join(',') &&
        sorted(row.groupIds).join(',') === groupIds.join(',')
    );

    if (match) {
      const [row] = await db
        .update(lessonRequirement)
        .set({
          blockLengths: input.blockLengths,
          ...(input.allowedClassroomIds === undefined
            ? {}
            : { allowedClassroomIds: input.allowedClassroomIds }),
          ...(input.minCapacity === undefined
            ? {}
            : { minCapacity: input.minCapacity }),
          ...(input.requiredRoomTypeId === undefined
            ? {}
            : { requiredRoomTypeId: input.requiredRoomTypeId }),
          ...(input.teacherIds === undefined
            ? {}
            : { teacherIds: unique(input.teacherIds) }),
        })
        .where(eq(lessonRequirement.id, match.id))
        .returning();

      if (!row) {
        throw notFound('Requirement not found');
      }

      await recordActivity(context, {
        action: 'update',
        entityId: row.id,
        entityType: 'lessonRequirement',
        metadata: {
          blockLengths: row.blockLengths,
          cohortIds: row.cohortIds,
          groupIds: row.groupIds,
          schoolYear,
          subjectId: input.subjectId,
        },
      });
      logger.debug('curriculum cell updated', {
        requestId: context.requestId,
        requirementId: row.id,
        schoolYear,
        subjectId: input.subjectId,
      });
      return toRequirement(row);
    }

    const [row] = await db
      .insert(lessonRequirement)
      .values({
        allowedClassroomIds: input.allowedClassroomIds ?? [],
        blockLengths: input.blockLengths,
        cohortIds,
        groupIds,
        minCapacity: input.minCapacity ?? null,
        requiredRoomTypeId: input.requiredRoomTypeId ?? null,
        schoolYear,
        subjectId: input.subjectId,
        teacherIds: unique(input.teacherIds ?? []),
        weeksDefinitionId: input.weekDefinitionId,
      })
      .returning();

    if (!row) {
      throw notFound('Requirement not found');
    }

    await recordActivity(context, {
      action: 'create',
      entityId: row.id,
      entityType: 'lessonRequirement',
      metadata: {
        blockLengths: row.blockLengths,
        cohortIds: row.cohortIds,
        groupIds: row.groupIds,
        schoolYear,
        subjectId: input.subjectId,
      },
    });
    logger.debug('curriculum cell created', {
      requestId: context.requestId,
      requirementId: row.id,
      schoolYear,
      subjectId: input.subjectId,
    });
    return toRequirement(row);
  });

export const createLesson = base.timetable.curriculum.createLesson
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) => {
    await assertWrite(input);

    const [row] = await db
      .insert(lessonRequirement)
      .values(writeValues(input))
      .returning();

    if (!row) {
      throw notFound('Requirement not found');
    }

    await recordActivity(context, {
      action: 'create',
      entityId: row.id,
      entityType: 'lessonRequirement',
      metadata: {
        blockLengths: row.blockLengths,
        cohortIds: row.cohortIds,
        groupIds: row.groupIds,
        schoolYear: row.schoolYear,
        subjectId: row.subjectId,
      },
    });

    logger.info('lesson requirement created', {
      requestId: context.requestId,
      requirementId: row.id,
      schoolYear: row.schoolYear,
      subjectId: row.subjectId,
    });
    return toRequirement(row);
  });

export const updateLesson = base.timetable.curriculum.updateLesson
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) => {
    const { id, ...patch } = input;
    const [existing] = await db
      .select()
      .from(lessonRequirement)
      .where(eq(lessonRequirement.id, id))
      .limit(1);

    if (!existing) {
      throw notFound('Requirement not found');
    }

    const merged: RequirementWrite = {
      allowedClassroomIds:
        patch.allowedClassroomIds ?? existing.allowedClassroomIds,
      blockLengths: patch.blockLengths ?? existing.blockLengths,
      cohortIds: patch.cohortIds ?? existing.cohortIds,
      groupIds: patch.groupIds ?? existing.groupIds,
      minCapacity:
        patch.minCapacity === undefined
          ? existing.minCapacity
          : patch.minCapacity,
      notes: patch.notes === undefined ? existing.notes : patch.notes,
      pinnedDayId:
        patch.pinnedDayId === undefined
          ? existing.pinnedDayId
          : patch.pinnedDayId,
      pinnedPeriodId:
        patch.pinnedPeriodId === undefined
          ? existing.pinnedPeriodId
          : patch.pinnedPeriodId,
      priority: patch.priority ?? existing.priority,
      requiredRoomTypeId:
        patch.requiredRoomTypeId === undefined
          ? existing.requiredRoomTypeId
          : patch.requiredRoomTypeId,
      schoolYear: patch.schoolYear ?? existing.schoolYear,
      subjectId: patch.subjectId ?? existing.subjectId,
      teacherIds: patch.teacherIds ?? existing.teacherIds,
      weekDefinitionId: patch.weekDefinitionId ?? existing.weeksDefinitionId,
    };

    await assertWrite(merged);

    const [row] = await db
      .update(lessonRequirement)
      .set(writeValues(merged))
      .where(eq(lessonRequirement.id, id))
      .returning();

    if (!row) {
      throw notFound('Requirement not found');
    }

    await recordActivity(context, {
      action: 'update',
      entityId: row.id,
      entityType: 'lessonRequirement',
      metadata: {
        blockLengths: row.blockLengths,
        cohortIds: row.cohortIds,
        groupIds: row.groupIds,
        schoolYear: row.schoolYear,
        subjectId: row.subjectId,
      },
    });

    logger.info('lesson requirement updated', {
      requestId: context.requestId,
      requirementId: row.id,
    });
    return toRequirement(row);
  });

export const deleteLesson = base.timetable.curriculum.deleteLesson
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) => {
    const row = await db.transaction(async (tx) => {
      const [deleted] = await tx
        .delete(lessonRequirement)
        .where(eq(lessonRequirement.id, input.id))
        .returning({ id: lessonRequirement.id });
      if (!deleted) {
        return null;
      }
      const unlinked = await tx
        .update(lesson)
        .set({ requirementId: null })
        .where(eq(lesson.requirementId, deleted.id))
        .returning({ id: lesson.id });
      await recordActivity(
        context,
        {
          action: 'delete',
          entityId: deleted.id,
          entityType: 'lessonRequirement',
          metadata: { lessonsUnlinked: unlinked.length },
        },
        tx
      );
      return deleted;
    });

    if (!row) {
      throw notFound('Requirement not found');
    }

    logger.info('lesson requirement deleted', {
      requestId: context.requestId,
      requirementId: row.id,
    });
    return { id: row.id };
  });

export const copyRequirements = base.timetable.curriculum.copy
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) => {
    const requirementIds = [...new Set(input.requirementIds)];
    const targetCohortIds = sorted(input.targetCohortIds);
    const sources = await db
      .select()
      .from(lessonRequirement)
      .where(inArray(lessonRequirement.id, requirementIds));

    if (sources.length !== requirementIds.length) {
      const found = new Set(sources.map((row) => row.id));
      const missing = requirementIds.find((id) => !found.has(id));
      throw badRequest(`Unknown requirementIds: ${missing ?? '?'}`);
    }

    const targetCohorts = await db
      .select({ id: cohort.id, schoolYear: cohort.schoolYear })
      .from(cohort)
      .where(inArray(cohort.id, targetCohortIds));
    if (targetCohorts.length !== targetCohortIds.length) {
      const found = new Set(targetCohorts.map((row) => row.id));
      const missing = targetCohortIds.find((id) => !found.has(id));
      throw badRequest(`Unknown targetCohortIds: ${missing ?? '?'}`);
    }

    const yearByCohort = new Map(
      targetCohorts.map((row) => [row.id, row.schoolYear])
    );
    let created = 0;
    let skipped = 0;

    await db.transaction(async (tx) => {
      for (const source of sources) {
        for (const targetCohortId of targetCohortIds) {
          const targetYear =
            yearByCohort.get(targetCohortId) ?? source.schoolYear;
          const matching = await tx
            .select()
            .from(lessonRequirement)
            .where(
              and(
                eq(lessonRequirement.schoolYear, targetYear),
                eq(lessonRequirement.subjectId, source.subjectId),
                eq(
                  lessonRequirement.weeksDefinitionId,
                  source.weeksDefinitionId
                ),
                arrayContains(lessonRequirement.cohortIds, [targetCohortId])
              )
            );
          const existing = matching[0];

          if (existing) {
            // Only a single whole-class requirement is safe to overwrite; a
            // divided class has one requirement per group and would end up
            // with a whole-class row next to its group rows.
            const overwritable =
              matching.length === 1 &&
              existing.cohortIds.length === 1 &&
              existing.groupIds.length === 0;
            if (!input.overwrite || !overwritable) {
              skipped += 1;
              continue;
            }
            await tx
              .update(lessonRequirement)
              .set({
                allowedClassroomIds: source.allowedClassroomIds,
                blockLengths: source.blockLengths,
                cohortIds: [targetCohortId],
                groupIds: [],
                minCapacity: source.minCapacity,
                notes: source.notes,
                pinnedDayId: source.pinnedDayId,
                pinnedPeriodId: source.pinnedPeriodId,
                priority: source.priority,
                requiredRoomTypeId: source.requiredRoomTypeId,
                teacherIds: source.teacherIds,
              })
              .where(eq(lessonRequirement.id, existing.id));
            created += 1;
            continue;
          }

          await tx.insert(lessonRequirement).values({
            allowedClassroomIds: source.allowedClassroomIds,
            blockLengths: source.blockLengths,
            cohortIds: [targetCohortId],
            groupIds: [],
            minCapacity: source.minCapacity,
            notes: source.notes,
            pinnedDayId: source.pinnedDayId,
            pinnedPeriodId: source.pinnedPeriodId,
            priority: source.priority,
            requiredRoomTypeId: source.requiredRoomTypeId,
            schoolYear: targetYear,
            subjectId: source.subjectId,
            teacherIds: source.teacherIds,
            weeksDefinitionId: source.weeksDefinitionId,
          });
          created += 1;
        }
      }

      await recordActivity(
        context,
        {
          action: 'copy',
          entityId: null,
          entityType: 'lessonRequirement',
          metadata: {
            created,
            skipped,
            sourceIds: requirementIds,
            targetCohortIds,
          },
        },
        tx
      );
    });

    logger.info('curriculum copied', {
      created,
      requestId: context.requestId,
      skipped,
      sourceIds: requirementIds,
      targetCohortIds,
    });
    return { created, skipped };
  });

export const splitRequirement = base.timetable.curriculum.split
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) => {
    const [source] = await db
      .select()
      .from(lessonRequirement)
      .where(eq(lessonRequirement.id, input.id))
      .limit(1);

    if (!source) {
      throw notFound('Requirement not found');
    }
    if (source.cohortIds.length !== 1) {
      throw conflict('A joined lesson cannot be split; unjoin it first');
    }
    if (source.groupIds.length > 0) {
      throw conflict('This lesson is already divided');
    }

    const [targetDivision] = await db
      .select()
      .from(division)
      .where(eq(division.id, input.divisionId))
      .limit(1);
    if (!targetDivision) {
      throw badRequest(`Unknown divisionId: ${input.divisionId}`);
    }
    if (targetDivision.cohortId !== source.cohortIds[0]) {
      throw badRequest('The division does not belong to the lesson cohort');
    }

    const groups = await db
      .select()
      .from(cohortGroup)
      .where(eq(cohortGroup.divisionId, input.divisionId))
      .orderBy(asc(cohortGroup.order), asc(cohortGroup.name));
    if (groups.length === 0) {
      throw badRequest('The division has no groups');
    }

    const created = await db.transaction(async (tx) => {
      const rows = await tx
        .insert(lessonRequirement)
        .values(
          groups.map((group) => ({
            allowedClassroomIds: source.allowedClassroomIds,
            blockLengths: source.blockLengths,
            cohortIds: source.cohortIds,
            groupIds: [group.id],
            minCapacity: source.minCapacity,
            notes: source.notes,
            pinnedDayId: source.pinnedDayId,
            pinnedPeriodId: source.pinnedPeriodId,
            priority: source.priority,
            requiredRoomTypeId: source.requiredRoomTypeId,
            schoolYear: source.schoolYear,
            subjectId: source.subjectId,
            teacherIds: source.teacherIds,
            weeksDefinitionId: source.weeksDefinitionId,
          }))
        )
        .returning();

      await tx
        .update(lesson)
        .set({ requirementId: null })
        .where(eq(lesson.requirementId, source.id));
      await tx
        .delete(lessonRequirement)
        .where(eq(lessonRequirement.id, source.id));
      await recordActivity(
        context,
        {
          action: 'split',
          entityId: source.id,
          entityType: 'lessonRequirement',
          metadata: { divisionId: input.divisionId, groups: rows.length },
        },
        tx
      );
      return rows;
    });

    logger.info('lesson requirement split', {
      divisionId: input.divisionId,
      groups: groups.length,
      requestId: context.requestId,
      requirementId: source.id,
    });
    return { items: created.map(toRequirement), total: created.length };
  });

export const joinRequirements = base.timetable.curriculum.join
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) => {
    const ids = [...new Set(input.requirementIds)];
    const rows = await db
      .select()
      .from(lessonRequirement)
      .where(inArray(lessonRequirement.id, ids));

    if (rows.length !== ids.length) {
      const found = new Set(rows.map((row) => row.id));
      const missing = ids.find((id) => !found.has(id));
      throw badRequest(`Unknown requirementIds: ${missing ?? '?'}`);
    }

    const [first] = rows;
    if (!first) {
      throw badRequest('requirementIds is empty');
    }
    if (
      rows.some(
        (row) =>
          row.subjectId !== first.subjectId ||
          row.weeksDefinitionId !== first.weeksDefinitionId ||
          row.schoolYear !== first.schoolYear
      )
    ) {
      throw conflict('Joined lessons must share subject, week and school year');
    }

    const cohortIds = sorted(rows.flatMap((row) => row.cohortIds));
    const [conflicting] = await db
      .select({ id: lessonRequirement.id })
      .from(lessonRequirement)
      .where(
        and(
          eq(lessonRequirement.schoolYear, first.schoolYear),
          eq(lessonRequirement.subjectId, first.subjectId),
          eq(lessonRequirement.weeksDefinitionId, first.weeksDefinitionId),
          arrayOverlaps(lessonRequirement.cohortIds, cohortIds),
          notInArray(lessonRequirement.id, ids)
        )
      )
      .limit(1);
    if (conflicting) {
      throw conflict('A selected class already has a lesson for this subject');
    }

    const blockLengths = rows
      .flatMap((row) => row.blockLengths)
      .sort((a, b) => b - a);
    if (
      blockLengths.length > 12 ||
      blockLengths.reduce((total, value) => total + value, 0) > 50
    ) {
      throw badRequest('The joined lesson would exceed the block length limit');
    }

    const same = <T>(values: readonly T[]) =>
      values.every((value) => value === values[0]);
    const pinnedDayId = same(rows.map((row) => row.pinnedDayId))
      ? first.pinnedDayId
      : null;
    const pinnedPeriodId = same(rows.map((row) => row.pinnedPeriodId))
      ? first.pinnedPeriodId
      : null;
    const requiredRoomTypeId = same(rows.map((row) => row.requiredRoomTypeId))
      ? first.requiredRoomTypeId
      : null;
    const capacities = rows
      .map((row) => row.minCapacity)
      .filter((value): value is number => value !== null);

    const result = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(lessonRequirement)
        .values({
          allowedClassroomIds: unique(
            rows.flatMap((row) => row.allowedClassroomIds)
          ),
          blockLengths,
          cohortIds,
          groupIds: [],
          minCapacity: capacities.length ? Math.max(...capacities) : null,
          notes: rows.find((row) => row.notes)?.notes ?? null,
          pinnedDayId,
          pinnedPeriodId,
          priority: Math.max(...rows.map((row) => row.priority)),
          requiredRoomTypeId,
          schoolYear: first.schoolYear,
          subjectId: first.subjectId,
          teacherIds: unique(rows.flatMap((row) => row.teacherIds)),
          weeksDefinitionId: first.weeksDefinitionId,
        })
        .returning();

      if (created) {
        await tx
          .update(lesson)
          .set({ requirementId: created.id })
          .where(inArray(lesson.requirementId, ids));
      }
      await tx
        .delete(lessonRequirement)
        .where(inArray(lessonRequirement.id, ids));
      await recordActivity(
        context,
        {
          action: 'join',
          entityId: created?.id ?? null,
          entityType: 'lessonRequirement',
          metadata: { cohorts: cohortIds, merged: ids.length },
        },
        tx
      );
      return created;
    });

    if (!result) {
      throw notFound('Requirement not found');
    }

    logger.info('lesson requirements joined', {
      cohorts: cohortIds,
      requestId: context.requestId,
      requirementId: result.id,
    });
    return toRequirement(result);
  });

export const unjoinRequirement = base.timetable.curriculum.unjoin
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) => {
    const [source] = await db
      .select()
      .from(lessonRequirement)
      .where(eq(lessonRequirement.id, input.id))
      .limit(1);

    if (!source) {
      throw notFound('Requirement not found');
    }
    if (source.cohortIds.length < 2) {
      throw badRequest('This lesson is not joined');
    }

    const created = await db.transaction(async (tx) => {
      const rows = await tx
        .insert(lessonRequirement)
        .values(
          source.cohortIds.map((cohortId) => ({
            allowedClassroomIds: source.allowedClassroomIds,
            blockLengths: source.blockLengths,
            cohortIds: [cohortId],
            groupIds: [],
            minCapacity: source.minCapacity,
            notes: source.notes,
            pinnedDayId: source.pinnedDayId,
            pinnedPeriodId: source.pinnedPeriodId,
            priority: source.priority,
            requiredRoomTypeId: source.requiredRoomTypeId,
            schoolYear: source.schoolYear,
            subjectId: source.subjectId,
            teacherIds: source.teacherIds,
            weeksDefinitionId: source.weeksDefinitionId,
          }))
        )
        .returning();

      await tx
        .update(lesson)
        .set({ requirementId: null })
        .where(eq(lesson.requirementId, source.id));
      await tx
        .delete(lessonRequirement)
        .where(eq(lessonRequirement.id, source.id));
      await recordActivity(
        context,
        {
          action: 'unjoin',
          entityId: source.id,
          entityType: 'lessonRequirement',
          metadata: { cohortIds: source.cohortIds, split: rows.length },
        },
        tx
      );
      return rows;
    });

    logger.info('lesson requirement unjoined', {
      cohortIds: source.cohortIds,
      requestId: context.requestId,
      requirementId: source.id,
    });
    return { items: created.map(toRequirement), total: created.length };
  });

export const getTeacherContracts = base.timetable.curriculum.contracts
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ input }) => {
    const schoolYear = input.schoolYear ?? (await defaultSchoolYear());
    const rows = await db
      .select()
      .from(lessonRequirement)
      .where(
        and(
          eq(lessonRequirement.schoolYear, schoolYear),
          arrayContains(lessonRequirement.teacherIds, [input.teacherId])
        )
      )
      .orderBy(
        asc(lessonRequirement.subjectId),
        asc(lessonRequirement.createdAt)
      );

    return { items: rows.map(toRequirement), total: rows.length };
  });

export const removeCell = base.timetable.curriculum.removeCell
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) => {
    const schoolYear = input.schoolYear ?? (await defaultSchoolYear());
    const conditions = [
      eq(lessonRequirement.schoolYear, schoolYear),
      eq(lessonRequirement.subjectId, input.subjectId),
      arrayContains(lessonRequirement.cohortIds, [input.cohortId]),
    ];
    if (input.weekDefinitionId) {
      conditions.push(
        eq(lessonRequirement.weeksDefinitionId, input.weekDefinitionId)
      );
    }

    const removed = await db.transaction(async (tx) => {
      const deleted = await tx
        .delete(lessonRequirement)
        .where(and(...conditions))
        .returning({ id: lessonRequirement.id });
      const ids = deleted.map((row) => row.id);
      if (ids.length > 0) {
        // Placed cards keep pointing at the school-wide requirement rows; a
        // deleted requirement must not leave dangling requirement ids behind.
        await tx
          .update(lesson)
          .set({ requirementId: null })
          .where(inArray(lesson.requirementId, ids));
      }
      await recordActivity(
        context,
        {
          action: 'delete',
          entityId: null,
          entityType: 'lessonRequirement',
          metadata: {
            cohortId: input.cohortId,
            removed: deleted.length,
            subjectId: input.subjectId,
            weekDefinitionId: input.weekDefinitionId ?? null,
          },
        },
        tx
      );
      return deleted;
    });

    logger.info('curriculum cell removed', {
      cohortId: input.cohortId,
      removed: removed.length,
      requestId: context.requestId,
      subjectId: input.subjectId,
    });
    return { ok: true };
  });
