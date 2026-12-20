import type { IrisModuleNav } from '@filcdev/iris-runtime/navigation';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { Shield } from 'lucide-react';

/** Admin navigation contribution for the roles module. */
export const moduleNav = {
  adminSections: [
    {
      id: 'management',
      items: [
        {
          icon: Shield,
          moduleId: 'roles',
          order: 20,
          permission: permissions.rolesRead,
          titleKey: 'admin.roles',
          url: '/admin/roles',
        },
      ],
      labelKey: 'admin.management',
      order: 50,
    },
  ],
} as const satisfies IrisModuleNav;
