import { prefetch } from '@filcdev/iris-runtime/orpc';
import type {
  IrisModuleRouteDescriptor,
  IrisModuleRouteFactory,
  IrisModuleRouteLoaderArgs,
} from '@filcdev/iris-runtime/routes';
import { createRoute, lazyRouteComponent } from '@tanstack/react-router';
import { z } from 'zod';

import { ADMIN_API_KEYS_PAGE_SIZE, adminApiKeysQueryOptions } from './hooks';

type LoaderArgs = IrisModuleRouteLoaderArgs & {
  location: { searchStr: string };
};

const searchSchema = z.object({
  ownerId: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  search: z.string().default(''),
});

/** Admin API-keys route under `/admin/api-keys`. */
const apiKeysAdminRoute: IrisModuleRouteFactory = (parentRoute) =>
  createRoute({
    component: lazyRouteComponent(
      () => import('./api-keys-page'),
      'AdminApiKeysPage'
    ),
    getParentRoute: () => parentRoute,
    loader: ({ context, location }: LoaderArgs) => {
      const params = new URLSearchParams(location.searchStr);
      const page = Number(params.get('page')) || 1;
      const ownerId = params.get('ownerId') ?? undefined;
      return prefetch(
        context.queryClient,
        adminApiKeysQueryOptions({
          limit: ADMIN_API_KEYS_PAGE_SIZE,
          offset: (page - 1) * ADMIN_API_KEYS_PAGE_SIZE,
          ownerId,
          search: params.get('search') ?? '',
        })
      );
    },
    path: '/api-keys',
    validateSearch: searchSchema,
  });

/** Descriptors mounted by the generated Iris module route registry. */
export const moduleRoutes: readonly IrisModuleRouteDescriptor[] = [
  { layout: 'admin', route: apiKeysAdminRoute },
];
