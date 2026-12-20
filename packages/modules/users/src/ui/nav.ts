import type { IrisModuleNav } from '@filcdev/iris-runtime/navigation';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { Users } from 'lucide-react';

/** Admin navigation contribution for the users module. */
export const moduleNav = {
  adminSections: [
    {
      id: 'management',
      items: [
        {
          icon: Users,
          moduleId: 'users',
          order: 10,
          permission: permissions.usersRead,
          titleKey: 'admin.users',
          url: '/admin/users',
        },
      ],
      labelKey: 'admin.management',
      order: 50,
    },
  ],
} as const satisfies IrisModuleNav;
