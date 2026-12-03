import { Badge } from '@filcdev/ui/components/badge';
import { useTranslation } from 'react-i18next';

import type { EditorCard } from './editor-store';

type ControlPanelProps = {
  card: EditorCard | null;
};

export function ControlPanel({ card }: ControlPanelProps) {
  const { t } = useTranslation();

  if (!card) {
    return (
      <div className="bg-muted/30 text-muted-foreground rounded-md border px-3 py-2 text-sm">
        {t('timetable.timetable.panel.hoverHint')}
      </div>
    );
  }

  return (
    <div className="bg-muted/30 flex min-h-10 flex-wrap items-center gap-2 rounded-md border px-3 py-1.5 text-sm">
      <span className="font-semibold">{card.subject}</span>
      <span>{card.cohort}</span>
      {card.teacher ? <span>{card.teacher}</span> : null}
      {card.room ? (
        <span>{card.room}</span>
      ) : (
        <Badge variant="outline">{t('timetable.timetable.panel.noRoom')}</Badge>
      )}
      <span className="text-muted-foreground">
        {card.dayLabel} {card.periodLabel} {card.timeLabel}
      </span>
      {card.week === 'all' ? null : <Badge>{card.week}</Badge>}
      {card.hard ? (
        <Badge variant="destructive">
          {t('timetable.timetable.panel.hard')}
        </Badge>
      ) : null}
      {card.soft ? (
        <Badge variant="secondary">{t('timetable.timetable.panel.soft')}</Badge>
      ) : null}
      {card.locked ? (
        <Badge variant="outline">{t('timetable.timetable.card.locked')}</Badge>
      ) : null}
    </div>
  );
}
