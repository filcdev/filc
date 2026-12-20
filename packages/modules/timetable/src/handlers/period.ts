import { db } from '@filcdev/kernel/db';
import { asc, eq, inArray } from 'drizzle-orm';

import { timetableBase as base } from '../base';
import { lesson, period } from '../server/schema';

export const getPeriodsForTimetable = base.periods.getAll.handler(
  async ({ input }) => {
    const { timetableId } = input;

    let periods: (typeof period.$inferSelect)[];

    if (timetableId) {
      // Get all distinct period IDs used in lessons for this timetable
      const usedPeriodIds = await db
        .selectDistinct({ periodId: lesson.periodId })
        .from(lesson)
        .where(eq(lesson.timetableId, timetableId));

      const ids = usedPeriodIds.map((r) => r.periodId);

      if (ids.length === 0) {
        return { items: [], total: 0 };
      }

      periods = await db
        .select()
        .from(period)
        .where(inArray(period.id, ids))
        .orderBy(asc(period.period));
    } else {
      periods = await db.select().from(period).orderBy(asc(period.period));
    }

    const data = periods.map((p) => ({
      endTime: String(p.endTime),
      id: p.id,
      period: p.period,
      startTime: String(p.startTime),
    }));

    return { items: data, total: data.length };
  }
);
