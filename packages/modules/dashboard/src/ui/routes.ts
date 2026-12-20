import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteDescriptor,
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';

import type { DashboardApi, DashboardOrpc } from './hooks';

/** Admin dashboard route mounted as the `/admin` index page. */
const dashboardAdminRoute: IrisModuleRouteFactory = (parentRoute) =>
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

/** Descriptors mounted by the generated Iris module route registry. */
export const moduleRoutes: readonly IrisModuleRouteDescriptor[] = [
  { layout: 'admin', route: dashboardAdminRoute },
];
