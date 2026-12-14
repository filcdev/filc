import { Button } from '@filcdev/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import { Label } from '@filcdev/ui/components/label';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { Spinner } from '@filcdev/ui/components/spinner';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useDivisions, useSplitLesson } from '@/hooks/timetable-curriculum';

import type { Requirement } from './helpers';

type SplitDialogProps = {
  canManageDivisions: boolean;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  requirement: Requirement | null;
  onOpenManager: () => void;
};

/** Pick the division a whole-class lesson splits into (`editor.md` §1.7). */
export function SplitDialog({
  canManageDivisions,
  onOpenChange,
  open,
  requirement,
  onOpenManager,
}: SplitDialogProps) {
  const { t } = useTranslation();
  const cohortId = requirement?.cohortIds[0] ?? null;
  const divisions = useDivisions(cohortId);
  const [divisionId, setDivisionId] = useState('');
  const split = useSplitLesson({ onSaved: () => onOpenChange(false) });
  const items = (divisions.data ?? []).map((division) => ({
    label: division.name,
    value: division.id,
  }));
  const activeId = items.some((item) => item.value === divisionId)
    ? divisionId
    : (items[0]?.value ?? '');

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="flex flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
        <DialogHeader className="border-border border-b px-4 py-3">
          <DialogTitle className="text-sm font-semibold">
            {t('timetable.lessons.divideTitle', 'Divide class')}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-1 px-4 py-3">
          <Label className="text-xs">
            {t('timetable.lessons.division', 'Division')}
          </Label>
          {items.length > 0 ? (
            <Select
              items={items}
              onValueChange={(value) => value && setDivisionId(value)}
              value={activeId}
            >
              <SelectTrigger className="h-8 w-full">
                <SelectValue />
              </SelectTrigger>
            </Select>
          ) : (
            <p className="text-muted-foreground text-xs">
              {t(
                'timetable.lessons.noDivisions',
                'No divisions for this class yet.'
              )}
            </p>
          )}
        </div>
        <DialogFooter className="border-border border-t px-4 py-2 sm:flex-row sm:justify-end">
          {canManageDivisions ? (
            <Button
              className="h-8"
              onClick={() => {
                onOpenChange(false);
                onOpenManager();
              }}
              size="sm"
              variant="outline"
            >
              {t('timetable.lessons.manageDivisions', 'Manage divisions')}
            </Button>
          ) : null}
          <Button
            className="h-8"
            disabled={!requirement || !activeId || split.isPending}
            onClick={() => {
              if (requirement && activeId) {
                split.mutate({ divisionId: activeId, id: requirement.id });
              }
            }}
            size="sm"
          >
            {split.isPending ? <Spinner className="size-4" /> : null}
            {t('timetable.lessons.divide', 'Divide class…')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
