import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { Map } from 'lucide-react';

/** The navigator module's admin-card presentation metadata. */
export const navigatorPresentation = {
  descriptionKey: 'modules.navigator.description',
  icon: Map,
  nameKey: 'modules.navigator.name',
} as const satisfies ModulePresentation;
