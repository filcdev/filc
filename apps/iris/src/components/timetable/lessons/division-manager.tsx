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
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useCreateDivision,
  useDeleteDivision,
  useDivisions,
  useUpdateDivision,
} from '@/hooks/timetable-curriculum';

import type { Cohort, Division, GridData } from './helpers';

type DivisionDraft = { id?: string; name: string };

function DivisionRow({
  division,
  onDelete,
  onSave,
}: {
  division: Division & { groups: GridData['groups'] };
  onDelete: () => void;
  onSave: (name: string, groups: DivisionDraft[]) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(division.name);
  const [groups, setGroups] = useState<DivisionDraft[]>(
    division.groups.map((group) => ({ id: group.id, name: group.name }))
  );

  return (
    <div className="space-y-2 rounded-xl border p-3">
      <div className="flex items-center gap-2">
        <Input
          className="h-8"
          onChange={(event) => setName(event.target.value)}
          value={name}
        />
        <Button
          aria-label={t('timetable.lessons.deleteDivision', 'Delete division')}
          onClick={onDelete}
          size="icon-sm"
          variant="ghost"
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
      <div className="space-y-1">
        {groups.map((group, index) => (
          <div className="flex items-center gap-2" key={group.id ?? index}>
            <Input
              className="h-8"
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
            <Button
              aria-label={t('timetable.lessons.removeGroup', 'Remove group')}
              onClick={() =>
                setGroups((current) =>
                  current.filter((_, itemIndex) => itemIndex !== index)
                )
              }
              size="icon-sm"
              variant="ghost"
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        <Button
          onClick={() => setGroups((current) => [...current, { name: '' }])}
          size="sm"
          variant="outline"
        >
          <Plus className="size-4" />
          {t('timetable.lessons.addGroup', 'Add group')}
        </Button>
      </div>
      <Button
        onClick={() =>
          onSave(
            name.trim(),
            groups
              .map((group) => ({ ...group, name: group.name.trim() }))
              .filter((group) => group.name)
          )
        }
        size="sm"
      >
        {t('save', 'Save')}
      </Button>
    </div>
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
  const [cohortId, setCohortId] = useState(
    initialCohortId ?? cohorts[0]?.id ?? ''
  );
  const [newName, setNewName] = useState('');
  const [newGroups, setNewGroups] = useState('');
  const divisions = useDivisions(cohortId || null);
  const createDivision = useCreateDivision();
  const updateDivision = useUpdateDivision();
  const deleteDivision = useDeleteDivision();

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {t('timetable.lessons.divisionsTitle', 'Divisions')}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>{t('timetable.lessons.class', 'Class')}</Label>
            <Select
              items={cohorts.map((cohort) => ({
                label: cohort.short || cohort.name,
                value: cohort.id,
              }))}
              onValueChange={(value) => value && setCohortId(value)}
              value={cohortId}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
            </Select>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {(divisions.data ?? []).map((division) => (
              <DivisionRow
                division={division}
                key={`${division.id}:${division.name}:${division.groups
                  .map((group) => group.name)
                  .join('|')}`}
                onDelete={() => deleteDivision.mutate({ id: division.id })}
                onSave={(name, groups) =>
                  updateDivision.mutate({
                    groups,
                    id: division.id,
                    name,
                  })
                }
              />
            ))}
          </div>

          <div className="space-y-2 rounded-xl border border-dashed p-3">
            <Label>{t('timetable.lessons.newDivision', 'New division')}</Label>
            <Input
              onChange={(event) => setNewName(event.target.value)}
              placeholder={t('timetable.lessons.divisionName', 'Division name')}
              value={newName}
            />
            <Input
              onChange={(event) => setNewGroups(event.target.value)}
              placeholder={t(
                'timetable.lessons.groupNames',
                'Group names, comma separated'
              )}
              value={newGroups}
            />
            <Button
              disabled={!cohortId || !newName.trim() || !newGroups.trim()}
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
              <Plus className="size-4" />
              {t('timetable.lessons.addDivision', 'Add division')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
