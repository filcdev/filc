import type { IrisModuleNav } from '@filcdev/iris-runtime/navigation';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { FlaskConical } from 'lucide-react';

const loadNotificationBell = () =>
  import('./notification-bell').then((module) => ({
    default: module.NotificationBell,
  }));

/** Developer sidebar entry and navbar bell for the notifications module. */
export const moduleNav = {
  adminSections: [
    {
      devOnly: true,
      id: 'developer',
      items: [
        {
          icon: FlaskConical,
          moduleId: 'notifications',
          order: 10,
          permission: permissions.announcementsCreate,
          titleKey: 'devNotifications.title',
          url: '/admin/dev/notifications',
        },
      ],
      labelKey: 'admin.developer',
      moduleId: 'notifications',
      order: 100,
    },
  ],
  navbarActions: [
    {
      id: 'notifications-bell',
      load: loadNotificationBell,
      order: 10,
      signedInOnly: true,
    },
  ],
} as const satisfies IrisModuleNav;
