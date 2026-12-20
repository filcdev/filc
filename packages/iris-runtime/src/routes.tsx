import type { QueryClient } from '@tanstack/react-query';
import { type AnyRoute, createRoute, Outlet } from '@tanstack/react-router';
import type { ComponentType, ReactNode } from 'react';

import { NavbarSlotProvider } from './components/navbar-slot';

/**
 * A module's code-based route contribution: it receives the Iris layout route
 * it mounts under and returns the child route to attach to that layout.
 */
export type IrisModuleRouteFactory = (parentRoute: AnyRoute) => AnyRoute;

/** The router context Iris provides to module route loaders. */
export type IrisModuleRouteLoaderArgs = {
  context: { queryClient: QueryClient };
};

export type IrisModuleRouteLayout = 'admin' | 'private' | 'public' | 'kiosk';

/** Generic shell wrappers Iris can supply around a module route. */
export type IrisModuleRouteShell = 'navbar';

/**
 * One module route and the Iris layout it belongs under. `shell: 'navbar'`
 * mounts the route under a shell that renders the app's navbar slot; the app
 * supplies the Navbar component once when mounting the generated registry.
 */
export type IrisModuleRouteDescriptor = {
  layout: IrisModuleRouteLayout;
  route: IrisModuleRouteFactory;
  shell?: IrisModuleRouteShell;
};

export type IrisModuleRouteParents = {
  admin: AnyRoute;
  kiosk: AnyRoute;
  private: AnyRoute;
  public: AnyRoute;
};

/**
 * Attach module-owned code routes under an Iris layout route in the generated
 * route tree. Call at module scope before `createRouter`, which initializes and
 * indexes the tree.
 */
export function mountModuleRoutes(
  parentRoute: AnyRoute,
  factories: readonly IrisModuleRouteFactory[]
): void {
  const mounted = factories.map((factory) => factory(parentRoute));
  const pathOf = (route: AnyRoute) => (route.options as { path?: string }).path;
  const mountedPaths = new Set(
    mounted.map(pathOf).filter((path): path is string => Boolean(path))
  );
  const existing = ((parentRoute.children ?? []) as AnyRoute[]).filter(
    (child) => {
      const path = pathOf(child);
      return !(path && mountedPaths.has(path));
    }
  );
  parentRoute.addChildren([...existing, ...mounted]);
}

/**
 * Mount every generated module route descriptor under its layout. Routes that
 * declare the `navbar` shell are placed under one generic shell route per
 * layout so a module page can render the app's navbar without importing it.
 */
export function mountModuleRouteDescriptors(
  parents: IrisModuleRouteParents,
  descriptors: readonly IrisModuleRouteDescriptor[],
  options: {
    navbarShell?: ComponentType<{ children?: ReactNode }>;
  } = {}
): void {
  const layouts: IrisModuleRouteLayout[] = [
    'admin',
    'private',
    'public',
    'kiosk',
  ];
  for (const layout of layouts) {
    const parent = parents[layout];
    const inLayout = descriptors.filter(
      (descriptor) => descriptor.layout === layout
    );
    mountModuleRoutes(
      parent,
      inLayout
        .filter((descriptor) => !descriptor.shell)
        .map((descriptor) => descriptor.route)
    );

    const shelled = inLayout.filter(
      (descriptor) => descriptor.shell === 'navbar'
    );
    if (shelled.length === 0) {
      continue;
    }
    const Navbar = options.navbarShell;
    if (!Navbar) {
      throw new Error(
        `Module routes under "${layout}" request the navbar shell, but no navbarShell was provided`
      );
    }
    const shellRoute = createRoute({
      component: () => (
        <NavbarSlotProvider navbar={Navbar}>
          <Outlet />
        </NavbarSlotProvider>
      ),
      getParentRoute: () => parent,
      id: `module-${layout}-navbar-shell`,
    });
    parent.addChildren([
      ...((parent.children ?? []) as AnyRoute[]),
      shellRoute,
    ]);
    mountModuleRoutes(
      shellRoute,
      shelled.map((descriptor) => descriptor.route)
    );
  }
}
