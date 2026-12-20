import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteDescriptor,
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';

import type { ThemeApi, ThemeOrpc } from './hooks';

/**
 * Admin theme route, mounted by Iris under `/_private/admin` at
 * `/admin/theme`.
 */
const themeAdminRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-theme-page'),
      'AdminThemePage'
    ),
    getParentRoute: () => parentRoute,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = getIrisRuntime<ThemeOrpc, ThemeApi>();
      return Promise.all([
        prefetch(
          context.queryClient,
          orpc.theme.get.queryOptions({ staleTime: 5 * 60_000 })
        ),
        prefetch(context.queryClient, orpc.theme.schedule.list.queryOptions()),
      ]);
    },
    path: '/theme',
  });

/** Descriptors mounted by the generated Iris module route registry. */
export const moduleRoutes: readonly IrisModuleRouteDescriptor[] = [
  { layout: 'admin', route: themeAdminRoute },
];
