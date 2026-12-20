import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { Palette } from 'lucide-react';

/** The theme module's admin-card presentation metadata. */
export const themePresentation = {
  descriptionKey: 'modules.theme.description',
  icon: Palette,
  nameKey: 'modules.theme.name',
} as const satisfies ModulePresentation;
