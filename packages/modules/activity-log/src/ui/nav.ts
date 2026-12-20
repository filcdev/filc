import { permissions } from '@filcdev/kernel/contracts/permissions';
import { ScrollText } from 'lucide-react';

/** Sidebar entry for the activity-log module's admin page. */
export const activityLogNavItem = {
  icon: ScrollText,
  moduleId: 'activity-log',
  permission: permissions.activityLogRead,
  titleKey: 'admin.activityLog',
  url: '/admin/activity-log',
} as const;
