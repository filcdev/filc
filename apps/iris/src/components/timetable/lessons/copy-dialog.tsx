import { Button } from '@filcdev/ui/components/button';
import { Checkbox } from '@filcdev/ui/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import { Label } from '@filcdev/ui/components/label';
import { Spinner } from '@filcdev/ui/components/spinner';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { useCopyLessons } from '@/hooks/timetable-curriculum';

import { MultiSelect } from './multi-select';

type CopyDialogProps = {
  grid: {
    cohorts: { id: string; name: string; short: string }[];
  };
  onOpenChange: (open: boolean) => void;
  open: boolean;
  requirementIds: string[];
  sourceCohortIds: string[];
};

/** Copy selected requirements to other classes, skipping or overwriting clashes. */
export function CopyDialog({
  grid,
  onOpenChange,
  open,
  requirementIds,
  sourceCohortIds,
}: CopyDialogProps) {
  const { t } = useTranslation();
  const [targets, setTargets] = useState<string[]>([]);
  const [overwrite, setOverwrite] = useState(false);
  const copyLessons = useCopyLessons({ onSaved: () => onOpenChange(false) });
  const sources = new Set(sourceCohortIds);
  const options = grid.cohorts
    .filter((cohort) => !sources.has(cohort.id))
    .map((cohort) => ({
      label: `${cohort.short || cohort.name} — ${cohort.name}`,
      value: cohort.id,
    }));

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden rounded-none p-0 sm:max-w-lg">
        <DialogHeader className="border-border border-b px-4 py-3">
          <DialogTitle className="text-sm font-semibold">
            {t('timetable.lessons.copyTitle', 'Copy to classes')}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 overflow-y-auto px-4 py-3">
          <div className="space-y-1">
            <Label className="text-xs">
              {t('timetable.lessons.copyTargets', 'Target classes')}
            </Label>
            <MultiSelect
              emptyMessage={t('timetable.lessons.noClasses', 'No classes')}
              onChange={setTargets}
              options={options}
              value={targets}
            />
            <p className="text-muted-foreground text-[11px]">
              {t('timetable.lessons.copyCount', {
                count: requirementIds.length,
                defaultValue:
                  '{{count}} requirement(s) will be copied to each selected class.',
              })}
            </p>
          </div>
          <label className="flex items-start gap-2 text-xs">
            <Checkbox
              checked={overwrite}
              onCheckedChange={(checked) => setOverwrite(checked === true)}
            />
            <span>
              {t(
                'timetable.lessons.copyOverwrite',
                'Overwrite an existing single-class lesson'
              )}
              <span className="text-muted-foreground block text-[11px]">
                {t(
                  'timetable.lessons.copySkipHint',
                  'Without this, an existing lesson is skipped.'
                )}
              </span>
            </span>
          </label>
        </div>
        <DialogFooter className="border-border sm:flex-row sm:justify-end">
          <Button
            className="h-8 rounded-none"
            onClick={() => onOpenChange(false)}
            size="sm"
            type="button"
            variant="outline"
          >
            {t('cancel', 'Cancel')}
          </Button>
          <Button
            className="h-8 rounded-none"
            disabled={targets.length === 0 || copyLessons.isPending}
            onClick={() => {
              void copyLessons
                .mutateAsync({
                  overwrite,
                  requirementIds,
                  targetCohortIds: targets,
                })
                .then((result) => {
                  toast.success(
                    t('timetable.lessons.copyResult', {
                      created: result.created,
                      skipped: result.skipped,
                      defaultValue: '{{created}} copied, {{skipped}} skipped.',
                    })
                  );
                })
                .catch(() => {
                  // The mutation hook already surfaced the failure.
                });
            }}
            size="sm"
          >
            {copyLessons.isPending ? <Spinner className="size-4" /> : null}
            {t('timetable.lessons.copy', 'Copy')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
