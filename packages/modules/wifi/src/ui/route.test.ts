import { expect, test } from 'bun:test';

import { mountModuleRoutes } from '@filcdev/iris-runtime/routes';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';

import { wifiAdminRoutes, wifiSelfRoute } from './route';

const mountRoutes = async (initialEntry: string) => {
  const root = createRootRoute();
  const admin = createRoute({
    getParentRoute: () => root,
    path: '/admin',
  });
  const privateLayout = createRoute({
    getParentRoute: () => root,
    id: 'private',
  });
  root.addChildren([admin, privateLayout]);
  mountModuleRoutes(admin, wifiAdminRoutes);
  mountModuleRoutes(privateLayout, [wifiSelfRoute]);

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
    routeTree: root,
  });
  await router.load();
  const match = router.state.matches.at(-1) as { routeId?: string } | undefined;
  const routesById = router.routesById as unknown as Record<
    string,
    { fullPath?: string }
  >;
  return routesById[match?.routeId ?? '']?.fullPath;
};

test('mounts the admin wifi pages under the admin layout', async () => {
  expect(await mountRoutes('/admin/wifi')).toBe('/admin/wifi');
  expect(await mountRoutes('/admin/wifi/users')).toBe('/admin/wifi/users');
  expect(await mountRoutes('/admin/wifi/nas')).toBe('/admin/wifi/nas');
  expect(await mountRoutes('/admin/wifi/speed-profiles')).toBe(
    '/admin/wifi/speed-profiles'
  );
});

test('mounts the self-service wifi page under the authenticated layout', async () => {
  expect(await mountRoutes('/wifi')).toBe('/wifi');
});
