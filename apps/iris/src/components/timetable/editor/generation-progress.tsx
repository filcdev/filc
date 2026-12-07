import { Button } from '@filcdev/ui/components/button';
import { useTranslation } from 'react-i18next';

import type { GenerationRun } from '@/hooks/timetable-generation';

type GenerationProgressProps = {
  run: GenerationRun;
  onCancel: () => void;
  onPreview?: () => void;
  cancelling: boolean;
};

const STATUS_KEY = {
  cancelled: 'cancelled',
  done: 'done',
  failed: 'failed',
  queued: 'queued',
  running: 'running',
} as const;

/** The live state of one run: progress, score and the way out. */
export function GenerationProgress({
  cancelling,
  onCancel,
  onPreview,
  run,
}: GenerationProgressProps) {
  const { t } = useTranslation();
  const running = run.status === 'queued' || run.status === 'running';
  const last = run.trace.at(-1);

  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">
          {t(`timetable.timetable.generation.status.${STATUS_KEY[run.status]}`)}
        </span>
        <span className="text-muted-foreground tabular-nums">
          {run.progress}%
        </span>
      </div>
      <div
        aria-label={t('timetable.timetable.generation.progress')}
        aria-valuemax={100}
        aria-valuemin={0}
        aria-valuenow={run.progress}
        className="bg-muted h-2 w-full overflow-hidden rounded"
        role="progressbar"
      >
        <div
          className="bg-primary h-full transition-[width]"
          style={{ width: `${run.progress}%` }}
        />
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
        <dt className="text-muted-foreground">
          {t('timetable.timetable.generation.placed')}
        </dt>
        <dd className="text-right tabular-nums">
          {run.placed} / {run.total}
        </dd>
        <dt className="text-muted-foreground">
          {t('timetable.timetable.generation.hard')}
        </dt>
        <dd className="text-right tabular-nums">{run.hardViolations ?? '—'}</dd>
        <dt className="text-muted-foreground">
          {t('timetable.timetable.generation.bestFitness')}
        </dt>
        <dd className="text-right tabular-nums">{run.bestFitness ?? '—'}</dd>
        <dt className="text-muted-foreground">
          {t('timetable.timetable.generation.generation')}
        </dt>
        <dd className="text-right tabular-nums">{last?.generation ?? '—'}</dd>
      </dl>
      {run.error ? (
        <p className="text-destructive">
          {t('timetable.timetable.generation.error', { error: run.error })}
        </p>
      ) : null}
      {run.unplacedReasons.length > 0 ? (
        <ul className="max-h-32 space-y-0.5 overflow-auto">
          {run.unplacedReasons.map((reason) => (
            <li
              className="text-muted-foreground flex justify-between gap-2"
              key={reason.requirementId}
            >
              <span className="truncate">{reason.requirementId}</span>
              <span className="shrink-0 tabular-nums">
                {t(`timetable.timetable.generation.reasons.${reason.reason}`, {
                  count: reason.missing,
                })}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex justify-end gap-2">
        {running ? (
          <Button
            disabled={cancelling}
            onClick={onCancel}
            size="sm"
            variant="outline"
          >
            {t('timetable.timetable.generation.cancel')}
          </Button>
        ) : null}
        {run.status === 'done' && onPreview ? (
          <Button onClick={onPreview} size="sm">
            {t('timetable.timetable.generation.preview')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
