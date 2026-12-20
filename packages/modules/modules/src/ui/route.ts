import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';

import type { ModulesApi, ModulesOrpc } from './hooks';

/** Admin module-flags route under `/admin/modules`. */
export const modulesAdminRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./modules-page'),
      'AdminModulesPage'
    ),
    getParentRoute: () => parentRoute,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = getIrisRuntime<ModulesOrpc, ModulesApi>();
      return prefetch(context.queryClient, orpc.modules.list.queryOptions());
    },
    path: '/modules',
  });
