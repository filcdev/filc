import type { IrisModuleNav } from '@filcdev/iris-runtime/navigation';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { DoorOpen, IdCard, List, Microchip } from 'lucide-react';

/** Sidebar section for the doorlock admin pages. */
export const moduleNav = {
  adminSections: [
    {
      id: 'doorlock',
      items: [
        {
          icon: DoorOpen,
          moduleId: 'doorlock',
          order: 10,
          permission: permissions.doorlockStatsRead,
          titleKey: 'doorlock.dashboard',
          url: '/admin/doorlock',
        },
        {
          icon: Microchip,
          moduleId: 'doorlock',
          order: 20,
          permission: permissions.doorlockDevicesRead,
          titleKey: 'doorlock.devices',
          url: '/admin/doorlock/devices',
        },
        {
          icon: IdCard,
          moduleId: 'doorlock',
          order: 30,
          permission: permissions.doorlockCardsRead,
          titleKey: 'doorlock.cards',
          url: '/admin/doorlock/cards',
        },
        {
          icon: List,
          moduleId: 'doorlock',
          order: 40,
          permission: permissions.doorlockLogsRead,
          titleKey: 'doorlock.logs',
          url: '/admin/doorlock/logs',
        },
      ],
      labelKey: 'admin.doorlock',
      moduleId: 'doorlock',
      order: 40,
    },
  ],
} as const satisfies IrisModuleNav;
