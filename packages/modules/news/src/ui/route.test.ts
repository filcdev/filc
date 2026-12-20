import { expect, test } from 'bun:test';

import { mountModuleRoutes } from '@filcdev/iris-runtime/routes';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';

import { newsAdminRoutes, newsPublicRoute } from './route';

const mountRoutes = async (initialEntry: string) => {
  const root = createRootRoute();
  const admin = createRoute({ getParentRoute: () => root, path: '/admin' });
  const publicLayout = createRoute({
    getParentRoute: () => root,
    id: 'public',
  });
  root.addChildren([admin, publicLayout]);
  mountModuleRoutes(admin, newsAdminRoutes);
  mountModuleRoutes(publicLayout, [newsPublicRoute]);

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
