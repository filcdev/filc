import {
  formatIsoDateOnly,
  formatShortWeekday,
  getLocalizedWeekdayName,
} from '@filcdev/iris-runtime/date-locale';
import type { Translate } from '@filcdev/iris-runtime/i18n';

import type { MovedLessonItem } from './hooks/moved-lessons';
import type { SubstitutionItem } from './hooks/substitutions';
import type { FilterType, LessonItem } from './types';

export type LessonOverlayTone = 'cancelled' | 'substitution' | 'moved';

/**
 * One timetable change on the concrete date it applies to. Labels are
 * translated once by the page data hook so every renderer gets plain strings.
 */
export type LessonOverlay = {
  /** Localized short weekday, so a week's worth of changes stays unambiguous. */
  day: string;
  /** Full line for the hover popover. */
  detail: string;
  /** Source substitution/moved-lesson id; also a stable React key. */
  id: string;
  /** Compact label that fits a split grid card. */
  label: string;
  tone: LessonOverlayTone;
};

/** Timetable changes keyed by the id of the affected lesson. */
export type LessonOverlayLookup = Map<string, LessonOverlay[]>;

/** Moved lessons use the theme's warning colour. */
export const MOVED_OVERLAY_BADGE_CLASS =
  'bg-warning px-1 text-warning-foreground';
export const MOVED_OVERLAY_RING_CLASS = 'ring-warning/60';
export const MOVED_OVERLAY_SOFT_CLASS = 'bg-warning/15';

export const overlayTextClass = (tone: LessonOverlayTone): string => {
  if (tone === 'cancelled') {
    return 'text-destructive';
  }
  if (tone === 'moved') {
    return 'text-warning';
  }
  return 'text-primary';
};

/** Cancellations outrank substitutions, which outrank plain moves. */
export const dominantOverlayTone = (
  overlays?: LessonOverlay[]
): LessonOverlayTone | undefined => {
  if (!overlays?.length) {
    return undefined;
  }
  if (overlays.some((overlay) => overlay.tone === 'cancelled')) {
    return 'cancelled';
  }
  if (overlays.some((overlay) => overlay.tone === 'substitution')) {
    return 'substitution';
  }
  return 'moved';
};

/**
 * Every date of the week containing `date`, Monday first, as local
 * `YYYY-MM-DD` keys. All seven days, not Monday–Friday: a timetable may teach
 * on Saturday and the API does not say which days it uses.
 */
export function getSchoolWeekDates(date: Date): Set<string> {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));

  const dates = new Set<string>();
  for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
    const day = new Date(monday);
    day.setDate(monday.getDate() + dayOffset);
    dates.add(formatIsoDateOnly(day));
  }
  return dates;
}

const formatChangeDay = (date: Date, language: string | undefined): string =>
  formatShortWeekday(date, language);

/** Where the lesson actually takes place: weekday, period and target room. */
function formatMoveTarget(
  item: MovedLessonItem,
  language: string | undefined,
  t: Translate
): string {
  const day = item.dayDefinition
    ? getLocalizedWeekdayName(
        item.dayDefinition.name,
        item.dayDefinition.short,
        language,
        'short'
      )
    : '';
  const period = item.period
    ? `${item.period.period}. ${t('substitution.period')}`
    : '';
  const room = item.classroom
    ? item.classroom.short || item.classroom.name || ''
    : '';

  return [day, period, room].filter(Boolean).join(' ');
}

const isInWeek = (date: Date, weekDates: ReadonlySet<string>): boolean =>
  weekDates.has(formatIsoDateOnly(date));

function substitutionOverlay(
  item: SubstitutionItem,
  language: string | undefined,
  t: Translate
): LessonOverlay {
  const cancelled = item.teacher === null;
  const fullName = item.teacher
    ? [item.teacher.firstName, item.teacher.lastName].filter(Boolean).join(' ')
    : '';
  const name = item.teacher?.short || fullName || t('unknown');

  return {
    day: formatChangeDay(item.substitution.date, language),
    detail: cancelled
      ? t('substitution.cancelled')
      : t('timetable.substitutedBy', { name }),
    id: item.substitution.id,
    label: cancelled ? t('substitution.cancelled') : `→ ${name}`,
    tone: cancelled ? 'cancelled' : 'substitution',
  };
}

function movedLessonOverlay(
  item: MovedLessonItem,
  language: string | undefined,
  t: Translate
): LessonOverlay {
  const target = formatMoveTarget(item, language, t);

  return {
    day: formatChangeDay(item.movedLesson.date, language),
    detail: target
      ? t('timetable.movedTo', { target })
      : t('movedLesson.moved'),
    id: item.movedLesson.id,
    label: target ? `→ ${target}` : t('movedLesson.moved'),
    tone: 'moved',
  };
}

/** Original weekday, period and rooms of a move, for the target-room card. */
function formatMoveSource(
  item: MovedLessonItem,
  language: string | undefined,
  t: Translate
): string {
  const source = item.lessons.find((lesson) => lesson !== null) ?? null;
  const day = source?.day
    ? getLocalizedWeekdayName(
        source.day.name,
        source.day.short,
        language,
        'short'
      )
    : '';
  const period = source?.period
    ? `${source.period.period}. ${t('substitution.period')}`
    : '';
  const rooms = new Set<string>();
  for (const lesson of item.lessons) {
    if (lesson) {
      for (const room of lesson.classrooms) {
        rooms.add(room.short || room.name);
      }
    }
  }
  if (item.manual?.sourceRoom) {
    rooms.add(item.manual.sourceRoom.short || item.manual.sourceRoom.name);
  }

  return [day, period, Array.from(rooms).filter(Boolean).join(', ')]
    .filter(Boolean)
    .join(' ');
}

/** The overlay hung on a card rendered at a move's *target* slot. */
function movedInOverlay(
  item: MovedLessonItem,
  language: string | undefined,
  t: Translate
): LessonOverlay {
  const source = formatMoveSource(item, language, t);

  return {
    day: formatChangeDay(item.movedLesson.date, language),
    detail: source
      ? t('timetable.movedHereFrom', { target: source })
      : t('movedLesson.moved'),
    id: item.movedLesson.id,
    label: t('movedLesson.moved'),
    tone: 'moved',
  };
}

function addForLessons(
  lookup: LessonOverlayLookup,
  lessons: readonly { id: string }[],
  overlay: LessonOverlay
): void {
  for (const lesson of lessons) {
    const existing = lookup.get(lesson.id);
    if (existing) {
      existing.push(overlay);
      continue;
    }
    lookup.set(lesson.id, [overlay]);
  }
}

/**
 * Whether a change belongs to the timetable on screen: at least one of its
 * linked or manual cohorts is part of that timetable. A change that does not
 * (a substitute teaching another timetable on the same day) must not inject a
 * card into this grid.
 */
const belongsToTimetable = (
  lessons: readonly LessonItem[],
  manual: MovedLessonItem['manual'],
  timetableCohortIds: ReadonlySet<string>
): boolean => {
  if (timetableCohortIds.size === 0) {
    return true;
  }
  const cohorts = [
    ...lessons.flatMap((lesson) => lesson.cohorts),
    ...(manual?.cohorts ?? []),
  ];
  return cohorts.some((cohort) => timetableCohortIds.has(cohort.id));
};

/**
 * Build the lookup for the school week containing the selected date. Both
 * public lists carry the same enriched lessons as the timetable endpoints, so
 * the lesson id is the exact join key — no backend change is needed.
 */
export function buildLessonOverlayLookup(
  substitutions: SubstitutionItem[] | undefined,
  movedLessons: MovedLessonItem[] | undefined,
  weekDates: ReadonlySet<string>,
  language: string | undefined,
  t: Translate
): LessonOverlayLookup {
  const lookup: LessonOverlayLookup = new Map();

  for (const item of substitutions ?? []) {
    if (isInWeek(item.substitution.date, weekDates)) {
      addForLessons(
        lookup,
        item.lessons,
        substitutionOverlay(item, language, t)
      );
    }
  }

  for (const item of movedLessons ?? []) {
    if (isInWeek(item.movedLesson.date, weekDates)) {
      addForLessons(
        lookup,
        item.lessons,
        movedLessonOverlay(item, language, t)
      );
    }
  }

  return lookup;
}

type OverlayExtrasParams = {
  activeFilter: FilterType;
  activeSelectionId: string | null;
  language: string | undefined;
  movedLessons?: MovedLessonItem[];
  substitutions?: SubstitutionItem[];
  t: Translate;
  timetableCohortIds: ReadonlySet<string>;
  weekDates: ReadonlySet<string>;
};

type OverlayExtras = {
  lessons: LessonItem[];
  overlays: LessonOverlayLookup;
};

type ExtraBuilderParams = {
  extras: OverlayExtras;
  language: string | undefined;
  selectionId: string;
  t: Translate;
  timetableCohortIds: ReadonlySet<string>;
  weekDates: ReadonlySet<string>;
};

const createExtras = (): OverlayExtras => ({
  lessons: [],
  overlays: new Map(),
});

const addExtraLesson = (
  extras: OverlayExtras,
  lesson: LessonItem,
  overlay: LessonOverlay
): void => {
  extras.lessons.push(lesson);
  extras.overlays.set(lesson.id, [overlay]);
};

const toLessonRef = (value: { id: string; name: string; short: string }) => ({
  id: value.id,
  name: value.name,
  short: value.short,
});

const toLessonPeriod = (
  period: MovedLessonItem['period']
): LessonItem['period'] =>
  period
    ? {
        endTime: period.endTime,
        id: period.id,
        period: period.period,
        startTime: period.startTime,
      }
    : null;

/** A substitute teacher is not part of the original lesson's `teachers`. */
function addSubstituteExtras(
  item: SubstitutionItem,
  params: ExtraBuilderParams
): void {
  const substitute = item.teacher;
  if (!substitute || substitute.id !== params.selectionId) {
    return;
  }
  if (!isInWeek(item.substitution.date, params.weekDates)) {
    return;
  }
  if (!belongsToTimetable(item.lessons, null, params.timetableCohortIds)) {
    return;
  }

  const overlay = substitutionOverlay(item, params.language, params.t);

  for (const lesson of item.lessons) {
    // The substituter is sometimes also one of the original teachers; then
    // the real card already carries the overlay.
    if (
      lesson.teachers.some(
        (lessonTeacher) => lessonTeacher.id === params.selectionId
      )
    ) {
      continue;
    }
    // On the substitute's own timetable the useful name is whose lesson they
    // are taking, not their own name back again.
    const originals = lesson.teachers
      .map((teacher) => teacher.short || teacher.name)
      .filter(Boolean)
      .join(', ');
    addExtraLesson(
      params.extras,
      {
        ...lesson,
        id: `substitute:${item.substitution.id}:${lesson.id}`,
      },
      originals
        ? {
            ...overlay,
            detail: params.t('timetable.substitutingFor', { name: originals }),
            label: `→ ${originals}`,
          }
        : overlay
    );
  }
}

/** Every entity a move targets: its classes, teachers and rooms. */
function moveTargetEntities(item: MovedLessonItem) {
  const { classroom, lessons, manual } = item;
  const rooms = lessons.flatMap((lesson) => lesson.classrooms);
  const cohorts = [...(manual?.cohorts ?? [])];
  const teachers = [...(manual?.teachers ?? [])];
  for (const lesson of lessons) {
    cohorts.push(...lesson.cohorts);
    teachers.push(...lesson.teachers);
  }
  if (classroom) {
    rooms.push(classroom);
  }
  if (manual?.sourceRoom) {
    rooms.push(manual.sourceRoom);
  }
  return { cohorts, rooms, teachers };
}

const targetEntitiesFor = (item: MovedLessonItem, activeFilter: FilterType) => {
  const target = moveTargetEntities(item);
  if (activeFilter === 'class') {
    return target.cohorts;
  }
  if (activeFilter === 'teacher') {
    return target.teachers;
  }
  return target.rooms;
};

/** Whether a linked lesson belongs on the selected class/teacher timetable. */
const lessonBelongsToSelection = (
  lesson: LessonItem,
  activeFilter: FilterType,
  selectionId: string
): boolean => {
  if (activeFilter === 'class') {
    return lesson.cohorts.some((cohort) => cohort.id === selectionId);
  }
  if (activeFilter === 'teacher') {
    return lesson.teachers.some((teacher) => teacher.id === selectionId);
  }
  return true;
};

const manualTargetLesson = (
  item: MovedLessonItem,
  manual: NonNullable<MovedLessonItem['manual']>
): LessonItem => {
  const { classroom, dayDefinition, movedLesson, period } = item;
  let classrooms: ReturnType<typeof toLessonRef>[] = [];
  if (classroom) {
    classrooms = [toLessonRef(classroom)];
  } else if (manual.sourceRoom) {
    classrooms = [toLessonRef(manual.sourceRoom)];
  }

  return {
    classrooms,
    cohorts: manual.cohorts,
    day: dayDefinition ?? undefined,
    groups: [],
    groupsIds: [],
    id: `move-manual-target:${movedLesson.id}`,
    period: toLessonPeriod(period),
    periodsPerWeek: 1,
    subject: manual.subject,
    teachers: manual.teachers,
    termDefinitionId: null,
    weekDefinition: null,
    weeksDefinitionId: '',
  };
};

function addTargetCard(
  lesson: LessonItem,
  item: MovedLessonItem,
  params: ExtraBuilderParams & { activeFilter: FilterType },
  overlay: LessonOverlay
): void {
  const { classroom, dayDefinition, movedLesson, period } = item;
  const { activeFilter } = params;
  if (!(dayDefinition && period)) {
    return;
  }
  if (!lessonBelongsToSelection(lesson, activeFilter, params.selectionId)) {
    return;
  }
  const sameSlot =
    lesson.day?.id === dayDefinition.id && lesson.period?.id === period.id;
  // The selected entity's own recurring card already sits in this cell and
  // carries the move overlay; a second card would duplicate it. A room move
  // still needs the target-room card when the slot did not change.
  const alreadyVisible =
    activeFilter !== 'classroom' ||
    lesson.classrooms.some((room) => room.id === params.selectionId);
  if (sameSlot && alreadyVisible) {
    return;
  }
  addExtraLesson(
    params.extras,
    {
      ...lesson,
      classrooms: classroom ? [toLessonRef(classroom)] : lesson.classrooms,
      day: dayDefinition,
      id: `move-target:${movedLesson.id}:${lesson.id}`,
      period: toLessonPeriod(period),
    },
    overlay
  );
}

/**
 * A move's target slot is not where the lesson's own card sits: the target
 * class, teacher or room needs a card at the target day/period. The target
 * entity depends on the view — class, teacher or room — not only on the room.
 */
function addMoveTargetExtras(
  item: MovedLessonItem,
  params: ExtraBuilderParams & { activeFilter: FilterType }
): void {
  const { activeFilter } = params;
  const { dayDefinition, manual, movedLesson, period } = item;
  const { lessons } = item;
  if (!(dayDefinition && period)) {
    return;
  }
  if (!isInWeek(movedLesson.date, params.weekDates)) {
    return;
  }
  if (!belongsToTimetable(lessons, manual, params.timetableCohortIds)) {
    return;
  }
  if (
    !targetEntitiesFor(item, activeFilter).some(
      (entry) => entry.id === params.selectionId
    )
  ) {
    return;
  }

  const overlay = movedInOverlay(item, params.language, params.t);

  for (const lesson of lessons) {
    addTargetCard(lesson, item, params, overlay);
  }

  // A manual move has no linked lesson id, so only its metadata can place a
  // card on the target entity's timetable.
  if (lessons.length === 0 && manual) {
    addExtraLesson(params.extras, manualTargetLesson(item, manual), overlay);
  }
}

/**
 * Changes whose affected entity is *not* one of the linked lesson's stored
 * teachers/classrooms. `buildLessonOverlayLookup` can only key on the original
 * lesson id; a substitute teacher and a move's target slot never appear in
 * that lesson's arrays, so their timetable needs an extra card to hang the
 * change on. Cards for the original teacher and source room already exist.
 *
 * Every extra is scoped to the timetable on screen: the public lists are
 * global, and a substitute or a room shared with another timetable must not
 * add a lesson to this grid.
 */
export function buildOverlayLessonExtras(
  params: OverlayExtrasParams
): OverlayExtras {
  const extras = createExtras();
  const selectionId = params.activeSelectionId;
  if (!selectionId) {
    return extras;
  }

  const shared: ExtraBuilderParams = {
    extras,
    language: params.language,
    selectionId,
    t: params.t,
    timetableCohortIds: params.timetableCohortIds,
    weekDates: params.weekDates,
  };

  if (params.activeFilter === 'teacher') {
    for (const item of params.substitutions ?? []) {
      addSubstituteExtras(item, shared);
    }
  }

  for (const item of params.movedLessons ?? []) {
    addMoveTargetExtras(item, {
      ...shared,
      activeFilter: params.activeFilter,
    });
  }

  return extras;
}
