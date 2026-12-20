import { expect, test } from 'bun:test';

import { mountModuleRoutes } from '@filcdev/iris-runtime/routes';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';

import { doorlockAdminRoutes, doorlockSelfRoute } from './route';

const mountRoutes = async (initialEntry: string) => {
  const root = createRootRoute();
  const admin = createRoute({ getParentRoute: () => root, path: '/admin' });
  const privateLayout = createRoute({
    getParentRoute: () => root,
    id: 'private',
  });
  root.addChildren([admin, privateLayout]);
  mountModuleRoutes(admin, doorlockAdminRoutes);
  mountModuleRoutes(privateLayout, [doorlockSelfRoute]);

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

test('mounts the admin doorlock pages under the admin layout', async () => {
  expect(await mountRoutes('/admin/doorlock')).toBe('/admin/doorlock/');
  expect(await mountRoutes('/admin/doorlock/devices')).toBe(
    '/admin/doorlock/devices'
  );
  expect(await mountRoutes('/admin/doorlock/cards')).toBe(
    '/admin/doorlock/cards'
  );
  expect(await mountRoutes('/admin/doorlock/logs')).toBe(
    '/admin/doorlock/logs'
  );
});

test('mounts the self-service cards page under the authenticated layout', async () => {
  expect(await mountRoutes('/cards')).toBe('/cards');
});
