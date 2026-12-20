import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import type { ContractRouterClient } from '@orpc/contract';
import type { createTanstackQueryUtils } from '@orpc/tanstack-query';
import { useQuery } from '@tanstack/react-query';
import type { infer as zInfer } from 'zod';

import type { activityLogContract } from '../contract';
import type { activityLogEntrySchema, ActivityLogQueryInput } from '../schemas';

export type ActivityLogEntry = zInfer<typeof activityLogEntrySchema>;

export type ActivityLogApi = ContractRouterClient<{
  activityLog: typeof activityLogContract;
}>;

export type ActivityLogOrpc = ReturnType<
  typeof createTanstackQueryUtils<ActivityLogApi>
>;

export type ActivityLogFilters = {
  action?: string;
  actorType?: ActivityLogQueryInput['actorType'];
  entityType?: string;
  from?: Date;
  limit?: number;
  offset?: number;
  outcome?: ActivityLogQueryInput['outcome'];
  requestId?: string;
  search?: string;
  source?: string;
  to?: Date;
};

const buildQueryInput = (
  filters: ActivityLogFilters
): ActivityLogQueryInput => ({
  limit: filters.limit ?? 50,
  offset: filters.offset ?? 0,
  ...(filters.action && { action: filters.action }),
  ...(filters.actorType && { actorType: filters.actorType }),
  ...(filters.entityType && { entityType: filters.entityType }),
  ...(filters.from && { from: filters.from }),
  ...(filters.outcome && { outcome: filters.outcome }),
  ...(filters.requestId && { requestId: filters.requestId }),
  ...(filters.search && { search: filters.search }),
  ...(filters.source && { source: filters.source }),
  ...(filters.to && { to: filters.to }),
});

/** Paged activity log entries for the given filters; server-side filtering. */
export function useActivityLog(filters: ActivityLogFilters) {
  const { orpc } = getIrisRuntime<ActivityLogOrpc, ActivityLogApi>();
  return useQuery({
    ...orpc.activityLog.list.queryOptions({ input: buildQueryInput(filters) }),
    staleTime: 30_000,
  });
}
