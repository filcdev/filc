import { permissions } from '@filcdev/kernel/contracts/permissions';
import {
  ArrowRightLeft,
  Book,
  Calendar,
  List,
  RefreshCw,
  UserRound,
} from 'lucide-react';

/** Sidebar section for the timetable admin pages. */
export const timetableAdminNav = {
  id: 'timetable',
  items: [
    {
      icon: List,
      permission: permissions.importTimetable,
      titleKey: 'timetable.manage',
      url: '/admin/timetable/manage',
    },
    {
      icon: RefreshCw,
      permission: permissions.substitutionCreate,
      titleKey: 'substitution.title',
      url: '/admin/timetable/substitutions',
    },
    {
      icon: ArrowRightLeft,
      permission: permissions.movedLessonCreate,
      titleKey: 'movedLesson.title',
      url: '/admin/timetable/moved-lessons',
    },
    {
      icon: UserRound,
      permission: permissions.teacherManage,
      titleKey: 'teachers.title',
      url: '/admin/timetable/teachers',
    },
  ],
  labelKey: 'admin.timetable',
  moduleId: 'timetable',
} as const;

/** Public navbar entries for the timetable and substitutions pages. */
export const timetablePublicNavItems = [
  { icon: Calendar, moduleId: 'timetable', titleKey: 'schedule', url: '/' },
  {
    icon: Book,
    moduleId: 'timetable',
    titleKey: 'substitutions',
    url: '/subs',
  },
] as const;
