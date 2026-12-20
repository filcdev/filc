import type { IrisModuleNav } from '@filcdev/iris-runtime/navigation';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { ArrowUpDown, MonitorSmartphone, Users, Wifi } from 'lucide-react';

/** Public navbar item and sidebar section for the wifi module. */
export const moduleNav = {
  adminSections: [
    {
      id: 'wifi',
      items: [
        {
          icon: Wifi,
          moduleId: 'wifi',
          order: 10,
          permission: permissions.wifiRead,
          titleKey: 'wifiAdminDashboard.title',
          url: '/admin/wifi',
        },
        {
          icon: Users,
          moduleId: 'wifi',
          order: 20,
          permission: permissions.wifiRead,
          titleKey: 'wifiAdminUsers.title',
          url: '/admin/wifi/users',
        },
        {
          icon: MonitorSmartphone,
          moduleId: 'wifi',
          order: 30,
          permission: permissions.wifiRead,
          titleKey: 'wifiAdminNas.title',
          url: '/admin/wifi/nas',
        },
        {
          icon: ArrowUpDown,
          moduleId: 'wifi',
          order: 40,
          permission: permissions.wifiRead,
          titleKey: 'wifiAdminProfiles.title',
          url: '/admin/wifi/speed-profiles',
        },
      ],
      labelKey: 'admin.wifi',
      moduleId: 'wifi',
      order: 90,
    },
  ],
  navbarItems: [
    {
      icon: Wifi,
      moduleId: 'wifi',
      order: 40,
      titleKey: 'wifi.title',
      url: '/wifi',
    },
  ],
} as const satisfies IrisModuleNav;
