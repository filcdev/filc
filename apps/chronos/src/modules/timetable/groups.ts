import { permissions } from '@filcdev/api/permissions';
import { deriveDivisionLabel, normalizeName } from '@filcdev/timetable';
import { getLogger } from '@logtape/logtape';
import { and, eq, inArray, max } from 'drizzle-orm';

import { db } from '@/database';
import { requireAuthentication, requireAuthorization } from '@/middleware/auth';
import { recordActivity } from '@/modules/activity-log/utils/record';
import {
  cohort,
  cohortGroup,
  division,
  userGroup,
} from '@/modules/timetable/schema';
import { base } from '@/orpc';
import { badRequest, conflict, forbidden, notFound } from '@/utils/http';

import { groupsInUse, toGroup } from './divisions';

const logger = getLogger(['chronos', 'timetable', 'group']);

export const getGroupsForCohort = base.timetable.groups.getForCohort.handler(
  async ({ input, context }) => {
    const { cohortId } = input;
    const userId = context.user?.id ?? null;

    const [existingCohort] = await db
      .select()
      .from(cohort)
      .where(eq(cohort.id, cohortId))
      .limit(1);

    if (!existingCohort) {
      throw notFound('Cohort not found');
    }

    const rows = await db
      .select({
        divisionId: cohortGroup.divisionId,
        divisionName: division.name,
        divisionTag: cohortGroup.divisionTag,
        entireClass: cohortGroup.entireClass,
        id: cohortGroup.id,
        name: cohortGroup.name,
        studentCount: cohortGroup.studentCount,
        teacherId: cohortGroup.teacherId,
      })
      .from(cohortGroup)
      .leftJoin(division, eq(division.id, cohortGroup.divisionId))
      .where(eq(cohortGroup.cohortId, cohortId));

    const selected = new Set<string>();
    if (userId) {
      const memberships = await db
        .select({ groupId: userGroup.groupId })
        .from(userGroup)
        .innerJoin(cohortGroup, eq(cohortGroup.id, userGroup.groupId))
        .where(
          and(eq(userGroup.userId, userId), eq(cohortGroup.cohortId, cohortId))
        );
      for (const membership of memberships) {
        selected.add(membership.groupId);
      }
    }

    // A division's identity is its row when present (new groups) and the
    // legacy `divisionTag` otherwise, so the public picker survives the
    // migration.
    const labelByDivision = new Map<string, string>();
    for (const row of rows) {
      const key = row.divisionId ?? row.divisionTag;
      if (key && !labelByDivision.has(key)) {
        labelByDivision.set(
          key,
          row.divisionId
            ? (row.divisionName ?? row.name)
            : (deriveDivisionLabel(row.name, row.entireClass) ?? row.name)
        );
      }
    }

    const data = rows.map((row) => {
      const key = row.divisionId ?? row.divisionTag;
      return {
        divisionLabel: key ? (labelByDivision.get(key) ?? null) : null,
        divisionTag: key,
        entireClass: row.entireClass,
        id: row.id,
        name: row.name,
        selected: selected.has(row.id),
        studentCount: row.studentCount,
        teacherId: row.teacherId,
      };
    });
    return { items: data, total: data.length };
  }
);

export const selectGroup = base.timetable.groups.select
  .use(requireAuthentication)
  .handler(async ({ input, context }) => {
    const userId = context.session.userId;
    const userCohortId = context.user?.cohortId ?? null;
    const { groupId } = input;

    const [group] = await db
      .select()
      .from(cohortGroup)
      .where(eq(cohortGroup.id, groupId))
      .limit(1);

    if (!group) {
      throw notFound('Group not found');
    }
    const divisionKey = group.divisionId ?? group.divisionTag;
    if (!(group.cohortId && divisionKey)) {
      throw badRequest('This group has no division to select');
    }
    // A caller can only pick a group in their own persisted cohort.
    if (group.cohortId !== userCohortId) {
      throw forbidden('This group does not belong to your cohort');
    }
    const cohortId = group.cohortId;
    const divisionTag = group.divisionTag ?? '';

    // A student keeps exactly one group per division, so drop any previous
    // membership among the groups of the same cohort + division. Run the
    // delete + insert in one transaction and lock the division's group rows so
    // two concurrent selections cannot both delete-then-insert (write skew).
    await db.transaction(async (tx) => {
      const divisionRows = await tx
        .select({ id: cohortGroup.id })
        .from(cohortGroup)
        .where(
          and(
            eq(cohortGroup.cohortId, cohortId),
            group.divisionId
              ? eq(cohortGroup.divisionId, group.divisionId)
              : eq(cohortGroup.divisionTag, divisionTag)
          )
        )
        .for('update');

      const sameDivisionIds = divisionRows.map((row) => row.id);
      if (sameDivisionIds.length) {
        await tx
          .delete(userGroup)
          .where(
            and(
              eq(userGroup.userId, userId),
              inArray(userGroup.groupId, sameDivisionIds)
            )
          );
      }

      await tx
        .insert(userGroup)
        .values({ groupId, userId })
        .onConflictDoNothing();

      await recordActivity(
        context,
        {
          action: 'select',
          entityId: groupId,
          entityType: 'group',
          metadata: { cohortId, divisionTag: divisionKey },
        },
        tx
      );
    });

    logger.info('group selected', {
      cohortId,
      groupId,
      requestId: context.requestId,
      userId,
    });

    return {
      divisionTag: divisionKey,
      selectedGroupId: groupId,
    };
  });

export const createGroup = base.timetable.groups.create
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

    const [existingDivision] = await db
      .select()
      .from(division)
      .where(eq(division.id, input.divisionId))
      .limit(1);
    if (!existingDivision) {
      throw badRequest(`Unknown divisionId: ${input.divisionId}`);
    }
    if (existingDivision.cohortId !== input.cohortId) {
      throw badRequest('The division does not belong to the cohort');
    }

    const name = normalizeName(input.name);
    if (!name) {
      throw badRequest('Group name is empty');
    }

    const [sameName] = await db
      .select({ id: cohortGroup.id })
      .from(cohortGroup)
      .where(
        and(
          eq(cohortGroup.divisionId, input.divisionId),
          eq(cohortGroup.name, name)
        )
      )
      .limit(1);
    if (sameName) {
      throw conflict(`A group named "${name}" already exists`);
    }

    const [{ value: lastOrder } = { value: null }] = await db
      .select({ value: max(cohortGroup.order) })
      .from(cohortGroup)
      .where(eq(cohortGroup.divisionId, input.divisionId));

    const [group] = await db
      .insert(cohortGroup)
      .values({
        cohortId: input.cohortId,
        divisionId: input.divisionId,
        entireClass: input.entireClass ?? false,
        id: crypto.randomUUID(),
        name,
        order: (lastOrder ?? -1) + 1,
        studentCount: input.studentCount ?? 0,
      })
      .returning();

    if (!group) {
      throw notFound('Group not found');
    }

    await recordActivity(context, {
      action: 'create',
      entityId: group.id,
      entityType: 'group',
      metadata: {
        cohortId: group.cohortId,
        divisionId: group.divisionId,
        studentCount: group.studentCount,
      },
    });

    logger.info('group created', {
      cohortId: group.cohortId,
      groupId: group.id,
      requestId: context.requestId,
    });
    return toGroup(group);
  });

export const updateGroup = base.timetable.groups.update
  .use(requireAuthorization(permissions.timetableSettings))
  .handler(async ({ context, input }) => {
    const { id, ...patch } = input;
    const [existing] = await db
      .select()
      .from(cohortGroup)
      .where(eq(cohortGroup.id, id))
      .limit(1);
    if (!existing) {
      throw notFound('Group not found');
    }

    const name =
      patch.name === undefined ? undefined : normalizeName(patch.name);
    if (name !== undefined && !name) {
      throw badRequest('Group name is empty');
    }

    if (name !== undefined && existing.divisionId) {
      const [sameName] = await db
        .select({ id: cohortGroup.id })
        .from(cohortGroup)
        .where(
          and(
            eq(cohortGroup.divisionId, existing.divisionId),
            eq(cohortGroup.name, name)
          )
        )
        .limit(1);
      if (sameName && sameName.id !== existing.id) {
        throw conflict(`A group named "${name}" already exists`);
      }
    }

    const [group] = await db
      .update(cohortGroup)
      .set({
        ...(name === undefined ? {} : { name }),
        ...(patch.order === undefined ? {} : { order: patch.order }),
        ...(patch.studentCount === undefined
          ? {}
          : { studentCount: patch.studentCount }),
      })
      .where(eq(cohortGroup.id, id))
      .returning();

    if (!group) {
      throw notFound('Group not found');
    }

    await recordActivity(context, {
      action: 'update',
      entityId: group.id,
      entityType: 'group',
      metadata: {
        cohortId: group.cohortId,
        divisionId: group.divisionId,
        fields: Object.keys(patch),
      },
    });

    logger.info('group updated', {
      groupId: group.id,
      requestId: context.requestId,
    });
    return toGroup(group);
  });

export const deleteGroup = base.timetable.groups.delete
  .use(requireAuthorization(permissions.timetableSettings))
  .handler(async ({ context, input }) => {
    const [existing] = await db
      .select({ cohortId: cohortGroup.cohortId, id: cohortGroup.id })
      .from(cohortGroup)
      .where(eq(cohortGroup.id, input.id))
      .limit(1);
    if (!existing) {
      throw notFound('Group not found');
    }
    if (await groupsInUse([input.id])) {
      throw conflict('The group is used by a lesson');
    }

    await db.delete(cohortGroup).where(eq(cohortGroup.id, input.id));

    await recordActivity(context, {
      action: 'delete',
      entityId: input.id,
      entityType: 'group',
      metadata: { cohortId: existing.cohortId },
    });

    logger.info('group deleted', {
      groupId: input.id,
      requestId: context.requestId,
    });
    return { id: input.id };
  });
