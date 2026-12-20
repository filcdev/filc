import { PermissionGuard } from '@filcdev/iris-runtime/components/permission-guard';
import { prefetch } from '@filcdev/iris-runtime/orpc';
import {
  SidebarProvider,
  SidebarTrigger,
} from '@filcdev/ui/components/sidebar';
import { createFileRoute, Outlet } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { AdminSidebar } from '@/components/admin/sidebar';
import { Navbar } from '@/components/navbar';
import { ADMIN_UI_PERMISSIONS } from '@/utils/admin-ui-permissions';
import { orpc } from '@/utils/orpc';

export const Route = createFileRoute('/_private/admin')({
  component: AppLayoutComponent,
  // Module state drives the sidebar/navbar entries, so every admin navigation
  // checks it too; each module route prefetches its own data.
  loader: ({ context }) =>
    prefetch(context.queryClient, orpc.modules.list.queryOptions()),
});

function AppLayoutComponent() {
  const { t } = useTranslation();
  useEffect(() => {
    document.title = t('PageTitles.adminPanel');
  }, [t]);

  return (
    <PermissionGuard permission={ADMIN_UI_PERMISSIONS}>
      <SidebarProvider>
        <AdminSidebar />
        <main className="flex min-w-0 grow flex-col">
          <Navbar showLinks={false} showLogo={false}>
            <SidebarTrigger />
          </Navbar>

          <div className="grow overflow-auto p-4">
            <Outlet />
          </div>
        </main>
      </SidebarProvider>
    </PermissionGuard>
  );
}
