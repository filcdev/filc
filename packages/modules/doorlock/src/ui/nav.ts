import { permissions } from '@filcdev/kernel/contracts/permissions';
import { DoorOpen, IdCard, List, Microchip } from 'lucide-react';

/** Sidebar section for the doorlock admin pages. */
export const doorlockAdminNav = {
  id: 'doorlock',
  items: [
    {
      icon: DoorOpen,
      permission: permissions.doorlockStatsRead,
      titleKey: 'doorlock.dashboard',
      url: '/admin/doorlock',
    },
    {
      icon: Microchip,
      permission: permissions.doorlockDevicesRead,
      titleKey: 'doorlock.devices',
      url: '/admin/doorlock/devices',
    },
    {
      icon: IdCard,
      permission: permissions.doorlockCardsRead,
      titleKey: 'doorlock.cards',
      url: '/admin/doorlock/cards',
    },
    {
      icon: List,
      permission: permissions.doorlockLogsRead,
      titleKey: 'doorlock.logs',
      url: '/admin/doorlock/logs',
    },
  ],
  labelKey: 'admin.doorlock',
  moduleId: 'doorlock',
} as const;
