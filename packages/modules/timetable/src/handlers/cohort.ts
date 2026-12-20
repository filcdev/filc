import { db } from '@filcdev/kernel/db';
import { cohort } from '@filcdev/module-school/public';
import { eq } from 'drizzle-orm';

import { timetableBase as base } from '../base';
import { cohortTimetableMtm } from '../server/schema';

export const getCohortsForTimetable = base.cohorts.getAllForTimetable.handler(
  async ({ input }) => {
    const { timetableId } = input;

    const cohortRows = await db
      .select()
      .from(cohort)
      .innerJoin(cohortTimetableMtm, eq(cohort.id, cohortTimetableMtm.cohortId))
      .where(eq(cohortTimetableMtm.timetableId, timetableId));

    const cohorts = cohortRows.map((r) => r.cohort);

    return { items: cohorts, total: cohorts.length };
  }
);
