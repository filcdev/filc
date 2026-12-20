import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteDescriptor,
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';

import type { DoorlockApi, DoorlockOrpc } from './hooks';

const runtime = () => getIrisRuntime<DoorlockOrpc, DoorlockApi>();

/** Admin doorlock dashboard at `/admin/doorlock`. */
const doorlockAdminDashboardRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-doorlock-dashboard-page'),
      'AdminDoorlockDashboardPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) =>
      prefetch(
        context.queryClient,
        runtime().orpc.doorlock.stats.overview.queryOptions()
      ),
    path: '/doorlock/',
  });

/** Admin doorlock devices at `/admin/doorlock/devices`. */
const doorlockAdminDevicesRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-doorlock-devices-page'),
      'AdminDoorlockDevicesPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) =>
      prefetch(
        context.queryClient,
        runtime().orpc.doorlock.devices.list.queryOptions()
      ),
    path: '/doorlock/devices',
  });

/** Admin doorlock cards at `/admin/doorlock/cards`. */
const doorlockAdminCardsRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-doorlock-cards-page'),
      'AdminDoorlockCardsPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = runtime();
      return Promise.all([
        prefetch(context.queryClient, orpc.doorlock.cards.list.queryOptions()),
        prefetch(context.queryClient, orpc.doorlock.cards.users.queryOptions()),
      ]);
    },
    path: '/doorlock/cards',
  });

/** Admin doorlock logs at `/admin/doorlock/logs`. */
const doorlockAdminLogsRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-doorlock-logs-page'),
      'AdminDoorlockLogsPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = runtime();
      return Promise.all([
        prefetch(
          context.queryClient,
          orpc.doorlock.devices.list.queryOptions()
        ),
        prefetch(context.queryClient, orpc.doorlock.cards.list.queryOptions()),
      ]);
    },
    path: '/doorlock/logs',
  });

/** Self-service cards page under `/cards`. */
const doorlockSelfRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./self-cards-page'),
      'DoorlockSelfCardsPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) =>
      prefetch(
        context.queryClient,
        runtime().orpc.doorlock.self.cards.list.queryOptions()
      ),
    path: '/cards',
  });

/** Descriptors mounted by the generated Iris module route registry. */
export const moduleRoutes: readonly IrisModuleRouteDescriptor[] = [
  { layout: 'admin', route: doorlockAdminDashboardRoute },
  { layout: 'admin', route: doorlockAdminDevicesRoute },
  { layout: 'admin', route: doorlockAdminCardsRoute },
  { layout: 'admin', route: doorlockAdminLogsRoute },
  { layout: 'private', route: doorlockSelfRoute },
];
