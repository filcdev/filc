import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import type { ContractRouterClient } from '@orpc/contract';
import type { createTanstackQueryUtils } from '@orpc/tanstack-query';
import { useQuery } from '@tanstack/react-query';

import type { dashboardContract } from '../contract';

export type DashboardApi = ContractRouterClient<{
  dashboard: typeof dashboardContract;
}>;

export type DashboardOrpc = ReturnType<
  typeof createTanstackQueryUtils<DashboardApi>
>;

type DashboardStatsResponse = Awaited<
  ReturnType<DashboardApi['dashboard']['stats']>
>;

export type DashboardStats = DashboardStatsResponse['stats'];

export function useDashboardStats(days: number) {
  const { orpc } = getIrisRuntime<DashboardOrpc, DashboardApi>();
  return useQuery(orpc.dashboard.stats.queryOptions({ input: { days } }));
}
