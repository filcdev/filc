import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { Monitor } from 'lucide-react';

/** The kiosk module's admin-card presentation metadata. */
export const kioskPresentation = {
  descriptionKey: 'modules.kiosk.description',
  icon: Monitor,
  nameKey: 'modules.kiosk.name',
} as const satisfies ModulePresentation;
