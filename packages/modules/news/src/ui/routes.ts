import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteDescriptor,
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';

import type { NewsApi, NewsOrpc } from './hooks';

/** Admin announcements page under `/admin/news/announcements`. */
const newsAdminAnnouncementsRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-announcements-page'),
      'AdminAnnouncementsPage'
    ),
    getParentRoute: () => parentRoute,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = getIrisRuntime<NewsOrpc, NewsApi>();
      return Promise.all([
        prefetch(
          context.queryClient,
          orpc.news.announcements.list.queryOptions({
            input: {
              includeAll: 'true',
              includeExpired: 'true',
              includeKioskOnly: 'true',
            },
          })
        ),
        prefetch(context.queryClient, orpc.cohort.cohort.queryOptions()),
      ]);
    },
    path: '/news/announcements',
  });

/** Admin system messages page under `/admin/news/system-messages`. */
const newsAdminSystemMessagesRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-system-messages-page'),
      'AdminSystemMessagesPage'
    ),
    getParentRoute: () => parentRoute,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = getIrisRuntime<NewsOrpc, NewsApi>();
      return Promise.all([
        prefetch(
          context.queryClient,
          orpc.news.systemMessages.list.queryOptions({ input: {} })
        ),
        prefetch(context.queryClient, orpc.cohort.cohort.queryOptions()),
      ]);
    },
    path: '/news/system-messages',
  });

/** Public news panel under `/news`. */
const newsPublicRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(() => import('./news-page'), 'NewsPage'),
    getParentRoute: () => parentRoute,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = getIrisRuntime<NewsOrpc, NewsApi>();
      return prefetch(
        context.queryClient,
        orpc.news.announcements.list.queryOptions({
          input: { includeAll: 'true' },
        })
      );
    },
    path: '/news',
  });

/** Descriptors mounted by the generated Iris module route registry. */
export const moduleRoutes: readonly IrisModuleRouteDescriptor[] = [
  { layout: 'admin', route: newsAdminAnnouncementsRoute },
  { layout: 'admin', route: newsAdminSystemMessagesRoute },
  { layout: 'public', route: newsPublicRoute },
];
