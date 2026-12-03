import { requirementWriteSchema } from '@filcdev/api/domains/timetable/requirement';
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
import { Spinner } from '@filcdev/ui/components/spinner';
import { Textarea } from '@filcdev/ui/components/textarea';
import { useForm, useStore } from '@tanstack/react-form';
import { Plus, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  parseCountInput,
  useCreateLesson,
  useCurriculumClassrooms,
  useCurriculumDays,
  useCurriculumPeriods,
  useCurriculumRoomTypes,
  useUpdateLesson,
} from '@/hooks/timetable-curriculum';

import { IconButton } from '../icon-button';
import type { GridData, Requirement, Teacher, Week } from './helpers';
import { MultiSelect } from './multi-select';

type LessonFormValues = {
  subjectId: string;
  cohortIds: string[];
  groupIds: string[];
  teacherIds: string[];
  count: string;
  weekDefinitionId: string;
  priority: string;
  notes: string;
  allowedClassroomIds: string[];
  requiredRoomTypeId: string;
  minCapacity: string;
  pinnedDayId: string;
  pinnedPeriodId: string;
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

const NONE = 'none';

function initialValues(
  grid: GridData,
  requirement: Requirement | null | undefined,
  weekId: string,
  initialCohortId?: string,
  initialSubjectId?: string
): LessonFormValues {
  return {
    allowedClassroomIds: requirement?.allowedClassroomIds ?? [],
    cohortIds:
      requirement?.cohortIds ?? (initialCohortId ? [initialCohortId] : []),
    count: requirement ? formatCount(requirement.blockLengths) : '',
    groupIds: requirement?.groupIds ?? [],
    minCapacity: requirement?.minCapacity
      ? String(requirement.minCapacity)
      : '',
    notes: requirement?.notes ?? '',
    pinnedDayId: requirement?.pinnedDayId ?? NONE,
    pinnedPeriodId: requirement?.pinnedPeriodId ?? NONE,
    priority: String(requirement?.priority ?? 0),
    requiredRoomTypeId: requirement?.requiredRoomTypeId ?? NONE,
    subjectId:
      requirement?.subjectId ?? initialSubjectId ?? grid.subjects[0]?.id ?? '',
    teacherIds: requirement?.teacherIds ?? [],
    weekDefinitionId: requirement?.weekDefinitionId ?? weekId,
  };
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-muted-foreground mb-3 text-[11px] font-semibold tracking-wide uppercase">
      {children}
    </h3>
  );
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
  const [error, setError] = useState<string | null>(null);
  const createLesson = useCreateLesson({ onSaved: () => onOpenChange(false) });
  const updateLesson = useUpdateLesson({ onSaved: () => onOpenChange(false) });
  const classrooms = useCurriculumClassrooms();
  const roomTypes = useCurriculumRoomTypes();
  const days = useCurriculumDays();
  const periods = useCurriculumPeriods();

  const form = useForm({
    defaultValues: initialValues(
      grid,
      requirement,
      weekId,
      initialCohortId,
      initialSubjectId
    ),
    onSubmit: async ({ value }) => {
      setError(null);
      const parsed = parseCountInput(value.count);
      if (parsed.blocks === null) {
        setError(t('timetable.lessons.invalidCount', 'Invalid count'));
        return;
      }
      const minCapacity = value.minCapacity.trim();
      const payload = {
        allowedClassroomIds: value.allowedClassroomIds,
        blockLengths: parsed.blocks,
        cohortIds: value.cohortIds,
        groupIds: value.groupIds,
        minCapacity: minCapacity ? Number(minCapacity) : null,
        notes: value.notes.trim() || null,
        pinnedDayId: value.pinnedDayId === NONE ? null : value.pinnedDayId,
        pinnedPeriodId:
          value.pinnedPeriodId === NONE ? null : value.pinnedPeriodId,
        priority: Number(value.priority) || 0,
        requiredRoomTypeId:
          value.requiredRoomTypeId === NONE ? null : value.requiredRoomTypeId,
        schoolYear: requirement?.schoolYear ?? grid.schoolYear,
        subjectId: value.subjectId,
        teacherIds: value.teacherIds.filter(Boolean),
        weekDefinitionId: value.weekDefinitionId,
      };
      const result = requirementWriteSchema.safeParse(payload);
      if (!result.success) {
        setError(
          result.error.issues[0]?.message ??
            t('timetable.lessons.invalidLesson', 'Check the lesson details')
        );
        return;
      }
      if (requirement) {
        try {
          await updateLesson.mutateAsync({
            id: requirement.id,
            ...result.data,
          });
        } catch {
          // The mutation hook already surfaced the failure.
        }
      } else {
        try {
          await createLesson.mutateAsync(result.data);
        } catch {
          // The mutation hook already surfaced the failure.
        }
      }
    },
  });

  const cohortIds = useStore(form.store, (state) => state.values.cohortIds);
  const selectedGroups = useStore(form.store, (state) => state.values.groupIds);
  const selectedTeachers = useStore(
    form.store,
    (state) => state.values.teacherIds
  );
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
  const pending = createLesson.isPending || updateLesson.isPending;

  const dayItems = [
    { label: t('timetable.lessons.anyDay', 'Any day'), value: NONE },
    ...(days.data ?? []).map((day) => ({ label: day.name, value: day.id })),
  ];
  const periodItems = [
    { label: t('timetable.lessons.anyPeriod', 'Any period'), value: NONE },
    ...(periods.data ?? []).map((period) => ({
      label: `${period.period}. ${period.startTime}–${period.endTime}`,
      value: period.id,
    })),
  ];

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden rounded-none p-0 sm:max-w-3xl">
        <DialogHeader className="border-border shrink-0 border-b px-4 py-3">
          <DialogTitle className="text-sm font-semibold">
            {requirement
              ? t('timetable.lessons.editTitle', 'Edit lesson')
              : t('timetable.lessons.createTitle', 'New lesson')}
          </DialogTitle>
        </DialogHeader>
        <form
          className="min-h-0 flex-1 overflow-y-auto"
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <section className="border-border border-b px-4 py-3">
            <SectionTitle>
              {t('timetable.lessons.sections.lesson')}
            </SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              <form.Field name="subjectId">
                {(field) => (
                  <div className="space-y-1">
                    <Label className="text-xs">
                      {t('timetable.lessons.subject', 'Subject')}
                    </Label>
                    <Combobox
                      className="h-8 rounded-none"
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

              <form.Field name="weekDefinitionId">
                {(field) => (
                  <div className="space-y-1">
                    <Label className="text-xs">
                      {t('timetable.lessons.week', 'Week')}
                    </Label>
                    <Select
                      items={weeks.map((week) => ({
                        label:
                          week.mask === '11'
                            ? t('timetable.weekAll', 'All weeks')
                            : week.name,
                        value: week.id,
                      }))}
                      onValueChange={(value) =>
                        value && field.handleChange(value)
                      }
                      value={field.state.value}
                    >
                      <SelectTrigger className="h-8 w-full rounded-none">
                        <SelectValue />
                      </SelectTrigger>
                    </Select>
                  </div>
                )}
              </form.Field>

              <form.Field name="count">
                {(field) => (
                  <div className="space-y-1">
                    <Label className="text-xs">
                      {t('timetable.lessons.count', 'Count per week')}
                    </Label>
                    <Input
                      className="h-8 rounded-none"
                      onChange={(event) => {
                        field.handleChange(event.target.value);
                        setError(null);
                      }}
                      placeholder="221"
                      value={field.state.value}
                    />
                    <p className="text-muted-foreground text-[11px]">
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
                  </div>
                )}
              </form.Field>

              <form.Field name="priority">
                {(field) => (
                  <div className="space-y-1">
                    <Label className="text-xs">
                      {t('timetable.lessons.priority', 'Priority')}
                    </Label>
                    <Input
                      className="h-8 rounded-none"
                      max={9}
                      min={0}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      type="number"
                      value={field.state.value}
                    />
                  </div>
                )}
              </form.Field>
            </div>
          </section>

          <section className="border-border border-b px-4 py-3">
            <SectionTitle>
              {t('timetable.lessons.sections.classes')}
            </SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              <form.Field name="cohortIds">
                {(field) => (
                  <div className="space-y-1">
                    <Label className="text-xs">
                      {t('timetable.lessons.classes', 'Classes')}
                    </Label>
                    <MultiSelect
                      emptyMessage={t(
                        'timetable.lessons.noClasses',
                        'No classes'
                      )}
                      onChange={(next) => {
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
                      options={grid.cohorts.map((cohort) => ({
                        label: `${cohort.short || cohort.name} — ${cohort.name}`,
                        value: cohort.id,
                      }))}
                      value={field.state.value}
                    />
                  </div>
                )}
              </form.Field>

              <form.Field name="groupIds">
                {(field) => (
                  <div className="space-y-1">
                    <Label className="text-xs">
                      {t('timetable.lessons.groups', 'Groups')}
                    </Label>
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
                      <SelectTrigger className="h-8 w-full rounded-none">
                        <SelectValue />
                      </SelectTrigger>
                    </Select>
                    {divisionId ? (
                      <div className="border-border grid max-h-24 grid-cols-2 gap-1 overflow-y-auto border p-1">
                        {grid.groups
                          .filter((group) => group.divisionId === divisionId)
                          .map((group) => (
                            <label
                              className="flex items-center gap-2 text-xs"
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
                      <p className="text-muted-foreground text-[11px]">
                        {t(
                          'timetable.lessons.noDivisions',
                          'No divisions for this class yet.'
                        )}
                      </p>
                    )}
                  </div>
                )}
              </form.Field>
            </div>
          </section>

          <section className="border-border border-b px-4 py-3">
            <div className="flex items-center justify-between">
              <SectionTitle>
                {t('timetable.lessons.sections.teachers')}
              </SectionTitle>
              <Button
                className="h-7 rounded-none"
                disabled={selectedTeachers.length >= teachers.length}
                onClick={() => {
                  const next = teachers.find(
                    (teacher) => !selectedTeachers.includes(teacher.id)
                  );
                  if (next) {
                    form.setFieldValue('teacherIds', [
                      ...selectedTeachers,
                      next.id,
                    ]);
                  }
                }}
                size="xs"
                type="button"
                variant="outline"
              >
                <Plus className="size-3" />
                {t('timetable.lessons.addTeacher', 'Add teacher')}
              </Button>
            </div>
            <div className="space-y-1">
              {selectedTeachers.length === 0 ? (
                <p className="text-muted-foreground text-xs">
                  {t('timetable.lessons.noTeacherSelected', 'No teacher')}
                </p>
              ) : null}
              {selectedTeachers.map((teacherId, index) => (
                <div className="flex items-center gap-2" key={teacherId}>
                  <Combobox
                    className="h-8 flex-1 rounded-none"
                    emptyMessage={t(
                      'timetable.lessons.noTeachers',
                      'No teachers'
                    )}
                    onValueChange={(value) =>
                      form.setFieldValue(
                        'teacherIds',
                        selectedTeachers.map((id, itemIndex) =>
                          itemIndex === index ? value : id
                        )
                      )
                    }
                    options={teachers.map((teacher) => ({
                      disabled:
                        teacher.id !== teacherId &&
                        selectedTeachers.includes(teacher.id),
                      label: `${teacher.lastName} ${teacher.firstName} (${teacher.short})`,
                      value: teacher.id,
                    }))}
                    placeholder={t(
                      'timetable.lessons.selectTeacher',
                      'Select teacher'
                    )}
                    value={teacherId}
                  />
                  <IconButton
                    className="rounded-none"
                    label={t(
                      'timetable.lessons.removeTeacher',
                      'Remove teacher'
                    )}
                    onClick={() =>
                      form.setFieldValue(
                        'teacherIds',
                        selectedTeachers.filter(
                          (_, itemIndex) => itemIndex !== index
                        )
                      )
                    }
                    size="icon-sm"
                    variant="ghost"
                  >
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
              ))}
            </div>
          </section>

          <section className="border-border border-b px-4 py-3">
            <SectionTitle>{t('timetable.lessons.sections.rooms')}</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              <form.Field name="requiredRoomTypeId">
                {(field) => (
                  <div className="space-y-1">
                    <Label className="text-xs">
                      {t('timetable.lessons.roomType', 'Room type')}
                    </Label>
                    <Select
                      items={[
                        {
                          label: t('timetable.lessons.anyRoomType', 'Any type'),
                          value: NONE,
                        },
                        ...(roomTypes.data ?? []).map((type) => ({
                          label: type.name,
                          value: type.id,
                        })),
                      ]}
                      onValueChange={(value) =>
                        value && field.handleChange(value)
                      }
                      value={field.state.value}
                    >
                      <SelectTrigger className="h-8 w-full rounded-none">
                        <SelectValue />
                      </SelectTrigger>
                    </Select>
                  </div>
                )}
              </form.Field>

              <form.Field name="minCapacity">
                {(field) => (
                  <div className="space-y-1">
                    <Label className="text-xs">
                      {t('timetable.lessons.minCapacity', 'Minimum capacity')}
                    </Label>
                    <Input
                      className="h-8 rounded-none"
                      min={0}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      placeholder={t(
                        'timetable.lessons.anyCapacity',
                        'Any capacity'
                      )}
                      type="number"
                      value={field.state.value}
                    />
                  </div>
                )}
              </form.Field>

              <form.Field name="allowedClassroomIds">
                {(field) => (
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">
                      {t('timetable.lessons.allowedRooms', 'Allowed rooms')}
                    </Label>
                    <MultiSelect
                      emptyMessage={t(
                        'timetable.lessons.noRooms',
                        'No rooms available'
                      )}
                      onChange={field.handleChange}
                      options={(classrooms.data ?? []).map((room) => ({
                        label: `${room.name || room.short} (${room.short})`,
                        value: room.id,
                      }))}
                      value={field.state.value}
                    />
                    <p className="text-muted-foreground text-[11px]">
                      {t(
                        'timetable.lessons.allowedRoomsHint',
                        'Leave empty to let the generator pick any matching room.'
                      )}
                    </p>
                  </div>
                )}
              </form.Field>
            </div>
          </section>

          <section className="border-border border-b px-4 py-3">
            <SectionTitle>
              {t('timetable.lessons.sections.placement')}
            </SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              <form.Field name="pinnedDayId">
                {(field) => (
                  <div className="space-y-1">
                    <Label className="text-xs">
                      {t('timetable.lessons.pinnedDay', 'Pinned day')}
                    </Label>
                    <Select
                      items={dayItems}
                      onValueChange={(value) =>
                        value && field.handleChange(value)
                      }
                      value={field.state.value}
                    >
                      <SelectTrigger className="h-8 w-full rounded-none">
                        <SelectValue />
                      </SelectTrigger>
                    </Select>
                  </div>
                )}
              </form.Field>

              <form.Field name="pinnedPeriodId">
                {(field) => (
                  <div className="space-y-1">
                    <Label className="text-xs">
                      {t('timetable.lessons.pinnedPeriod', 'Pinned period')}
                    </Label>
                    <Select
                      items={periodItems}
                      onValueChange={(value) =>
                        value && field.handleChange(value)
                      }
                      value={field.state.value}
                    >
                      <SelectTrigger className="h-8 w-full rounded-none">
                        <SelectValue />
                      </SelectTrigger>
                    </Select>
                  </div>
                )}
              </form.Field>
            </div>
            <p className="text-muted-foreground mt-2 text-[11px]">
              {t(
                'timetable.lessons.pinnedHint',
                'Set both the day and the period, or neither.'
              )}
            </p>
          </section>

          <section className="px-4 py-3">
            <SectionTitle>{t('timetable.lessons.sections.notes')}</SectionTitle>
            <form.Field name="notes">
              {(field) => (
                <Textarea
                  className="min-h-16 rounded-none"
                  onChange={(event) => field.handleChange(event.target.value)}
                  value={field.state.value}
                />
              )}
            </form.Field>
          </section>
        </form>

        <DialogFooter className="border-border shrink-0 border-t px-4 py-2 sm:flex-row sm:items-center sm:justify-between">
          <span
            className="text-destructive min-h-4 text-xs"
            role={error ? 'alert' : undefined}
          >
            {error}
          </span>
          <div className="flex items-center justify-end gap-2">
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
              disabled={pending}
              form={formId}
              size="sm"
              type="submit"
            >
              {pending ? <Spinner className="size-4" /> : null}
              {t('save', 'Save')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
