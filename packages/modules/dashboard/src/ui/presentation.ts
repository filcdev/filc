import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { LayoutDashboard } from 'lucide-react';

/** The dashboard module's admin-card presentation metadata. */
export const dashboardPresentation = {
  descriptionKey: 'modules.dashboard.description',
  icon: LayoutDashboard,
  nameKey: 'modules.dashboard.name',
} as const satisfies ModulePresentation;
