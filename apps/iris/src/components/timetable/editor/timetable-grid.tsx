import { cn } from '@filcdev/ui/lib/utils';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { Card } from './card';
import type {
  EditorCard,
  EditorLayout,
  EditorView,
  EditorWeek,
} from './editor-store';
import type { SlotFeedback } from './use-card-dnd';

type TimetableGridProps = {
  draggingPlacementIds?: readonly string[];
  feedback?: SlotFeedback | null;
  highlightPlacementIds?: readonly string[] | null;
  layout: EditorLayout;
  onCardClick?: (card: EditorCard) => void;
  onCardContextMenu?: (event: React.MouseEvent, card: EditorCard) => void;
  onCardPointerDown?: (event: React.PointerEvent, card: EditorCard) => void;
  onCellContextMenu?: (
    event: React.MouseEvent,
    dayId: string,
    periodId: string
  ) => void;
  onHover: (card: EditorCard | null) => void;
  selectedPlacementIds?: readonly string[];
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
  green: 'bg-emerald-500/25',
  grey: 'bg-muted-foreground/30',
  red: 'bg-destructive/30',
} as const;

const weekABadge =
  'rounded bg-blue-500/20 px-1 text-[9px] leading-4 font-bold text-blue-700 dark:text-blue-300';
const weekBBadge =
  'rounded bg-violet-500/20 px-1 text-[9px] leading-4 font-bold text-violet-700 dark:text-violet-300';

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

function feedbackTone(
  feedback: SlotFeedback | null | undefined,
  layout: EditorLayout,
  dayId: string,
  periodId: string,
  entity: string | null,
  view: EditorView
): string | null {
  if (!feedback || feedback.dayId !== dayId) {
    return null;
  }
  if (view === 'whole' && entity && !feedback.cohortIds.includes(entity)) {
    return null;
  }
  const start = layout.periods.findIndex(
    (period) => period.id === feedback.periodId
  );
  const index = layout.periods.findIndex((period) => period.id === periodId);
  if (start < 0 || index < start || index >= start + feedback.length) {
    return null;
  }
  return feedbackClass[feedback.tone];
}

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

export function TimetableGrid({
  draggingPlacementIds,
  feedback,
  highlightPlacementIds,
  layout,
  onCardClick,
  onCardContextMenu,
  onCardPointerDown,
  onCellContextMenu,
  onHover,
  selectedPlacementIds,
  view,
  week,
}: TimetableGridProps) {
  const { t } = useTranslation();
  const highlighted = new Set(highlightPlacementIds ?? []);
  const dimmed = highlightPlacementIds != null;
  const groups = useMemo(() => groupCards(layout.cards), [layout.cards]);
  const periodCount = layout.periods.length;
  const columns =
    layout.mode === 'class'
      ? `4rem repeat(${layout.days.length}, minmax(7rem, 1fr))`
      : `4rem repeat(${layout.days.length * periodCount}, minmax(3.5rem, 1fr))`;
  const rows =
    layout.mode === 'class'
      ? `2rem repeat(${layout.periods.length}, 3.25rem)`
      : `2rem 2rem repeat(${layout.rows.length}, 3.25rem)`;

  return (
    <div
      aria-label={t('timetable.timetable.title')}
      className="bg-card relative min-h-0 flex-1 overflow-auto rounded-md border"
      role="grid"
      style={{
        display: 'grid',
        gridTemplateColumns: columns,
        gridTemplateRows: rows,
      }}
    >
      <div
        className={cn(
          'bg-muted sticky top-0 left-0 z-30 border-r border-b',
          dimmed ? 'opacity-35' : ''
        )}
        style={{ gridColumn: 1, gridRow: 1 }}
      />

      {layout.days.map((day, dayIndex) => {
        const column =
          layout.mode === 'class' ? 2 + dayIndex : 2 + dayIndex * periodCount;
        const span = layout.mode === 'class' ? 1 : periodCount;
        return (
          <div
            className={cn(
              'bg-muted sticky top-0 z-20 flex items-center gap-1.5 overflow-hidden border-r border-b px-2 text-xs font-bold',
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

      {layout.mode === 'entity'
        ? layout.days.flatMap((day, dayIndex) =>
            layout.periods.map((period, periodIndex) => (
              <div
                className={cn(
                  'bg-muted sticky top-8 z-20 flex flex-col items-center justify-center overflow-hidden border-r border-b text-[10px] leading-tight',
                  dimmed ? 'opacity-35' : ''
                )}
                key={`${day.id}:${period.id}`}
                role="columnheader"
                style={{
                  gridColumn: 2 + dayIndex * periodCount + periodIndex,
                  gridRow: 2,
                }}
                title={`${day.label} · ${period.period}. ${period.startTime}–${period.endTime} · ${week === '0' ? 'A/B' : week}`}
              >
                <span className="font-semibold">{period.period}.</span>
                <span className="text-muted-foreground">
                  {period.startTime.slice(0, 5)}
                </span>
                <WeekBar week={week} />
              </div>
            ))
          )
        : null}

      {layout.mode === 'entity'
        ? layout.rows.map((row, rowIndex) => (
            <div
              className={cn(
                'bg-card sticky left-0 z-10 flex flex-col justify-center border-r border-b px-2',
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
          ))
        : layout.periods.map((period, periodIndex) => (
            <div
              className={cn(
                'bg-card sticky left-0 z-10 flex flex-col justify-center overflow-hidden border-r border-b px-2',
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

      {layout.mode === 'entity'
        ? layout.rows.flatMap((row, rowIndex) =>
            layout.days.flatMap((day, dayIndex) =>
              layout.periods.map((period, periodIndex) => (
                <div
                  aria-hidden
                  className={cn(
                    'border-border/60 bg-background/40 border-r border-b',
                    dimmed ? 'opacity-35' : '',
                    feedbackTone(
                      feedback,
                      layout,
                      day.id,
                      period.id,
                      row.key,
                      view
                    )
                  )}
                  data-day={day.id}
                  data-entity={row.key}
                  data-period={period.id}
                  data-slot=""
                  data-view={view}
                  key={`${row.key}:${day.id}:${period.id}`}
                  onContextMenu={(event) =>
                    onCellContextMenu?.(event, day.id, period.id)
                  }
                  role="gridcell"
                  style={{
                    gridColumn: 2 + dayIndex * periodCount + periodIndex,
                    gridRow: 3 + rowIndex,
                  }}
                />
              ))
            )
          )
        : layout.periods.flatMap((period, periodIndex) =>
            layout.days.map((day, dayIndex) => (
              <div
                aria-hidden
                className={cn(
                  'border-border/60 bg-background/40 border-r border-b',
                  dimmed ? 'opacity-35' : '',
                  feedbackTone(feedback, layout, day.id, period.id, null, view)
                )}
                data-day={day.id}
                data-entity={day.id}
                data-period={period.id}
                data-slot=""
                data-view={view}
                key={`${day.id}:${period.id}`}
                onContextMenu={(event) =>
                  onCellContextMenu?.(event, day.id, period.id)
                }
                role="gridcell"
                style={{
                  gridColumn: 2 + dayIndex,
                  gridRow: 2 + periodIndex,
                }}
              />
            ))
          )}

      {groups.map((group) => {
        const column =
          layout.mode === 'class'
            ? 2 + group.dayIndex
            : 2 + group.dayIndex * periodCount + group.start;
        const row =
          layout.mode === 'class' ? 2 + group.start : 3 + group.rowIndex;
        const span =
          layout.mode === 'class'
            ? Math.min(group.span, layout.periods.length - group.start)
            : Math.min(group.span, periodCount - group.start);
        const card = group.cards[0];
        if (!card) {
          return null;
        }
        const groupHighlighted = group.cards.some((item) =>
          highlighted.has(item.placementId)
        );
        return (
          <div
            className={cn(
              'relative z-[2] flex min-w-0 flex-row gap-0.5 p-0.5',
              draggingPlacementIds !== undefined ? 'pointer-events-none' : '',
              dimmed && !groupHighlighted ? 'opacity-35' : ''
            )}
            key={group.key}
            style={
              layout.mode === 'class'
                ? {
                    gridColumn: column,
                    gridRow: `${row} / span ${span}`,
                  }
                : {
                    gridColumn: `${column} / span ${span}`,
                    gridRow: row,
                  }
            }
          >
            {group.cards.map((item) => (
              <Card
                card={item}
                dragging={draggingPlacementIds?.includes(item.placementId)}
                highlighted={highlighted.has(item.placementId)}
                key={item.id}
                onClick={onCardClick}
                onContextMenu={onCardContextMenu}
                onHover={onHover}
                onPointerDown={onCardPointerDown}
                selected={selectedPlacementIds?.includes(item.placementId)}
                view={view}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}
