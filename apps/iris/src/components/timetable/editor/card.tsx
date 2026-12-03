import { cn } from '@filcdev/ui/lib/utils';
import { Lock } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import type { EditorCard, EditorSelectionStore } from './editor-store';

type CardProps = {
  card: EditorCard;
  dragging?: boolean;
  highlighted?: boolean;
  onClick?: (card: EditorCard) => void;
  onContextMenu?: (event: React.MouseEvent, card: EditorCard) => void;
  onHover: (card: EditorCard | null) => void;
  onPointerDown?: (event: React.PointerEvent, card: EditorCard) => void;
  selected?: boolean;
  view: string;
};

export type GridCardProps = {
  placementId: string;
  subject: string;
  teacher: string;
  room: string;
  week: EditorCard['week'];
  color: string;
  compare: EditorCard['compare'];
  ghost: boolean;
  locked: boolean;
  noRoom: boolean;
  noTeacher: boolean;
  hard: boolean;
  soft: boolean;
  capacity: boolean;
  selected?: boolean;
  selectionStore?: EditorSelectionStore;
  dragging: boolean;
  highlighted: boolean;
  ariaLabel: string;
  lockedLabel: string;
  noRoomLabel: string;
  noTeacherLabel: string;
  title: string;
  onClick?: (placementId: string) => void;
  onContextMenu?: (event: React.MouseEvent, placementId: string) => void;
  onHover?: (placementId: string | null) => void;
  onPointerDown?: (event: React.PointerEvent, placementId: string) => void;
};

export function stripeClass(
  card: Pick<EditorCard, 'capacity' | 'hard' | 'noRoom' | 'noTeacher'>
): string {
  if (card.hard) {
    return 'border-b-destructive';
  }
  if (card.capacity) {
    return 'border-b-purple-500';
  }
  if (card.noRoom) {
    return 'border-b-white';
  }
  if (card.noTeacher) {
    return 'border-b-pink-400';
  }
  return 'border-b-transparent';
}

function ringClass(hard: boolean, soft: boolean, highlighted: boolean): string {
  if (highlighted) {
    return 'ring-2 ring-warning ring-inset';
  }
  if (hard) {
    return 'ring-destructive ring-2 ring-inset';
  }
  if (soft) {
    return 'ring-warning/70 ring-1 ring-inset';
  }
  return '';
}

export function weekClass(week: EditorCard['week']): string {
  return week === 'A'
    ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
    : 'bg-violet-500/15 text-violet-700 dark:text-violet-300';
}

export function compareClass(compare: EditorCard['compare']): string {
  if (compare === 'added') {
    return 'outline outline-2 outline-emerald-500';
  }
  if (compare === 'moved') {
    return 'outline outline-2 outline-amber-500';
  }
  if (compare === 'removed') {
    return 'outline-destructive outline-2 outline-dashed';
  }
  return '';
}

/**
 * The card is memoized on primitives only: a selection or a drag changes the
 * boolean for the cards it touches, never the other 1600.
 */
export const GridCard = memo(function GridCard({
  ariaLabel,
  capacity,
  color,
  compare,
  dragging,
  ghost,
  hard,
  highlighted,
  locked,
  lockedLabel,
  noRoom,
  noRoomLabel,
  noTeacher,
  noTeacherLabel,
  onClick,
  onContextMenu,
  onHover,
  onPointerDown,
  placementId,
  room,
  selected = false,
  selectionStore,
  soft,
  subject,
  teacher,
  title,
  week,
}: GridCardProps) {
  const isSelected = selectionStore
    ? selectionStore.isSelected(placementId)
    : selected;
  const stripe = stripeClass({
    capacity,
    hard,
    noRoom,
    noTeacher,
  });

  return (
    <button
      aria-label={ariaLabel}
      aria-pressed={isSelected}
      className={cn(
        'relative flex h-full w-full min-w-0 flex-col justify-center gap-0 overflow-hidden rounded-none border-l-2 px-1 py-0.5 text-left text-[11px] leading-[1.15]',
        'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset',
        'border-border border-b-2',
        stripe,
        dragging ? 'opacity-40' : '',
        ghost
          ? 'pointer-events-none border-2 border-dashed bg-transparent opacity-60'
          : '',
        noTeacher && !ghost
          ? 'border-t-2 border-t-pink-400 bg-pink-100 text-pink-900 dark:bg-pink-950 dark:text-pink-100'
          : '',
        ringClass(hard && !isSelected, soft && !isSelected, highlighted),
        compareClass(compare)
      )}
      data-placement-id={placementId}
      data-selected={isSelected}
      disabled={ghost}
      onBlur={() => onHover?.(null)}
      onClick={() => onClick?.(placementId)}
      onContextMenu={(event) => {
        if (onContextMenu) {
          event.preventDefault();
          onContextMenu(event, placementId);
        }
      }}
      onFocus={() => onHover?.(placementId)}
      onMouseEnter={() => onHover?.(placementId)}
      onMouseLeave={() => onHover?.(null)}
      onPointerDown={(event) => onPointerDown?.(event, placementId)}
      style={{
        backgroundColor: noTeacher
          ? undefined
          : `color-mix(in srgb, ${color} 16%, transparent)`,
        borderLeftColor: color,
      }}
      title={title}
      type="button"
    >
      <span className="flex min-w-0 items-center gap-1">
        <span className="min-w-0 flex-1 truncate font-semibold">
          {subject || '—'}
        </span>
        {week === 'all' || ghost ? null : (
          <span
            className={cn(
              'shrink-0 rounded-none px-0.5 text-[9px] leading-4 font-bold',
              weekClass(week)
            )}
          >
            {week}
          </span>
        )}
        {locked ? (
          <Lock
            aria-label={lockedLabel}
            className="text-muted-foreground size-3 shrink-0"
          />
        ) : null}
      </span>
      <span className="flex min-w-0 items-baseline gap-1 text-[10px] leading-[1.2]">
        <span
          className={cn(
            'min-w-0 truncate',
            noTeacher ? 'font-medium' : 'text-muted-foreground'
          )}
        >
          {noTeacher ? noTeacherLabel : teacher || '—'}
        </span>
        {room ? (
          <span className="text-muted-foreground min-w-0 truncate">{room}</span>
        ) : null}
      </span>
      {noRoom ? <span className="sr-only">{noRoomLabel}</span> : null}
    </button>
  );
});

/**
 * The legacy single-card entry point, kept for callers and tests that hold a
 * full `EditorCard`. The grid uses `GridCard` directly.
 */
export const Card = memo(function Card({
  card,
  dragging = false,
  highlighted = false,
  onClick,
  onContextMenu,
  onHover,
  onPointerDown,
  selected = false,
}: CardProps) {
  const { t } = useTranslation();
  const ariaLabel = [
    card.subject,
    card.cohort,
    card.dayLabel,
    card.periodLabel,
    card.teacher,
    card.room,
    card.noTeacher ? t('timetable.timetable.panel.noTeacher') : '',
    card.noRoom ? t('timetable.timetable.panel.noRoom') : '',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <GridCard
      ariaLabel={ariaLabel}
      capacity={card.capacity}
      color={card.color}
      compare={card.compare}
      dragging={dragging}
      ghost={card.ghost}
      hard={card.hard}
      highlighted={highlighted}
      locked={card.locked}
      lockedLabel={t('timetable.timetable.card.locked')}
      noRoom={card.noRoom}
      noRoomLabel={t('timetable.timetable.panel.noRoom')}
      noTeacher={card.noTeacher}
      noTeacherLabel={t('timetable.timetable.panel.noTeacher')}
      onClick={onClick ? () => onClick(card) : undefined}
      onContextMenu={
        onContextMenu ? (event) => onContextMenu(event, card) : undefined
      }
      onHover={(placementId) =>
        onHover(placementId === card.placementId ? card : null)
      }
      onPointerDown={
        onPointerDown ? (event) => onPointerDown(event, card) : undefined
      }
      placementId={card.placementId}
      room={card.room}
      selected={selected}
      soft={card.soft}
      subject={card.subject}
      teacher={card.teacher}
      title={card.title}
      week={card.week}
    />
  );
});
