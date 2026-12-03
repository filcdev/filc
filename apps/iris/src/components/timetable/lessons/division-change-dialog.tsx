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

import {
  useDivisions,
  useJoinLessons,
  useSplitLesson,
  useUpdateLesson,
} from '@/hooks/timetable-curriculum';

type DivisionChangeDialogProps = {
  cohortId: string | null;
  isDivided: boolean;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  requirementIds: string[];
};

/** Reassign a cell's requirements to a different division of its class. */
export function DivisionChangeDialog({
  cohortId,
  isDivided,
  onOpenChange,
  open,
  requirementIds,
}: DivisionChangeDialogProps) {
  const { t } = useTranslation();
  const divisions = useDivisions(cohortId);
  const join = useJoinLessons();
  const update = useUpdateLesson();
  const split = useSplitLesson({ onSaved: () => onOpenChange(false) });
  const [divisionId, setDivisionId] = useState('');
  const items = (divisions.data ?? []).map((division) => ({
    label: division.name,
    value: division.id,
  }));
  const activeId = items.some((item) => item.value === divisionId)
    ? divisionId
    : (items[0]?.value ?? '');
  const pending = join.isPending || update.isPending || split.isPending;

  const apply = async () => {
    const [first] = requirementIds;
    if (!first || !activeId) {
      return;
    }
    try {
      let id = first;
      if (requirementIds.length > 1) {
        const joined = await join.mutateAsync({ requirementIds });
        id = joined.id;
      } else if (isDivided) {
        await update.mutateAsync({ groupIds: [], id });
      }
      await split.mutateAsync({ divisionId: activeId, id });
    } catch {
      // The mutation hooks already surfaced the failure.
    }
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="flex flex-col gap-0 overflow-hidden rounded-none p-0 sm:max-w-md">
        <DialogHeader className="border-border border-b px-4 py-3">
          <DialogTitle className="text-sm font-semibold">
            {t('timetable.lessons.changeDivision', 'Change division')}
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
              <SelectTrigger className="h-8 w-full rounded-none">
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
            disabled={!activeId || pending}
            onClick={() => void apply()}
            size="sm"
          >
            {pending ? <Spinner className="size-4" /> : null}
            {t('timetable.lessons.changeDivision', 'Change division')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
