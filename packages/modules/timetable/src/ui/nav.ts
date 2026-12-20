import type { IrisModuleNav } from '@filcdev/iris-runtime/navigation';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import {
  ArrowRightLeft,
  Book,
  Calendar,
  List,
  RefreshCw,
  UserRound,
} from 'lucide-react';

/** Sidebar section and public navbar items for the timetable module. */
export const moduleNav = {
  adminSections: [
    {
      id: 'timetable',
      items: [
        {
          icon: List,
          moduleId: 'timetable',
          order: 10,
          permission: permissions.importTimetable,
          titleKey: 'timetable.manage',
          url: '/admin/timetable/manage',
        },
        {
          icon: RefreshCw,
          moduleId: 'timetable',
          order: 20,
          permission: permissions.substitutionCreate,
          titleKey: 'substitution.title',
          url: '/admin/timetable/substitutions',
        },
        {
          icon: ArrowRightLeft,
          moduleId: 'timetable',
          order: 30,
          permission: permissions.movedLessonCreate,
          titleKey: 'movedLesson.title',
          url: '/admin/timetable/moved-lessons',
        },
        {
          icon: UserRound,
          moduleId: 'timetable',
          order: 40,
          permission: permissions.teacherManage,
          titleKey: 'teachers.title',
          url: '/admin/timetable/teachers',
        },
      ],
      labelKey: 'admin.timetable',
      moduleId: 'timetable',
      order: 20,
    },
  ],
  navbarItems: [
    {
      icon: Calendar,
      moduleId: 'timetable',
      order: 10,
      titleKey: 'schedule',
      url: '/',
    },
    {
      icon: Book,
      moduleId: 'timetable',
      order: 20,
      titleKey: 'substitutions',
      url: '/subs',
    },
  ],
} as const satisfies IrisModuleNav;
