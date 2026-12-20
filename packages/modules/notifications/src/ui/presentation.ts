import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { Bell } from 'lucide-react';

/** The notifications module's admin-card presentation metadata. */
export const notificationsPresentation = {
  descriptionKey: 'modules.notifications.description',
  icon: Bell,
  nameKey: 'modules.notifications.name',
} as const satisfies ModulePresentation;
