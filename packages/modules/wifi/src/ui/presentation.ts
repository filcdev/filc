import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { Wifi } from 'lucide-react';

/** The wifi module's admin-card presentation metadata. */
export const wifiPresentation = {
  descriptionKey: 'modules.wifi.description',
  icon: Wifi,
  nameKey: 'modules.wifi.name',
} as const satisfies ModulePresentation;
