import { expect, test } from 'bun:test';

import { mountModuleRouteDescriptors } from '@filcdev/iris-runtime/routes';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';

import { moduleRoutes } from './routes';

const mountRoutes = async (
  initialEntry: string,
  options: Parameters<typeof mountModuleRouteDescriptors>[2] = {}
) => {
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
    options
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

test('mounts the admin news pages under the admin layout', async () => {
  expect(await mountRoutes('/admin/news/announcements')).toBe(
    '/admin/news/announcements'
  );
  expect(await mountRoutes('/admin/news/system-messages')).toBe(
    '/admin/news/system-messages'
  );
});

test('mounts the public news page under the public layout', async () => {
  expect(await mountRoutes('/news')).toBe('/news');
});
