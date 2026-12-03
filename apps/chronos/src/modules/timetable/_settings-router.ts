import { ORPCError } from '@orpc/server';
import { asc } from 'drizzle-orm';

import { db } from '@/database';
import { weekDefinition } from '@/modules/timetable/schema';
import { base } from '@/orpc';

const notImplemented = (): never => {
  throw new ORPCError('INTERNAL', { message: 'not implemented' });
};

function weekMask(weeks: readonly string[] | null): '01' | '10' | '11' {
  const hasA = weeks?.includes('A') ?? false;
  const hasB = weeks?.includes('B') ?? false;
  if (hasA && hasB) {
    return '11';
  }
  return hasB ? '01' : '10';
}

const listWeeks = base.timetable.settings.weeks.list.handler(async () => {
  const rows = await db
    .select()
    .from(weekDefinition)
    .orderBy(asc(weekDefinition.id));
  const items = rows.map((row) => ({
    id: row.id,
    mask: weekMask(row.weeks),
    name: row.name,
    short: row.short,
  }));
  return { items, total: items.length };
});

/** Timetable settings and the definitions they own. Implemented by W3.3. */
export const settingsRouter = {
  settings: {
    days: {
      list: base.timetable.settings.days.list.handler(notImplemented),
      replace: base.timetable.settings.days.replace.handler(notImplemented),
    },
    get: base.timetable.settings.get.handler(notImplemented),
    periods: {
      list: base.timetable.settings.periods.list.handler(notImplemented),
      replace: base.timetable.settings.periods.replace.handler(notImplemented),
    },
    update: base.timetable.settings.update.handler(notImplemented),
    weeks: {
      list: listWeeks,
    },
  },
};
