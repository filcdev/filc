import type { IrisModuleNav } from '@filcdev/iris-runtime/navigation';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { KeyRound } from 'lucide-react';

/** Admin navigation contribution for the api-keys module. */
export const moduleNav = {
  adminSections: [
    {
      id: 'management',
      items: [
        {
          icon: KeyRound,
          moduleId: 'api-keys',
          order: 30,
          permission: permissions.usersManage,
          titleKey: 'admin.apiKeys',
          url: '/admin/api-keys',
        },
      ],
      labelKey: 'admin.management',
      order: 50,
    },
  ],
} as const satisfies IrisModuleNav;
