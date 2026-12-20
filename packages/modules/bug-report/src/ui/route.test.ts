import { expect, test } from 'bun:test';

import { mountModuleRoutes } from '@filcdev/iris-runtime/routes';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';

import { bugReportAdminRoute } from './route';

test('mounts the admin page at /admin/bug-reports under the admin layout', async () => {
  const root = createRootRoute();
  const admin = createRoute({
    getParentRoute: () => root,
    path: '/admin',
  });
  root.addChildren([admin]);
  mountModuleRoutes(admin, [bugReportAdminRoute]);

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ['/admin/bug-reports'] }),
    routeTree: root,
  });
  await router.load();
  const matches = router.state.matches;
  const match = matches.at(-1) as { routeId?: string } | undefined;
  const routeId = match?.routeId ?? '';

  expect(match?.routeId).toBe('/admin/bug-reports');
  const routesById = router.routesById as unknown as Record<
    string,
    { fullPath?: string }
  >;
  expect(routesById[routeId]?.fullPath).toBe('/admin/bug-reports');
});
