import { permissions } from '@filcdev/kernel/contracts/permissions';
import { Bug } from 'lucide-react';

/** Sidebar entry for the bug-report module's admin page. */
export const bugReportNavItem = {
  icon: Bug,
  moduleId: 'bug-report',
  permission: permissions.bugReportsRead,
  titleKey: 'admin.bugReports',
  url: '/admin/bug-reports',
} as const;
