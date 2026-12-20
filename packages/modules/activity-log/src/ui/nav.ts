import type { IrisModuleNav } from '@filcdev/iris-runtime/navigation';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { ScrollText } from 'lucide-react';

/** Admin navigation contribution for the activity-log module. */
export const moduleNav = {
  adminSections: [
    {
      id: 'management',
      items: [
        {
          icon: ScrollText,
          moduleId: 'activity-log',
          order: 50,
          permission: permissions.activityLogRead,
          titleKey: 'admin.activityLog',
          url: '/admin/activity-log',
        },
      ],
      labelKey: 'admin.management',
      order: 50,
    },
  ],
} as const satisfies IrisModuleNav;
