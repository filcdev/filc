import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';

import type { NavigatorApi, NavigatorOrpc } from './hooks';

const runtime = () => getIrisRuntime<NavigatorOrpc, NavigatorApi>();

/** Admin navigator overview page at `/admin/navigator`. */
export const navigatorAdminOverviewRoute: IrisModuleRouteFactory = (parent) =>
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

export const navigatorAdminBuildingsRoute: IrisModuleRouteFactory = (parent) =>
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

export const navigatorAdminClassroomTypesRoute: IrisModuleRouteFactory = (
  parent
) =>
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

export const navigatorAdminClassroomsRoute: IrisModuleRouteFactory = (parent) =>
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

export const navigatorAdminCorridorsRoute: IrisModuleRouteFactory = (parent) =>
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

export const navigatorAdminLiftsRoute: IrisModuleRouteFactory = (parent) =>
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

export const navigatorAdminStairsRoute: IrisModuleRouteFactory = (parent) =>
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

export const navigatorAdminTranslationsRoute: IrisModuleRouteFactory = (
  parent
) =>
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

export const navigatorAdminPreviewRoute: IrisModuleRouteFactory = (parent) =>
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

export const navigatorAdminRoutes: readonly IrisModuleRouteFactory[] = [
  navigatorAdminOverviewRoute,
  navigatorAdminBuildingsRoute,
  navigatorAdminClassroomTypesRoute,
  navigatorAdminClassroomsRoute,
  navigatorAdminCorridorsRoute,
  navigatorAdminLiftsRoute,
  navigatorAdminStairsRoute,
  navigatorAdminTranslationsRoute,
  navigatorAdminPreviewRoute,
];
