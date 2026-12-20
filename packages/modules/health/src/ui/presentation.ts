import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { HeartPulse } from 'lucide-react';

/** The health module's admin-card presentation metadata. */
export const healthPresentation = {
  descriptionKey: 'modules.health.description',
  icon: HeartPulse,
  nameKey: 'modules.health.name',
} as const satisfies ModulePresentation;
