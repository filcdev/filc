import { permissions } from '@filcdev/kernel/contracts/permissions';
import { KeyRound } from 'lucide-react';

/** Sidebar entry for the api-keys module's admin page. */
export const apiKeysNavItem = {
  icon: KeyRound,
  moduleId: 'api-keys',
  permission: permissions.usersManage,
  titleKey: 'admin.apiKeys',
  url: '/admin/api-keys',
} as const;
