import { permissions } from '@filcdev/kernel/contracts/permissions';
import {
  ArrowUpDown,
  Building2,
  DoorOpen,
  Eye,
  Languages,
  Layers,
  LayoutDashboard,
  Palette,
  Route,
} from 'lucide-react';

/** Sidebar section for the navigator module's admin pages. */
export const navigatorAdminNav = {
  id: 'navigator',
  items: [
    {
      icon: LayoutDashboard,
      permission: permissions.navigatorManage,
      titleKey: 'navigator.overview.title',
      url: '/admin/navigator',
    },
    {
      icon: Building2,
      permission: permissions.navigatorManage,
      titleKey: 'navigator.buildings.title',
      url: '/admin/navigator/buildings',
    },
    {
      icon: Palette,
      permission: permissions.navigatorManage,
      titleKey: 'navigator.classroomTypes.title',
      url: '/admin/navigator/classroom-types',
    },
    {
      icon: DoorOpen,
      permission: permissions.navigatorManage,
      titleKey: 'navigator.classrooms.title',
      url: '/admin/navigator/classrooms',
    },
    {
      icon: Route,
      permission: permissions.navigatorManage,
      titleKey: 'navigator.corridors.title',
      url: '/admin/navigator/corridors',
    },
    {
      icon: ArrowUpDown,
      permission: permissions.navigatorManage,
      titleKey: 'navigator.lifts.title',
      url: '/admin/navigator/lifts',
    },
    {
      icon: Layers,
      permission: permissions.navigatorManage,
      titleKey: 'navigator.stairs.title',
      url: '/admin/navigator/stairs',
    },
    {
      icon: Languages,
      permission: permissions.navigatorManage,
      titleKey: 'navigator.translations.title',
      url: '/admin/navigator/translations',
    },
    {
      icon: Eye,
      permission: permissions.navigatorManage,
      titleKey: 'navigator.preview.title',
      url: '/admin/navigator/preview',
    },
  ],
  labelKey: 'admin.navigator',
  moduleId: 'navigator',
} as const;
