import type { IrisModuleNav } from '@filcdev/iris-runtime/navigation';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { SlidersHorizontal } from 'lucide-react';

/** Admin navigation contribution for the module-flags module. */
export const moduleNav = {
  adminSections: [
    {
      id: 'management',
      items: [
        {
          icon: SlidersHorizontal,
          moduleId: 'modules',
          order: 60,
          permission: permissions.modulesManage,
          titleKey: 'admin.modules',
          url: '/admin/modules',
        },
      ],
      labelKey: 'admin.management',
      order: 50,
    },
  ],
} as const satisfies IrisModuleNav;
