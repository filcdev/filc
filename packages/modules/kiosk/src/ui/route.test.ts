import { expect, test } from 'bun:test';

import { mountModuleRoutes } from '@filcdev/iris-runtime/routes';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';

import { kioskAdminRoute, kioskScreenRoutes } from './route';

test('mounts the admin page at /admin/kiosks under the admin layout', async () => {
  const root = createRootRoute();
  const admin = createRoute({
    getParentRoute: () => root,
    path: '/admin',
  });
  root.addChildren([admin]);
  mountModuleRoutes(admin, [kioskAdminRoute]);

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ['/admin/kiosks'] }),
    routeTree: root,
  });
  await router.load();
  const matches = router.state.matches;
  const match = matches.at(-1) as { routeId?: string } | undefined;
  const routeId = match?.routeId ?? '';

  expect(match?.routeId).toBe('/admin/kiosks');
  const routesById = router.routesById as unknown as Record<
    string,
    { fullPath?: string }
  >;
  expect(routesById[routeId]?.fullPath).toBe('/admin/kiosks');
});

test('mounts the index and TV kiosk pages under /kiosk', async () => {
  const root = createRootRoute();
  const kiosk = createRoute({
    getParentRoute: () => root,
    path: '/kiosk',
  });
  root.addChildren([kiosk]);
  mountModuleRoutes(kiosk, kioskScreenRoutes);

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ['/kiosk/tv'] }),
    routeTree: root,
  });
  await router.load();
  const match = router.state.matches.at(-1) as { routeId?: string } | undefined;
  expect(match?.routeId).toBe('/kiosk/tv');
  const routesById = router.routesById as unknown as Record<
    string,
    { fullPath?: string }
  >;
  expect(routesById[match?.routeId ?? '']?.fullPath).toBe('/kiosk/tv');
  expect(
    Object.values(routesById).some((route) => route.fullPath === '/kiosk/')
  ).toBe(true);
});
