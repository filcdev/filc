import { apiErrors } from '@filcdev/kernel/contracts/errors';
import { filcRoute } from '@filcdev/kernel/contracts/route';
import { oc } from '@orpc/contract';

import {
  activityLogListResponseSchema,
  activityLogQuerySchema,
} from './schemas';

export const activityLogContract = oc.errors(apiErrors).router({
  list: oc
    .route(
      filcRoute({
        auth: true,
        description: 'List generic admin activity log entries',
        method: 'GET',
        operationId: 'getActivityLog',
        path: '/activity-log',
        tags: ['Activity log'],
      })
    )
    .input(activityLogQuerySchema)
    .output(activityLogListResponseSchema),
});
