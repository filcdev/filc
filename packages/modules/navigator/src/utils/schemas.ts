import {
  building,
  classroom,
  classroomType,
} from '@filcdev/module-school/public';
import { createSelectSchema } from 'drizzle-zod';

import {
  navigatorCorridor,
  navigatorLift,
  navigatorStair,
  navigatorTranslation,
} from '../server/schema';

/** Row schemas derived from the tables, so the docs always match the wire. */
export const buildingSelectSchema = createSelectSchema(building);
export const classroomSelectSchema = createSelectSchema(classroom);
export const classroomTypeSelectSchema = createSelectSchema(classroomType);
export const corridorSelectSchema = createSelectSchema(navigatorCorridor);
export const liftSelectSchema = createSelectSchema(navigatorLift);
export const stairSelectSchema = createSelectSchema(navigatorStair);
export const translationSelectSchema = createSelectSchema(navigatorTranslation);
