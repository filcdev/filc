import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { Users } from 'lucide-react';

/** The users module's admin-card presentation metadata. */
export const usersPresentation = {
  descriptionKey: 'modules.users.description',
  icon: Users,
  nameKey: 'modules.users.name',
} as const satisfies ModulePresentation;
