import type { Placement, TimetableModel } from '@filcdev/timetable';
import { Button } from '@filcdev/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import { useTranslation } from 'react-i18next';

import type { PlacementDiff } from './editor-store';

type CompareDialogProps = {
  diff: PlacementDiff;
  model: TimetableModel;
  onFocusPlacement: (placementId: string) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

function labelFor(model: TimetableModel, placement: Placement): string {
  const requirement = placement.requirementId
    ? model.requirements.get(placement.requirementId)
    : undefined;
  const subjectId = placement.subjectId ?? requirement?.subjectId ?? '';
  const subject =
    model.subjects.get(subjectId)?.short ||
    model.subjects.get(subjectId)?.name ||
    subjectId;
  const cohorts = placement.cohortIds
    .map((id) => model.cohorts.get(id)?.short || model.cohorts.get(id)?.name)
    .filter(Boolean)
    .join(', ');
  const day = model.days.find((item) => item.id === placement.dayDefinitionId);
  const period = model.periods.find((item) => item.id === placement.periodId);
  return [subject, cohorts, day?.short, period ? `${period.period}.` : '']
    .filter(Boolean)
    .join(' · ');
}

/** The last saved snapshot against the draft (`editor.md` §3.6). Read only. */
export function CompareDialog({
  diff,
  model,
  onFocusPlacement,
  onOpenChange,
  open,
}: CompareDialogProps) {
  const { t } = useTranslation();
  const groups = [
    { key: 'added', placements: diff.added, tone: 'text-emerald-600' },
    { key: 'moved', placements: diff.moved, tone: 'text-amber-600' },
    { key: 'removed', placements: diff.removed, tone: 'text-destructive' },
  ] as const;

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[80vh] overflow-auto">
        <DialogHeader>
          <DialogTitle>{t('timetable.timetable.compare.title')}</DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground text-sm">
          {t('timetable.timetable.compare.summary', {
            added: diff.added.length,
            moved: diff.moved.length,
            removed: diff.removed.length,
          })}
        </p>
        {diff.added.length + diff.moved.length + diff.removed.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {t('timetable.timetable.compare.empty')}
          </p>
        ) : (
          <div className="space-y-3">
            {groups.map((group) =>
              group.placements.length === 0 ? null : (
                <section key={group.key}>
                  <h3 className={`text-xs font-semibold ${group.tone}`}>
                    {t(`timetable.timetable.compare.${group.key}`, {
                      count: group.placements.length,
                    })}
                  </h3>
                  <ul className="mt-1 space-y-0.5 text-sm">
                    {group.placements.map((placement) => (
                      <li key={placement.id}>
                        <button
                          className="hover:bg-muted w-full rounded px-1 text-left"
                          onClick={() => onFocusPlacement(placement.id)}
                          type="button"
                        >
                          {labelFor(model, placement)}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            )}
          </div>
        )}
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)} variant="outline">
            {t('common.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
