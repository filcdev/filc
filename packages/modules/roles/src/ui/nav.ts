import { permissions } from '@filcdev/kernel/contracts/permissions';
import { Shield } from 'lucide-react';

/** Sidebar entry for the roles module's admin page. */
export const rolesNavItem = {
  icon: Shield,
  moduleId: 'roles',
  permission: permissions.rolesRead,
  titleKey: 'admin.roles',
  url: '/admin/roles',
} as const;
