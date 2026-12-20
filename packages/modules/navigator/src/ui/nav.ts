import type { IrisModuleNav } from '@filcdev/iris-runtime/navigation';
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
export const moduleNav = {
  adminSections: [
    {
      id: 'navigator',
      items: [
        {
          icon: LayoutDashboard,
          moduleId: 'navigator',
          order: 10,
          permission: permissions.navigatorManage,
          titleKey: 'navigator.overview.title',
          url: '/admin/navigator',
        },
        {
          icon: Building2,
          moduleId: 'navigator',
          order: 20,
          permission: permissions.navigatorManage,
          titleKey: 'navigator.buildings.title',
          url: '/admin/navigator/buildings',
        },
        {
          icon: Palette,
          moduleId: 'navigator',
          order: 30,
          permission: permissions.navigatorManage,
          titleKey: 'navigator.classroomTypes.title',
          url: '/admin/navigator/classroom-types',
        },
        {
          icon: DoorOpen,
          moduleId: 'navigator',
          order: 40,
          permission: permissions.navigatorManage,
          titleKey: 'navigator.classrooms.title',
          url: '/admin/navigator/classrooms',
        },
        {
          icon: Route,
          moduleId: 'navigator',
          order: 50,
          permission: permissions.navigatorManage,
          titleKey: 'navigator.corridors.title',
          url: '/admin/navigator/corridors',
        },
        {
          icon: ArrowUpDown,
          moduleId: 'navigator',
          order: 60,
          permission: permissions.navigatorManage,
          titleKey: 'navigator.lifts.title',
          url: '/admin/navigator/lifts',
        },
        {
          icon: Layers,
          moduleId: 'navigator',
          order: 70,
          permission: permissions.navigatorManage,
          titleKey: 'navigator.stairs.title',
          url: '/admin/navigator/stairs',
        },
        {
          icon: Languages,
          moduleId: 'navigator',
          order: 80,
          permission: permissions.navigatorManage,
          titleKey: 'navigator.translations.title',
          url: '/admin/navigator/translations',
        },
        {
          icon: Eye,
          moduleId: 'navigator',
          order: 90,
          permission: permissions.navigatorManage,
          titleKey: 'navigator.preview.title',
          url: '/admin/navigator/preview',
        },
      ],
      labelKey: 'admin.navigator',
      moduleId: 'navigator',
      order: 70,
    },
  ],
} as const satisfies IrisModuleNav;
