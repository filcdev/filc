import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { School } from 'lucide-react';

/** The school module's admin-card presentation metadata. */
export const schoolPresentation = {
  descriptionKey: 'modules.school.description',
  icon: School,
  nameKey: 'modules.school.name',
} as const satisfies ModulePresentation;
