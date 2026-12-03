import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { useTranslation } from 'react-i18next';

import type { EditorColorBy } from './editor-store';
import { EDITOR_COLOR_BY } from './editor-store';

type ColorBySelectorProps = {
  value: EditorColorBy;
  onChange: (value: EditorColorBy) => void;
};

export function ColorBySelector({ value, onChange }: ColorBySelectorProps) {
  const { t } = useTranslation();
  const label = t('timetable.timetable.colorBy.label');
  const items = EDITOR_COLOR_BY.map((colorBy) => ({
    label: t(`timetable.timetable.colorBy.${colorBy}`),
    value: colorBy,
  }));

  return (
    <Select
      aria-label={label}
      items={items}
      onValueChange={(next) => {
        if (next) {
          onChange(next as EditorColorBy);
        }
      }}
      value={value}
    >
      <SelectTrigger
        aria-label={label}
        className="border-border h-7 shrink-0 rounded-none text-xs"
        size="sm"
        title={label}
      >
        <SelectValue />
      </SelectTrigger>
    </Select>
  );
}
