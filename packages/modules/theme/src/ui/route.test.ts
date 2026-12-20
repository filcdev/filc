import { expect, test } from 'bun:test';

import { mountModuleRoutes } from '@filcdev/iris-runtime/routes';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';

import { themeAdminRoute } from './route';

test('mounts the admin page at /admin/theme under the admin layout', async () => {
  const root = createRootRoute();
  const admin = createRoute({
    getParentRoute: () => root,
    path: '/admin',
  });
  root.addChildren([admin]);
  mountModuleRoutes(admin, [themeAdminRoute]);

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ['/admin/theme'] }),
    routeTree: root,
  });
  await router.load();
  const matches = router.state.matches;
  const match = matches.at(-1) as { routeId?: string } | undefined;
  const routeId = match?.routeId ?? '';

  expect(match?.routeId).toBe('/admin/theme');
  const routesById = router.routesById as unknown as Record<
    string,
    { fullPath?: string }
  >;
  expect(routesById[routeId]?.fullPath).toBe('/admin/theme');
});
