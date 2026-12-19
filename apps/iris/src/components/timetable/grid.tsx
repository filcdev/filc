import { cn } from '@filcdev/ui/lib/utils';
import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { usePinchZoom } from '@/hooks/use-pinch-zoom';
import { useServerNow } from '@/hooks/use-server-now';

import {
  filterLessonsForGroupDisplay,
  getLessonGroupEmphasis,
  type GroupDisplay,
} from './helpers';
import { LessonCard } from './lesson-card';
import type { LessonOverlayLookup } from './lesson-overlay';
import { getTimetableNow, isAttendedLesson } from './now';
import type {
  DayColumn,
  FilterType,
  GridCell,
  LessonItem,
  TimeSlot,
  TimetableViewModel,
} from './types';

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
  /** The school week currently on screen, as local `YYYY-MM-DD` keys. */
  weekDates: ReadonlySet<string>;
  /** Synthetic overlay lesson ids (moved here, substitute) that still count. */
  extraLessonIds?: ReadonlySet<string>;
  /** Per-user preference; defaults on for signed-out visitors. */
  showNow?: boolean;
};

const TIME_COLUMN_WIDTH = 56;

type CellHighlight = 'now' | 'next' | null;

const NOW_TEXT_CLASS =
  'text-[color-mix(in_oklab,var(--primary)_70%,black)] dark:text-[color-mix(in_oklab,var(--primary)_75%,white)]';
const NOW_PILL_CLASS =
  'inline-flex h-3 items-center rounded-full px-1.5 text-[10px] leading-none font-bold tracking-wide uppercase';
const NOW_PILL_SOLID_CLASS =
  'bg-[color-mix(in_oklab,var(--primary)_75%,black)] text-white dark:bg-[color-mix(in_oklab,var(--primary)_75%,white)] dark:text-card';

const getCellHighlight = (
  now: ReturnType<typeof getTimetableNow>,
  dayKey: string,
  slotKey: string
): CellHighlight => {
  if (now?.dayKey !== dayKey) {
    return null;
  }
  if (now.currentSlotStart === slotKey) {
    return 'now';
  }
  return now.nextSlotStart === slotKey ? 'next' : null;
};

function NowFrame({
  children,
  highlight,
}: {
  children: ReactNode;
  highlight: CellHighlight;
}) {
  const { t } = useTranslation();
  if (!highlight) {
    return children;
  }

  return (
    <div className="flex h-full flex-col">
      <span
        className={cn(
          'relative z-[1] -mb-1 self-center',
          NOW_PILL_CLASS,
          highlight === 'now'
            ? NOW_PILL_SOLID_CLASS
            : cn('bg-card border-primary border', NOW_TEXT_CLASS)
        )}
      >
        {highlight === 'now'
          ? t('timetable.now.current')
          : t('timetable.now.next')}
      </span>
      <div
        className={cn(
          'min-h-0 flex-1 rounded-md outline-2 outline-offset-1',
          highlight === 'now'
            ? 'outline-primary'
            : 'outline-primary/70 outline-dashed'
        )}
      >
        {children}
      </div>
    </div>
  );
}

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
  const { t } = useTranslation();
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-1 p-3 text-center',
        showBorder && 'border-border border-r-2',
        isToday && 'bg-primary/10'
      )}
      data-today={isToday || undefined}
    >
      <span
        className={cn(
          'text-[11px] font-bold tracking-widest uppercase',
          isEmpty ? 'text-muted-foreground/40' : 'text-foreground',
          isToday && NOW_TEXT_CLASS
        )}
      >
        {day.label}
      </span>
      {isToday && (
        <span className={cn(NOW_PILL_CLASS, NOW_PILL_SOLID_CLASS)}>
          {t('timetable.now.today')}
        </span>
      )}
    </div>
  );
}

function TimeCell({ isCurrent, slot }: { isCurrent: boolean; slot: TimeSlot }) {
  return (
    <div
      className={cn(
        'border-border flex flex-col items-center justify-center border-r py-2',
        isCurrent ? 'bg-primary/10' : 'bg-muted/30'
      )}
    >
      <span className="text-muted-foreground text-[10px] font-medium">
        {slot.start.format('HH:mm')}
      </span>
      <span
        className={cn(
          'text-xs font-bold',
          isCurrent ? NOW_TEXT_CLASS : 'text-muted-foreground'
        )}
      >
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
  highlight: CellHighlight;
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
  highlight,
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
      <NowFrame highlight={highlight}>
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
      </NowFrame>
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
  highlight: CellHighlight;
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
  highlight,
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
        <NowFrame highlight={highlight}>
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
        </NowFrame>
      </div>
    );
  }

  return (
    <SplitLessons
      borderClass={borderClass}
      highlight={highlight}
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
  weekDates,
  extraLessonIds,
  showNow = true,
}: TimetableGridProps) {
  const { days, timeSlots, grid } = model;
  const { t } = useTranslation();
  const { ref: scrollRef, scale } = usePinchZoom<HTMLDivElement>();
  const showCohorts =
    activeFilter === 'teacher' || activeFilter === 'classroom';

  const clock = useServerNow(showNow);
  const timetableNow = useMemo(() => {
    if (!showNow || !clock) {
      return null;
    }
    return getTimetableNow({
      attends: (item) =>
        isAttendedLesson(item, {
          extraLessonIds,
          groupDisplay,
          overlays,
          selectedDivisionTags,
          selectedGroupIds,
        }),
      model,
      nowMs: clock.nowMs,
      timeZone: clock.timeZone,
      weekDates,
    });
  }, [
    clock,
    extraLessonIds,
    groupDisplay,
    model,
    overlays,
    selectedDivisionTags,
    selectedGroupIds,
    showNow,
    weekDates,
  ]);
  const todayKey = timetableNow?.dayKey ?? null;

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

  const scrolledToToday = useRef(false);
  useEffect(() => {
    const container = scrollRef.current;
    if (!todayKey || !container || scrolledToToday.current) {
      return;
    }
    const column = container.querySelector<HTMLElement>('[data-today]');
    if (!column) {
      return;
    }
    scrolledToToday.current = true;
    const visible = container.getBoundingClientRect();
    const target = column.getBoundingClientRect();
    if (
      target.left < visible.left + TIME_COLUMN_WIDTH ||
      target.right > visible.right
    ) {
      container.scrollBy({
        behavior: 'smooth',
        left: target.left - visible.left - TIME_COLUMN_WIDTH,
      });
    }
  }, [todayKey, scrollRef]);

  const noLessonsLabel = t('timetable.noLessonsOnThisDay');
  const colTemplate = `${TIME_COLUMN_WIDTH}px repeat(${days.length}, minmax(160px, 1fr))`;
  const minWidth = `${TIME_COLUMN_WIDTH + days.length * 160}px`;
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
              isToday={todayKey === day.key}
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
                  isCurrent={
                    !!timetableNow &&
                    timetableNow.currentSlotStart === slot.start.format('HH:mm')
                  }
                  slot={slot}
                />

                {/* Day Cells */}
                {days.map((day, i) => {
                  const slotKey = slot.start.format('HH:mm');
                  const cellKey = `${day.key}-${slotKey}`;
                  return (
                    <DayCell
                      borderClass={cn(
                        i < days.length - 1 && 'border-border border-r-2',
                        todayKey === day.key && 'bg-primary/5'
                      )}
                      cellKey={cellKey}
                      day={day}
                      emptyDayKeys={emptyDayKeys}
                      grid={grid}
                      groupDisplay={groupDisplay}
                      highlight={getCellHighlight(
                        timetableNow,
                        day.key,
                        slotKey
                      )}
                      key={cellKey}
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
