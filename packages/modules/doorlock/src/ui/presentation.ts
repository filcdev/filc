import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { DoorClosed } from 'lucide-react';

/** The doorlock module's admin-card presentation metadata. */
export const doorlockPresentation = {
  descriptionKey: 'modules.doorlock.description',
  icon: DoorClosed,
  nameKey: 'modules.doorlock.name',
} as const satisfies ModulePresentation;
