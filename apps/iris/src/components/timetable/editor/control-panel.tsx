import { useTranslation } from 'react-i18next';

import type { EditorCard } from './editor-store';

type ControlPanelProps = {
  card: EditorCard | null;
};

/** Flat 32px info strip for the hovered or selected card. */
export function ControlPanel({ card }: ControlPanelProps) {
  const { t } = useTranslation();

  if (!card) {
    return (
      <div className="border-border text-muted-foreground flex h-8 shrink-0 items-center border-b px-2 text-[11px]">
        {t('timetable.timetable.panel.hoverHint')}
      </div>
    );
  }

  return (
    <div className="border-border flex h-8 shrink-0 items-center gap-2 overflow-hidden border-b px-2 text-[11px] whitespace-nowrap">
      <span className="font-semibold">{card.subject}</span>
      <span className="truncate">{card.cohort}</span>
      {card.teacher ? <span className="truncate">{card.teacher}</span> : null}
      <span className="truncate">
        {card.room || t('timetable.timetable.panel.noRoom')}
      </span>
      <span className="text-muted-foreground">
        {card.dayLabel} {card.periodLabel} {card.timeLabel}
      </span>
      {card.week === 'all' ? null : (
        <span className="bg-muted px-1 font-mono">{card.week}</span>
      )}
      {card.hard ? (
        <span className="text-destructive">
          {t('timetable.timetable.panel.hard')}
        </span>
      ) : null}
      {card.soft ? (
        <span className="text-warning">
          {t('timetable.timetable.panel.soft')}
        </span>
      ) : null}
      {card.locked ? (
        <span className="text-muted-foreground">
          {t('timetable.timetable.card.locked')}
        </span>
      ) : null}
    </div>
  );
}
