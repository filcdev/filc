import { Button } from '@filcdev/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import { Label } from '@filcdev/ui/components/label';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  type GenerationRun,
  useCancelGeneration,
  useGenerationRun,
  useStartGeneration,
  useTestGeneration,
} from '@/hooks/timetable-generation';

import { GenerationProgress } from './generation-progress';

type GenerateDialogProps = {
  timetableId: string;
  cohorts: readonly { id: string; name: string }[];
  teachers: readonly { id: string; name: string }[];
  enabled: boolean;
  onOpenChange: (open: boolean) => void;
  onPreview: (run: GenerationRun) => void;
  open: boolean;
};

type Mode = 'normal' | 'draft';
type Complexity = 'normal' | 'large' | 'max';
type Scope = 'all' | 'class' | 'teacher';

/** The generate dialog: test, mode, complexity, subset, progress and cancel. */
export function GenerateDialog({
  cohorts,
  enabled,
  onOpenChange,
  onPreview,
  open,
  teachers,
  timetableId,
}: GenerateDialogProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>('normal');
  const [complexity, setComplexity] = useState<Complexity>('normal');
  const [scope, setScope] = useState<Scope>('all');
  const [target, setTarget] = useState('');
  const [runId, setRunId] = useState<string | null>(null);
  const runQuery = useGenerationRun(runId);
  const run = runQuery.data;

  const setStarted = (started: GenerationRun) => {
    setRunId(started.id);
  };
  const start = useStartGeneration({ onStarted: setStarted });
  const test = useTestGeneration({ onStarted: setStarted });
  const cancel = useCancelGeneration();

  const subset = (() => {
    if (scope === 'class') {
      return { cohortIds: [target] };
    }
    if (scope === 'teacher') {
      return { teacherIds: [target] };
    }
    return {};
  })();
  const targetReady = scope === 'all' || target !== '';
  const busy = start.isPending || test.isPending;

  const modeItems = [
    { label: t('timetable.timetable.generation.mode.normal'), value: 'normal' },
    { label: t('timetable.timetable.generation.mode.draft'), value: 'draft' },
  ];
  const complexityItems = [
    {
      label: t('timetable.timetable.generation.complexity.normal'),
      value: 'normal',
    },
    {
      label: t('timetable.timetable.generation.complexity.large'),
      value: 'large',
    },
    { label: t('timetable.timetable.generation.complexity.max'), value: 'max' },
  ];
  const scopeItems = [
    { label: t('timetable.timetable.generation.scope.all'), value: 'all' },
    { label: t('timetable.timetable.generation.scope.class'), value: 'class' },
    {
      label: t('timetable.timetable.generation.scope.teacher'),
      value: 'teacher',
    },
  ];
  const entityItems =
    scope === 'class'
      ? cohorts.map((cohort) => ({ label: cohort.name, value: cohort.id }))
      : teachers.map((teacher) => ({ label: teacher.name, value: teacher.id }));

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('timetable.timetable.generation.title')}</DialogTitle>
          <DialogDescription>
            {t('timetable.timetable.generation.description')}
          </DialogDescription>
        </DialogHeader>
        {run ? (
          <div className="space-y-3">
            <GenerationProgress
              cancelling={cancel.isPending}
              onCancel={() => {
                if (runId) {
                  cancel.mutate({ id: runId });
                }
              }}
              onPreview={() => onPreview(run)}
              run={run}
            />
            {run.status !== 'queued' && run.status !== 'running' ? (
              <Button onClick={() => setRunId(null)} size="sm" variant="ghost">
                {t('timetable.timetable.generation.again')}
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>{t('timetable.timetable.generation.modeLabel')}</Label>
                <Select
                  items={modeItems}
                  onValueChange={(value) => setMode(value as Mode)}
                  value={mode}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>
                  {t('timetable.timetable.generation.complexityLabel')}
                </Label>
                <Select
                  items={complexityItems}
                  onValueChange={(value) => setComplexity(value as Complexity)}
                  value={complexity}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>{t('timetable.timetable.generation.scopeLabel')}</Label>
                <Select
                  items={scopeItems}
                  onValueChange={(value) => {
                    setScope(value as Scope);
                    setTarget('');
                  }}
                  value={scope}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                </Select>
              </div>
              {scope === 'all' ? null : (
                <div className="space-y-1">
                  <Label>
                    {t(`timetable.timetable.generation.scope.${scope}`)}
                  </Label>
                  <Select
                    items={entityItems}
                    onValueChange={(value) => setTarget(value ?? '')}
                    value={target}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                  </Select>
                </div>
              )}
            </div>
            <p className="text-muted-foreground text-xs">
              {t(`timetable.timetable.generation.complexityHint.${complexity}`)}
            </p>
            <div className="flex justify-end gap-2">
              <Button
                disabled={!enabled || !targetReady || busy}
                onClick={() => {
                  test.mutate({ mode, subset, timetableId });
                }}
                title={t('timetable.timetable.generation.testHint')}
                variant="outline"
              >
                {t('timetable.timetable.generation.test')}
              </Button>
              <Button
                disabled={!enabled || !targetReady || busy}
                onClick={() => {
                  start.mutate({ complexity, mode, subset, timetableId });
                }}
              >
                {t('timetable.timetable.generation.start')}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
