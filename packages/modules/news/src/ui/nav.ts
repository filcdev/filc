import { permissions } from '@filcdev/kernel/contracts/permissions';
import { Bell, Newspaper } from 'lucide-react';

/** Sidebar section for the news admin pages. */
export const newsAdminNav = {
  id: 'communications',
  items: [
    {
      icon: Bell,
      permission: permissions.announcementsCreate,
      titleKey: 'announcements.title',
      url: '/admin/news/announcements',
    },
    {
      icon: Bell,
      permission: permissions.systemMessagesManage,
      titleKey: 'systemMessages.title',
      url: '/admin/news/system-messages',
    },
  ],
  labelKey: 'admin.communications',
  moduleId: 'news',
} as const;

/** Public navbar entry for the news panel. */
export const newsPublicNavItem = {
  icon: Newspaper,
  moduleId: 'news',
  titleKey: 'news.title',
  url: '/news',
} as const;
