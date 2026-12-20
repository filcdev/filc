import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { Bug } from 'lucide-react';

/** The bug-report module's admin-card presentation metadata. */
export const bugReportPresentation = {
  descriptionKey: 'modules.bug-report.description',
  icon: Bug,
  nameKey: 'modules.bug-report.name',
} as const satisfies ModulePresentation;
