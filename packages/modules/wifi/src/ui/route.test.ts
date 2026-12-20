import { expect, test } from 'bun:test';

import { mountModuleRouteDescriptors } from '@filcdev/iris-runtime/routes';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';

import { moduleRoutes } from './routes';

const mountRoutes = async (initialEntry: string) => {
  const root = createRootRoute();
  const admin = createRoute({ getParentRoute: () => root, path: '/admin' });
  const privateLayout = createRoute({
    getParentRoute: () => root,
    id: 'private',
  });
  const publicLayout = createRoute({
    getParentRoute: () => root,
    id: 'public',
  });
  const kiosk = createRoute({ getParentRoute: () => root, path: '/kiosk' });
  root.addChildren([admin, privateLayout, publicLayout, kiosk]);
  mountModuleRouteDescriptors(
    { admin, kiosk, private: privateLayout, public: publicLayout },
    moduleRoutes,
    { navbarShell: () => null }
  );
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

test('mounts the self-service wifi page under the authenticated layout with the navbar shell', async () => {
  expect(await mountRoutes('/wifi')).toBe('/wifi');
});
