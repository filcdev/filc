import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';

import type { KioskApi, KioskOrpc } from './hooks';
import { KioskIndex } from './kiosk/shell';

/** Kiosk index under Iris's `/kiosk` layout: redirects to the enrolled kind. */
export const kioskIndexRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: KioskIndex,
    getParentRoute: () => parentRoute,
    path: '/',
  });

/** PetrikTV kiosk screen mounted by Iris at `/kiosk/tv`. */
export const kioskTvRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./kiosk-screen'),
      'TvKioskRoute'
    ),
    getParentRoute: () => parentRoute,
    path: '/tv',
  });

/** Kiosk-owned pages mounted under Iris's `/kiosk` layout route. */
export const kioskScreenRoutes: readonly IrisModuleRouteFactory[] = [
  kioskIndexRoute,
  kioskTvRoute,
];

/**
 * Admin kiosk route, mounted by Iris under `/_private/admin` at
 * `/admin/kiosks`.
 */
export const kioskAdminRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-kiosks-page'),
      'AdminKiosksPage'
    ),
    getParentRoute: () => parentRoute,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = getIrisRuntime<KioskOrpc, KioskApi>();
      return prefetch(context.queryClient, orpc.kiosk.list.queryOptions());
    },
    path: '/kiosks',
  });
