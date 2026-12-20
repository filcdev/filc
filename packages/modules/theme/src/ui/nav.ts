import type { IrisModuleNav } from '@filcdev/iris-runtime/navigation';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { Palette } from 'lucide-react';

/** Sidebar section for the theme module's admin page. */
export const moduleNav = {
  adminSections: [
    {
      id: 'appearance',
      items: [
        {
          icon: Palette,
          moduleId: 'theme',
          order: 10,
          permission: permissions.siteThemeManage,
          titleKey: 'siteTheme.title',
          url: '/admin/theme',
        },
      ],
      labelKey: 'admin.appearance',
      moduleId: 'theme',
      order: 60,
    },
  ],
} as const satisfies IrisModuleNav;
