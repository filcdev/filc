import type { QueryClient } from '@tanstack/react-query';
import type { AnyRoute } from '@tanstack/react-router';

/**
 * A module's code-based route contribution: it receives the Iris layout route
 * it mounts under and returns the child route to attach to that layout.
 */
export type IrisModuleRouteFactory = (parentRoute: AnyRoute) => AnyRoute;

/** The router context Iris provides to module route loaders. */
export type IrisModuleRouteLoaderArgs = {
  context: { queryClient: QueryClient };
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
  const mounted = factories.map((createRoute) => createRoute(parentRoute));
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
