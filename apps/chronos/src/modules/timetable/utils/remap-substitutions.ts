import { and, eq, inArray, ne } from 'drizzle-orm';

import type { db } from '@/database';
import {
  lesson,
  lessonCohortMTM,
  substitutionLessonMTM,
} from '@/modules/timetable/schema';

type TxClient = Parameters<Parameters<typeof db.transaction>[0]>[0];

type LessonIdentity = {
  dayDefinitionId: string;
  id: string;
  periodId: string;
  periodsPerWeek: number;
  subjectId: string | null;
  teacherIds: string[] | null;
  termDefinitionId: string | null;
  weeksDefinitionId: string;
};

const lessonIdentitySelection = {
  dayDefinitionId: lesson.dayDefinitionId,
  id: lesson.id,
  periodId: lesson.periodId,
  periodsPerWeek: lesson.periodsPerWeek,
  subjectId: lesson.subjectId,
  teacherIds: lesson.teacherIds,
  termDefinitionId: lesson.termDefinitionId,
  weeksDefinitionId: lesson.weeksDefinitionId,
};

const sortedIds = (ids: string[] | null | undefined): string =>
  [...(ids ?? [])].sort().join(',');

const loadCohortIdsByLesson = async (
  tx: TxClient,
  lessonIds: string[]
): Promise<Map<string, string[]>> => {
  const result = new Map<string, string[]>();

  if (lessonIds.length === 0) {
    return result;
  }

  const rows = await tx
    .select({
      cohortId: lessonCohortMTM.cohortId,
      lessonId: lessonCohortMTM.lessonId,
    })
    .from(lessonCohortMTM)
    .where(inArray(lessonCohortMTM.lessonId, lessonIds));

  for (const row of rows) {
    const current = result.get(row.lessonId) ?? [];
    current.push(row.cohortId);
    result.set(row.lessonId, current);
  }

  return result;
};

const makeLessonIdentityKey = (
  value: LessonIdentity,
  cohortIds: string[]
): string =>
  [
    value.subjectId ?? '',
    value.dayDefinitionId,
    value.periodId,
    value.weeksDefinitionId,
    value.termDefinitionId ?? '',
    String(value.periodsPerWeek),
    sortedIds(value.teacherIds),
    sortedIds(cohortIds),
  ].join('|');

type SubstitutionLessonLink = {
  lessonId: string;
  substitutionId: string;
};

const buildTargetIdsByKey = (
  targetLessons: LessonIdentity[],
  cohortIdsByLesson: Map<string, string[]>
): Map<string, string[]> => {
  const targetIdsByKey = new Map<string, string[]>();

  for (const targetLesson of targetLessons) {
    const key = makeLessonIdentityKey(
      targetLesson,
      cohortIdsByLesson.get(targetLesson.id) ?? []
    );

    const current = targetIdsByKey.get(key) ?? [];
    current.push(targetLesson.id);
    targetIdsByKey.set(key, current);
  }

  return targetIdsByKey;
};

const matchSourceLessons = (
  sourceLessons: LessonIdentity[],
  targetIdsByKey: Map<string, string[]>,
  cohortIdsByLesson: Map<string, string[]>
): {
  targetBySourceId: Map<string, string>;
  unmatchedSourceLessonIds: string[];
} => {
  const targetBySourceId = new Map<string, string>();
  const unmatchedSourceLessonIds: string[] = [];

  for (const sourceLesson of sourceLessons) {
    const key = makeLessonIdentityKey(
      sourceLesson,
      cohortIdsByLesson.get(sourceLesson.id) ?? []
    );

    const candidates = targetIdsByKey.get(key) ?? [];

    if (candidates.length !== 1) {
      unmatchedSourceLessonIds.push(sourceLesson.id);
      continue;
    }

    const targetLessonId = candidates[0];

    if (targetLessonId) {
      targetBySourceId.set(sourceLesson.id, targetLessonId);
    }
  }

  return {
    targetBySourceId,
    unmatchedSourceLessonIds,
  };
};

const buildRemappedLinks = (
  sourceLinks: SubstitutionLessonLink[],
  targetBySourceId: Map<string, string>
): SubstitutionLessonLink[] =>
  sourceLinks.flatMap((link) => {
    const targetLessonId = targetBySourceId.get(link.lessonId);

    return targetLessonId
      ? [
          {
            lessonId: targetLessonId,
            substitutionId: link.substitutionId,
          },
        ]
      : [];
  });

/**
 * Re-link substitutions from a timetable that is about to be deleted to
 * logically equivalent lessons in another timetable.
 *
 * Classroom ids are intentionally excluded from the identity because a room
 * change is one of the common reasons for importing a new timetable.
 *
 * If a source lesson has no unique equivalent in the target timetable, no
 * changes are made and the caller can abort the timetable deletion.
 *
 * Known limit: the rewrite touches `substitution_lesson_mtm` only. A pending
 * `substitution`/`substitution_teacher` timer armed before the delete keeps the
 * payload it captured — stale lesson ids — and by the time it fires the old
 * timetable's cohort links are gone, so its audience resolves to nobody and the
 * notification is silently lost. Cancelling or re-dispatching those timers here
 * needs the substitution ids the caller would have to collect.
 */
export const remapSubstitutionLessonsToTimetable = async (
  tx: TxClient,
  sourceTimetableId: string,
  targetTimetableId: string
): Promise<{
  remappedLinks: number;
  unmatchedSourceLessonIds: string[];
}> => {
  const sourceLinks = await tx
    .select({
      lessonId: substitutionLessonMTM.lessonId,
      substitutionId: substitutionLessonMTM.substitutionId,
    })
    .from(substitutionLessonMTM)
    .innerJoin(lesson, eq(substitutionLessonMTM.lessonId, lesson.id))
    .where(
      and(
        eq(lesson.timetableId, sourceTimetableId),
        // A manual lesson has no equivalent in another timetable; its link is
        // dropped with the timetable rather than remapped.
        ne(lesson.origin, 'manual')
      )
    );

  if (sourceLinks.length === 0) {
    return {
      remappedLinks: 0,
      unmatchedSourceLessonIds: [],
    };
  }

  const sourceLessonIds = [
    ...new Set(sourceLinks.map((link) => link.lessonId)),
  ];

  const [sourceLessons, targetLessons] = await Promise.all([
    tx
      .select(lessonIdentitySelection)
      .from(lesson)
      .where(
        and(inArray(lesson.id, sourceLessonIds), ne(lesson.origin, 'manual'))
      ),
    tx
      .select(lessonIdentitySelection)
      .from(lesson)
      .where(eq(lesson.timetableId, targetTimetableId)),
  ]);

  const allLessonIds = [
    ...new Set([
      ...sourceLessons.map((item) => item.id),
      ...targetLessons.map((item) => item.id),
    ]),
  ];

  const cohortIdsByLesson = await loadCohortIdsByLesson(tx, allLessonIds);

  const targetIdsByKey = buildTargetIdsByKey(targetLessons, cohortIdsByLesson);

  const { targetBySourceId, unmatchedSourceLessonIds } = matchSourceLessons(
    sourceLessons,
    targetIdsByKey,
    cohortIdsByLesson
  );

  if (unmatchedSourceLessonIds.length > 0) {
    return {
      remappedLinks: 0,
      unmatchedSourceLessonIds,
    };
  }

  const newLinks = buildRemappedLinks(sourceLinks, targetBySourceId);

  if (newLinks.length > 0) {
    await tx
      .insert(substitutionLessonMTM)
      .values(newLinks)
      .onConflictDoNothing();

    await tx
      .delete(substitutionLessonMTM)
      .where(inArray(substitutionLessonMTM.lessonId, sourceLessonIds));
  }

  return {
    remappedLinks: newLinks.length,
    unmatchedSourceLessonIds: [],
  };
};
