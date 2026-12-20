import { db } from '@filcdev/kernel/db';
import {
  building,
  classroom,
  classroomType,
} from '@filcdev/module-school/public';
import { and, asc, eq, getTableColumns } from 'drizzle-orm';

import { navigatorBase } from '../base';
import {
  navigatorCorridor,
  navigatorLift,
  navigatorStair,
} from '../server/schema';

export const graphRoute = navigatorBase.graph.handler(async () => {
  const [buildings, classroomTypes, classrooms, corridors, lifts, stairs] =
    await Promise.all([
      db
        .select()
        .from(building)
        .where(eq(building.mapped, true))
        .orderBy(asc(building.name)),
      db.select().from(classroomType).orderBy(asc(classroomType.name)),
      // Rooms and structures only reach the graph through a placed building.
      db
        .select({ ...getTableColumns(classroom) })
        .from(classroom)
        .innerJoin(building, eq(classroom.building_id, building.id))
        .where(and(eq(classroom.mapped, true), eq(building.mapped, true)))
        .orderBy(asc(classroom.name)),
      db
        .select({ ...getTableColumns(navigatorCorridor) })
        .from(navigatorCorridor)
        .innerJoin(building, eq(navigatorCorridor.building_id, building.id))
        .where(eq(building.mapped, true))
        .orderBy(asc(navigatorCorridor.name)),
      db
        .select({ ...getTableColumns(navigatorLift) })
        .from(navigatorLift)
        .innerJoin(building, eq(navigatorLift.building_id, building.id))
        .where(eq(building.mapped, true))
        .orderBy(asc(navigatorLift.name)),
      db
        .select({ ...getTableColumns(navigatorStair) })
        .from(navigatorStair)
        .innerJoin(building, eq(navigatorStair.building_id, building.id))
        .where(eq(building.mapped, true))
        .orderBy(asc(navigatorStair.name)),
    ]);

  return {
    buildings,
    classroom_types: classroomTypes,
    // Passed through as stored: a room the timetable imported carries a null
    // `type_id`/`capacity` until an admin places it, and the output schema
    // above is shaped to accept exactly that.
    classrooms,
    corridors,
    lifts,
    stairs,
  };
});
