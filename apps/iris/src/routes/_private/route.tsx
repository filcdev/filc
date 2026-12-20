import { useSession } from '@filcdev/kernel/auth/client';
import { Spinner } from '@filcdev/ui/components/spinner';
import {
  createFileRoute,
  Navigate,
  Outlet,
  useLocation,
} from '@tanstack/react-router';

export const Route = createFileRoute('/_private')({
  component: AppLayoutComponent,
  // The authenticated tree renders in the browser, but its loaders still run
  // on the server, so the shipped cache is prefetched with the request's own
  // session cookie rather than refetched after hydration.
  ssr: 'data-only',
});

function AppLayoutComponent() {
  const { data, isPending } = useSession();
  const location = useLocation();

  if (isPending) {
    return (
      <div className="text-primary text-semibold flex grow items-center justify-center gap-1">
        <Spinner />
      </div>
    );
  }

  // Not every route under this layout has a permission to gate on — `/wifi`
  // is a self-service page with no permission of its own — so the tree's
  // authentication is enforced here. Without it those routes would sit on
  // their loading skeleton forever for an anonymous visitor.
  if (!(data?.session && data?.user)) {
    // This router version drops the origin from `location.href`, so the login
    // page receives a path it can compare against its own origin.
    return (
      <Navigate replace search={{ redirect: location.href }} to="/auth/login" />
    );
  }

  return <Outlet />;
}
