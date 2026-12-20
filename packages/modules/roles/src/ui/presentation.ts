import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { ShieldCheck } from 'lucide-react';

/** The roles module's admin-card presentation metadata. */
export const rolesPresentation = {
  descriptionKey: 'modules.roles.description',
  icon: ShieldCheck,
  nameKey: 'modules.roles.name',
} as const satisfies ModulePresentation;
