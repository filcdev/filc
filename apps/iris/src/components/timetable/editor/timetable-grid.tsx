import { cn } from '@filcdev/ui/lib/utils';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { GridCard } from './card';
import type {
  EditorCard,
  EditorDay,
  EditorLayout,
  EditorPeriod,
  EditorRow,
  EditorSelectionStore,
  EditorView,
  EditorWeek,
  ViolationFlags,
} from './editor-store';
import { slotKey } from './editor-store';
import type { SlotFeedback } from './use-card-dnd';

export type GridFocus = {
  dayIndex: number;
  periodIndex: number;
  rowIndex: number;
};

type TimetableGridProps = {
  draggingPlacementIds?: readonly string[];
  feedback?: SlotFeedback | null;
  focus?: GridFocus | null;
  highlightPlacementIds?: readonly string[] | null;
  layout: EditorLayout;
  onCardClick?: (placementId: string) => void;
  onCardContextMenu?: (event: React.MouseEvent, placementId: string) => void;
  onCardPointerDown?: (event: React.PointerEvent, placementId: string) => void;
  onCellContextMenu?: (
    event: React.MouseEvent,
    dayId: string,
    periodId: string
  ) => void;
  onHover: (placementId: string | null) => void;
  selectionStore?: EditorSelectionStore;
  view: EditorView;
  week: EditorWeek;
};

type CardGroup = {
  key: string;
  cards: EditorCard[];
  dayIndex: number;
  rowIndex: number;
  span: number;
  start: number;
};

const weekOrder = { A: 0, all: 2, B: 1 } as const;

const feedbackClass = {
  blue: 'bg-sky-500/25',
  green: 'bg-emerald-500/20',
  grey: 'bg-muted-foreground/30',
  red: 'bg-destructive/30',
} as const;

const weekABadge =
  'rounded-none bg-blue-500/20 px-1 text-[9px] leading-4 font-bold text-blue-700 dark:text-blue-300';
const weekBBadge =
  'rounded-none bg-violet-500/20 px-1 text-[9px] leading-4 font-bold text-violet-700 dark:text-violet-300';

/** The header's A/B marker: one badge per week the current view shows. */
function WeekPair({ week }: { week: EditorWeek }) {
  if (week !== '0') {
    return (
      <span className={cn('shrink-0', week === 'A' ? weekABadge : weekBBadge)}>
        {week}
      </span>
    );
  }
  return (
    <span className="flex shrink-0 items-center gap-0.5">
      <span className={weekABadge}>A</span>
      <span className={weekBBadge}>B</span>
    </span>
  );
}

/** A thin A/B rule under a period header, so every slot names its week pair. */
function WeekBar({ week }: { week: EditorWeek }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-x-0 bottom-0 flex h-0.5 gap-px"
    >
      {week !== 'B' ? <span className="flex-1 bg-blue-500/60" /> : null}
      {week !== 'A' ? <span className="flex-1 bg-violet-500/60" /> : null}
    </span>
  );
}

type GridWindow = {
  rowStart: number;
  rowEnd: number;
  colStart: number;
  colEnd: number;
};

type GridCellProps = {
  column: number;
  row: number;
  dayId: string;
  periodId: string;
  entity: string;
  view: EditorView;
  zebra: boolean;
  tone: 'hard' | 'soft' | 'info' | null;
  dimmed: boolean;
};

/**
 * A slot cell is a leaf of primitives, so React.memo skips every cell the
 * selection or a menu render touches.
 */
const GridCell = memo(function GridCell({
  column,
  dayId,
  dimmed,
  entity,
  periodId,
  row,
  tone,
  view,
  zebra,
}: GridCellProps) {
  return (
    <div
      aria-hidden
      className={cn(
        'border-border bg-background relative border-r border-b',
        zebra ? 'bg-muted/20' : '',
        tone === 'hard' ? 'bg-destructive/10' : '',
        tone === 'soft' ? 'bg-warning/10' : '',
        tone === 'info' ? 'bg-primary/5' : '',
        dimmed ? 'opacity-35' : ''
      )}
      data-day={dayId}
      data-entity={entity}
      data-period={periodId}
      data-slot=""
      data-view={view}
      role="gridcell"
      style={{
        contain: 'layout paint style',
        gridColumn: column,
        gridRow: row,
      }}
    />
  );
});

type GridChromeProps = {
  days: EditorDay[];
  periods: EditorPeriod[];
  rows: EditorRow[];
  mode: EditorLayout['mode'];
  view: EditorView;
  week: EditorWeek;
  dimmed: boolean;
  slotViolations: Map<string, ViolationFlags>;
  window: GridWindow;
};

const GridChrome = memo(function GridChrome({
  days,
  dimmed,
  mode,
  periods,
  rows,
  slotViolations,
  view,
  week,
  window: gridWindow,
}: GridChromeProps) {
  const periodCount = periods.length;
  const cellTone = (dayId: string, periodId: string): GridCellProps['tone'] => {
    const flags = slotViolations.get(slotKey(dayId, periodId, week));
    if (!flags) {
      return null;
    }
    if (flags.hard) {
      return 'hard';
    }
    if (flags.soft) {
      return 'soft';
    }
    return flags.info ? 'info' : null;
  };

  return (
    <>
      <div
        className={cn(
          'bg-muted sticky top-0 left-0 z-40 border-r border-b',
          dimmed ? 'opacity-35' : ''
        )}
        style={{ gridColumn: 1, gridRow: 1 }}
      />

      {days.map((day, dayIndex) => {
        const column =
          mode === 'class' ? 2 + dayIndex : 2 + dayIndex * periodCount;
        const span = mode === 'class' ? 1 : periodCount;
        return (
          <div
            className={cn(
              'bg-muted sticky top-0 z-30 flex h-full items-center gap-1.5 overflow-hidden border-r border-b px-2 text-xs font-bold',
              dimmed ? 'opacity-35' : ''
            )}
            key={day.id}
            role="columnheader"
            style={{ gridColumn: `${column} / span ${span}`, gridRow: 1 }}
            title={`${day.label} · ${week === '0' ? 'A/B' : week}`}
          >
            <span className="min-w-0 truncate">{day.label}</span>
            <WeekPair week={week} />
          </div>
        );
      })}

      {mode === 'entity'
        ? Array.from(
            { length: gridWindow.colEnd - gridWindow.colStart },
            (_, offset) => gridWindow.colStart + offset
          ).map((column) => {
            const dayIndex = Math.floor(column / periodCount);
            const periodIndex = column % periodCount;
            const day = days[dayIndex];
            const period = periods[periodIndex];
            if (!day || !period) {
              return null;
            }
            return (
              <div
                className={cn(
                  'bg-muted sticky top-11 z-20 flex h-full items-center justify-center gap-1 overflow-hidden border-r border-b px-1 text-[9px] leading-none',
                  dimmed ? 'opacity-35' : ''
                )}
                key={`${day.id}:${period.id}`}
                role="columnheader"
                style={{ gridColumn: 2 + column, gridRow: 2 }}
                title={`${day.label} · ${period.period}. ${period.startTime}–${period.endTime} · ${week === '0' ? 'A/B' : week}`}
              >
                <span className="font-semibold">{period.period}.</span>
                <span className="text-muted-foreground truncate">
                  {period.startTime.slice(0, 5)}
                </span>
                <WeekBar week={week} />
              </div>
            );
          })
        : null}

      {mode === 'entity'
        ? rows
            .slice(gridWindow.rowStart, gridWindow.rowEnd)
            .map((row, offset) => {
              const rowIndex = gridWindow.rowStart + offset;
              return (
                <div
                  className={cn(
                    'bg-card sticky left-0 z-10 flex h-full flex-col justify-center border-r border-b px-2',
                    dimmed ? 'opacity-35' : ''
                  )}
                  key={row.key}
                  role="rowheader"
                  style={{ gridColumn: 1, gridRow: 3 + rowIndex }}
                  title={row.sublabel}
                >
                  <span className="truncate text-xs font-semibold">
                    {row.label}
                  </span>
                  {row.sublabel && row.sublabel !== row.label ? (
                    <span className="text-muted-foreground truncate text-[10px]">
                      {row.sublabel}
                    </span>
                  ) : null}
                </div>
              );
            })
        : periods.map((period, periodIndex) => (
            <div
              className={cn(
                'bg-card sticky left-0 z-10 flex h-full flex-col justify-center overflow-hidden border-r border-b px-2',
                dimmed ? 'opacity-35' : ''
              )}
              key={period.id}
              role="rowheader"
              style={{ gridColumn: 1, gridRow: 2 + periodIndex }}
              title={`${period.period}. ${period.startTime.slice(0, 5)}–${period.endTime.slice(0, 5)} · ${week === '0' ? 'A/B' : week}`}
            >
              <span className="text-xs font-semibold">{period.period}.</span>
              <span className="text-muted-foreground text-[10px]">
                {period.startTime.slice(0, 5)}–{period.endTime.slice(0, 5)}
              </span>
              <WeekBar week={week} />
            </div>
          ))}

      {mode === 'entity'
        ? rows
            .slice(gridWindow.rowStart, gridWindow.rowEnd)
            .flatMap((row, offset) => {
              const rowIndex = gridWindow.rowStart + offset;
              return Array.from(
                { length: gridWindow.colEnd - gridWindow.colStart },
                (_, columnOffset) => gridWindow.colStart + columnOffset
              ).flatMap((column) => {
                const dayIndex = Math.floor(column / periodCount);
                const periodIndex = column % periodCount;
                const day = days[dayIndex];
                const period = periods[periodIndex];
                if (!day || !period) {
                  return [];
                }
                return [
                  <GridCell
                    column={2 + column}
                    dayId={day.id}
                    dimmed={dimmed}
                    entity={row.key}
                    key={`${row.key}:${day.id}:${period.id}`}
                    periodId={period.id}
                    row={3 + rowIndex}
                    tone={cellTone(day.id, period.id)}
                    view={view}
                    zebra={rowIndex % 2 === 1}
                  />,
                ];
              });
            })
        : periods.flatMap((period, periodIndex) =>
            days.map((day, dayIndex) => (
              <GridCell
                column={2 + dayIndex}
                dayId={day.id}
                dimmed={dimmed}
                entity={day.id}
                key={`${day.id}:${period.id}`}
                periodId={period.id}
                row={2 + periodIndex}
                tone={cellTone(day.id, period.id)}
                view={view}
                zebra={periodIndex % 2 === 1}
              />
            ))
          )}
    </>
  );
});

type FocusRingProps = {
  days: EditorDay[];
  periods: EditorPeriod[];
  rows: EditorRow[];
  mode: EditorLayout['mode'];
  focus: GridFocus | null | undefined;
};

const FocusRing = memo(function FocusRing({
  days,
  focus,
  mode,
  periods,
  rows,
}: FocusRingProps) {
  if (!focus) {
    return null;
  }
  const dayIndex = Math.min(Math.max(focus.dayIndex, 0), days.length - 1);
  const periodIndex = Math.min(
    Math.max(focus.periodIndex, 0),
    periods.length - 1
  );
  const rowIndex = Math.min(Math.max(focus.rowIndex, 0), rows.length - 1);
  const column =
    mode === 'class'
      ? 2 + dayIndex
      : 2 + dayIndex * periods.length + periodIndex;
  const row = mode === 'class' ? 2 + periodIndex : 3 + rowIndex;

  return (
    <div
      aria-hidden
      className="border-primary pointer-events-none z-[3] border-2"
      style={{ gridColumn: column, gridRow: row }}
    />
  );
});

type FeedbackOverlayProps = {
  feedback: SlotFeedback | null | undefined;
  days: EditorDay[];
  periods: EditorPeriod[];
  rows: EditorRow[];
  mode: EditorLayout['mode'];
};

const FeedbackOverlay = memo(function FeedbackOverlay({
  days,
  feedback,
  mode,
  periods,
  rows,
}: FeedbackOverlayProps) {
  if (!feedback) {
    return null;
  }
  const dayIndex = days.findIndex((day) => day.id === feedback.dayId);
  const periodIndex = periods.findIndex(
    (period) => period.id === feedback.periodId
  );
  if (dayIndex < 0 || periodIndex < 0) {
    return null;
  }
  const rowIndex =
    mode === 'entity'
      ? rows.findIndex((row) => row.key === feedback.entity)
      : periodIndex;
  if (rowIndex < 0) {
    return null;
  }
  const column =
    mode === 'class'
      ? 2 + dayIndex
      : 2 + dayIndex * periods.length + periodIndex;
  const row = mode === 'class' ? 2 + periodIndex : 3 + rowIndex;
  const span =
    mode === 'class'
      ? Math.min(feedback.length, periods.length - periodIndex)
      : Math.min(feedback.length, periods.length - periodIndex);

  return (
    <div
      aria-hidden
      className={cn('pointer-events-none z-[1]', feedbackClass[feedback.tone])}
      style={
        mode === 'class'
          ? { gridColumn: column, gridRow: `${row} / span ${span}` }
          : { gridColumn: `${column} / span ${span}`, gridRow: row }
      }
    />
  );
});

function groupCards(cards: EditorCard[]): CardGroup[] {
  const groups = new Map<string, CardGroup>();
  for (const card of cards) {
    const key = `${card.rowKey}|${card.dayIndex}|${card.start}`;
    const group = groups.get(key);
    if (group) {
      group.cards.push(card);
      group.span = Math.max(group.span, card.span);
    } else {
      groups.set(key, {
        cards: [card],
        dayIndex: card.dayIndex,
        key,
        rowIndex: card.rowIndex,
        span: card.span,
        start: card.start,
      });
    }
  }
  for (const group of groups.values()) {
    group.cards.sort(
      (a, b) =>
        weekOrder[a.week] - weekOrder[b.week] || a.id.localeCompare(b.id)
    );
  }
  return [...groups.values()];
}

type CardLayerProps = {
  draggingPlacementIds: readonly string[] | null;
  groups: CardGroup[];
  highlightPlacementIds: readonly string[] | null;
  mode: EditorLayout['mode'];
  onCardClick?: (placementId: string) => void;
  onCardContextMenu?: (event: React.MouseEvent, placementId: string) => void;
  onCardPointerDown?: (event: React.PointerEvent, placementId: string) => void;
  onHover: (placementId: string | null) => void;
  periodCount: number;
  selectionStore?: EditorSelectionStore;
  window: GridWindow;
};

const CardLayer = memo(function CardLayer({
  draggingPlacementIds,
  groups,
  highlightPlacementIds,
  mode,
  onCardClick,
  onCardContextMenu,
  onCardPointerDown,
  onHover,
  periodCount,
  selectionStore,
  window: gridWindow,
}: CardLayerProps) {
  const { t } = useTranslation();
  const dragging = useMemo(
    () => (draggingPlacementIds ? new Set(draggingPlacementIds) : null),
    [draggingPlacementIds]
  );
  const dimmed = highlightPlacementIds != null;
  const highlighted = useMemo(
    () => (highlightPlacementIds ? new Set(highlightPlacementIds) : null),
    [highlightPlacementIds]
  );
  const noTeacher = t('timetable.timetable.panel.noTeacher');
  const noRoom = t('timetable.timetable.panel.noRoom');
  const locked = t('timetable.timetable.card.locked');

  return (
    <>
      {groups.map((group) => {
        const column =
          mode === 'class'
            ? 2 + group.dayIndex
            : 2 + group.dayIndex * periodCount + group.start;
        const row = mode === 'class' ? 2 + group.start : 3 + group.rowIndex;
        const span =
          mode === 'class'
            ? Math.min(group.span, periodCount - group.start)
            : Math.min(group.span, periodCount - group.start);
        if (mode === 'entity') {
          if (
            group.rowIndex < gridWindow.rowStart ||
            group.rowIndex >= gridWindow.rowEnd
          ) {
            return null;
          }
          const groupColumn = group.dayIndex * periodCount + group.start;
          if (
            groupColumn + span <= gridWindow.colStart ||
            groupColumn >= gridWindow.colEnd
          ) {
            return null;
          }
        }
        const groupHighlighted = group.cards.some((card) =>
          highlighted?.has(card.placementId)
        );
        return (
          <div
            className={cn(
              'relative z-[2] flex min-w-0 flex-row gap-px [contain:layout_paint_style]',
              dragging ? 'pointer-events-none' : '',
              dimmed && !groupHighlighted ? 'opacity-35' : ''
            )}
            key={group.key}
            style={
              mode === 'class'
                ? { gridColumn: column, gridRow: `${row} / span ${span}` }
                : {
                    gridColumn: `${column} / span ${span}`,
                    gridRow: row,
                  }
            }
          >
            {group.cards.map((card) => {
              const ariaLabel = [
                card.subject,
                card.cohort,
                card.dayLabel,
                card.periodLabel,
                card.teacher,
                card.room,
                card.noTeacher ? noTeacher : '',
                card.noRoom ? noRoom : '',
              ]
                .filter(Boolean)
                .join(', ');
              return (
                <GridCard
                  ariaLabel={ariaLabel}
                  capacity={card.capacity}
                  color={card.color}
                  compare={card.compare}
                  dragging={dragging?.has(card.placementId) ?? false}
                  ghost={card.ghost}
                  hard={card.hard}
                  highlighted={highlighted?.has(card.placementId) ?? false}
                  key={card.id}
                  locked={card.locked}
                  lockedLabel={locked}
                  noRoom={card.noRoom}
                  noRoomLabel={noRoom}
                  noTeacher={card.noTeacher}
                  noTeacherLabel={noTeacher}
                  onClick={onCardClick}
                  onContextMenu={onCardContextMenu}
                  onHover={onHover}
                  onPointerDown={onCardPointerDown}
                  placementId={card.placementId}
                  room={card.room}
                  selectionStore={selectionStore}
                  soft={card.soft}
                  subject={card.subject}
                  teacher={card.teacher}
                  title={card.title}
                  week={card.week}
                />
              );
            })}
          </div>
        );
      })}
    </>
  );
});

export function TimetableGrid({
  draggingPlacementIds,
  feedback,
  focus,
  highlightPlacementIds,
  layout,
  onCardClick,
  onCardContextMenu,
  onCardPointerDown,
  onCellContextMenu,
  onHover,
  selectionStore,
  view,
  week,
}: TimetableGridProps) {
  const { t } = useTranslation();
  const periodCount = layout.periods.length;
  const colCount = layout.days.length * periodCount;
  const columns =
    layout.mode === 'class'
      ? `7.5rem repeat(${layout.days.length}, 6.5rem)`
      : `7.5rem repeat(${colCount}, 6.5rem)`;
  const rows =
    layout.mode === 'class'
      ? `44px repeat(${layout.periods.length}, 44px)`
      : `44px 20px repeat(${layout.rows.length}, 44px)`;
  const groups = useMemo(() => groupCards(layout.cards), [layout.cards]);
  const dimmed = highlightPlacementIds != null;
  const gridRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({
    contentWidth: 3400,
    height: 600,
    left: 0,
    top: 0,
    width: 1200,
  });
  const updateViewport = useCallback(() => {
    const element = gridRef.current;
    if (!element) {
      return;
    }
    const next = {
      contentWidth: element.scrollWidth,
      height: element.clientHeight,
      left: element.scrollLeft,
      top: element.scrollTop,
      width: element.clientWidth,
    };
    setViewport((current) =>
      current.contentWidth === next.contentWidth &&
      current.height === next.height &&
      current.left === next.left &&
      current.top === next.top &&
      current.width === next.width
        ? current
        : next
    );
  }, []);
  useEffect(() => {
    const element = gridRef.current;
    if (!element) {
      return;
    }
    let frame = 0;
    const onScroll = () => {
      if (frame !== 0) {
        return;
      }
      frame = requestAnimationFrame(() => {
        frame = 0;
        updateViewport();
      });
    };
    updateViewport();
    element.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updateViewport);
    return () => {
      element.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updateViewport);
      if (frame !== 0) {
        cancelAnimationFrame(frame);
      }
    };
  }, [updateViewport]);
  const gridWindow = useMemo<GridWindow>(() => {
    if (layout.mode === 'class') {
      return {
        colEnd: layout.days.length,
        colStart: 0,
        rowEnd: layout.periods.length,
        rowStart: 0,
      };
    }
    const headerHeight = 64;
    const rowStart = Math.max(
      0,
      Math.floor(Math.max(0, viewport.top - headerHeight) / 44) - 1
    );
    const rowEnd = Math.min(
      layout.rows.length,
      Math.ceil(
        Math.max(0, viewport.top + viewport.height - headerHeight) / 44
      ) + 1
    );
    // Fixed period width, matching the grid template; the shell scrolls.
    const colWidth = 104;
    const colStart = Math.max(0, Math.floor(viewport.left / colWidth) - 1);
    const colEnd = Math.min(
      colCount,
      Math.ceil((viewport.left + viewport.width) / colWidth) + 1
    );
    return { colEnd, colStart, rowEnd, rowStart };
  }, [
    colCount,
    layout.days.length,
    layout.mode,
    layout.periods.length,
    layout.rows.length,
    viewport.height,
    viewport.left,
    viewport.top,
    viewport.width,
  ]);

  const handleContextMenu = useCallback(
    (event: React.MouseEvent) => {
      if (!onCellContextMenu) {
        return;
      }
      const cell = (event.target as HTMLElement).closest<HTMLElement>(
        '[data-slot]'
      );
      const dayId = cell?.dataset.day;
      const periodId = cell?.dataset.period;
      if (!cell || !dayId || !periodId) {
        return;
      }
      onCellContextMenu(event, dayId, periodId);
    },
    [onCellContextMenu]
  );

  return (
    <div
      aria-label={t('timetable.timetable.title')}
      className="bg-background relative min-h-0 flex-1 overflow-auto"
      data-editor-grid=""
      onContextMenu={handleContextMenu}
      ref={gridRef}
      role="grid"
      tabIndex={0}
      style={{
        display: 'grid',
        gridTemplateColumns: columns,
        gridTemplateRows: rows,
      }}
    >
      <GridChrome
        days={layout.days}
        dimmed={dimmed}
        mode={layout.mode}
        periods={layout.periods}
        rows={layout.rows}
        slotViolations={layout.slotViolations}
        view={view}
        week={week}
        window={gridWindow}
      />

      <FeedbackOverlay
        days={layout.days}
        feedback={feedback}
        mode={layout.mode}
        periods={layout.periods}
        rows={layout.rows}
      />

      <FocusRing
        days={layout.days}
        focus={focus}
        mode={layout.mode}
        periods={layout.periods}
        rows={layout.rows}
      />

      <CardLayer
        draggingPlacementIds={draggingPlacementIds ?? null}
        groups={groups}
        highlightPlacementIds={highlightPlacementIds ?? null}
        mode={layout.mode}
        onCardClick={onCardClick}
        onCardContextMenu={onCardContextMenu}
        onCardPointerDown={onCardPointerDown}
        onHover={onHover}
        periodCount={periodCount}
        selectionStore={selectionStore}
        window={gridWindow}
      />
    </div>
  );
}
