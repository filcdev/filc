import { permissions } from '@filcdev/kernel/contracts/permissions';
import { SlidersHorizontal } from 'lucide-react';

/** Sidebar entry for the modules module's admin page. */
export const modulesNavItem = {
  icon: SlidersHorizontal,
  moduleId: 'modules',
  permission: permissions.modulesManage,
  titleKey: 'admin.modules',
  url: '/admin/modules',
} as const;
