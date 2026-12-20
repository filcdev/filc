import { permissions } from '@filcdev/kernel/contracts/permissions';
import { ArrowUpDown, MonitorSmartphone, Users, Wifi } from 'lucide-react';

/** Navbar entry for the self-service WiFi page. */
export const wifiSelfNavItem = {
  icon: Wifi,
  moduleId: 'wifi',
  titleKey: 'wifi.title',
  url: '/wifi',
} as const;

/** Sidebar section for the admin WiFi pages. */
export const wifiAdminNav = {
  id: 'wifi',
  items: [
    {
      icon: Wifi,
      permission: permissions.wifiRead,
      titleKey: 'wifiAdminDashboard.title',
      url: '/admin/wifi',
    },
    {
      icon: Users,
      permission: permissions.wifiRead,
      titleKey: 'wifiAdminUsers.title',
      url: '/admin/wifi/users',
    },
    {
      icon: MonitorSmartphone,
      permission: permissions.wifiRead,
      titleKey: 'wifiAdminNas.title',
      url: '/admin/wifi/nas',
    },
    {
      icon: ArrowUpDown,
      permission: permissions.wifiRead,
      titleKey: 'wifiAdminProfiles.title',
      url: '/admin/wifi/speed-profiles',
    },
  ],
  labelKey: 'admin.wifi',
  moduleId: 'wifi',
} as const;
