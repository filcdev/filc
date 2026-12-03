import { formatCount } from '@filcdev/timetable';
import { Button } from '@filcdev/ui/components/button';
import { Checkbox } from '@filcdev/ui/components/checkbox';
import { Combobox } from '@filcdev/ui/components/combobox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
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
import { Textarea } from '@filcdev/ui/components/textarea';
import { useForm, useStore } from '@tanstack/react-form';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  parseCountInput,
  useCreateLesson,
  useUpdateLesson,
} from '@/hooks/timetable-curriculum';

import type { GridData, Requirement, Teacher, Week } from './helpers';

type LessonFormValues = {
  subjectId: string;
  cohortIds: string[];
  groupIds: string[];
  teacherIds: string[];
  count: string;
  weekDefinitionId: string;
  priority: number;
  notes: string;
};

type LessonDialogProps = {
  grid: GridData;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  requirement?: Requirement | null;
  weekId: string;
  weeks: Week[];
  teachers: Teacher[];
  initialCohortId?: string;
  initialSubjectId?: string;
};

function initialValues(
  grid: GridData,
  requirement: Requirement | null | undefined,
  weekId: string,
  initialCohortId?: string,
  initialSubjectId?: string
): LessonFormValues {
  return {
    cohortIds:
      requirement?.cohortIds ?? (initialCohortId ? [initialCohortId] : []),
    count: requirement ? formatCount(requirement.blockLengths) : '',
    groupIds: requirement?.groupIds ?? [],
    notes: requirement?.notes ?? '',
    priority: requirement?.priority ?? 0,
    subjectId:
      requirement?.subjectId ?? initialSubjectId ?? grid.subjects[0]?.id ?? '',
    teacherIds: requirement?.teacherIds ?? [],
    weekDefinitionId: requirement?.weekDefinitionId ?? weekId,
  };
}

/** Create or edit one lesson requirement (`editor.md` §1.8). */
export function LessonDialog({
  grid,
  onOpenChange,
  open,
  requirement,
  weekId,
  weeks,
  teachers,
  initialCohortId,
  initialSubjectId,
}: LessonDialogProps) {
  const { t } = useTranslation();
  const formId = useId();
  const [countError, setCountError] = useState<string | null>(null);
  const createLesson = useCreateLesson({ onSaved: () => onOpenChange(false) });
  const updateLesson = useUpdateLesson({ onSaved: () => onOpenChange(false) });

  const form = useForm({
    defaultValues: initialValues(
      grid,
      requirement,
      weekId,
      initialCohortId,
      initialSubjectId
    ),
    onSubmit: async ({ value }) => {
      const parsed = parseCountInput(value.count);
      if (parsed.blocks === null) {
        setCountError(t('timetable.lessons.invalidCount', 'Invalid count'));
        return;
      }
      const payload = {
        allowedClassroomIds: requirement?.allowedClassroomIds ?? [],
        blockLengths: parsed.blocks,
        cohortIds: value.cohortIds,
        groupIds: value.groupIds,
        minCapacity: requirement?.minCapacity ?? null,
        notes: value.notes.trim() || null,
        pinnedDayId: requirement?.pinnedDayId ?? null,
        pinnedPeriodId: requirement?.pinnedPeriodId ?? null,
        priority: value.priority,
        requiredRoomTypeId: requirement?.requiredRoomTypeId ?? null,
        schoolYear: requirement?.schoolYear ?? grid.schoolYear,
        subjectId: value.subjectId,
        teacherIds: value.teacherIds,
        weekDefinitionId: value.weekDefinitionId,
      };
      if (requirement) {
        await updateLesson.mutateAsync({ id: requirement.id, ...payload });
      } else {
        await createLesson.mutateAsync(payload);
      }
    },
  });

  const cohortIds = useStore(form.store, (state) => state.values.cohortIds);
  const selectedGroups = useStore(form.store, (state) => state.values.groupIds);
  const [divisionChoice, setDivisionChoice] = useState(
    () =>
      grid.groups.find((group) => selectedGroups.includes(group.id))
        ?.divisionId ?? ''
  );
  const divisions = grid.divisions.filter((division) =>
    cohortIds.includes(division.cohortId)
  );
  const divisionId = divisions.some((d) => d.id === divisionChoice)
    ? divisionChoice
    : (divisions[0]?.id ?? '');

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {requirement
              ? t('timetable.lessons.editTitle', 'Edit lesson')
              : t('timetable.lessons.createTitle', 'New lesson')}
          </DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field name="subjectId">
            {(field) => (
              <div className="space-y-2">
                <Label>{t('timetable.lessons.subject', 'Subject')}</Label>
                <Combobox
                  emptyMessage={t(
                    'timetable.lessons.noSubjects',
                    'No subjects'
                  )}
                  onValueChange={(value) => field.handleChange(value)}
                  options={grid.subjects.map((subject) => ({
                    label: `${subject.name} (${subject.short})`,
                    value: subject.id,
                  }))}
                  placeholder={t(
                    'timetable.lessons.selectSubject',
                    'Select subject'
                  )}
                  value={field.state.value}
                />
              </div>
            )}
          </form.Field>

          <form.Field name="cohortIds">
            {(field) => (
              <div className="space-y-2">
                <Label>{t('timetable.lessons.classes', 'Classes')}</Label>
                <div className="grid max-h-40 grid-cols-2 gap-2 overflow-y-auto rounded-xl border p-2">
                  {grid.cohorts.map((cohort) => (
                    <label
                      className="flex items-center gap-2 text-sm"
                      key={cohort.id}
                    >
                      <Checkbox
                        checked={field.state.value.includes(cohort.id)}
                        onCheckedChange={(checked) => {
                          const next =
                            checked === true
                              ? [...field.state.value, cohort.id]
                              : field.state.value.filter(
                                  (id) => id !== cohort.id
                                );
                          field.handleChange(next);
                          const nextDivisions = grid.divisions
                            .filter((division) =>
                              next.includes(division.cohortId)
                            )
                            .map((division) => division.id);
                          const groupIds = form
                            .getFieldValue('groupIds')
                            .filter((id) => {
                              const group = grid.groups.find(
                                (item) => item.id === id
                              );
                              return group && next.includes(group.cohortId);
                            });
                          form.setFieldValue('groupIds', groupIds);
                          if (!nextDivisions.includes(divisionId)) {
                            form.setFieldValue('groupIds', []);
                          }
                        }}
                      />
                      {cohort.short || cohort.name}
                    </label>
                  ))}
                </div>
              </div>
            )}
          </form.Field>

          <form.Field name="count">
            {(field) => (
              <div className="space-y-2">
                <Label>{t('timetable.lessons.count', 'Count per week')}</Label>
                <Input
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                    setCountError(null);
                  }}
                  placeholder="221"
                  value={field.state.value}
                />
                <p className="text-muted-foreground text-xs">
                  {(() => {
                    const parsed = parseCountInput(field.state.value);
                    if (field.state.value && parsed.blocks) {
                      return parsed.blocks.join('+');
                    }
                    return t(
                      'timetable.lessons.countHint',
                      '3 → 1+1+1, 2* → 2, 221 → 2+2+1'
                    );
                  })()}
                </p>
                {countError ? (
                  <p className="text-destructive text-xs">{countError}</p>
                ) : null}
              </div>
            )}
          </form.Field>

          <form.Field name="weekDefinitionId">
            {(field) => (
              <div className="space-y-2">
                <Label>{t('timetable.lessons.week', 'Week')}</Label>
                <Select
                  items={weeks.map((week) => ({
                    label:
                      week.mask === '11'
                        ? t('timetable.weekAll', 'All weeks')
                        : week.name,
                    value: week.id,
                  }))}
                  onValueChange={(value) => value && field.handleChange(value)}
                  value={field.state.value}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                </Select>
              </div>
            )}
          </form.Field>

          <form.Field name="groupIds">
            {(field) => (
              <div className="space-y-2">
                <Label>{t('timetable.lessons.groups', 'Groups')}</Label>
                <Select
                  items={divisions.map((division) => ({
                    label: division.name,
                    value: division.id,
                  }))}
                  onValueChange={(value) => {
                    if (!value) {
                      return;
                    }
                    setDivisionChoice(value);
                    field.handleChange([]);
                  }}
                  value={divisionId}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                </Select>
                {divisionId ? (
                  <div className="grid grid-cols-2 gap-2">
                    {grid.groups
                      .filter((group) => group.divisionId === divisionId)
                      .map((group) => (
                        <label
                          className="flex items-center gap-2 text-sm"
                          key={group.id}
                        >
                          <Checkbox
                            checked={field.state.value.includes(group.id)}
                            onCheckedChange={(checked) =>
                              field.handleChange(
                                checked === true
                                  ? [...field.state.value, group.id]
                                  : field.state.value.filter(
                                      (id) => id !== group.id
                                    )
                              )
                            }
                          />
                          {group.name}
                        </label>
                      ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground text-xs">
                    {t(
                      'timetable.lessons.noDivisions',
                      'No divisions for this class yet.'
                    )}
                  </p>
                )}
              </div>
            )}
          </form.Field>

          <form.Field name="teacherIds">
            {(field) => (
              <div className="space-y-2">
                <Label>{t('timetable.lessons.teacher', 'Teacher')}</Label>
                <Combobox
                  emptyMessage={t(
                    'timetable.lessons.noTeachers',
                    'No teachers'
                  )}
                  onValueChange={(value) =>
                    field.handleChange(value ? [value] : [])
                  }
                  options={teachers.map((teacher) => ({
                    label: `${teacher.lastName} ${teacher.firstName} (${teacher.short})`,
                    value: teacher.id,
                  }))}
                  placeholder={t(
                    'timetable.lessons.selectTeacher',
                    'Select teacher'
                  )}
                  value={field.state.value[0] ?? ''}
                />
              </div>
            )}
          </form.Field>

          <form.Field name="priority">
            {(field) => (
              <div className="space-y-2">
                <Label>{t('timetable.lessons.priority', 'Priority')}</Label>
                <Input
                  max={9}
                  min={0}
                  onChange={(event) =>
                    field.handleChange(Number(event.target.value))
                  }
                  type="number"
                  value={field.state.value}
                />
              </div>
            )}
          </form.Field>

          <form.Field name="notes">
            {(field) => (
              <div className="space-y-2">
                <Label>{t('timetable.lessons.notes', 'Note')}</Label>
                <Textarea
                  onChange={(event) => field.handleChange(event.target.value)}
                  value={field.state.value}
                />
              </div>
            )}
          </form.Field>
        </form>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)} variant="outline">
            {t('cancel', 'Cancel')}
          </Button>
          <Button form={formId} type="submit">
            {t('save', 'Save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
