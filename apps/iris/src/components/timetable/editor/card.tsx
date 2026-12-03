import { cn } from '@filcdev/ui/lib/utils';
import { Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { EditorCard, EditorView } from './editor-store';

type CardProps = {
  card: EditorCard;
  dragging?: boolean;
  highlighted?: boolean;
  onClick?: (card: EditorCard) => void;
  onContextMenu?: (event: React.MouseEvent, card: EditorCard) => void;
  onHover: (card: EditorCard | null) => void;
  onPointerDown?: (event: React.PointerEvent, card: EditorCard) => void;
  selected?: boolean;
  view: EditorView;
};

function detailLines(
  card: EditorCard,
  view: EditorView
): { key: 'cohort' | 'room' | 'teacher'; value: string }[] {
  if (view === 'teacher') {
    return [
      { key: 'cohort', value: card.cohort },
      { key: 'room', value: card.room },
    ];
  }
  if (view === 'room') {
    return [
      { key: 'cohort', value: card.cohort },
      { key: 'teacher', value: card.teacher },
    ];
  }
  if (view === 'subject') {
    return [
      { key: 'cohort', value: card.cohort },
      { key: 'teacher', value: card.teacher },
      { key: 'room', value: card.room },
    ];
  }
  return [
    { key: 'teacher', value: card.teacher },
    { key: 'room', value: card.room },
  ];
}

export function stripeClass(card: EditorCard): string {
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

function ringClass(
  card: EditorCard,
  selected: boolean,
  highlighted: boolean
): string {
  if (highlighted) {
    return 'ring-2 ring-amber-500';
  }
  if (selected) {
    return 'ring-primary ring-2';
  }
  if (card.hard) {
    return 'ring-destructive ring-1';
  }
  if (card.soft) {
    return 'ring-1 ring-amber-500/70';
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

export function Card({
  card,
  dragging,
  highlighted,
  onClick,
  onContextMenu,
  onHover,
  onPointerDown,
  selected,
  view,
}: CardProps) {
  const { t } = useTranslation();
  const lines = detailLines(card, view).filter((line) => line.value);
  const stripe = stripeClass(card);

  return (
    <button
      aria-label={[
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
        .join(', ')}
      aria-pressed={selected}
      className={cn(
        'relative flex min-w-0 flex-1 flex-col gap-0.5 overflow-hidden rounded-md border-b-2 px-1.5 py-1 text-left shadow-sm',
        'focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:outline-none',
        dragging ? 'opacity-40' : '',
        card.ghost
          ? 'pointer-events-none border-2 border-dashed bg-transparent opacity-60'
          : '',
        card.noTeacher && !card.ghost
          ? 'border-t-2 border-t-pink-400 bg-pink-100 text-pink-900 dark:bg-pink-950 dark:text-pink-100'
          : '',
        stripe,
        ringClass(card, selected ?? false, highlighted ?? false),
        compareClass(card.compare)
      )}
      data-placement-id={card.placementId}
      disabled={card.ghost}
      onBlur={() => onHover(null)}
      onClick={() => onClick?.(card)}
      onContextMenu={(event) => {
        if (onContextMenu) {
          event.preventDefault();
          onContextMenu(event, card);
        }
      }}
      onFocus={() => onHover(card)}
      onMouseEnter={() => onHover(card)}
      onMouseLeave={() => onHover(null)}
      onPointerDown={(event) => onPointerDown?.(event, card)}
      style={{
        backgroundColor: card.noTeacher
          ? undefined
          : `color-mix(in srgb, ${card.color} 16%, transparent)`,
        borderLeft: `3px solid ${card.color}`,
      }}
      title={card.title}
      type="button"
    >
      <span className="flex min-w-0 items-start gap-1">
        <span
          className={cn(
            'min-w-0 flex-1 text-[11px] leading-[1.2] font-semibold',
            view === 'class' ? 'line-clamp-3' : 'line-clamp-2'
          )}
        >
          {card.subject || '—'}
        </span>
        {card.week === 'all' ? null : (
          <span
            className={cn(
              'shrink-0 rounded px-1 text-[9px] leading-4 font-bold',
              weekClass(card.week)
            )}
          >
            {card.week}
          </span>
        )}
        {card.locked ? (
          <Lock
            aria-label={t('timetable.timetable.card.locked')}
            className="text-muted-foreground size-3 shrink-0"
          />
        ) : null}
      </span>
      {card.noTeacher ? (
        <span className="line-clamp-1 text-[10px] leading-[1.25] font-medium">
          {t('timetable.timetable.panel.noTeacher')}
        </span>
      ) : null}
      {lines.map((line) => (
        <span
          className={cn(
            'line-clamp-1 text-[10px] leading-[1.25]',
            card.noTeacher
              ? 'text-pink-800/80 dark:text-pink-100/80'
              : 'text-muted-foreground'
          )}
          key={line.key}
        >
          {line.value}
        </span>
      ))}
      {card.noRoom ? (
        <span className="sr-only">{t('timetable.timetable.panel.noRoom')}</span>
      ) : null}
    </button>
  );
}
