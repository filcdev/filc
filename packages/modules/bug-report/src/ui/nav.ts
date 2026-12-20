import type { IrisModuleNav } from '@filcdev/iris-runtime/navigation';
import { permissions } from '@filcdev/kernel/contracts/permissions';
import { Bug } from 'lucide-react';

const loadBugReportDialog = () =>
  import('./bug-report-dialog').then((module) => ({
    default: module.BugReportDialog,
  }));

/** Admin navigation and navbar dialog contribution for the bug-report module. */
export const moduleNav = {
  adminSections: [
    {
      id: 'management',
      items: [
        {
          icon: Bug,
          moduleId: 'bug-report',
          order: 40,
          permission: permissions.bugReportsRead,
          titleKey: 'admin.bugReports',
          url: '/admin/bug-reports',
        },
      ],
      labelKey: 'admin.management',
      order: 50,
    },
  ],
  navbarActions: [
    {
      id: 'bug-report',
      load: loadBugReportDialog,
      order: 20,
      signedInOnly: true,
    },
  ],
} as const satisfies IrisModuleNav;
