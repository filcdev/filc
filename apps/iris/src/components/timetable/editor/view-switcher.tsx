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
      {EDITOR_VIEWS.map((view) => {
        const label = t(`timetable.timetable.view.${view}`);
        return (
          <Tooltip key={view}>
            <TooltipTrigger
              render={
                <ToggleGroupItem
                  aria-label={label}
                  title={label}
                  value={view}
                />
              }
            >
              {label}
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        );
      })}
    </ToggleGroup>
  );
}
