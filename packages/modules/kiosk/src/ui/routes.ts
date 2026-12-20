import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteDescriptor,
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';

import type { KioskApi, KioskOrpc } from './hooks';
import { KioskIndex } from './kiosk/shell';

/** Kiosk index under Iris's `/kiosk` layout: redirects to the enrolled kind. */
const kioskIndexRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: KioskIndex,
    getParentRoute: () => parentRoute,
    path: '/',
  });

/** PetrikTV kiosk screen mounted by Iris at `/kiosk/tv`. */
const kioskTvRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./kiosk-screen'),
      'TvKioskRoute'
    ),
    getParentRoute: () => parentRoute,
    path: '/tv',
  });

/** Kiosk-owned pages mounted under Iris's `/kiosk` layout route. */

/**
 * Admin kiosk route, mounted by Iris under `/_private/admin` at
 * `/admin/kiosks`.
 */
const kioskAdminRoute: IrisModuleRouteFactory = (parentRoute) =>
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

/** Descriptors mounted by the generated Iris module route registry. */
export const moduleRoutes: readonly IrisModuleRouteDescriptor[] = [
  { layout: 'admin', route: kioskAdminRoute },
  { layout: 'kiosk', route: kioskIndexRoute },
  { layout: 'kiosk', route: kioskTvRoute },
];
