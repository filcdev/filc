import { mountModuleRouteDescriptors } from '@filcdev/iris-runtime/routes';
import { ORPCError } from '@orpc/client';
import { captureException } from '@sentry/react';
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { createRouter } from '@tanstack/react-router';
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query';

import { Navbar } from './components/navbar';
import { configureGeneratedModuleUi } from './generated/configure';
import { moduleRoutes } from './generated/module-routes';
import { Route as AdminLayoutRoute } from './routes/_private/admin/route';
import { Route as PrivateLayoutRoute } from './routes/_private/route';
import { Route as PublicLayoutRoute } from './routes/_public/route';
import { Route as KioskRoute } from './routes/kiosk';
import { routeTree } from './routeTree.gen';

// Generated module UI metadata (presentations and kiosk kinds) installs once
// before any route renders; module routes then mount under the app layouts so
// auth, permission and UI chrome stay shared with zero app edits per module.
configureGeneratedModuleUi();
mountModuleRouteDescriptors(
  {
    admin: AdminLayoutRoute,
    kiosk: KioskRoute,
    private: PrivateLayoutRoute,
    public: PublicLayoutRoute,
  },
  moduleRoutes,
  { navbarShell: Navbar }
);

/**
 * A fresh router (and QueryClient) per request, so no state is ever shared
 * between two server renders. The SSR query integration wires the QueryClient
 * into the router lifecycle: it supplies the Query provider, dehydrates the
 * loaders' prefetched cache into the streamed payload and hydrates it in the
 * browser, so a component's own `useQuery` reads that cache instead of
 * refetching.
 */
export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) =>
          failureCount < 1 &&
          !(
            error instanceof ORPCError &&
            error.status !== undefined &&
            error.status < 500
          ),
        staleTime: 30_000,
      },
    },
    mutationCache: new MutationCache({
      onError: (error) => {
        captureException(error);
      },
    }),
    queryCache: new QueryCache({
      onError: (error) => {
        captureException(error);
      },
    }),
  });

  const router = createRouter({
    context: { queryClient },
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    defaultStructuralSharing: true,
    routeTree,
    scrollRestoration: true,
  });

  setupRouterSsrQueryIntegration({ queryClient, router });

  return router;
}

/** The router every app route is typed against. */
export type IrisRouter = ReturnType<typeof getRouter>;

declare module '@tanstack/react-router' {
  interface Register {
    router: IrisRouter;
  }
}
