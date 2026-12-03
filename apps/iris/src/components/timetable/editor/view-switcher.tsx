import { cn } from '@filcdev/ui/lib/utils';
import { useTranslation } from 'react-i18next';

import type { EditorView } from './editor-store';
import { EDITOR_VIEWS } from './editor-store';

type ViewSwitcherProps = {
  value: EditorView;
  onChange: (value: EditorView) => void;
};

/** Flat segmented view switch: 28px tall, square, selected by background. */
export function ViewSwitcher({ value, onChange }: ViewSwitcherProps) {
  const { t } = useTranslation();

  return (
    <div
      aria-label={t('timetable.timetable.view.label')}
      className="border-border bg-background flex h-7 shrink-0 items-stretch border"
      role="group"
    >
      {EDITOR_VIEWS.map((view) => {
        const label = t(`timetable.timetable.view.${view}`);
        return (
          <button
            aria-pressed={value === view}
            className={cn(
              'border-border h-full rounded-none border-l px-2 text-xs whitespace-nowrap first:border-l-0',
              value === view
                ? 'bg-secondary text-secondary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            )}
            key={view}
            onClick={() => onChange(view)}
            title={label}
            type="button"
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
