import { PermissionGuard } from '@filcdev/iris-runtime/components/permission-guard';
import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteDescriptor,
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';

import type { ActivityLogApi, ActivityLogOrpc } from './hooks';

const ActivityLogPage = lazyRouteComponent(
  () => import('./activity-log-page'),
  'ActivityLogPage'
);

/** Admin activity-log route under `/admin/activity-log`. */
const activityLogAdminRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: () => (
      <PermissionGuard permission={permissions.activityLogRead}>
        <ActivityLogPage />
      </PermissionGuard>
    ),
    getParentRoute: () => parentRoute,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = getIrisRuntime<ActivityLogOrpc, ActivityLogApi>();
      return prefetch(
        context.queryClient,
        orpc.activityLog.list.queryOptions({
          input: { limit: 50, offset: 0 },
        })
      );
    },
    path: '/activity-log',
  });

/** Descriptors mounted by the generated Iris module route registry. */
export const moduleRoutes: readonly IrisModuleRouteDescriptor[] = [
  { layout: 'admin', route: activityLogAdminRoute },
];
