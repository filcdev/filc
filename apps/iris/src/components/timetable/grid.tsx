import { cn } from '@filcdev/ui/lib/utils';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { usePinchZoom } from '@/hooks/use-pinch-zoom';

import {
  filterLessonsForGroupDisplay,
  getLessonGroupEmphasis,
  type GroupDisplay,
} from './helpers';
import { LessonCard } from './lesson-card';
import type { LessonOverlayLookup } from './lesson-overlay';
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
};

type DayHeaderCellProps = {
  day: DayColumn;
  isEmpty: boolean;
  showBorder: boolean;
};

function DayHeaderCell({ day, isEmpty, showBorder }: DayHeaderCellProps) {
  return (
    <div
      className={cn(
        'p-3 text-center',
        showBorder && 'border-border border-r-2'
      )}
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

function TimeCell({ slot }: { slot: TimeSlot }) {
  return (
    <div className="border-border bg-muted/30 flex flex-col items-center justify-center border-r py-2">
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
                <TimeCell slot={slot} />

                {/* Day Cells */}
                {days.map((day, i) => {
                  const cellKey = `${day.key}-${slot.start.format('HH:mm')}`;
                  return (
                    <DayCell
                      borderClass={
                        i < days.length - 1 ? 'border-border border-r-2' : ''
                      }
                      cellKey={cellKey}
                      day={day}
                      emptyDayKeys={emptyDayKeys}
                      grid={grid}
                      groupDisplay={groupDisplay}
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
