import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteDescriptor,
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';

import type { WifiApi, WifiOrpc } from './admin-hooks';

/** Admin WiFi dashboard, mounted under Iris' admin layout at `/admin/wifi`. */
const wifiAdminDashboardRoute: IrisModuleRouteFactory = (parentRoute) =>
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
const wifiAdminUsersRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-wifi-users-page'),
      'AdminWifiUsersPage'
    ),
    getParentRoute: () => parentRoute,
    path: '/wifi/users',
  });

/** Admin WiFi NAS page under `/admin/wifi/nas`. */
const wifiAdminNasRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-wifi-nas-page'),
      'AdminWifiNasPage'
    ),
    getParentRoute: () => parentRoute,
    path: '/wifi/nas',
  });

/** Admin WiFi speed-profile page under `/admin/wifi/speed-profiles`. */
const wifiAdminSpeedProfilesRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-wifi-speed-profiles-page'),
      'AdminWifiSpeedProfilesPage'
    ),
    getParentRoute: () => parentRoute,
    path: '/wifi/speed-profiles',
  });

/** Self-service WiFi page, mounted under Iris' authenticated layout. */
const wifiSelfRoute: IrisModuleRouteFactory = (parentRoute) =>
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

/** Descriptors mounted by the generated Iris module route registry. */
export const moduleRoutes: readonly IrisModuleRouteDescriptor[] = [
  { layout: 'admin', route: wifiAdminDashboardRoute },
  { layout: 'admin', route: wifiAdminUsersRoute },
  { layout: 'admin', route: wifiAdminNasRoute },
  { layout: 'admin', route: wifiAdminSpeedProfilesRoute },
  { layout: 'private', route: wifiSelfRoute, shell: 'navbar' },
];
