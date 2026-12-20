import { permissions } from '@filcdev/kernel/contracts/permissions';
import { FlaskConical } from 'lucide-react';

/** Sidebar entry for the development test-notification tools. */
export const notificationsDevNavItem = {
  icon: FlaskConical,
  moduleId: 'notifications',
  permission: permissions.announcementsCreate,
  titleKey: 'devNotifications.title',
  url: '/admin/dev/notifications',
} as const;
