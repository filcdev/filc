import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { ScrollText } from 'lucide-react';

/** The activity-log module's admin-card presentation metadata. */
export const activityLogPresentation = {
  descriptionKey: 'modules.activity-log.description',
  icon: ScrollText,
  nameKey: 'modules.activity-log.name',
} as const satisfies ModulePresentation;
