import type { IrisModuleNav } from '@filcdev/iris-runtime/navigation';
import { LayoutDashboard } from 'lucide-react';

/** Sidebar section for the dashboard module's admin overview. */
export const moduleNav = {
  adminSections: [
    {
      id: 'overview',
      items: [
        {
          icon: LayoutDashboard,
          moduleId: 'dashboard',
          order: 10,
          titleKey: 'dashboard.overview',
          url: '/admin',
        },
      ],
      labelKey: 'dashboard.overview',
      moduleId: 'dashboard',
      order: 10,
    },
  ],
} as const satisfies IrisModuleNav;
