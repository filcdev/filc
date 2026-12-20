import { db } from '@filcdev/kernel/db';
import {
  type AudienceUser,
  resolveAudienceByCohortIds,
} from '@filcdev/module-notifications/public';
import { inArray } from 'drizzle-orm';

import { lessonCohortMTM } from '../server/schema';

/**
 * The student audience of a lesson change: the cohorts linked through the
 * affected lessons plus any manually named cohorts, with teacher-linked
 * accounts excluded (they get the teacher-specific variants instead).
 */
export async function resolveAudienceForLessonChange(
  payload: unknown
): Promise<AudienceUser[]> {
  const p = payload as { lessonIds?: string[]; cohortIds?: string[] };
  const lessonIds = p.lessonIds ?? [];
  const manualCohortIds = p.cohortIds ?? [];

  if (lessonIds.length === 0 && manualCohortIds.length === 0) {
    return [];
  }

  const lessonCohorts = lessonIds.length
    ? await db
        .select({ cohortId: lessonCohortMTM.cohortId })
        .from(lessonCohortMTM)
        .where(inArray(lessonCohortMTM.lessonId, lessonIds))
    : [];

  const cohortIds = [
    ...new Set([...lessonCohorts.map((c) => c.cohortId), ...manualCohortIds]),
  ];

  if (cohortIds.length === 0) {
    return [];
  }

  return resolveAudienceByCohortIds(cohortIds, { excludeTeachers: true });
}
