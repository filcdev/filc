import type { ModuleManifest } from '@filcdev/kernel/module';

/** The bug report intake and admin triage module. */
export const bugReportModule = {
  dependsOn: [],
  id: 'bug-report',
  required: false,
  routeKeys: ['bugReport'],
} as const satisfies ModuleManifest;
