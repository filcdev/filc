import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';

import type { RolesApi, RolesOrpc } from './hooks';

/** Admin roles route under `/admin/roles`. */
export const rolesAdminRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./roles-page'),
      'AdminRolesPage'
    ),
    getParentRoute: () => parentRoute,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = getIrisRuntime<RolesOrpc, RolesApi>();
      return Promise.all([
        prefetch(context.queryClient, orpc.roles.list.queryOptions()),
        prefetch(context.queryClient, orpc.roles.permissions.queryOptions()),
      ]);
    },
    path: '/roles',
  });
