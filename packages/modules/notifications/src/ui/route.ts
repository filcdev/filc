import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';
import { z } from 'zod';

import type { NotificationApi, NotificationOrpc } from './hooks';

const settingsSearchSchema = z.object({
  // Unknown values are ignored rather than failing the whole route.
  channel: z.enum(['email']).optional().catch(undefined),
});

/** Notification settings page under Iris' authenticated layout. */
export const notificationsSettingsRoute: IrisModuleRouteFactory = (
  parentRoute
) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./settings-notifications-page'),
      'NotificationsSettingsPage'
    ),
    getParentRoute: () => parentRoute,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = getIrisRuntime<NotificationOrpc, NotificationApi>();
      return prefetch(
        context.queryClient,
        orpc.notifications.settings.queryOptions()
      );
    },
    path: '/settings/notifications',
    validateSearch: settingsSearchSchema,
  });

/** Dev-only test notification page under Iris' admin layout. */
export const notificationsAdminDevRoute: IrisModuleRouteFactory = (
  parentRoute
) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-dev-notifications-page'),
      'AdminDevNotificationsPage'
    ),
    getParentRoute: () => parentRoute,
    path: '/dev/notifications',
  });

/** Public unsubscribe page under Iris' public layout. */
export const notificationsUnsubscribeRoute: IrisModuleRouteFactory = (
  parentRoute
) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./unsubscribe-page'),
      'UnsubscribePage'
    ),
    getParentRoute: () => parentRoute,
    path: '/unsubscribe',
  });
