import { NavbarSlotProvider } from '@filcdev/iris-runtime/components/navbar-slot';
import { mountModuleRoutes } from '@filcdev/iris-runtime/routes';
import { activityLogAdminRoute } from '@filcdev/module-activity-log/ui/route';
import { apiKeysAdminRoute } from '@filcdev/module-api-keys/ui/route';
import { bugReportAdminRoute } from '@filcdev/module-bug-report/ui/route';
import { dashboardAdminRoute } from '@filcdev/module-dashboard/ui/route';
import {
  doorlockAdminRoutes,
  doorlockSelfRoute,
} from '@filcdev/module-doorlock/ui/route';
import { useKioskHeartbeat } from '@filcdev/module-kiosk/ui/kiosk-hooks';
import { registerKioskKindUi } from '@filcdev/module-kiosk/ui/kiosk-kinds';
import {
  kioskAdminRoute,
  kioskScreenRoutes,
} from '@filcdev/module-kiosk/ui/route';
import { modulesAdminRoute } from '@filcdev/module-modules/ui/route';
import { NavigatorKioskScreen } from '@filcdev/module-navigator/ui/kiosk';
import { navigatorKioskKindUiDefinition } from '@filcdev/module-navigator/ui/kiosk-kind';
import { navigatorAdminRoutes } from '@filcdev/module-navigator/ui/route';
import {
  newsAdminRoutes,
  newsPublicRoute,
} from '@filcdev/module-news/ui/route';
import {
  notificationsAdminDevRoute,
  notificationsSettingsRoute,
  notificationsUnsubscribeRoute,
} from '@filcdev/module-notifications/ui/route';
import { rolesAdminRoute } from '@filcdev/module-roles/ui/route';
import { themeAdminRoute } from '@filcdev/module-theme/ui/route';
import {
  timetableAdminRoutes,
  timetablePublicRoutes,
} from '@filcdev/module-timetable/ui/route';
import { usersAdminRoute } from '@filcdev/module-users/ui/route';
import { wifiAdminRoutes, wifiSelfRoute } from '@filcdev/module-wifi/ui/route';
import { ORPCError } from '@orpc/client';
import { captureException } from '@sentry/react';
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import {
  type AnyRoute,
  createRoute,
  createRouter,
  Outlet,
  useSearch,
} from '@tanstack/react-router';
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query';

import { Navbar } from './components/navbar';
import { Route as AdminLayoutRoute } from './routes/_private/admin/route';
import { Route as PrivateLayoutRoute } from './routes/_private/route';
import { Route as PublicLayoutRoute } from './routes/_public/route';
import { Route as KioskRoute } from './routes/kiosk';
import { routeTree } from './routeTree.gen';
import { orpc } from './utils/orpc';

// Module-owned pages are code-based routes mounted under Iris' layouts. The
// generated tree still owns every app route; this only adds the module's
// child under the admin layout so auth, permission and UI chrome stay shared.
registerKioskKindUi(navigatorKioskKindUiDefinition);
mountModuleRoutes(AdminLayoutRoute, [
  activityLogAdminRoute,
  apiKeysAdminRoute,
  bugReportAdminRoute,
  dashboardAdminRoute,
  ...doorlockAdminRoutes,
  kioskAdminRoute,
  modulesAdminRoute,
  ...navigatorAdminRoutes,
  ...newsAdminRoutes,
  notificationsAdminDevRoute,
  rolesAdminRoute,
  themeAdminRoute,
  ...timetableAdminRoutes,
  usersAdminRoute,
  ...wifiAdminRoutes,
]);

// The self-service WiFi page renders the app navbar itself; the shell is
// supplied by Iris so the module page never imports app chrome directly.
const WifiShellRoute = createRoute({
  component: () => (
    <NavbarSlotProvider navbar={Navbar}>
      <Outlet />
    </NavbarSlotProvider>
  ),
  getParentRoute: () => PrivateLayoutRoute,
  id: 'wifi-shell',
});
PrivateLayoutRoute.addChildren([
  ...((PrivateLayoutRoute.children ?? []) as AnyRoute[]),
  WifiShellRoute,
]);
mountModuleRoutes(WifiShellRoute, [wifiSelfRoute]);
mountModuleRoutes(PrivateLayoutRoute, [
  doorlockSelfRoute,
  notificationsSettingsRoute,
]);
mountModuleRoutes(PublicLayoutRoute, [
  ...timetablePublicRoutes,
  newsPublicRoute,
  notificationsUnsubscribeRoute,
]);

/** Navigator kiosk screen under the shared `/kiosk` fullscreen layout. */
function KioskNavigatorRoute() {
  const search: unknown = useSearch({ strict: false });
  const { machine } = search as { machine: string };
  const heartbeat = useKioskHeartbeat(machine);
  return (
    <NavigatorKioskScreen
      heartbeat={heartbeat}
      machine={machine}
      runtime={{ orpc }}
    />
  );
}

mountModuleRoutes(KioskRoute, [
  ...kioskScreenRoutes,
  (parentRoute) =>
    createRoute({
      component: KioskNavigatorRoute,
      getParentRoute: () => parentRoute,
      path: '/navigator',
    }),
]);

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
