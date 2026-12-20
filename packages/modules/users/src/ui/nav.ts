import { permissions } from '@filcdev/kernel/contracts/permissions';
import { Users } from 'lucide-react';

/** Sidebar entry for the users module's admin page. */
export const usersNavItem = {
  icon: Users,
  moduleId: 'users',
  permission: permissions.usersRead,
  titleKey: 'admin.users',
  url: '/admin/users',
} as const;
