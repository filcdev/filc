import { permissions } from '@filcdev/api/permissions';
import { normalizeName } from '@filcdev/timetable';
import { getLogger } from '@logtape/logtape';
import { and, arrayOverlaps, asc, eq, inArray, max } from 'drizzle-orm';

import { db } from '@/database';
import { requireAuthentication, requireAuthorization } from '@/middleware/auth';
import { recordActivity } from '@/modules/activity-log/utils/record';
import {
  cohort,
  cohortGroup,
  division,
  lesson,
  lessonRequirement,
} from '@/modules/timetable/schema';
import { base } from '@/orpc';
import { badRequest, conflict, notFound } from '@/utils/http';

const logger = getLogger(['chronos', 'timetable', 'division']);

type GroupRow = typeof cohortGroup.$inferSelect;

export function toGroup(row: GroupRow) {
  return {
    cohortId: row.cohortId ?? '',
    divisionId: row.divisionId,
    entireClass: row.entireClass,
    id: row.id,
    name: row.name,
    order: row.order,
    studentCount: row.studentCount,
  };
}

function toDivision(row: typeof division.$inferSelect) {
  return {
    cohortId: row.cohortId,
    id: row.id,
    name: row.name,
    order: row.order,
  };
}

/** True when any requirement or placed card names one of these groups. */
export async function groupsInUse(groupIds: string[]) {
  if (groupIds.length === 0) {
    return false;
  }

  const [requirement, card] = await Promise.all([
    db
      .select({ id: lessonRequirement.id })
      .from(lessonRequirement)
      .where(arrayOverlaps(lessonRequirement.groupIds, groupIds))
      .limit(1),
    db
      .select({ id: lesson.id })
      .from(lesson)
      .where(arrayOverlaps(lesson.groupsIds, groupIds))
      .limit(1),
  ]);

  return Boolean(requirement[0] || card[0]);
}

async function loadDivisionWithGroups(divisionId: string) {
  const [row] = await db
    .select()
    .from(division)
    .where(eq(division.id, divisionId))
    .limit(1);
  if (!row) {
    throw notFound('Division not found');
  }

  const groups = await db
    .select()
    .from(cohortGroup)
    .where(eq(cohortGroup.divisionId, divisionId))
    .orderBy(asc(cohortGroup.order), asc(cohortGroup.name));

  return { ...toDivision(row), groups: groups.map(toGroup) };
}

export const listDivisions = base.timetable.divisions.list
  .use(requireAuthentication)
  .handler(async ({ input }) => {
    const [existingCohort] = await db
      .select({ id: cohort.id })
      .from(cohort)
      .where(eq(cohort.id, input.cohortId))
      .limit(1);
    if (!existingCohort) {
      throw badRequest(`Unknown cohortId: ${input.cohortId}`);
    }

    const divisions = await db
      .select()
      .from(division)
      .where(eq(division.cohortId, input.cohortId))
      .orderBy(asc(division.order), asc(division.name));
    const groups = await db
      .select()
      .from(cohortGroup)
      .where(eq(cohortGroup.cohortId, input.cohortId))
      .orderBy(asc(cohortGroup.order), asc(cohortGroup.name));

    const groupsByDivision = new Map<string, GroupRow[]>();
    for (const group of groups) {
      if (!group.divisionId) {
        continue;
      }
      const list = groupsByDivision.get(group.divisionId) ?? [];
      list.push(group);
      groupsByDivision.set(group.divisionId, list);
    }

    const items = divisions.map((row) => ({
      ...toDivision(row),
      groups: (groupsByDivision.get(row.id) ?? []).map(toGroup),
    }));

    return { items, total: items.length };
  });

export const createDivision = base.timetable.divisions.create
  .use(requireAuthorization(permissions.timetableSettings))
  .handler(async ({ context, input }) => {
    const [existingCohort] = await db
      .select({ id: cohort.id })
      .from(cohort)
      .where(eq(cohort.id, input.cohortId))
      .limit(1);
    if (!existingCohort) {
      throw badRequest(`Unknown cohortId: ${input.cohortId}`);
    }

    const name = normalizeName(input.name);
    if (!name) {
      throw badRequest('Division name is empty');
    }

    const groupNames = input.groupNames.map(normalizeName);
    if (groupNames.some((groupName) => !groupName)) {
      throw badRequest('Group name is empty');
    }
    if (new Set(groupNames).size !== groupNames.length) {
      throw badRequest('A group appears twice in the division');
    }

    const [sameName] = await db
      .select({ id: division.id })
      .from(division)
      .where(
        and(eq(division.cohortId, input.cohortId), eq(division.name, name))
      )
      .limit(1);
    if (sameName) {
      throw conflict(`A division named "${name}" already exists`);
    }

    const [{ value: lastOrder } = { value: null }] = await db
      .select({ value: max(division.order) })
      .from(division)
      .where(eq(division.cohortId, input.cohortId));

    const created = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(division)
        .values({
          cohortId: input.cohortId,
          name,
          order: (lastOrder ?? -1) + 1,
        })
        .returning();
      if (!row) {
        throw notFound('Division not found');
      }

      if (groupNames.length > 0) {
        await tx.insert(cohortGroup).values(
          groupNames.map((groupName, index) => ({
            cohortId: input.cohortId,
            divisionId: row.id,
            entireClass: false,
            id: crypto.randomUUID(),
            name: groupName,
            order: index,
            studentCount: 0,
          }))
        );
      }

      await recordActivity(
        context,
        {
          action: 'create',
          entityId: row.id,
          entityType: 'division',
          metadata: { cohortId: row.cohortId, groups: groupNames.length },
        },
        tx
      );

      return row;
    });

    logger.info('division created', {
      cohortId: created.cohortId,
      divisionId: created.id,
      requestId: context.requestId,
    });
    return loadDivisionWithGroups(created.id);
  });

export const updateDivision = base.timetable.divisions.update
  .use(requireAuthorization(permissions.timetableSettings))
  .handler(async ({ context, input }) => {
    const [existing] = await db
      .select()
      .from(division)
      .where(eq(division.id, input.id))
      .limit(1);
    if (!existing) {
      throw notFound('Division not found');
    }

    const name =
      input.name === undefined ? undefined : normalizeName(input.name);
    if (name !== undefined) {
      if (!name) {
        throw badRequest('Division name is empty');
      }
      const [sameName] = await db
        .select({ id: division.id })
        .from(division)
        .where(
          and(eq(division.cohortId, existing.cohortId), eq(division.name, name))
        )
        .limit(1);
      if (sameName && sameName.id !== existing.id) {
        throw conflict(`A division named "${name}" already exists`);
      }
    }

    const desired = input.groups.map((group) => ({
      id: group.id,
      name: normalizeName(group.name),
    }));
    if (desired.some((group) => !group.name)) {
      throw badRequest('Group name is empty');
    }
    if (new Set(desired.map((group) => group.name)).size !== desired.length) {
      throw badRequest('A group appears twice in the division');
    }

    const existingGroups = await db
      .select()
      .from(cohortGroup)
      .where(eq(cohortGroup.divisionId, existing.id));
    const existingById = new Map(existingGroups.map((row) => [row.id, row]));
    const desiredIds = new Set(
      desired.map((group) => group.id).filter((id): id is string => Boolean(id))
    );

    for (const group of desired) {
      if (group.id && !existingById.has(group.id)) {
        throw badRequest(`Unknown group in division: ${group.id}`);
      }
    }

    const removedIds = existingGroups
      .filter((group) => !desiredIds.has(group.id))
      .map((group) => group.id);
    if (await groupsInUse(removedIds)) {
      throw conflict('A removed group is used by a lesson');
    }

    await db.transaction(async (tx) => {
      if (name !== undefined) {
        await tx
          .update(division)
          .set({ name })
          .where(eq(division.id, existing.id));
      }

      for (const [index, group] of desired.entries()) {
        if (group.id) {
          await tx
            .update(cohortGroup)
            .set({ name: group.name, order: index })
            .where(eq(cohortGroup.id, group.id));
        } else {
          await tx.insert(cohortGroup).values({
            cohortId: existing.cohortId,
            divisionId: existing.id,
            entireClass: false,
            id: crypto.randomUUID(),
            name: group.name,
            order: index,
            studentCount: 0,
          });
        }
      }

      if (removedIds.length > 0) {
        await tx.delete(cohortGroup).where(inArray(cohortGroup.id, removedIds));
      }

      await recordActivity(
        context,
        {
          action: 'update',
          entityId: existing.id,
          entityType: 'division',
          metadata: {
            groups: desired.length,
            removed: removedIds.length,
            renamed: name !== undefined,
          },
        },
        tx
      );
    });

    logger.info('division updated', {
      divisionId: existing.id,
      groups: desired.length,
      requestId: context.requestId,
    });
    return loadDivisionWithGroups(existing.id);
  });

export const deleteDivision = base.timetable.divisions.delete
  .use(requireAuthorization(permissions.timetableSettings))
  .handler(async ({ context, input }) => {
    const [existing] = await db
      .select()
      .from(division)
      .where(eq(division.id, input.id))
      .limit(1);
    if (!existing) {
      throw notFound('Division not found');
    }

    const groups = await db
      .select({ id: cohortGroup.id })
      .from(cohortGroup)
      .where(eq(cohortGroup.divisionId, existing.id));
    const groupIds = groups.map((group) => group.id);
    if (await groupsInUse(groupIds)) {
      throw conflict('The division is used by a lesson');
    }

    await db.transaction(async (tx) => {
      if (groupIds.length > 0) {
        await tx.delete(cohortGroup).where(inArray(cohortGroup.id, groupIds));
      }
      await tx.delete(division).where(eq(division.id, existing.id));
      await recordActivity(
        context,
        {
          action: 'delete',
          entityId: existing.id,
          entityType: 'division',
          metadata: {
            cohortId: existing.cohortId,
            groupsRemoved: groupIds.length,
          },
        },
        tx
      );
    });

    logger.info('division deleted', {
      cohortId: existing.cohortId,
      divisionId: existing.id,
      requestId: context.requestId,
    });
    return { id: existing.id };
  });
