import { permissions } from '@filcdev/kernel/contracts/permissions';
import { Palette } from 'lucide-react';

/** Sidebar entry for the theme module's admin page. */
export const themeNavItem = {
  icon: Palette,
  moduleId: 'theme',
  permission: permissions.siteThemeManage,
  titleKey: 'siteTheme.title',
  url: '/admin/theme',
} as const;
