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

test('mounts all nine admin navigator pages under the admin layout', async () => {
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
    expect(await mountRoutes(path)).toBe(path);
  }
});

test('mounts the navigator kiosk page under /kiosk', async () => {
  expect(await mountRoutes('/kiosk/navigator')).toBe('/kiosk/navigator');
});
