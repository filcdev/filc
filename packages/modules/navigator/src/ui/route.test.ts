import { expect, test } from 'bun:test';

import { mountModuleRoutes } from '@filcdev/iris-runtime/routes';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';

import { navigatorAdminRoutes } from './route';

test('mounts all nine admin navigator pages under the admin layout', async () => {
  const root = createRootRoute();
  const admin = createRoute({
    getParentRoute: () => root,
    path: '/admin',
  });
  root.addChildren([admin]);
  mountModuleRoutes(admin, navigatorAdminRoutes);

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ['/admin/navigator'] }),
    routeTree: root,
  });
  await router.load();
  const routesById = router.routesById as unknown as Record<
    string,
    { fullPath?: string }
  >;
  const mountedPaths = new Set(
    Object.values(routesById)
      .map((route) => route.fullPath)
      .filter((path): path is string =>
        Boolean(path?.startsWith('/admin/navigator'))
      )
  );
  for (const path of [
    '/admin/navigator',
    '/admin/navigator/buildings',
    '/admin/navigator/classroom-types',
    '/admin/navigator/classrooms',
    '/admin/navigator/corridors',
    '/admin/navigator/lifts',
    '/admin/navigator/stairs',
    '/admin/navigator/translations',
    '/admin/navigator/preview',
  ]) {
    expect(mountedPaths.has(path)).toBe(true);
  }
});
