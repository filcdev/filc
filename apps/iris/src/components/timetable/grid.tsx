import { cn } from '@filcdev/ui/lib/utils';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { usePinchZoom } from '@/hooks/use-pinch-zoom';
import { Route } from '@/routes/_public/index';
import { formatIsoDateOnly, parseDateOnly } from '@/utils/date-locale';

import {
  filterLessonsForGroupDisplay,
  getLessonGroupEmphasis,
  type GroupDisplay,
} from './helpers';
import { LessonCard } from './lesson-card';
import { getSchoolWeekDates, type LessonOverlayLookup } from './lesson-overlay';
import type {
  DayColumn,
  FilterType,
  GridCell,
  LessonItem,
  TimeSlot,
  TimetableViewModel,
} from './types';

type SlotState = 'past' | 'current' | 'none';

// Look of the "now" highlight. Tweak these to fine-tune it.
const HIGHLIGHT = {
  /** Past lessons: 1 = not dimmed, 0 = invisible. */
  pastOpacity: 0.45,
  /** Past lessons: 0 = keep their colour, 1 = fully grey. */
  pastGrayscale: 0.4,
  /** Current lesson: make all text in the cell bold. */
  bold: true,
  /** Current lesson: ring thickness in px, 0 = no ring. */
  ringWidth: 2,
  /** Space in px between the highlight frame and the lesson card. */
  gap: 4,
  /** Ring and tint colour (any CSS colour). */
  color: 'var(--primary)',
  /** Current lesson: strength of the coloured background, 0 to 1. */
  tint: 0.15,
  /** Day and time header: strength of the coloured background, 0 to 1. */
  headerTint: 0.2,
};

// Dims a day cell whose lesson is already over; undefined leaves it untouched.
function getSlotStyle(state: SlotState | undefined) {
  if (state !== 'past') {
    return;
  }
  return {
    filter: `grayscale(${HIGHLIGHT.pastGrayscale})`,
    opacity: HIGHLIGHT.pastOpacity,
  };
}

// Padding of a day cell (p-0.5) in px, and how far the frame sits inside the
// edge of its cell so it does not touch the column separator.
const CELL_PADDING = 2;
const FRAME_OFFSET = 1;

// The rounded frame drawn around the current lesson. It is a separate,
// absolutely positioned layer behind the card, so the card keeps its size and
// stays clickable. The radius follows the card's own rounded-md corners plus
// the space around them, so the two curves are concentric.
const ringStyle = {
  backgroundColor: `color-mix(in srgb, ${HIGHLIGHT.color} ${HIGHLIGHT.tint * 100}%, transparent)`,
  borderRadius: `calc(var(--radius) - 2px + ${CELL_PADDING + HIGHLIGHT.gap - FRAME_OFFSET}px)`,
  boxShadow: `inset 0 0 0 ${HIGHLIGHT.ringWidth}px ${HIGHLIGHT.color}`,
  inset: FRAME_OFFSET,
  zIndex: -1,
};

// Background of a highlighted day or time header; undefined when not active.
function getHeaderStyle(active: boolean) {
  if (!active) {
    return;
  }
  return {
    backgroundColor: `color-mix(in srgb, ${HIGHLIGHT.color} ${HIGHLIGHT.headerTint * 100}%, transparent)`,
  };
}

// Minutes since midnight and weekday (0 = Monday) in Budapest time, so the
// highlight does not depend on the computer's own timezone.
function getBudapestNow(ms: number) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Budapest',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return {
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
    weekday: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(
      get('weekday')
    ),
  };
}
// State of every time slot in today's column. A slot without a lesson is
// 'none', so an empty cell (e.g. after your last lesson) is never highlighted.
// The lesson that is running is 'current'. In a break or a free period nothing
// is running, so the next lesson of the day is marked 'current' instead; after
// the last lesson nothing is.
function getTodaySlotStates(
  timeSlots: TimeSlot[],
  hasLesson: (slot: TimeSlot) => boolean,
  minutes: number
): SlotState[] {
  const lessonSlots = timeSlots.map((slot) => hasLesson(slot));
  const states = timeSlots.map((slot, i): SlotState => {
    if (!lessonSlots[i]) {
      return 'none';
    }
    const start = slot.start.hour() * 60 + slot.start.minute();
    const end = slot.end.hour() * 60 + slot.end.minute();
    if (end <= minutes) {
      return 'past';
    }
    return start <= minutes ? 'current' : 'none';
  });
  if (!states.includes('current')) {
    const nextIndex = timeSlots.findIndex(
      (slot, i) =>
        lessonSlots[i] && slot.start.hour() * 60 + slot.start.minute() > minutes
    );
    if (nextIndex !== -1) {
      states[nextIndex] = 'current';
    }
  }
  return states;
}

type TimetableGridProps = {
  model: TimetableViewModel;
  userColors?: Record<string, number>;
  onColorChange?: (subject: string, colorIndex: number) => void;
  /** When 'teacher' or 'classroom', cohorts are shown on each lesson card. */
  activeFilter?: FilterType;
  /** Ids of the groups the current user belongs to (per division). */
  selectedGroupIds?: Set<string>;
  /** Division keys the user has picked a group in. */
  selectedDivisionTags?: Set<string>;
  /** How split lessons are shown. `'none'` disables group handling. */
  groupDisplay?: GroupDisplay;
  /** Timetable changes in the selected week, keyed by affected lesson id. */
  overlays?: LessonOverlayLookup;
  /** Server-synced time in ms. Leave undefined to turn the highlight off. */
  now?: number;
};

type DayHeaderCellProps = {
  day: DayColumn;
  isEmpty: boolean;
  isToday: boolean;
  showBorder: boolean;
};

function DayHeaderCell({
  day,
  isEmpty,
  isToday,
  showBorder,
}: DayHeaderCellProps) {
  return (
    <div
      className={cn(
        'p-3 text-center',
        showBorder && 'border-border border-r-2'
      )}
      style={getHeaderStyle(isToday)}
    >
      <span
        className={cn(
          'text-[11px] font-bold tracking-widest uppercase',
          isEmpty ? 'text-muted-foreground/40' : 'text-foreground'
        )}
      >
        {day.label}
      </span>
    </div>
  );
}

function TimeCell({ isCurrent, slot }: { isCurrent: boolean; slot: TimeSlot }) {
  return (
    <div
      className="border-border bg-muted/30 flex flex-col items-center justify-center border-r py-2"
      style={getHeaderStyle(isCurrent)}
    >
      <span className="text-muted-foreground text-[10px] font-medium">
        {slot.start.format('HH:mm')}
      </span>
      <span className="text-muted-foreground text-xs font-bold">
        {slot.index}.
      </span>
      <span className="text-muted-foreground text-[10px] font-medium">
        {slot.end.format('HH:mm')}
      </span>
    </div>
  );
}

type SplitLessonsProps = {
  borderClass: string;
  lessons: LessonItem[];
  onColorChange?: (subject: string, colorIndex: number) => void;
  selectedDivisionTags?: Set<string>;
  selectedGroupIds?: Set<string>;
  showCohorts: boolean;
  overlays?: LessonOverlayLookup;
  userColors?: Record<string, number>;
};

function SplitLessons({
  borderClass,
  lessons,
  onColorChange,
  selectedDivisionTags,
  selectedGroupIds,
  showCohorts,
  overlays,
  userColors,
}: SplitLessonsProps) {
  return (
    <div className={cn('min-h-24 p-0.5', borderClass)}>
      <div
        className={cn(
          'bg-muted h-full gap-0.5 overflow-hidden rounded-md',
          getSplitGridClass(lessons.length)
        )}
      >
        {lessons.map((lesson) => (
          <LessonCard
            emphasis={getLessonGroupEmphasis(
              lesson,
              selectedGroupIds,
              selectedDivisionTags
            )}
            key={lesson.id}
            lesson={lesson}
            onColorChange={onColorChange}
            overlays={overlays?.get(lesson.id)}
            showCohorts={showCohorts}
            userColors={userColors}
          />
        ))}
      </div>
    </div>
  );
}

type DayCellProps = {
  borderClass: string;
  cellKey: string;
  day: DayColumn;
  emptyDayKeys: Set<string>;
  grid: Map<string, GridCell>;
  groupDisplay: GroupDisplay;
  midSlot: number;
  noLessonsLabel: string;
  onColorChange?: (subject: string, colorIndex: number) => void;
  selectedDivisionTags?: Set<string>;
  selectedGroupIds?: Set<string>;
  showCohorts: boolean;
  slotIndex: number;
  overlays?: LessonOverlayLookup;
  userColors?: Record<string, number>;
};

function DayCell({
  borderClass,
  cellKey,
  day,
  emptyDayKeys,
  grid,
  groupDisplay,
  midSlot,
  noLessonsLabel,
  onColorChange,
  selectedDivisionTags,
  selectedGroupIds,
  showCohorts,
  slotIndex,
  overlays,
  userColors,
}: DayCellProps) {
  if (emptyDayKeys.has(day.key)) {
    return (
      <div
        className={cn(
          'bg-muted/20 min-h-24',
          borderClass,
          slotIndex === midSlot && 'flex items-center justify-center p-2'
        )}
      >
        {slotIndex === midSlot && (
          <span className="text-muted-foreground/50 text-center text-[11px] leading-tight">
            {noLessonsLabel}
          </span>
        )}
      </div>
    );
  }

  const rawLessons = grid.get(cellKey)?.lessons ?? [];
  const lessons = filterLessonsForGroupDisplay(
    rawLessons,
    groupDisplay,
    selectedGroupIds,
    selectedDivisionTags
  );

  if (lessons.length === 0) {
    return <div className={cn('min-h-24 p-0.5', borderClass)} />;
  }

  const firstLesson = lessons[0];
  if (lessons.length === 1 && firstLesson) {
    return (
      <div className={cn('min-h-24 p-0.5', borderClass)}>
        <LessonCard
          emphasis={getLessonGroupEmphasis(
            firstLesson,
            selectedGroupIds,
            selectedDivisionTags
          )}
          lesson={firstLesson}
          onColorChange={onColorChange}
          overlays={overlays?.get(firstLesson.id)}
          showCohorts={showCohorts}
          userColors={userColors}
        />
      </div>
    );
  }

  return (
    <SplitLessons
      borderClass={borderClass}
      lessons={lessons}
      onColorChange={onColorChange}
      overlays={overlays}
      selectedDivisionTags={selectedDivisionTags}
      selectedGroupIds={selectedGroupIds}
      showCohorts={showCohorts}
      userColors={userColors}
    />
  );
}

export function TimetableGrid({
  model,
  userColors,
  onColorChange,
  activeFilter = 'class',
  selectedGroupIds,
  selectedDivisionTags,
  groupDisplay = 'none',
  overlays,
  now,
}: TimetableGridProps) {
  const { days, timeSlots, grid } = model;
  const { t } = useTranslation();
  const { ref: scrollRef, scale } = usePinchZoom<HTMLDivElement>();
  const showCohorts =
    activeFilter === 'teacher' || activeFilter === 'classroom';

  const emptyDayKeys = useMemo(
    () =>
      new Set(
        days
          .filter(
            (day) =>
              !timeSlots.some(
                (slot) =>
                  (grid.get(`${day.key}-${slot.start.format('HH:mm')}`)?.lessons
                    .length ?? 0) > 0
              )
          )
          .map((day) => day.key)
      ),
    [days, timeSlots, grid]
  );

  // Highlight only on weekdays; on the weekend nothing is marked.
  // Only the current week is highlighted: when another week is picked in the
  // date picker (the `date` search param) nothing is marked or dimmed.
  const { date: selectedDateParam } = Route.useSearch();
  const isCurrentWeek =
    now === undefined ||
    !selectedDateParam ||
    getSchoolWeekDates(parseDateOnly(selectedDateParam)).has(
      formatIsoDateOnly(new Date(now))
    );

  // Highlight only on weekdays; on the weekend nothing is marked.
  const budapestNow =
    now === undefined || !isCurrentWeek ? null : getBudapestNow(now);
  const todayWeekday =
    budapestNow && budapestNow.weekday < 5 ? budapestNow.weekday : null;
  const todayMinutes = budapestNow?.minutes ?? 0;
  const todayStates = useMemo(() => {
    const todayDay = days.find((day) => day.sortOrder === todayWeekday);
    if (!todayDay) {
      return null;
    }
    return getTodaySlotStates(
      timeSlots,
      (slot) =>
        filterLessonsForGroupDisplay(
          grid.get(`${todayDay.key}-${slot.start.format('HH:mm')}`)?.lessons ??
            [],
          groupDisplay,
          selectedGroupIds,
          selectedDivisionTags
        ).length > 0,
      todayMinutes
    );
  }, [
    days,
    timeSlots,
    grid,
    groupDisplay,
    selectedGroupIds,
    selectedDivisionTags,
    todayMinutes,
    todayWeekday,
  ]);

  // Earlier days of this week are past, later ones are not marked.
  const getSlotState = (day: DayColumn, slotIndex: number) => {
    if (todayWeekday === null) {
      return;
    }
    if (day.sortOrder < todayWeekday) {
      return 'past';
    }
    return day.sortOrder === todayWeekday
      ? todayStates?.[slotIndex]
      : undefined;
  };

  const noLessonsLabel = t('timetable.noLessonsOnThisDay');
  const colTemplate = `56px repeat(${days.length}, minmax(160px, 1fr))`;
  const minWidth = `${56 + days.length * 160}px`;
  const midSlot = Math.floor(timeSlots.length / 2);

  return (
    <div
      className="overflow-x-auto rounded-xl"
      ref={scrollRef}
      style={{ touchAction: 'pan-x pan-y' }}
    >
      <div
        className="border-border bg-card rounded-xl border"
        style={{ minWidth, zoom: scale }}
      >
        {/* Sticky header */}
        <div
          className="border-border bg-muted/95 sticky top-0 z-10 grid border-b backdrop-blur"
          style={{ gridTemplateColumns: colTemplate }}
        >
          <div className="p-2" />
          {days.map((day, i) => (
            <DayHeaderCell
              day={day}
              isEmpty={emptyDayKeys.has(day.key)}
              isToday={day.sortOrder === todayWeekday}
              key={day.key}
              showBorder={i < days.length - 1}
            />
          ))}
        </div>

        {/* Body */}
        {timeSlots.length === 0 ? (
          <div className="text-muted-foreground flex items-center justify-center py-16 text-sm">
            {noLessonsLabel}
          </div>
        ) : (
          <div className="divide-border divide-y">
            {timeSlots.map((slot, slotIndex) => (
              <div
                className="grid"
                key={slot.start.format('HH:mm')}
                style={{ gridTemplateColumns: colTemplate }}
              >
                {/* Time Cell */}
                <TimeCell
                  isCurrent={todayStates?.[slotIndex] === 'current'}
                  slot={slot}
                />

                {/* Day Cells */}
                {days.map((day, i) => {
                  const cellKey = `${day.key}-${slot.start.format('HH:mm')}`;
                  const slotState = getSlotState(day, slotIndex);
                  return (
                    <div
                      className={cn(
                        'relative flex *:flex-1',
                        i < days.length - 1 && 'border-border border-r-2',
                        slotState === 'current' && 'isolate',
                        slotState === 'current' &&
                          HIGHLIGHT.bold &&
                          '[&_*]:font-bold'
                      )}
                      data-state={slotState}
                      key={cellKey}
                      style={{
                        ...getSlotStyle(slotState),
                        // Room for the frame, only in the current cell.
                        padding:
                          slotState === 'current' ? HIGHLIGHT.gap : undefined,
                      }}
                    >
                      <DayCell
                        borderClass=""
                        cellKey={cellKey}
                        day={day}
                        emptyDayKeys={emptyDayKeys}
                        grid={grid}
                        groupDisplay={groupDisplay}
                        midSlot={midSlot}
                        noLessonsLabel={noLessonsLabel}
                        onColorChange={onColorChange}
                        overlays={overlays}
                        selectedDivisionTags={selectedDivisionTags}
                        selectedGroupIds={selectedGroupIds}
                        showCohorts={showCohorts}
                        slotIndex={slotIndex}
                        userColors={userColors}
                      />
                      {slotState === 'current' && (
                        <div
                          aria-hidden
                          className="pointer-events-none absolute"
                          style={ringStyle}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function getSplitGridClass(count: number): string {
  switch (count) {
    case 2:
      return 'grid grid-cols-2';
    case 3:
      return 'grid grid-cols-2 grid-rows-2 [&>*:last-child]:col-span-2';
    case 4:
      return 'grid grid-cols-2 grid-rows-2';
    case 5:
      return 'grid grid-cols-3 grid-rows-2';
    case 6:
      return 'grid grid-cols-3 grid-rows-2';
    default:
      return 'grid grid-cols-2';
  }
}
