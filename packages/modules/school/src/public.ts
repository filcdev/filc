import { db } from '@filcdev/kernel/db';
import { exists, inArray, type SQL, sql, type SQLWrapper } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';

import {
  building,
  classroom,
  classroomType,
  cohort,
  teacher,
} from './server/schema';

export { registerSchoolAuthHooks } from './auth-hooks';
export {
  building,
  classroom,
  classroomType,
  cohort,
  cohortGroup,
  teacher,
} from './server/schema';

const findMissingIds = async (
  table: PgTable,
  column: PgColumn,
  ids: string[]
): Promise<string[]> => {
  if (ids.length === 0) {
    return [];
  }
  const rows = await db
    .select({ id: column })
    .from(table)
    .where(inArray(column, ids));
  const found = new Set(rows.map((row) => String(row.id)));
  return ids.filter((id) => !found.has(id));
};

/** Ids that do not resolve to a cohort row, in the caller's order. */
export const findMissingCohortIds = (cohortIds: string[]) =>
  findMissingIds(cohort, cohort.id, cohortIds);

/** Ids that do not resolve to a classroom row, in the caller's order. */
export const findMissingClassroomIds = (classroomIds: string[]) =>
  findMissingIds(classroom, classroom.id, classroomIds);

/** Ids that do not resolve to a teacher row, in the caller's order. */
export const findMissingTeacherIds = (teacherIds: string[]) =>
  findMissingIds(teacher, teacher.id, teacherIds);

/** Ids that do not resolve to a building row, in the caller's order. */
export const findMissingBuildingIds = (buildingIds: string[]) =>
  findMissingIds(building, building.id, buildingIds);

/** Ids that do not resolve to a classroom type row, in the caller's order. */
export const findMissingClassroomTypeIds = (classroomTypeIds: string[]) =>
  findMissingIds(classroomType, classroomType.id, classroomTypeIds);

/**
 * The one definition of "this account is linked to a teacher row":
 * `teacher.user_id = <userId>`. `userId` is either a bound value or a column of
 * the query embedding the predicate, which is what lets callers ask the
 * question inside their own select.
 */
function teacherLink(userId: string | SQLWrapper): SQL {
  return sql`${teacher.userId} = ${userId}`;
}

/**
 * `EXISTS (select id from teacher where teacher.user_id = <userId>)`: the
 * teacher-existence predicate as a selectable fragment, built with Drizzle's
 * `exists` over the shared `teacherLink` predicate. The notification engine
 * puts it beside the recipient's preferences so a role-aware default still
 * costs one query per recipient instead of two.
 */
export function linkedTeacherExists(userId: string | SQLWrapper): SQL<boolean> {
  // drizzle-orm 0.45 types `exists` as an untyped `SQL`; the predicate is only
  // ever read as a boolean, so the decoder is asserted here.
  return exists(
    db.select({ id: teacher.id }).from(teacher).where(teacherLink(userId))
  ) as SQL<boolean>;
}

/**
 * Whether the user is linked to a teacher row, from the shared predicate: the
 * answer that makes a teacher's channel defaults differ from everyone else's.
 */
export async function isTeacherUser(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: teacher.id })
    .from(teacher)
    .where(teacherLink(userId))
    .limit(1);
  return row !== undefined;
}
