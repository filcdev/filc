import { expect, test } from 'bun:test';

import { mountModuleRoutes } from '@filcdev/iris-runtime/routes';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';

import { timetableAdminRoutes, timetablePublicRoutes } from './route';

const mountRoutes = async (initialEntry: string) => {
  const root = createRootRoute();
  const admin = createRoute({ getParentRoute: () => root, path: '/admin' });
  const publicLayout = createRoute({
    getParentRoute: () => root,
    id: 'public',
  });
  root.addChildren([admin, publicLayout]);
  mountModuleRoutes(admin, timetableAdminRoutes);
  mountModuleRoutes(publicLayout, timetablePublicRoutes);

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

test('mounts the admin timetable pages under the admin layout', async () => {
  expect(await mountRoutes('/admin/timetable/manage')).toBe(
    '/admin/timetable/manage'
  );
  expect(await mountRoutes('/admin/timetable/substitutions')).toBe(
    '/admin/timetable/substitutions'
  );
  expect(await mountRoutes('/admin/timetable/moved-lessons')).toBe(
    '/admin/timetable/moved-lessons'
  );
  expect(await mountRoutes('/admin/timetable/teachers')).toBe(
    '/admin/timetable/teachers'
  );
});

test('mounts the public timetable and substitutions pages', async () => {
  expect(await mountRoutes('/')).toBe('/');
  expect(await mountRoutes('/subs')).toBe('/subs');
});
