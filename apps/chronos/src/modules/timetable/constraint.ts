import { permissions } from '@filcdev/api/permissions';
import { type ConstraintKind, validateParamsByKind } from '@filcdev/timetable';
import { getLogger } from '@logtape/logtape';
import { and, arrayContains, desc, eq, inArray } from 'drizzle-orm';

import { db } from '@/database';
import { requireAuthorization } from '@/middleware/auth';
import { recordActivity } from '@/modules/activity-log/utils/record';
import { classroom } from '@/modules/campus/schema';
import {
  cohort,
  lessonRequirement,
  subject,
  teacher,
  timetableConstraint,
  weekDefinition,
} from '@/modules/timetable/schema';
import { base } from '@/orpc';
import { badRequest, notFound } from '@/utils/http';

const logger = getLogger(['chronos', 'timetable', 'constraint']);

type ConstraintRow = typeof timetableConstraint.$inferSelect;
type ScopeType = ConstraintRow['scopeType'];

function toConstraint(row: ConstraintRow) {
  return { ...row, kind: row.kind as ConstraintKind };
}

/**
 * The scopes a kind may be configured on. `teacher.minFreePerPeriod` is a
 * school-wide rule (constraints.md) and building rules apply to classes or
 * teachers.
 */
function allowedScopeTypes(kind: ConstraintKind): readonly ScopeType[] {
  if (kind === 'teacher.minFreePerPeriod') {
    return ['school'];
  }
  const prefix = kind.slice(0, kind.indexOf('.'));
  switch (prefix) {
    case 'teacher':
      return ['teacher'];
    case 'class':
      return ['class'];
    case 'subject':
      return ['subject'];
    case 'room':
      return ['room'];
    case 'building':
      return ['class', 'teacher'];
    case 'lesson':
      return ['lesson'];
    default:
      return [];
  }
}

function assertScope(
  kind: ConstraintKind,
  scopeType: ScopeType,
  scopeIds: readonly string[],
  params: Record<string, unknown>
): void {
  if (!allowedScopeTypes(kind).includes(scopeType)) {
    throw badRequest(`Scope "${scopeType}" does not apply to ${kind}`);
  }
  if (scopeType === 'school' && scopeIds.length > 0) {
    throw badRequest('A school-wide relation takes no scope ids');
  }
  if (scopeType !== 'school' && scopeIds.length === 0) {
    throw badRequest('A relation needs at least one scope id');
  }
  const issue = validateParamsByKind(kind, params);
  if (issue) {
    throw badRequest(issue);
  }
}

async function assertScopeIds(
  scopeType: ScopeType,
  scopeIds: readonly string[]
): Promise<void> {
  const unique = [...new Set(scopeIds)];
  if (scopeType === 'school' || unique.length === 0) {
    return;
  }
  let found: { id: string }[];
  if (scopeType === 'class') {
    found = await db
      .select({ id: cohort.id })
      .from(cohort)
      .where(inArray(cohort.id, unique));
  } else if (scopeType === 'teacher') {
    found = await db
      .select({ id: teacher.id })
      .from(teacher)
      .where(inArray(teacher.id, unique));
  } else if (scopeType === 'subject') {
    found = await db
      .select({ id: subject.id })
      .from(subject)
      .where(inArray(subject.id, unique));
  } else if (scopeType === 'room') {
    found = await db
      .select({ id: classroom.id })
      .from(classroom)
      .where(inArray(classroom.id, unique));
  } else if (scopeType === 'lesson') {
    found = await db
      .select({ id: lessonRequirement.id })
      .from(lessonRequirement)
      .where(inArray(lessonRequirement.id, unique));
  } else {
    return;
  }
  if (found.length !== unique.length) {
    const present = new Set(found.map((row) => row.id));
    const missing = unique.find((id) => !present.has(id));
    throw badRequest(`Unknown ${scopeType} scope id: ${missing ?? '?'}`);
  }
}

async function assertWeekExists(
  weekDefinitionId: string | null
): Promise<void> {
  if (!weekDefinitionId) {
    return;
  }
  const [week] = await db
    .select({ id: weekDefinition.id })
    .from(weekDefinition)
    .where(eq(weekDefinition.id, weekDefinitionId))
    .limit(1);
  if (!week) {
    throw badRequest(`Unknown weekDefinitionId: ${weekDefinitionId}`);
  }
}

export const listConstraints = base.timetable.constraints.list
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ input }) => {
    const conditions = [];
    if (input.scopeType) {
      conditions.push(eq(timetableConstraint.scopeType, input.scopeType));
    }
    if (input.scopeId) {
      conditions.push(
        arrayContains(timetableConstraint.scopeIds, [input.scopeId])
      );
    }
    if (input.kind) {
      conditions.push(eq(timetableConstraint.kind, input.kind));
    }
    if (input.enabled !== undefined) {
      conditions.push(eq(timetableConstraint.enabled, input.enabled));
    }

    const rows = await db
      .select()
      .from(timetableConstraint)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(timetableConstraint.createdAt));

    return { items: rows.map(toConstraint), total: rows.length };
  });

export const createConstraint = base.timetable.constraints.create
  .use(requireAuthorization(permissions.timetableSettings))
  .handler(async ({ context, input }) => {
    assertScope(input.kind, input.scopeType, input.scopeIds, input.params);
    await assertScopeIds(input.scopeType, input.scopeIds);
    await assertWeekExists(input.weekDefinitionId);

    const [row] = await db
      .insert(timetableConstraint)
      .values({
        enabled: input.enabled,
        kind: input.kind,
        note: input.note,
        params: input.params,
        scopeIds: input.scopeIds,
        scopeType: input.scopeType,
        strict: input.strict,
        weekDefinitionId: input.weekDefinitionId,
      })
      .returning();

    await recordActivity(context, {
      action: 'create',
      entityId: row.id,
      entityType: 'timetable_constraint',
      metadata: { kind: row.kind, scopeType: row.scopeType },
    });
    logger.info('constraint created', {
      constraintId: row.id,
      kind: row.kind,
      requestId: context.requestId,
      scopeType: row.scopeType,
      strict: row.strict,
    });
    return toConstraint(row);
  });

export const updateConstraint = base.timetable.constraints.update
  .use(requireAuthorization(permissions.timetableSettings))
  .handler(async ({ context, input }) => {
    const [existing] = await db
      .select()
      .from(timetableConstraint)
      .where(eq(timetableConstraint.id, input.id))
      .limit(1);
    if (!existing) {
      throw notFound('Relation not found');
    }

    const kind = input.kind ?? (existing.kind as ConstraintKind);
    const scopeType = input.scopeType ?? existing.scopeType;
    const scopeIds = input.scopeIds ?? existing.scopeIds;
    const params = input.params ?? existing.params;
    assertScope(kind, scopeType, scopeIds, params);
    await assertScopeIds(scopeType, scopeIds);
    if (input.weekDefinitionId !== undefined) {
      await assertWeekExists(input.weekDefinitionId);
    }

    const [row] = await db
      .update(timetableConstraint)
      .set({
        enabled: input.enabled ?? existing.enabled,
        kind,
        note: input.note === undefined ? existing.note : input.note,
        params,
        scopeIds,
        scopeType,
        strict: input.strict ?? existing.strict,
        weekDefinitionId:
          input.weekDefinitionId === undefined
            ? existing.weekDefinitionId
            : input.weekDefinitionId,
      })
      .where(eq(timetableConstraint.id, existing.id))
      .returning();

    await recordActivity(context, {
      action: 'update',
      entityId: row.id,
      entityType: 'timetable_constraint',
      metadata: { kind: row.kind, scopeType: row.scopeType },
    });
    logger.info('constraint updated', {
      constraintId: row.id,
      enabled: row.enabled,
      kind: row.kind,
      requestId: context.requestId,
      strict: row.strict,
    });
    return toConstraint(row);
  });

export const deleteConstraint = base.timetable.constraints.delete
  .use(requireAuthorization(permissions.timetableSettings))
  .handler(async ({ context, input }) => {
    const [existing] = await db
      .select()
      .from(timetableConstraint)
      .where(eq(timetableConstraint.id, input.id))
      .limit(1);
    if (!existing) {
      throw notFound('Relation not found');
    }

    await db
      .delete(timetableConstraint)
      .where(eq(timetableConstraint.id, existing.id));
    await recordActivity(context, {
      action: 'delete',
      entityId: existing.id,
      entityType: 'timetable_constraint',
      metadata: { kind: existing.kind, scopeType: existing.scopeType },
    });
    logger.info('constraint deleted', {
      constraintId: existing.id,
      kind: existing.kind,
      requestId: context.requestId,
    });
    return { id: existing.id };
  });
