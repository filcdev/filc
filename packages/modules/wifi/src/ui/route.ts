import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';

import type { WifiApi, WifiOrpc } from './admin-hooks';

/** Admin WiFi dashboard, mounted under Iris' admin layout at `/admin/wifi`. */
export const wifiAdminDashboardRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-wifi-dashboard-page'),
      'AdminWifiDashboardPage'
    ),
    getParentRoute: () => parentRoute,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = getIrisRuntime<WifiOrpc, WifiApi>();
      return prefetch(
        context.queryClient,
        orpc.wifi.stats.overview.queryOptions()
      );
    },
    path: '/wifi',
  });

/** Admin WiFi accounts & devices page under `/admin/wifi/users`. */
export const wifiAdminUsersRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-wifi-users-page'),
      'AdminWifiUsersPage'
    ),
    getParentRoute: () => parentRoute,
    path: '/wifi/users',
  });

/** Admin WiFi NAS page under `/admin/wifi/nas`. */
export const wifiAdminNasRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-wifi-nas-page'),
      'AdminWifiNasPage'
    ),
    getParentRoute: () => parentRoute,
    path: '/wifi/nas',
  });

/** Admin WiFi speed-profile page under `/admin/wifi/speed-profiles`. */
export const wifiAdminSpeedProfilesRoute: IrisModuleRouteFactory = (
  parentRoute
) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-wifi-speed-profiles-page'),
      'AdminWifiSpeedProfilesPage'
    ),
    getParentRoute: () => parentRoute,
    path: '/wifi/speed-profiles',
  });

export const wifiAdminRoutes: readonly IrisModuleRouteFactory[] = [
  wifiAdminDashboardRoute,
  wifiAdminUsersRoute,
  wifiAdminNasRoute,
  wifiAdminSpeedProfilesRoute,
];

/** Self-service WiFi page, mounted under Iris' authenticated layout. */
export const wifiSelfRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./wifi-self-page'),
      'WifiSelfPage'
    ),
    getParentRoute: () => parentRoute,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = getIrisRuntime<WifiOrpc, WifiApi>();
      return prefetch(context.queryClient, orpc.wifi.status.queryOptions());
    },
    path: '/wifi',
  });
