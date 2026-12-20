import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { Blocks } from 'lucide-react';

/** The modules module's admin-card presentation metadata. */
export const modulesPresentation = {
  descriptionKey: 'modules.modules.description',
  icon: Blocks,
  nameKey: 'modules.modules.name',
} as const satisfies ModulePresentation;
