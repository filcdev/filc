import { db } from '@filcdev/kernel/db';
import { cohort } from '@filcdev/module-school/public';
import { eq, sql } from 'drizzle-orm';

import { lesson, movedLesson } from '../server/schema';

export type ClassroomTimetableReference =
  'movedLesson' | 'lesson' | 'cohort' | null;

/**
 * Which timetable-owned row still references a classroom, in the same order the
 * Navigator delete guard checks them. Used to refuse deleting a room the
 * timetable or a class still points at.
 */
export async function findClassroomTimetableReference(
  classroomId: string
): Promise<ClassroomTimetableReference> {
  const [moved, scheduled, registered] = await Promise.all([
    db
      .select({ id: movedLesson.id })
      .from(movedLesson)
      .where(eq(movedLesson.room, classroomId))
      .limit(1),
    db
      .select({ id: lesson.id })
      .from(lesson)
      .where(sql`${classroomId} = ANY(${lesson.classroomIds})`)
      .limit(1),
    db
      .select({ id: cohort.id })
      .from(cohort)
      .where(sql`${classroomId} = ANY(${cohort.classroomIds})`)
      .limit(1),
  ]);

  if (moved.length > 0) {
    return 'movedLesson';
  }
  if (scheduled.length > 0) {
    return 'lesson';
  }
  if (registered.length > 0) {
    return 'cohort';
  }
  return null;
}
