import { Button } from '@filcdev/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import { Input } from '@filcdev/ui/components/input';
import { Label } from '@filcdev/ui/components/label';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { Spinner } from '@filcdev/ui/components/spinner';
import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirm } from '@/components/confirm-provider';
import {
  useCreateDivision,
  useDeleteDivision,
  useDivisions,
  useUpdateDivision,
} from '@/hooks/timetable-curriculum';

import { IconButton } from '../icon-button';
import type { Cohort, Division, GridData } from './helpers';

type DivisionDraft = { id?: string; name: string };

function DivisionRow({
  division,
  onDelete,
  onSave,
  pending,
}: {
  division: Division & { groups: GridData['groups'] };
  onDelete: () => void;
  onSave: (name: string, groups: DivisionDraft[]) => void;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(division.name);
  const [groups, setGroups] = useState<DivisionDraft[]>(
    division.groups.map((group) => ({ id: group.id, name: group.name }))
  );

  const move = (index: number, delta: number) => {
    setGroups((current) => {
      const next = [...current];
      const target = index + delta;
      const item = next[index];
      const other = next[target];
      if (!item || !other) {
        return current;
      }
      next[index] = other;
      next[target] = item;
      return next;
    });
  };

  return (
    <section className="border-border border-b">
      <div className="bg-muted/30 flex items-center gap-2 px-3 py-2">
        <Input
          aria-label={t('timetable.lessons.divisionName', 'Division name')}
          className="h-8 rounded-none"
          onChange={(event) => setName(event.target.value)}
          value={name}
        />
        <IconButton
          className="rounded-none"
          label={t('save', 'Save')}
          onClick={() =>
            onSave(
              name.trim(),
              groups
                .map((group) => ({ ...group, name: group.name.trim() }))
                .filter((group) => group.name)
            )
          }
          size="icon-sm"
          variant="outline"
        >
          <Check className="size-4" />
        </IconButton>
        <IconButton
          className="rounded-none"
          label={t('timetable.lessons.deleteDivision', 'Delete division')}
          onClick={onDelete}
          size="icon-sm"
          variant="ghost"
        >
          <Trash2 className="size-4" />
        </IconButton>
      </div>
      <div className="space-y-1 px-3 py-2">
        {groups.map((group, index) => (
          <div className="flex items-center gap-1" key={group.id ?? index}>
            <span className="text-muted-foreground w-5 text-right text-[11px] tabular-nums">
              {index + 1}
            </span>
            <Input
              aria-label={t('timetable.lessons.groupName', 'Group name')}
              className="h-7 rounded-none text-xs"
              onChange={(event) =>
                setGroups((current) =>
                  current.map((item, itemIndex) =>
                    itemIndex === index
                      ? { ...item, name: event.target.value }
                      : item
                  )
                )
              }
              value={group.name}
            />
            <IconButton
              className="rounded-none"
              disabled={index === 0}
              label={t('timetable.lessons.moveUp', 'Move up')}
              onClick={() => move(index, -1)}
              size="icon-xs"
              variant="ghost"
            >
              <ArrowUp className="size-3" />
            </IconButton>
            <IconButton
              className="rounded-none"
              disabled={index === groups.length - 1}
              label={t('timetable.lessons.moveDown', 'Move down')}
              onClick={() => move(index, 1)}
              size="icon-xs"
              variant="ghost"
            >
              <ArrowDown className="size-3" />
            </IconButton>
            <IconButton
              className="rounded-none"
              label={t('timetable.lessons.removeGroup', 'Remove group')}
              onClick={() =>
                setGroups((current) =>
                  current.filter((_, itemIndex) => itemIndex !== index)
                )
              }
              size="icon-xs"
              variant="ghost"
            >
              <Trash2 className="size-3" />
            </IconButton>
          </div>
        ))}
        <Button
          className="h-7 rounded-none"
          onClick={() => setGroups((current) => [...current, { name: '' }])}
          size="xs"
          type="button"
          variant="outline"
        >
          <Plus className="size-3" />
          {t('timetable.lessons.addGroup', 'Add group')}
        </Button>
        {pending ? (
          <span className="text-muted-foreground flex items-center gap-1 text-[11px]">
            <Spinner className="size-3" />
            {t('timetable.lessons.saving', 'Saving…')}
          </span>
        ) : null}
      </div>
    </section>
  );
}

type DivisionManagerProps = {
  cohorts: Cohort[];
  initialCohortId?: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

/** Division and group editor for one class (`editor.md` §1.9). */
export function DivisionManager({
  cohorts,
  initialCohortId,
  onOpenChange,
  open,
}: DivisionManagerProps) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [cohortId, setCohortId] = useState(
    initialCohortId ?? cohorts[0]?.id ?? ''
  );
  const [newName, setNewName] = useState('');
  const [newGroups, setNewGroups] = useState('');
  const divisions = useDivisions(cohortId || null);
  const createDivision = useCreateDivision();
  const updateDivision = useUpdateDivision();
  const deleteDivision = useDeleteDivision();
  const pending =
    createDivision.isPending ||
    updateDivision.isPending ||
    deleteDivision.isPending;

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden rounded-none p-0 sm:max-w-2xl">
        <DialogHeader className="border-border border-b px-4 py-3">
          <DialogTitle className="text-sm font-semibold">
            {t('timetable.lessons.divisionsTitle', 'Divisions')}
          </DialogTitle>
        </DialogHeader>

        <div className="border-border flex items-center gap-2 border-b px-3 py-2">
          <Label className="text-xs">
            {t('timetable.lessons.class', 'Class')}
          </Label>
          <Select
            items={cohorts.map((cohort) => ({
              label: cohort.short || cohort.name,
              value: cohort.id,
            }))}
            onValueChange={(value) => value && setCohortId(value)}
            value={cohortId}
          >
            <SelectTrigger className="h-8 w-48 rounded-none">
              <SelectValue />
            </SelectTrigger>
          </Select>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {(divisions.data ?? []).map((division) => (
            <DivisionRow
              division={division}
              key={`${division.id}:${division.name}:${division.groups
                .map((group) => group.name)
                .join('|')}`}
              onDelete={async () => {
                if (
                  await confirm({
                    title: t(
                      'timetable.lessons.deleteDivisionConfirm',
                      'Delete this division?'
                    ),
                    description: t(
                      'timetable.lessons.deleteDivisionHint',
                      'Its groups are removed too. A division still used by a lesson is kept.'
                    ),
                  })
                ) {
                  deleteDivision.mutate({ id: division.id });
                }
              }}
              onSave={(name, groups) =>
                updateDivision.mutate({
                  groups,
                  id: division.id,
                  name,
                })
              }
              pending={pending}
            />
          ))}
          {divisions.data?.length === 0 ? (
            <p className="text-muted-foreground px-3 py-6 text-center text-xs">
              {t(
                'timetable.lessons.noDivisionsForClass',
                'No divisions for this class yet.'
              )}
            </p>
          ) : null}
        </div>

        <div className="border-border bg-muted/30 shrink-0 border-t px-3 py-2">
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label className="text-xs">
                {t('timetable.lessons.newDivision', 'New division')}
              </Label>
              <Input
                className="h-8 w-40 rounded-none"
                onChange={(event) => setNewName(event.target.value)}
                placeholder={t(
                  'timetable.lessons.divisionName',
                  'Division name'
                )}
                value={newName}
              />
            </div>
            <div className="min-w-48 flex-1 space-y-1">
              <Label className="text-xs">
                {t('timetable.lessons.groupNames', 'Group names')}
              </Label>
              <Input
                className="h-8 rounded-none"
                onChange={(event) => setNewGroups(event.target.value)}
                placeholder={t(
                  'timetable.lessons.groupNamesHint',
                  'Group names, comma separated'
                )}
                value={newGroups}
              />
            </div>
            <Button
              className="h-8 rounded-none"
              disabled={!cohortId || !newName.trim() || pending}
              onClick={() => {
                createDivision.mutate(
                  {
                    cohortId,
                    groupNames: newGroups
                      .split(',')
                      .map((name) => name.trim())
                      .filter(Boolean),
                    name: newName.trim(),
                  },
                  {
                    onSuccess: () => {
                      setNewName('');
                      setNewGroups('');
                    },
                  }
                );
              }}
              size="sm"
            >
              {createDivision.isPending ? (
                <Spinner className="size-4" />
              ) : (
                <Plus className="size-4" />
              )}
              {t('timetable.lessons.addDivision', 'Add division')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
