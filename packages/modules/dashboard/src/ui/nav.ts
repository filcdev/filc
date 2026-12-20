import { LayoutDashboard } from 'lucide-react';

/** Sidebar entry for the dashboard module's admin overview page. */
export const dashboardNavItem = {
  icon: LayoutDashboard,
  moduleId: 'dashboard',
  titleKey: 'dashboard.overview',
  url: '/admin',
} as const;
