import { apiErrors } from '@filcdev/kernel/contracts/errors';
import { listResponse } from '@filcdev/kernel/contracts/list';
import { filcRoute } from '@filcdev/kernel/contracts/route';
import { oc } from '@orpc/contract';

import { cohortSelectSchema } from './schemas';

export const schoolContract = oc.errors(apiErrors).router({
  cohort: oc
    .route(
      filcRoute({
        description: 'List all cohorts',
        method: 'GET',
        operationId: 'getCohort',
        path: '/cohort',
        tags: ['Cohort'],
      })
    )
    .output(listResponse(cohortSelectSchema)),
});
