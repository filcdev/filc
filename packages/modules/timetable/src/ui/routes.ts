import { prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteDescriptor,
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import {
  createRoute,
  lazyRouteComponent,
  redirect,
} from '@tanstack/react-router';

import {
  type PublicTimetable,
  publicTimetableSearchSchema,
} from './hooks/timetable-public';
import { orpc } from './runtime';

/** Admin timetable list at `/admin/timetable/manage`. */
const timetableAdminManageRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-timetable-manage-page'),
      'AdminTimetableManagePage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) =>
      Promise.all([
        prefetch(
          context.queryClient,
          orpc.timetable.timetables.list.queryOptions()
        ),
        prefetch(
          context.queryClient,
          orpc.timetable.timetables.latestValid.queryOptions()
        ),
      ]),
    path: '/timetable/manage',
  });

/** Admin substitutions at `/admin/timetable/substitutions`. */
const timetableAdminSubstitutionsRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-timetable-substitutions-page'),
      'AdminTimetableSubstitutionsPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) =>
      Promise.all([
        prefetch(
          context.queryClient,
          orpc.timetable.substitutions.list.queryOptions()
        ),
        prefetch(
          context.queryClient,
          orpc.timetable.teachers.getAll.queryOptions()
        ),
      ]),
    path: '/timetable/substitutions',
  });

/** Admin moved lessons at `/admin/timetable/moved-lessons`. */
const timetableAdminMovedLessonsRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-timetable-moved-lessons-page'),
      'AdminTimetableMovedLessonsPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) =>
      Promise.all([
        prefetch(context.queryClient, orpc.cohort.cohort.queryOptions()),
        prefetch(
          context.queryClient,
          orpc.timetable.substitutions.list.queryOptions()
        ),
        prefetch(
          context.queryClient,
          orpc.timetable.movedLessons.list.queryOptions()
        ),
        prefetch(
          context.queryClient,
          orpc.timetable.classrooms.getAll.queryOptions()
        ),
      ]),
    path: '/timetable/moved-lessons',
  });

/** Admin teachers at `/admin/timetable/teachers`. */
const timetableAdminTeachersRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./admin-timetable-teachers-page'),
      'AdminTimetableTeachersPage'
    ),
    getParentRoute: () => parent,
    loader: ({ context }: IrisModuleRouteLoaderArgs) =>
      prefetch(
        context.queryClient,
        orpc.timetable.teachers.list.queryOptions()
      ),
    path: '/timetable/teachers',
  });

/** Legacy `/admin/timetable/import` redirect to the manage page. */
const timetableAdminImportRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    beforeLoad: () => {
      // TanStack Router signals redirects by throwing the redirect result.
      // oxlint-disable-next-line typescript/only-throw-error -- redirect result is thrown by design
      throw redirect({ href: '/admin/timetable/manage' });
    },
    component: () => null,
    getParentRoute: () => parent,
    path: '/timetable/import',
  });

/** Public timetable page at `/`. */
const timetablePublicRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./public-timetable-page'),
      'PublicTimetablePage'
    ),
    getParentRoute: () => parent,
    loader: async ({
      context,
      location,
    }: IrisModuleRouteLoaderArgs & { location: { searchStr: string } }) => {
      const { queryClient } = context;
      const [latest] = await Promise.all([
        prefetch(
          queryClient,
          orpc.timetable.timetables.latestValid.queryOptions()
        ),
        prefetch(queryClient, orpc.timetable.timetables.list.queryOptions()),
        prefetch(queryClient, orpc.timetable.teachers.getAll.queryOptions()),
        prefetch(queryClient, orpc.timetable.classrooms.getAll.queryOptions()),
      ]);
      const timetableId =
        new URLSearchParams(location.searchStr).get('timetable') ??
        (latest as PublicTimetable | null)?.id;
      if (timetableId) {
        await Promise.all([
          prefetch(
            queryClient,
            orpc.timetable.cohorts.getAllForTimetable.queryOptions({
              input: { timetableId },
            })
          ),
          prefetch(
            queryClient,
            orpc.timetable.periods.getAll.queryOptions({
              input: { timetableId },
            })
          ),
        ]);
      }
    },
    validateSearch: (search) => publicTimetableSearchSchema.parse(search),
    path: '/',
  });

/** Public substitutions page at `/subs`. */
const timetableSubstitutionsRoute: IrisModuleRouteFactory = (parent) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./public-substitutions-page'),
      'PublicSubstitutionsPage'
    ),
    getParentRoute: () => parent,
    loader: async ({ context }: IrisModuleRouteLoaderArgs) => {
      const { queryClient } = context;
      const [latest] = await Promise.all([
        prefetch(
          queryClient,
          orpc.timetable.timetables.latestValid.queryOptions()
        ),
        prefetch(queryClient, orpc.timetable.timetables.list.queryOptions()),
        prefetch(queryClient, orpc.timetable.teachers.getAll.queryOptions()),
        prefetch(queryClient, orpc.timetable.classrooms.getAll.queryOptions()),
        prefetch(queryClient, orpc.timetable.substitutions.list.queryOptions()),
        prefetch(queryClient, orpc.timetable.movedLessons.list.queryOptions()),
      ]);
      const timetable = latest as PublicTimetable | null;
      if (timetable) {
        await prefetch(
          queryClient,
          orpc.timetable.cohorts.getAllForTimetable.queryOptions({
            input: { timetableId: timetable.id },
          })
        );
      }
    },
    path: '/subs',
  });

/** Descriptors mounted by the generated Iris module route registry. */
export const moduleRoutes: readonly IrisModuleRouteDescriptor[] = [
  { layout: 'admin', route: timetableAdminManageRoute },
  { layout: 'admin', route: timetableAdminSubstitutionsRoute },
  { layout: 'admin', route: timetableAdminMovedLessonsRoute },
  { layout: 'admin', route: timetableAdminTeachersRoute },
  { layout: 'admin', route: timetableAdminImportRoute },
  { layout: 'public', route: timetablePublicRoute },
  { layout: 'public', route: timetableSubstitutionsRoute },
];
