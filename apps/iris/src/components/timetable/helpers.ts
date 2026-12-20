import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';

import { getDayOrder, getLocalizedWeekdayName } from '@/utils/date-locale';

import type { LessonOverlayLookup } from './lesson-overlay';
import type {
  DayColumn,
  FilterType,
  LessonItem,
  PeriodItem,
  TimeSlot,
  TimetableViewModel,
} from './types';

dayjs.extend(customParseFormat);

/** Format time string to HH:MM */
export const toHHMM = (t: string | undefined | null): string =>
  (t ?? '00:00:00').slice(0, 5);

/**
 * The twelve categorical subject colours, in the order the stored
 * `timetable_class_colors` index refers to. The values are CSS variables from
 * `@filcdev/ui`'s `globals.css`, which mix a fixed hue into the active
 * palette's `--card` — so a subject keeps its slot (and its hue identity) while
 * the chip retints with the visitor's colour scheme and the seasonal skin.
 */
export const CLASS_COLORS = [
  { bg: 'bg-[var(--class-1)]', border: 'border-[var(--class-1-border)]' },
  { bg: 'bg-[var(--class-2)]', border: 'border-[var(--class-2-border)]' },
  { bg: 'bg-[var(--class-3)]', border: 'border-[var(--class-3-border)]' },
  { bg: 'bg-[var(--class-4)]', border: 'border-[var(--class-4-border)]' },
  { bg: 'bg-[var(--class-5)]', border: 'border-[var(--class-5-border)]' },
  { bg: 'bg-[var(--class-6)]', border: 'border-[var(--class-6-border)]' },
  { bg: 'bg-[var(--class-7)]', border: 'border-[var(--class-7-border)]' },
  { bg: 'bg-[var(--class-8)]', border: 'border-[var(--class-8-border)]' },
  { bg: 'bg-[var(--class-9)]', border: 'border-[var(--class-9-border)]' },
  { bg: 'bg-[var(--class-10)]', border: 'border-[var(--class-10-border)]' },
  { bg: 'bg-[var(--class-11)]', border: 'border-[var(--class-11-border)]' },
  { bg: 'bg-[var(--class-12)]', border: 'border-[var(--class-12-border)]' },
] as const;

/** A subject with no colour: only reachable if the slot list is ever empty. */
const NO_COLOR = { bg: '', border: '' };

/** Get consistent color classes for a subject */
export const getSubjectColor = (
  name: string,
  userColors?: Record<string, number>
): { bg: string; border: string } => {
  // Check user preference first
  if (userColors) {
    const idx = userColors[name];
    if (
      idx !== undefined &&
      Number.isInteger(idx) &&
      idx >= 0 &&
      idx < CLASS_COLORS.length
    ) {
      return CLASS_COLORS[idx] ?? NO_COLOR;
    }
  }

  // Fall back to hash-based default
  let sum = 0;
  for (const ch of name) {
    sum += ch.codePointAt(0) ?? 0;
  }
  return CLASS_COLORS[Math.abs(sum) % CLASS_COLORS.length] ?? NO_COLOR;
};

/** Format teacher display name */
const formatTeacher = (teacher: LessonItem['teachers'][number]): string => {
  if (!teacher) {
    return '';
  }
  if ('short' in teacher && teacher.short) {
    return teacher.short;
  }
  if ('name' in teacher && teacher.name) {
    return teacher.name;
  }
  const first = (teacher as Record<string, string>).firstName ?? '';
  const last = (teacher as Record<string, string>).lastName ?? '';
  return `${first} ${last}`.trim();
};

/** Format teachers list */
export const formatTeachers = (teachers: LessonItem['teachers']): string =>
  (teachers ?? []).map(formatTeacher).filter(Boolean).join(', ');

/** Format room display */
const formatRoom = (room: LessonItem['classrooms'][number]): string => {
  if (!room) {
    return '';
  }
  return room.short ?? room.name ?? '';
};

/** Format rooms list */
export const formatRooms = (rooms: LessonItem['classrooms']): string =>
  (rooms ?? []).map(formatRoom).filter(Boolean).join(', ');

/** Format cohort display */
const formatCohort = (cohort: LessonItem['cohorts'][number]): string => {
  if (!cohort) {
    return '';
  }
  return cohort.short ?? cohort.name ?? '';
};

/** Format cohorts list */
export const formatCohorts = (cohorts: LessonItem['cohorts']): string =>
  (cohorts ?? []).map(formatCohort).filter(Boolean).join(', ');

/**
 * Whole-class pseudo-group names. Older imports mark the class-wide group only
 * by name, so `entireClass` alone is not enough to tell a split from a whole
 * class.
 */
const WHOLE_CLASS_GROUP_NAMES = new Set(['Egész osztály', 'Egesz osztaly']);

const isWholeClassGroup = (group: LessonItem['groups'][number]): boolean =>
  group.entireClass === true || WHOLE_CLASS_GROUP_NAMES.has(group.name);

/**
 * The named groups a lesson is split into, in the order the lesson carries
 * them. A whole-class lesson answers an empty list. This is the one notion of
 * "split group" the card label, the card group code and the slot ordering all
 * read, so they cannot disagree about which group a lesson belongs to.
 */
export const getSplitGroups = (lesson: LessonItem): LessonItem['groups'] =>
  (lesson.groups ?? []).filter(
    (group) => !isWholeClassGroup(group) && Boolean(group.name)
  );

export type GroupDisplay = 'highlight' | 'hide' | 'none';
export type GroupEmphasis = 'mine' | 'dim' | 'neutral';

/** Determine emphasis for a lesson based on selected groups and divisions */
export const getLessonGroupEmphasis = (
  lesson: LessonItem,
  selectedGroupIds?: Set<string>,
  selectedDivisionTags?: Set<string>
): GroupEmphasis => {
  const hasSelection = (selectedGroupIds?.size ?? 0) > 0;

  if (!hasSelection) {
    return 'neutral';
  }

  const groups = lesson.groups ?? [];

  if (groups.length === 0) {
    return 'neutral';
  }

  if (groups.some((group) => selectedGroupIds?.has(group.id))) {
    return 'mine';
  }

  if (
    groups.some((group) => {
      const tag = group.divisionTag;
      return tag !== null && selectedDivisionTags?.has(tag);
    })
  ) {
    return 'dim';
  }

  return 'neutral';
};

/** Filter lessons based on group display settings */
export const filterLessonsForGroupDisplay = (
  lessons: LessonItem[],
  groupDisplay: GroupDisplay,
  selectedGroupIds?: Set<string>,
  selectedDivisionTags?: Set<string>
): LessonItem[] => {
  if (groupDisplay !== 'hide') {
    return lessons;
  }

  return lessons.filter(
    (lesson) =>
      getLessonGroupEmphasis(lesson, selectedGroupIds, selectedDivisionTags) !==
      'dim'
  );
};

/** Parse a period's start/end times, defaulting the end to +45 minutes. */
const parsePeriodRange = (
  startTime: string | undefined | null,
  endTime: string | undefined | null
): { start: dayjs.Dayjs; end: dayjs.Dayjs; startTimeStr: string } => {
  const startTimeStr = toHHMM(startTime);
  const endTimeStr = toHHMM(endTime);
  const start = dayjs(startTimeStr, 'HH:mm');
  const end =
    endTimeStr && endTimeStr !== '00:00'
      ? dayjs(endTimeStr, 'HH:mm')
      : start.add(45, 'minute');

  return { end, start, startTimeStr };
};

/** Process a single lesson into the grid structure */
const processLesson = (
  lesson: LessonItem,
  dayMap: Map<string, { sortOrder: number; shortName?: string }>,
  timeMap: Map<
    string,
    { start: dayjs.Dayjs; end: dayjs.Dayjs; period: number }
  >,
  grid: Map<string, { lessons: LessonItem[] }>
) => {
  const dayName = lesson.day?.name ?? '';
  const dayShort = lesson.day?.short;

  // Normalise to the 0-6 Mon-Sun scale used by getDayOrder so the sort order
  // is consistent with WEEKDAY_STUBS regardless of the backend raw index.
  const dayOrder = getDayOrder(dayName, dayShort);

  const currentDay = dayMap.get(dayName);
  if (!currentDay || currentDay.sortOrder > dayOrder) {
    dayMap.set(dayName, { shortName: dayShort, sortOrder: dayOrder });
  }

  // Parse start and end times from lesson period
  const { end, start, startTimeStr } = parsePeriodRange(
    lesson.period?.startTime,
    lesson.period?.endTime
  );
  const periodNumber = lesson.period?.period ?? 0;

  // Store time slot with actual end time and real period number
  const existing = timeMap.get(startTimeStr);
  if (!existing || end.isAfter(existing.end)) {
    timeMap.set(startTimeStr, { end, period: periodNumber, start });
  }

  // Group lessons by day-time cell
  const key = `${dayName}-${startTimeStr}`;
  const cell = grid.get(key) ?? { lessons: [] };
  cell.lessons.push(lesson);
  grid.set(key, cell);
};

/**
 * Canonical Mon-Fri stubs - sortOrders here are on the same 0-6 scale as
 * getDayOrder (0 = Monday ... 6 = Sunday), matching what processLesson stores.
 */
const WEEKDAY_STUBS = [
  { dayName: 'Monday', dayShort: 'Mon', sortOrder: 0 },
  { dayName: 'Tuesday', dayShort: 'Tue', sortOrder: 1 },
  { dayName: 'Wednesday', dayShort: 'Wed', sortOrder: 2 },
  { dayName: 'Thursday', dayShort: 'Thu', sortOrder: 3 },
  { dayName: 'Friday', dayShort: 'Fri', sortOrder: 4 },
] as const;

/*
 */

export type WeekFilter = 'A' | 'B' | 'all';
export type LessonWeekType = 'A' | 'B' | 'all';

const normalizeWeekText = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

export const getLessonWeekType = (lesson: LessonItem): LessonWeekType => {
  const week = lesson.weekDefinition;

  if (!week) {
    return 'all';
  }

  const short = week.short.trim().toUpperCase();

  if (short === 'A') {
    return 'A';
  }

  if (short === 'B') {
    return 'B';
  }

  const name = normalizeWeekText(week.name);

  if (name === 'het a' || name === 'a het' || name === 'week a') {
    return 'A';
  }

  if (name === 'het b' || name === 'b het' || name === 'week b') {
    return 'B';
  }

  const weeks = new Set((week.weeks ?? []).map((value) => value.trim()));

  if (weeks.size === 1 && weeks.has('10')) {
    return 'A';
  }

  if (weeks.size === 1 && weeks.has('01')) {
    return 'B';
  }

  return 'all';
};

export const filterLessonsForWeek = (
  lessons: LessonItem[],
  weekFilter: WeekFilter
): LessonItem[] => {
  if (weekFilter === 'all') {
    return lessons;
  }

  return lessons.filter((lesson) => {
    // A substitution applies to a date, not to a week letter, so a manual
    // lesson survives the A/B filter; its overlay decides when it shows.
    if (lesson.origin === 'manual') {
      return true;
    }

    const lessonWeek = getLessonWeekType(lesson);

    return lessonWeek === 'all' || lessonWeek === weekFilter;
  });
};

/**
 * A manual lesson is not part of the recurring timetable: it shows only in the
 * week a change overlays it. Every other lesson always shows.
 */
export const isLessonDisplayable = (
  lesson: LessonItem,
  overlays: LessonOverlayLookup
): boolean =>
  lesson.origin !== 'manual' || (overlays.get(lesson.id)?.length ?? 0) > 0;

/** A-week lessons first, then B-week, then week-agnostic ones. */
const WEEK_ORDER: Record<LessonWeekType, number> = {
  A: 0,
  all: 2,
  B: 1,
};

/**
 * The group's own ordinal: the trailing number of its name (`'11.A angol1'`
 * → 1, `'13.AB mat3'` → 3, `'kemia2'` → 2). Names without one (`'Fiú'`,
 * `'Haladó'`) are ordered among themselves by natural collation instead.
 */
const TRAILING_GROUP_INDEX_RE = /\d+$/;

const getGroupOrdinal = (name: string): number | null => {
  const match = TRAILING_GROUP_INDEX_RE.exec(name);
  return match ? Number(match[0]) : null;
};

/**
 * Position of a split lesson inside its cell, by the group it belongs to: the
 * group's ordinal first, so group 1 always fills the first sub-column and
 * group 2 the second (3+ groups scale the same way), then the group name with
 * natural collation for names that carry no number (`angol1` before `angol2`,
 * `Kezdő` before `Haladó`). The subject does not take part, so a group keeps
 * its column even when a different subject is taught to each group. A lesson
 * without a split group sorts after every grouped lesson, so a whole-class
 * lesson never takes group 1's place.
 */
const compareGroupPosition = (
  a: LessonItem['groups'][number] | undefined,
  b: LessonItem['groups'][number] | undefined
): number => {
  if (!a) {
    return b ? 1 : 0;
  }
  if (!b) {
    return -1;
  }

  const aOrdinal = getGroupOrdinal(a.name);
  const bOrdinal = getGroupOrdinal(b.name);
  if (aOrdinal !== bOrdinal) {
    if (aOrdinal === null) {
      return 1;
    }
    if (bOrdinal === null) {
      return -1;
    }
    return aOrdinal - bOrdinal;
  }

  return a.name.localeCompare(b.name, undefined, { numeric: true });
};

/**
 * Deterministic left-to-right (and top-to-bottom in the card view) order of the
 * lessons sharing one day/time cell. Without it the sub-columns follow whatever
 * order the API happened to return, so the same group can move between days and
 * periods and the reader can no longer scan by position.
 */
export const compareLessonsInSlot = (a: LessonItem, b: LessonItem): number => {
  const groupDiff = compareGroupPosition(
    getSplitGroups(a)[0],
    getSplitGroups(b)[0]
  );
  if (groupDiff !== 0) {
    return groupDiff;
  }

  const weekDiff =
    WEEK_ORDER[getLessonWeekType(a)] - WEEK_ORDER[getLessonWeekType(b)];
  if (weekDiff !== 0) {
    return weekDiff;
  }

  const subjectDiff = (a.subject?.short ?? a.subject?.name ?? '').localeCompare(
    b.subject?.short ?? b.subject?.name ?? '',
    undefined,
    { numeric: true }
  );
  if (subjectDiff !== 0) {
    return subjectDiff;
  }

  return a.id.localeCompare(b.id);
};

/** Time slot metadata keyed by the lesson's `HH:mm` start time. */
type TimeSlotMap = Map<
  string,
  { start: dayjs.Dayjs; end: dayjs.Dayjs; period: number }
>;

/** Lessons keyed by `` `${dayKey}-${HH:mm}` `` grid cell. */
type LessonGrid = Map<string, { lessons: LessonItem[] }>;

/**
 * Pre-populate the time slot map with canonical period definitions (period >= 1)
 * so that regular periods without lessons for the current selection still appear
 * as empty rows. Period 0 ("nulladik óra") is intentionally excluded here — it
 * is only shown when the selected entity actually has a lesson there.
 */
const seedCanonicalTimeSlots = (
  timeMap: TimeSlotMap,
  canonicalPeriods?: PeriodItem[]
): void => {
  for (const cp of canonicalPeriods ?? []) {
    if (cp.period === 0) {
      continue;
    }

    const { end, start, startTimeStr } = parsePeriodRange(
      cp.startTime,
      cp.endTime
    );

    // Only add if not already present - lessons will override via processLesson
    if (!timeMap.has(startTimeStr)) {
      timeMap.set(startTimeStr, { end, period: cp.period, start });
    }
  }
};

/**
 * Build day columns from the lessons, then always show Mon-Fri: insert a
 * synthetic column for any weekday that has no lessons, using the same 0-4
 * scale so deduplication is reliable.
 */
const buildDayColumns = (
  dayMap: Map<string, { sortOrder: number; shortName?: string }>,
  language: string | undefined
): DayColumn[] => {
  const days: DayColumn[] = Array.from(dayMap.entries()).map(
    ([name, dayMeta]) => ({
      key: name,
      label: getLocalizedWeekdayName(name, dayMeta.shortName, language, 'long'),
      sortOrder: dayMeta.sortOrder,
    })
  );

  const presentOrders = new Set(days.map((d) => d.sortOrder));
  for (const { dayName, dayShort, sortOrder } of WEEKDAY_STUBS) {
    if (!presentOrders.has(sortOrder)) {
      days.push({
        key: dayName,
        label: getLocalizedWeekdayName(dayName, dayShort, language, 'long'),
        sortOrder,
      });
    }
  }

  days.sort(
    (a, b) =>
      a.sortOrder - b.sortOrder || a.label.localeCompare(b.label, language)
  );

  return days;
};

/**
 * Build the time slots, using the actual period number from the DB (not the
 * array index) so the label is correct even when early periods have no lessons.
 */
const buildTimeSlots = (timeMap: TimeSlotMap): TimeSlot[] =>
  Array.from(timeMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, times]) => ({
      end: times.end,
      index: times.period,
      start: times.start,
    }));

/**
 * Cut off empty rows at the top and bottom: keep only the span of slots that
 * actually hold a lesson on at least one day, instead of rendering the full
 * canonical period range with empty rows before/after the last lesson.
 */
const trimEmptyRows = (
  timeSlots: TimeSlot[],
  days: DayColumn[],
  grid: LessonGrid
): TimeSlot[] => {
  const occupiedKeys = new Set<string>();
  for (const [key, cell] of grid) {
    if ((cell.lessons?.length ?? 0) > 0) {
      occupiedKeys.add(key);
    }
  }

  const isOccupied = (slot: TimeSlot): boolean => {
    const hhmm = slot.start.format('HH:mm');
    return days.some((day) => occupiedKeys.has(`${day.key}-${hhmm}`));
  };

  let first = 0;
  let last = timeSlots.length - 1;
  while (first <= last && !isOccupied(timeSlots[first] as TimeSlot)) {
    first += 1;
  }
  while (last >= first && !isOccupied(timeSlots[last] as TimeSlot)) {
    last -= 1;
  }

  return first <= last ? timeSlots.slice(first, last + 1) : timeSlots;
};

/** Build view model from lessons array */
export const buildViewModel = (
  lessons: LessonItem[],
  language: string | undefined,
  canonicalPeriods?: PeriodItem[]
): TimetableViewModel => {
  // Collect unique days and time slots
  const dayMap = new Map<string, { sortOrder: number; shortName?: string }>();
  const timeMap: TimeSlotMap = new Map();
  const grid: LessonGrid = new Map();

  seedCanonicalTimeSlots(timeMap, canonicalPeriods);

  for (const lesson of lessons) {
    processLesson(lesson, dayMap, timeMap, grid);
  }

  // The API returns lessons in raw row order, so give every cell a stable
  // left-to-right order before the grid (and the PDF built from it) renders it.
  for (const cell of grid.values()) {
    cell.lessons.sort(compareLessonsInSlot);
  }

  const days = buildDayColumns(dayMap, language);

  return {
    days,
    grid,
    timeSlots: trimEmptyRows(buildTimeSlots(timeMap), days, grid),
  };
};

/** Get filter label for i18n */
export const filterLabelFor = (
  activeFilter: FilterType,
  t: (key: string) => string
): string => {
  const labels: Record<FilterType, string> = {
    class: 'timetable.filterByClass',
    classroom: 'timetable.filterByClassroom',
    teacher: 'timetable.filterByTeacher',
  };
  return t(labels[activeFilter]);
};
