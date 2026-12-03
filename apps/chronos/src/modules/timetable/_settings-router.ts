import { asc } from 'drizzle-orm';

import { db } from '@/database';
import { weekDefinition } from '@/modules/timetable/schema';
import { settingsHandlers } from '@/modules/timetable/settings';
import { base } from '@/orpc';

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

/** Timetable settings and the definitions they own. */
export const settingsRouter = {
  settings: {
    ...settingsHandlers,
    weeks: {
      list: listWeeks,
    },
  },
};
