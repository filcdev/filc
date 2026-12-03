import { permissions } from '@filcdev/api/permissions';
import { getLogger } from '@logtape/logtape';
import { and, eq, inArray, or } from 'drizzle-orm';

import { db } from '@/database';
import { requireAuthorization } from '@/middleware/auth';
import {
  classroom,
  cohort,
  dayDefinition,
  period,
  subject,
  teacher,
  timeOff,
  weekDefinition,
} from '@/modules/timetable/schema';
import { base } from '@/orpc';
import { badRequest } from '@/utils/http';

const logger = getLogger(['chronos', 'timetable', 'time-off']);

type Scope = 'class' | 'teacher' | 'subject' | 'room';
type Cell = {
  dayDefinitionId: string;
  periodId: string;
  weekDefinitionId: string;
};

async function scopeExists(scope: Scope, scopeId: string): Promise<boolean> {
  switch (scope) {
    case 'class':
      return exists(
        await db
          .select({ id: cohort.id })
          .from(cohort)
          .where(eq(cohort.id, scopeId))
          .limit(1)
      );
    case 'teacher':
      return exists(
        await db
          .select({ id: teacher.id })
          .from(teacher)
          .where(eq(teacher.id, scopeId))
          .limit(1)
      );
    case 'subject':
      return exists(
        await db
          .select({ id: subject.id })
          .from(subject)
          .where(eq(subject.id, scopeId))
          .limit(1)
      );
    case 'room':
      return exists(
        await db
          .select({ id: classroom.id })
          .from(classroom)
          .where(eq(classroom.id, scopeId))
          .limit(1)
      );
  }
}

function exists(rows: readonly unknown[]): boolean {
  return rows.length > 0;
}

async function assertReferences(cells: readonly Cell[]): Promise<void> {
  const dayIds = [...new Set(cells.map((cell) => cell.dayDefinitionId))];
  const periodIds = [...new Set(cells.map((cell) => cell.periodId))];
  const weekIds = [...new Set(cells.map((cell) => cell.weekDefinitionId))];

  const [days, periods, weeks] = await Promise.all([
    db
      .select({ id: dayDefinition.id })
      .from(dayDefinition)
      .where(inArray(dayDefinition.id, dayIds)),
    db
      .select({ id: period.id })
      .from(period)
      .where(inArray(period.id, periodIds)),
    db
      .select({ id: weekDefinition.id })
      .from(weekDefinition)
      .where(inArray(weekDefinition.id, weekIds)),
  ]);

  if (
    days.length !== dayIds.length ||
    periods.length !== periodIds.length ||
    weeks.length !== weekIds.length
  ) {
    throw badRequest('A time-off cell names an unknown day, period or week');
  }
}

function uniqueCells(cells: readonly Cell[]): Cell[] {
  return [
    ...new Map(
      cells.map((cell) => [
        `${cell.dayDefinitionId}:${cell.periodId}:${cell.weekDefinitionId}`,
        cell,
      ])
    ).values(),
  ];
}

export const getTimeOff = base.timetable.timeOff.get
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ input }) => {
    const conditions = [
      eq(timeOff.scope, input.scope),
      eq(timeOff.scopeId, input.scopeId),
    ];
    if (input.weekDefinitionId) {
      conditions.push(eq(timeOff.weekDefinitionId, input.weekDefinitionId));
    }

    const rows = await db
      .select()
      .from(timeOff)
      .where(and(...conditions));

    const items = rows.map((row) => ({
      dayDefinitionId: row.dayDefinitionId,
      periodId: row.periodId,
      scope: row.scope,
      scopeId: row.scopeId,
      state: row.state,
      weekDefinitionId: row.weekDefinitionId,
    }));

    return { items, total: items.length };
  });

export const setTimeOff = base.timetable.timeOff.set
  .use(requireAuthorization(permissions.timetableSettings))
  .handler(async ({ context, input }) => {
    if (!(await scopeExists(input.scope, input.scopeId))) {
      throw badRequest(`Unknown ${input.scope} scope: ${input.scopeId}`);
    }

    const cells = uniqueCells(input.cells);
    await assertReferences(cells);
    const state = input.state;

    await db.transaction(async (tx) => {
      if (state === null) {
        await tx
          .delete(timeOff)
          .where(
            and(
              eq(timeOff.scope, input.scope),
              eq(timeOff.scopeId, input.scopeId),
              or(
                ...cells.map((cell) =>
                  and(
                    eq(timeOff.dayDefinitionId, cell.dayDefinitionId),
                    eq(timeOff.periodId, cell.periodId),
                    eq(timeOff.weekDefinitionId, cell.weekDefinitionId)
                  )
                )
              )
            )
          );
        return;
      }

      await tx
        .insert(timeOff)
        .values(
          cells.map((cell) => ({
            ...cell,
            scope: input.scope,
            scopeId: input.scopeId,
            state,
          }))
        )
        .onConflictDoUpdate({
          target: [
            timeOff.scope,
            timeOff.scopeId,
            timeOff.dayDefinitionId,
            timeOff.periodId,
            timeOff.weekDefinitionId,
          ],
          set: { state },
        });
    });

    logger.info('time-off cells saved', {
      cells: cells.length,
      requestId: context.requestId,
      scope: input.scope,
      scopeId: input.scopeId,
      state: input.state,
    });

    return { ok: true as const };
  });

export const clearTimeOff = base.timetable.timeOff.clear
  .use(requireAuthorization(permissions.timetableSettings))
  .handler(async ({ context, input }) => {
    const conditions = [
      eq(timeOff.scope, input.scope),
      eq(timeOff.scopeId, input.scopeId),
    ];
    if (input.weekDefinitionId) {
      conditions.push(eq(timeOff.weekDefinitionId, input.weekDefinitionId));
    }

    const removed = await db
      .delete(timeOff)
      .where(and(...conditions))
      .returning({ id: timeOff.id });

    logger.info('time-off scope cleared', {
      removed: removed.length,
      requestId: context.requestId,
      scope: input.scope,
      scopeId: input.scopeId,
      weekDefinitionId: input.weekDefinitionId ?? null,
    });

    return { ok: true as const };
  });
