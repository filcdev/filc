import { permissions } from '@filcdev/kernel/contracts/permissions';
import { MonitorSmartphone } from 'lucide-react';

/** Sidebar entry for the kiosk module's admin page. */
export const kioskNavItem = {
  icon: MonitorSmartphone,
  moduleId: 'kiosk',
  permission: permissions.kiosksManage,
  titleKey: 'kiosk.title',
  url: '/admin/kiosks',
} as const;
