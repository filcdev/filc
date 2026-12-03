import {
  ToggleGroup,
  ToggleGroupItem,
} from '@filcdev/ui/components/toggle-group';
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
    tone: 'default' | 'weekA' | 'weekB';
    value: EditorWeek;
  }[] = [
    { label: t('timetable.weekAll'), tone: 'default', value: '0' },
    { label: t('timetable.weekA'), tone: 'weekA', value: 'A' },
    { label: t('timetable.weekB'), tone: 'weekB', value: 'B' },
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
        <ToggleGroupItem
          aria-label={item.label}
          key={item.value}
          title={item.label}
          tone={item.tone}
          value={item.value}
        >
          {item.value === '0' ? '0' : item.value}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
