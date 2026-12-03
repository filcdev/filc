import {
  ToggleGroup,
  ToggleGroupItem,
} from '@filcdev/ui/components/toggle-group';
import { useTranslation } from 'react-i18next';

import type { EditorView } from './editor-store';
import { EDITOR_VIEWS } from './editor-store';

type ViewSwitcherProps = {
  value: EditorView;
  onChange: (value: EditorView) => void;
};

export function ViewSwitcher({ value, onChange }: ViewSwitcherProps) {
  const { t } = useTranslation();

  return (
    <ToggleGroup
      aria-label={t('timetable.timetable.view.label')}
      className="flex-wrap"
      onValueChange={(next) => {
        const selected = next[0];
        if (selected) {
          onChange(selected as EditorView);
        }
      }}
      value={[value]}
    >
      {EDITOR_VIEWS.map((view) => (
        <ToggleGroupItem
          aria-label={t(`timetable.timetable.view.${view}`)}
          key={view}
          title={t(`timetable.timetable.view.${view}`)}
          value={view}
        >
          {t(`timetable.timetable.view.${view}`)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
