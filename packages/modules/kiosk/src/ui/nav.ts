import type { IrisModuleNav } from '@filcdev/iris-runtime/navigation';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { MonitorSmartphone } from 'lucide-react';

/** Sidebar section for the kiosk module's admin page. */
export const moduleNav = {
  adminSections: [
    {
      id: 'kiosks',
      items: [
        {
          icon: MonitorSmartphone,
          moduleId: 'kiosk',
          order: 10,
          permission: permissions.kiosksManage,
          titleKey: 'kiosk.title',
          url: '/admin/kiosks',
        },
      ],
      labelKey: 'admin.kiosks',
      moduleId: 'kiosk',
      order: 80,
    },
  ],
} as const satisfies IrisModuleNav;
