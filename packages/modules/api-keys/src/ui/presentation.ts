import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { KeyRound } from 'lucide-react';

/** The api-keys module's admin-card presentation metadata. */
export const apiKeysPresentation = {
  descriptionKey: 'modules.api-keys.description',
  icon: KeyRound,
  nameKey: 'modules.api-keys.name',
} as const satisfies ModulePresentation;
