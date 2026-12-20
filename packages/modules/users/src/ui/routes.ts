import { getIrisRuntime, prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteDescriptor,
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';
import { z } from 'zod';

import { USERS_PAGE_SIZE } from './hooks';
import type { UsersRuntimeApi, UsersRuntimeOrpc } from './runtime';

type LoaderArgs = IrisModuleRouteLoaderArgs & {
  location: { searchStr: string };
};

const searchSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  role: z.string().default(''),
  search: z.string().default(''),
});

/** Admin users route under `/admin/users`. */
const usersAdminRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./users-page'),
      'AdminUsersPage'
    ),
    getParentRoute: () => parentRoute,
    loader: ({ context, location }: LoaderArgs) => {
      const params = new URLSearchParams(location.searchStr);
      const page = Number(params.get('page')) || 1;
      const { orpc } = getIrisRuntime<UsersRuntimeOrpc, UsersRuntimeApi>();
      return Promise.all([
        prefetch(
          context.queryClient,
          orpc.users.list.queryOptions({
            input: {
              limit: USERS_PAGE_SIZE,
              offset: (page - 1) * USERS_PAGE_SIZE,
              role: params.get('role') || undefined,
              search: params.get('search') ?? '',
            },
          })
        ),
        prefetch(context.queryClient, orpc.cohort.cohort.queryOptions()),
      ]);
    },
    path: '/users',
    validateSearch: searchSchema,
  });

/** Descriptors mounted by the generated Iris module route registry. */
export const moduleRoutes: readonly IrisModuleRouteDescriptor[] = [
  { layout: 'admin', route: usersAdminRoute },
];
