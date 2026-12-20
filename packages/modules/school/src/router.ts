import type { ChronosContext } from '@filcdev/kernel/context';
import { db } from '@filcdev/kernel/db';
import { implement } from '@orpc/server';

import { schoolContract } from './contract';
import { cohort } from './server/schema';

export const schoolBase = implement(schoolContract).$context<ChronosContext>();

export const schoolRouter = {
  cohort: schoolBase.cohort.handler(async () => {
    const cohorts = await db.select().from(cohort);

    return { items: cohorts, total: cohorts.length };
  }),
};
