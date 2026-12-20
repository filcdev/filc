import type { IrisModuleNav } from '@filcdev/iris-runtime/navigation';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { Bell, Newspaper } from 'lucide-react';

/** Sidebar section and public navbar item for the news module. */
export const moduleNav = {
  adminSections: [
    {
      id: 'communications',
      items: [
        {
          icon: Bell,
          moduleId: 'news',
          order: 10,
          permission: permissions.announcementsCreate,
          titleKey: 'announcements.title',
          url: '/admin/news/announcements',
        },
        {
          icon: Bell,
          moduleId: 'news',
          order: 20,
          permission: permissions.systemMessagesManage,
          titleKey: 'systemMessages.title',
          url: '/admin/news/system-messages',
        },
      ],
      labelKey: 'admin.communications',
      moduleId: 'news',
      order: 30,
    },
  ],
  navbarItems: [
    {
      icon: Newspaper,
      moduleId: 'news',
      order: 30,
      titleKey: 'news.title',
      url: '/news',
    },
  ],
} as const satisfies IrisModuleNav;
