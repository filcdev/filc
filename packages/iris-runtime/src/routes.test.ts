import { expect, test } from 'bun:test';

import { createRootRoute, createRoute } from '@tanstack/react-router';

import { mountModuleRoutes } from './routes';

test('mounts module routes under a layout and replaces same paths on remount', () => {
  const root = createRootRoute();
  const layout = createRoute({
    getParentRoute: () => root,
    path: '/admin',
  });
  root.addChildren([layout]);

  const factory = () =>
    createRoute({
      getParentRoute: () => layout,
      path: '/reports',
    });

  mountModuleRoutes(layout, [factory]);
  expect(layout.children).toHaveLength(1);

  mountModuleRoutes(layout, [factory]);
  expect(layout.children).toHaveLength(1);
});
