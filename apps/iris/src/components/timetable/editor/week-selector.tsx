import {
  ToggleGroup,
  ToggleGroupItem,
} from '@filcdev/ui/components/toggle-group';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@filcdev/ui/components/tooltip';
import { useTranslation } from 'react-i18next';

import type { EditorWeek } from './editor-store';

type WeekSelectorProps = {
  value: EditorWeek;
  onChange: (value: EditorWeek) => void;
};

export function WeekSelector({ value, onChange }: WeekSelectorProps) {
  const { t } = useTranslation();
  const items: {
    label: string;
    short: string;
    tone: 'default' | 'weekA' | 'weekB';
    value: EditorWeek;
  }[] = [
    {
      label: t('timetable.weekAll'),
      short: 'A+B',
      tone: 'default',
      value: '0',
    },
    { label: t('timetable.weekA'), short: 'A', tone: 'weekA', value: 'A' },
    { label: t('timetable.weekB'), short: 'B', tone: 'weekB', value: 'B' },
  ];

  return (
    <ToggleGroup
      aria-label={t('timetable.weekFilterLabel')}
      onValueChange={(next) => {
        const selected = next[0];
        if (selected) {
          onChange(selected as EditorWeek);
        }
      }}
      value={[value]}
    >
      {items.map((item) => (
        <Tooltip key={item.value}>
          <TooltipTrigger
            render={
              <ToggleGroupItem
                aria-label={item.label}
                title={item.label}
                tone={item.tone}
                value={item.value}
              />
            }
          >
            {item.short}
          </TooltipTrigger>
          <TooltipContent>{item.label}</TooltipContent>
        </Tooltip>
      ))}
    </ToggleGroup>
  );
}
