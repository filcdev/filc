import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteDescriptor,
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';

import type { BugReportApi, BugReportOrpc } from './hooks';

/**
 * Admin bug-report route, mounted by Iris under `/_private/admin` at
 * `/admin/bug-reports`. Only the unfiltered first page can be prefetched; a
 * narrowed list is fetched by the browser.
 */
const bugReportAdminRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-bug-reports-page'),
      'AdminBugReportsPage'
    ),
    getParentRoute: () => parentRoute,
    loader: ({ context }: IrisModuleRouteLoaderArgs) =>
      prefetch(
        context.queryClient,
        getIrisRuntime<
          BugReportOrpc,
          BugReportApi
        >().orpc.bugReport.list.queryOptions({ input: { limit: 20, page: 1 } })
      ),
    path: '/bug-reports',
  });

/** Descriptors mounted by the generated Iris module route registry. */
export const moduleRoutes: readonly IrisModuleRouteDescriptor[] = [
  { layout: 'admin', route: bugReportAdminRoute },
];
