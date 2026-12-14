import { permissions } from '@filcdev/api/permissions';
import { getLogger } from '@logtape/logtape';
import { asc, inArray, sql } from 'drizzle-orm';

import { db } from '@/database';
import { requireAuthorization } from '@/middleware/auth';
import { recordActivity } from '@/modules/activity-log/utils/record';
import {
  dayDefinition,
  lesson,
  lessonRequirement,
  period,
  timeOff,
  timetableSetting,
} from '@/modules/timetable/schema';
import { base } from '@/orpc';
import { badRequest, conflict } from '@/utils/http';

const logger = getLogger(['chronos', 'timetable', 'settings']);

const DEFAULT_SETTINGS = {
  defaultTeacherMaxPerDay: null,
  defaultTeacherMaxPerWeek: null,
  latePeriodThreshold: 8,
  longBreakMinutes: 15,
};

const excluded = (column: string) => sql.raw(`excluded."${column}"`);

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

const timeMinutes = (value: string): number | null => {
  const match = TIME_PATTERN.exec(value);
  if (!match) {
    return null;
  }
  return Number(match[1]) * 60 + Number(match[2]);
};

/** `editor.md` §10: unique numbers, parseable times, start before end, no overlap. */
function assertValidPeriods(
  rows: readonly {
    endTime: string;
    period: number;
    startTime: string;
  }[]
): void {
  const numbers = new Set<number>();
  const intervals: { end: number; label: string; start: number }[] = [];
  for (const row of rows) {
    if (!Number.isInteger(row.period) || row.period < 0) {
      throw badRequest(`Invalid period number ${row.period}`);
    }
    if (numbers.has(row.period)) {
      throw badRequest(`Duplicate period number ${row.period}`);
    }
    numbers.add(row.period);
    const start = timeMinutes(row.startTime);
    const end = timeMinutes(row.endTime);
    if (start === null || end === null) {
      throw badRequest(`Period ${row.period} has an unparseable time`);
    }
    if (start >= end) {
      throw badRequest(`Period ${row.period} must start before it ends`);
    }
    intervals.push({ end, label: String(row.period), start });
  }
  intervals.sort((a, b) => a.start - b.start);
  for (let index = 1; index < intervals.length; index += 1) {
    const previous = intervals[index - 1];
    const current = intervals[index];
    if (
      previous !== undefined &&
      current !== undefined &&
      current.start < previous.end
    ) {
      throw badRequest(
        `Periods ${previous.label} and ${current.label} overlap`
      );
    }
  }
}

const toTokens = (value: string | null): string[] | null => {
  const tokens = (value ?? '')
    .split(/[\s,]+/)
    .map((token) => token.trim())
    .filter(Boolean);
  return tokens.length > 0 ? tokens : null;
};

const listPeriodRows = async () => {
  const rows = await db.select().from(period).orderBy(asc(period.period));
  const items = rows.map((row) => ({
    endTime: String(row.endTime),
    id: row.id,
    period: row.period,
    startTime: String(row.startTime),
  }));
  return { items, total: items.length };
};

const daySortKey = (days: string[] | null): number =>
  days?.[0] === undefined ? Number.MAX_SAFE_INTEGER : Number(days[0]);

const listDayRows = async () => {
  const rows = await db.select().from(dayDefinition);
  const items = rows
    .sort(
      (a, b) =>
        daySortKey(a.days) - daySortKey(b.days) || a.id.localeCompare(b.id)
    )
    .map((row, index) => ({
      id: row.id,
      index,
      name: row.name,
      short: row.short,
    }));
  return { items, total: items.length };
};

export const getSettings = base.timetable.settings.get
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async () => {
    const [row] = await db.select().from(timetableSetting).limit(1);
    return row ?? DEFAULT_SETTINGS;
  });

export const updateSettings = base.timetable.settings.update
  .use(requireAuthorization(permissions.timetableSettings))
  .handler(async ({ context, input }) => {
    const [row] = await db
      .insert(timetableSetting)
      .values({ id: 1, ...input })
      .onConflictDoUpdate({ set: input, target: timetableSetting.id })
      .returning();

    await recordActivity(context, {
      action: 'settings.update',
      entityType: 'timetable_setting',
      metadata: input,
    });

    logger.info('timetable settings updated', {
      requestId: context.requestId,
      userId: context.user?.id,
    });

    return row ?? { id: 1, ...input };
  });

export const listPeriods = base.timetable.settings.periods.list
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(listPeriodRows);

export const replacePeriods = base.timetable.settings.periods.replace
  .use(requireAuthorization(permissions.timetableSettings))
  .handler(async ({ context, input }) => {
    assertValidPeriods(input.periods);
    const existing = await db.select({ id: period.id }).from(period);
    const keptIds = new Set<string>();
    const values = input.periods.map((row) => {
      const id = row.id ?? crypto.randomUUID();
      keptIds.add(id);
      return {
        endTime: row.endTime,
        id,
        period: row.period,
        startTime: row.startTime,
      };
    });
    const removed = existing
      .map((row) => row.id)
      .filter((id) => !keptIds.has(id));

    if (removed.length > 0) {
      const [usedByLesson] = await db
        .select({ id: lesson.id })
        .from(lesson)
        .where(inArray(lesson.periodId, removed))
        .limit(1);
      const [usedByTimeOff] = await db
        .select({ scopeId: timeOff.scopeId })
        .from(timeOff)
        .where(inArray(timeOff.periodId, removed))
        .limit(1);
      const [pinned] = await db
        .select({ id: lessonRequirement.id })
        .from(lessonRequirement)
        .where(inArray(lessonRequirement.pinnedPeriodId, removed))
        .limit(1);
      if (usedByLesson || usedByTimeOff || pinned) {
        throw conflict('A removed period is still used by a lesson or pin');
      }
    }

    try {
      await db.transaction(async (tx) => {
        if (values.length > 0) {
          await tx
            .insert(period)
            .values(values)
            .onConflictDoUpdate({
              set: {
                endTime: excluded('end_time'),
                period: excluded('period'),
                startTime: excluded('start_time'),
              },
              target: period.id,
            });
        }
        if (removed.length > 0) {
          await tx.delete(period).where(inArray(period.id, removed));
        }
      });
    } catch (error) {
      logger.error('period replace failed', {
        error,
        requestId: context.requestId,
      });
      throw conflict('The period definitions could not be saved');
    }

    await recordActivity(context, {
      action: 'settings.periods.replace',
      entityType: 'period',
      metadata: { count: values.length, removed: removed.length },
    });
    logger.info('period definitions replaced', {
      count: values.length,
      removed: removed.length,
      requestId: context.requestId,
    });

    return listPeriodRows();
  });

export const listDays = base.timetable.settings.days.list
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(listDayRows);

export const replaceDays = base.timetable.settings.days.replace
  .use(requireAuthorization(permissions.timetableSettings))
  .handler(async ({ context, input }) => {
    const existing = await db
      .select({ days: dayDefinition.days, id: dayDefinition.id })
      .from(dayDefinition);
    const daysById = new Map(existing.map((row) => [row.id, row.days]));
    const keptIds = new Set<string>();
    // A new day needs the next free day token, otherwise it sorts before
    // Monday (null reads as 0) and shifts every existing day's mask.
    let nextToken =
      Math.max(0, ...existing.map((row) => Number(row.days?.[0] ?? 0) || 0)) +
      1;
    const values = input.days.map((row) => {
      const id = row.id ?? crypto.randomUUID();
      keptIds.add(id);
      const kept = toTokens(row.days) ?? daysById.get(id) ?? null;
      return {
        // The list payload does not carry the raw tokens, so an omitted value
        // keeps the row's existing day mapping instead of wiping it.
        days: kept ?? [String(nextToken++)],
        id,
        name: row.name,
        short: row.short,
      };
    });
    const removed = existing
      .map((row) => row.id)
      .filter((id) => !keptIds.has(id));

    if (removed.length > 0) {
      const [usedByLesson] = await db
        .select({ id: lesson.id })
        .from(lesson)
        .where(inArray(lesson.dayDefinitionId, removed))
        .limit(1);
      const [usedByTimeOff] = await db
        .select({ scopeId: timeOff.scopeId })
        .from(timeOff)
        .where(inArray(timeOff.dayDefinitionId, removed))
        .limit(1);
      if (usedByLesson || usedByTimeOff) {
        throw conflict('A removed day is still used by a lesson or time-off');
      }
    }

    try {
      await db.transaction(async (tx) => {
        if (values.length > 0) {
          await tx
            .insert(dayDefinition)
            .values(values)
            .onConflictDoUpdate({
              set: {
                days: excluded('days'),
                name: excluded('name'),
                short: excluded('short'),
              },
              target: dayDefinition.id,
            });
        }
        if (removed.length > 0) {
          await tx
            .delete(dayDefinition)
            .where(inArray(dayDefinition.id, removed));
        }
      });
    } catch (error) {
      logger.error('day replace failed', {
        error,
        requestId: context.requestId,
      });
      throw conflict('The day definitions could not be saved');
    }

    await recordActivity(context, {
      action: 'settings.days.replace',
      entityType: 'day_definition',
      metadata: { count: values.length, removed: removed.length },
    });
    logger.info('day definitions replaced', {
      count: values.length,
      removed: removed.length,
      requestId: context.requestId,
    });

    return listDayRows();
  });

/** The settings handlers, mounted by `_settings-router.ts`. */
export const settingsHandlers = {
  days: { list: listDays, replace: replaceDays },
  get: getSettings,
  periods: { list: listPeriods, replace: replacePeriods },
  update: updateSettings,
};
