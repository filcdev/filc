import { apiErrors } from '@filcdev/kernel/contracts/errors';
import { filcRoute } from '@filcdev/kernel/contracts/route';
import { oc } from '@orpc/contract';

import { dashboardStatsResponseSchema, statsQuerySchema } from './schemas';

export const dashboardContract = oc.errors(apiErrors).router({
  stats: oc
    .route(
      filcRoute({
        description: 'Get aggregated dashboard statistics',
        method: 'GET',
        operationId: 'getDashboardStats',
        path: '/dashboard/stats',
        tags: ['Dashboard'],
      })
    )
    .input(statsQuerySchema)
    .output(dashboardStatsResponseSchema),
});
