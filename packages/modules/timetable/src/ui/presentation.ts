import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { CalendarDays } from 'lucide-react';

/** The timetable module's admin-card presentation metadata. */
export const timetablePresentation = {
  descriptionKey: 'modules.timetable.description',
  icon: CalendarDays,
  nameKey: 'modules.timetable.name',
} as const satisfies ModulePresentation;
