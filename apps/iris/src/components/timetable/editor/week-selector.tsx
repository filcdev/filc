import { cn } from '@filcdev/ui/lib/utils';
import { useTranslation } from 'react-i18next';

import type { EditorWeek } from './editor-store';

type WeekSelectorProps = {
  value: EditorWeek;
  onChange: (value: EditorWeek) => void;
};

const WEEKS: { short: string; key: string; value: EditorWeek }[] = [
  { key: 'timetable.weekAll', short: 'A+B', value: '0' },
  { key: 'timetable.weekA', short: 'A', value: 'A' },
  { key: 'timetable.weekB', short: 'B', value: 'B' },
];

/** Flat segmented week switch: 28px tall, square, selected by background. */
export function WeekSelector({ value, onChange }: WeekSelectorProps) {
  const { t } = useTranslation();

  return (
    <div
      aria-label={t('timetable.weekFilterLabel')}
      className="border-border bg-background flex h-7 shrink-0 items-stretch border"
      role="group"
    >
      {WEEKS.map((week) => {
        const label = t(week.key);
        return (
          <button
            aria-label={label}
            aria-pressed={value === week.value}
            className={cn(
              'border-border h-full w-8 rounded-none border-l px-0 text-xs tabular-nums first:border-l-0',
              value === week.value
                ? 'bg-secondary text-secondary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            )}
            key={week.value}
            onClick={() => onChange(week.value)}
            title={label}
            type="button"
          >
            {week.short}
          </button>
        );
      })}
    </div>
  );
}
