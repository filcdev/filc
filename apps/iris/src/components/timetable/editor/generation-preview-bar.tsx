import { Button } from '@filcdev/ui/components/button';
import { useTranslation } from 'react-i18next';

import type { GenerationRun } from '@/hooks/timetable-generation';

type GenerationPreviewBarProps = {
  run: GenerationRun;
  applying: boolean;
  onAccept: () => void;
  onDiscard: () => void;
};

/** The unapplied result over the grid: Accept writes it, Discard keeps the draft. */
export function GenerationPreviewBar({
  applying,
  onAccept,
  onDiscard,
  run,
}: GenerationPreviewBarProps) {
  const { t } = useTranslation();
  return (
    <div className="border-primary/40 bg-primary/10 flex shrink-0 flex-wrap items-center gap-2 border-b px-2 py-1 text-xs">
      <span className="font-medium">
        {t('timetable.timetable.generation.previewTitle')}
      </span>
      <span className="text-muted-foreground tabular-nums">
        {t('timetable.timetable.generation.previewSummary', {
          hard: run.hardViolations ?? 0,
          placed: run.placed,
          total: run.total,
        })}
      </span>
      {run.unplacedReasons.length > 0 ? (
        <span className="text-warning">
          {t('timetable.timetable.generation.previewUnplaced', {
            count: run.unplacedReasons.length,
          })}
        </span>
      ) : null}
      <div className="ml-auto flex items-center gap-2">
        <Button onClick={onDiscard} size="sm" variant="ghost">
          {t('timetable.timetable.generation.discard')}
        </Button>
        <Button disabled={applying} onClick={onAccept} size="sm">
          {t('timetable.timetable.generation.accept')}
        </Button>
      </div>
    </div>
  );
}
