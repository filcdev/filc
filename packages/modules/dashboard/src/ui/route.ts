import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';

import type { DashboardApi, DashboardOrpc } from './hooks';

/** Admin dashboard route mounted as the `/admin` index page. */
export const dashboardAdminRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./dashboard'),
      'AdminDashboard'
    ),
    getParentRoute: () => parentRoute,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = getIrisRuntime<DashboardOrpc, DashboardApi>();
      return prefetch(
        context.queryClient,
        orpc.dashboard.stats.queryOptions({ input: { days: 30 } })
      );
    },
    path: '/',
  });
