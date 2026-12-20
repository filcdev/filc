import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteDescriptor,
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';

import type { NavigatorApi, NavigatorOrpc } from './hooks';

const runtime = () => getIrisRuntime<NavigatorOrpc, NavigatorApi>();

/** Admin navigator overview page at `/admin/navigator`. */
const navigatorAdminOverviewRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-overview-page'),
      'AdminNavigatorOverviewPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) =>
      prefetch(
        context.queryClient,
        runtime().orpc.navigator.graph.queryOptions()
      ),
    path: '/navigator',
  });

const navigatorAdminBuildingsRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-buildings-page'),
      'AdminNavigatorBuildingsPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = runtime();
      return Promise.all([
        prefetch(
          context.queryClient,
          orpc.navigator.buildings.list.queryOptions()
        ),
        prefetch(context.queryClient, orpc.navigator.graph.queryOptions()),
      ]);
    },
    path: '/navigator/buildings',
  });

const navigatorAdminClassroomTypesRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-classroom-types-page'),
      'AdminNavigatorClassroomTypesPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = runtime();
      return Promise.all([
        prefetch(
          context.queryClient,
          orpc.navigator.classroomTypes.list.queryOptions()
        ),
        prefetch(context.queryClient, orpc.navigator.graph.queryOptions()),
      ]);
    },
    path: '/navigator/classroom-types',
  });

const navigatorAdminClassroomsRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-classrooms-page'),
      'AdminNavigatorClassroomsPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = runtime();
      return Promise.all([
        prefetch(
          context.queryClient,
          orpc.navigator.classrooms.list.queryOptions()
        ),
        prefetch(
          context.queryClient,
          orpc.navigator.buildings.list.queryOptions()
        ),
        prefetch(context.queryClient, orpc.navigator.graph.queryOptions()),
      ]);
    },
    path: '/navigator/classrooms',
  });

const navigatorAdminCorridorsRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-corridors-page'),
      'AdminNavigatorCorridorsPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = runtime();
      return Promise.all([
        prefetch(
          context.queryClient,
          orpc.navigator.corridors.list.queryOptions()
        ),
        prefetch(
          context.queryClient,
          orpc.navigator.buildings.list.queryOptions()
        ),
        prefetch(context.queryClient, orpc.navigator.graph.queryOptions()),
      ]);
    },
    path: '/navigator/corridors',
  });

const navigatorAdminLiftsRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-lifts-page'),
      'AdminNavigatorLiftsPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = runtime();
      return Promise.all([
        prefetch(context.queryClient, orpc.navigator.lifts.list.queryOptions()),
        prefetch(
          context.queryClient,
          orpc.navigator.buildings.list.queryOptions()
        ),
        prefetch(context.queryClient, orpc.navigator.graph.queryOptions()),
      ]);
    },
    path: '/navigator/lifts',
  });

const navigatorAdminStairsRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-stairs-page'),
      'AdminNavigatorStairsPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = runtime();
      return Promise.all([
        prefetch(
          context.queryClient,
          orpc.navigator.stairs.list.queryOptions()
        ),
        prefetch(
          context.queryClient,
          orpc.navigator.buildings.list.queryOptions()
        ),
        prefetch(context.queryClient, orpc.navigator.graph.queryOptions()),
      ]);
    },
    path: '/navigator/stairs',
  });

const navigatorAdminTranslationsRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-translations-page'),
      'AdminNavigatorTranslationsPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) => {
      const { orpc } = runtime();
      return Promise.all([
        prefetch(
          context.queryClient,
          orpc.navigator.translations.list.queryOptions()
        ),
        prefetch(
          context.queryClient,
          orpc.navigator.translations.available.queryOptions()
        ),
      ]);
    },
    path: '/navigator/translations',
  });

const navigatorAdminPreviewRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-preview-page'),
      'AdminNavigatorPreviewPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) =>
      prefetch(
        context.queryClient,
        runtime().orpc.navigator.graph.queryOptions()
      ),
    path: '/navigator/preview',
  });

/** Navigator kiosk screen under the shared `/kiosk` fullscreen layout. */
const navigatorKioskRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./kiosk-route-page'),
      'NavigatorKioskRoutePage'
    ),
    getParentRoute: () => parentRoute,
    path: '/navigator',
  });

/** Descriptors mounted by the generated Iris module route registry. */
export const moduleRoutes: readonly IrisModuleRouteDescriptor[] = [
  { layout: 'admin', route: navigatorAdminOverviewRoute },
  { layout: 'admin', route: navigatorAdminBuildingsRoute },
  { layout: 'admin', route: navigatorAdminClassroomTypesRoute },
  { layout: 'admin', route: navigatorAdminClassroomsRoute },
  { layout: 'admin', route: navigatorAdminCorridorsRoute },
  { layout: 'admin', route: navigatorAdminLiftsRoute },
  { layout: 'admin', route: navigatorAdminStairsRoute },
  { layout: 'admin', route: navigatorAdminTranslationsRoute },
  { layout: 'admin', route: navigatorAdminPreviewRoute },
  { layout: 'kiosk', route: navigatorKioskRoute },
];
