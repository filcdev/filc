import type { ModulePresentation } from '@filcdev/iris-runtime/module-presentation';
import { Newspaper } from 'lucide-react';

/** The news module's admin-card presentation metadata. */
export const newsPresentation = {
  descriptionKey: 'modules.news.description',
  icon: Newspaper,
  nameKey: 'modules.news.name',
} as const satisfies ModulePresentation;
