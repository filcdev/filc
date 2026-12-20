import type {
  DayDefinition,
  EnrichedLesson,
  MovedLessonItem,
  Period,
} from '@/hooks/moved-lessons';
import type { SubstitutionItem } from '@/hooks/substitutions';
import { getDayOrder } from '@/utils/date-locale';

function extractFromMovedLessons(
  movedLessons: MovedLessonItem[],
  periodMap: Map<string, Period>,
  dayMap: Map<string, DayDefinition>
) {
  for (const ml of movedLessons) {
    if (ml.period) {
      periodMap.set(ml.period.id, ml.period);
    }
    if (ml.dayDefinition) {
      dayMap.set(ml.dayDefinition.id, ml.dayDefinition);
    }
  }
}

/**
 * Register the period and day of every substitution lesson. The lessons
 * themselves are not offered by the picker: a substitution may belong to a
 * retired timetable, and only the active timetable's lessons may be moved.
 */
function extractFromSubstitutions(
  subs: SubstitutionItem[],
  periodMap: Map<string, Period>,
  dayMap: Map<string, DayDefinition>
) {
  for (const sub of subs) {
    for (const lesson of sub.lessons) {
      if (!lesson) {
        continue;
      }
      registerLessonSchedule(lesson, periodMap, dayMap);
    }
  }
}

/** Register a lesson's own period and day in the reference maps. */
function registerLessonSchedule(
  lesson: EnrichedLesson,
  periodMap: Map<string, Period>,
  dayMap: Map<string, DayDefinition>
) {
  if (lesson.period) {
    periodMap.set(lesson.period.id, lesson.period);
  }
  if (lesson.day) {
    dayMap.set(lesson.day.id, {
      days: [],
      id: lesson.day.id,
      name: lesson.day.name,
      short: lesson.day.short,
    });
  }
}

// Also extract periods from cohort lessons. This is the only source of
// selectable lessons: `getForCohort` without a timetable id answers the active
// timetable, which is exactly what the save-side validation accepts. Manual
// lessons are substitution-only covers, never moved-lesson sources.
function extractFromCohortLessons(
  cohortLessonsLists: Array<{ lessons: EnrichedLesson[] }>,
  periodMap: Map<string, Period>,
  dayMap: Map<string, DayDefinition>,
  lessonMap: Map<string, EnrichedLesson>
) {
  for (const cohortLessons of cohortLessonsLists) {
    for (const lesson of cohortLessons.lessons) {
      if (!lesson || lesson.origin === 'manual') {
        continue;
      }
      lessonMap.set(lesson.id, lesson);
      registerLessonSchedule(lesson, periodMap, dayMap);
    }
  }
}

// Also register the periods and days of lessons that earlier moves linked.
// Their timetables may be retired, so they only feed the reference maps.
function extractFromMovedLessonLessons(
  movedLessons: MovedLessonItem[],
  periodMap: Map<string, Period>,
  dayMap: Map<string, DayDefinition>
) {
  for (const ml of movedLessons) {
    for (const lesson of ml.lessons) {
      registerLessonSchedule(lesson, periodMap, dayMap);
    }
  }
}

/**
 * Build the day/period reference data and the pool of selectable lessons. Only
 * the active timetable's cohort lessons are selectable; substitutions and
 * earlier moves contribute their schedule (a move may still show the day and
 * period of lessons it no longer offers).
 */
export function extractReferenceData(
  movedLessons: MovedLessonItem[],
  subs: SubstitutionItem[],
  cohortLessonsLists: Array<{ lessons: EnrichedLesson[] }>
) {
  const periodMap = new Map<string, Period>();
  const dayMap = new Map<string, DayDefinition>();
  const lessonMap = new Map<string, EnrichedLesson>();

  extractFromMovedLessons(movedLessons, periodMap, dayMap);
  extractFromSubstitutions(subs, periodMap, dayMap);
  extractFromCohortLessons(cohortLessonsLists, periodMap, dayMap, lessonMap);
  extractFromMovedLessonLessons(movedLessons, periodMap, dayMap);

  return {
    allLessons: Array.from(lessonMap.values()),
    days: Array.from(dayMap.values()).sort(
      (a, b) => getDayOrder(a.name, a.short) - getDayOrder(b.name, b.short)
    ),
    periods: Array.from(periodMap.values()).sort((a, b) => a.period - b.period),
  };
}

/**
 * The pool the picker reads: the active timetable's lessons, plus the edited
 * move's own lessons so an existing move can still show what it links (it may
 * belong to a retired timetable). De-duplicated by lesson id.
 */
export function includeEditedMoveLessons(
  allLessons: EnrichedLesson[],
  item?: MovedLessonItem | null
): EnrichedLesson[] {
  if (!item) {
    return allLessons;
  }

  const merged = new Map(allLessons.map((lesson) => [lesson.id, lesson]));
  for (const lesson of item.lessons) {
    if (!merged.has(lesson.id)) {
      merged.set(lesson.id, lesson);
    }
  }
  return Array.from(merged.values());
}
