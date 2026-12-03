import { Button } from '@filcdev/ui/components/button';
import { Checkbox } from '@filcdev/ui/components/checkbox';
import { Combobox } from '@filcdev/ui/components/combobox';
import { DatePicker } from '@filcdev/ui/components/date-picker';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import { Label } from '@filcdev/ui/components/label';
import { Textarea } from '@filcdev/ui/components/textarea';
import {
  type ReactFormExtendedApi,
  useForm,
  useStore,
} from '@tanstack/react-form';
import { useQuery } from '@tanstack/react-query';
import { Hand, Save } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type {
  CohortItem,
  PeriodItem,
  TeacherItem,
} from '@/components/timetable/types';
import {
  type SubstitutionItem,
  useCreateManualSubstitution,
  useCreateSubstitution,
  useSubstitutionTeachers,
  useUpdateSubstitution,
} from '@/hooks/substitutions';
import { sortCohorts } from '@/utils/cohort';
import { getIntlLocale } from '@/utils/date-locale';
import { type api, orpc } from '@/utils/orpc';

import type { BaseDialogProps } from './admin.types';

type TeacherLesson = Awaited<
  ReturnType<typeof api.timetable.lessons.getSubstitutionCandidates>
>['availableLessons'][number];

type SubstitutionFormValues = Parameters<
  typeof api.timetable.substitutions.create
>[0] & {
  manualCohort: string;
  manualPeriod: string;
  manualSubject: string;
  manualSubstituter: string;
  manualTeacher: string;
};

/**
 * The dialog's fully-typed form API. TanStack's validator generics are
 * invariant, so they are spelled out to match the `useForm` call below; this
 * form instance is the DI boundary between the dialog shell and its
 * field-group components.
 */
type SubstitutionFormApi = ReactFormExtendedApi<
  SubstitutionFormValues,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  unknown
>;

type Subject = Awaited<
  ReturnType<typeof api.timetable.subjects>
>['items'][number];

type SubstitutionDialogProps = BaseDialogProps & {
  item?: SubstitutionItem | null;
  manual?: boolean;
  onManualChange?: (manual: boolean) => void;
};

// Normalise to UTC midnight using local calendar date so the PostgreSQL DATE
// column always stores the day the user actually selected, regardless of
// their UTC offset.
const toUTCDate = (d: Date): Date =>
  new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));

function formatLessonLabel(
  lesson: Partial<TeacherLesson> & { id: string }
): string {
  if (!lesson) {
    return '';
  }
  const parts: string[] = [];
  if (lesson.subject?.short) {
    parts.push(lesson.subject.short);
  }
  if (lesson.day?.short) {
    parts.push(lesson.day.short);
  }
  if (lesson.period?.period) {
    parts.push(`${lesson.period.period}. óra`);
  }
  if (lesson.cohorts && lesson.cohorts.length > 0) {
    const cohortLabels = lesson.cohorts.map((c) => c.short ?? c.name);
    parts.push(`(${cohortLabels.join(', ')})`);
  }
  return parts.join(' - ') || lesson.id;
}

const initialState = (
  item?: SubstitutionItem | null
): Parameters<typeof api.timetable.substitutions.create>[0] => ({
  comment: item?.substitution.comment ?? null,
  date: toUTCDate(
    item?.substitution.date ? new Date(item.substitution.date) : new Date()
  ),
  lessonIds:
    item?.lessons
      .map((l) => l?.id)
      .filter((v) => v !== undefined && v !== null) ?? [],
  substituter: item?.substitution.substituter ?? null,
});

function compareSubOptions(
  a: { hasH1: boolean; hasH2: boolean; label: string },
  b: { hasH1: boolean; hasH2: boolean; label: string }
): number {
  if (a.hasH1 && !b.hasH1) {
    return -1;
  }
  if (!a.hasH1 && b.hasH1) {
    return 1;
  }
  if (a.hasH2 && !b.hasH2) {
    return -1;
  }
  if (!a.hasH2 && b.hasH2) {
    return 1;
  }
  return a.label.localeCompare(b.label, undefined, { sensitivity: 'base' });
}

type ManualSubstitutionFieldsProps = {
  cohorts: CohortItem[];
  form: SubstitutionFormApi;
  periods: PeriodItem[];
  subjects: Subject[];
  teachers: TeacherItem[];
};

function ManualSubstitutionFields({
  cohorts,
  form,
  periods,
  subjects,
  teachers,
}: ManualSubstitutionFieldsProps) {
  const { t } = useTranslation();

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-2">
        <Label>{t('substitution.missingTeacher')}</Label>
        <form.Field name="manualTeacher">
          {(field) => (
            <Combobox
              emptyMessage={t('substitution.noTeachersFound')}
              onValueChange={(value) => field.handleChange(value)}
              options={teachers.map((teacher) => ({
                label: `${teacher.firstName} ${teacher.lastName} (${teacher.short})`,
                value: teacher.id,
              }))}
              placeholder={t('substitution.missingTeacherPlaceholder')}
              searchPlaceholder={t('search')}
              value={field.state.value}
            />
          )}
        </form.Field>
      </div>

      <div className="space-y-2">
        <Label>{t('substitution.period')}</Label>
        <form.Field name="manualPeriod">
          {(field) => (
            <Combobox
              emptyMessage={t('substitution.noPeriodsFound')}
              onValueChange={(value) => field.handleChange(value)}
              options={periods.map((period) => ({
                label: `${period.period}. (${period.startTime.slice(0, 5)} - ${period.endTime.slice(0, 5)})`,
                value: period.id,
              }))}
              placeholder={t('substitution.periodPlaceholder')}
              searchPlaceholder={t('search')}
              value={field.state.value}
            />
          )}
        </form.Field>
      </div>

      <div className="space-y-2">
        <Label>{t('substitution.subject')}</Label>
        <form.Field name="manualSubject">
          {(field) => (
            <Combobox
              emptyMessage={t('substitution.noSubjectsFound')}
              onValueChange={(value) => field.handleChange(value)}
              options={subjects.map((subject) => ({
                label: `${subject.name} (${subject.short})`,
                value: subject.id,
              }))}
              placeholder={t('substitution.subjectPlaceholder')}
              searchPlaceholder={t('search')}
              value={field.state.value}
            />
          )}
        </form.Field>
      </div>

      <div className="space-y-2">
        <Label>{t('substitution.cohort')}</Label>
        <form.Field name="manualCohort">
          {(field) => (
            <Combobox
              emptyMessage={t('substitution.noCohortFound')}
              onValueChange={(value) => field.handleChange(value)}
              options={cohorts.map((cohort) => ({
                label: cohort.name,
                value: cohort.id,
              }))}
              placeholder={t('substitution.cohortPlaceholder')}
              searchPlaceholder={t('search')}
              value={field.state.value}
            />
          )}
        </form.Field>
      </div>

      <div className="space-y-2">
        <Label>{t('substitution.substituteTeacher')}</Label>
        <form.Field name="manualSubstituter">
          {(field) => (
            <Combobox
              emptyMessage={t('substitution.selectLessonsFirst')}
              onValueChange={(value) => field.handleChange(value || '')}
              options={[
                {
                  label: t('substitution.cancelled'),
                  value: '__none__',
                },
                ...teachers
                  .filter(
                    (teacher) =>
                      teacher.id !== form.getFieldValue('manualTeacher')
                  )
                  .map((teacher) => ({
                    label: `${teacher.firstName} ${teacher.lastName} (${teacher.short})`,
                    value: teacher.id,
                  })),
              ]}
              placeholder={t('substitution.substituteTeacher')}
              searchPlaceholder={t('search')}
              value={field.state.value || '__none__'}
            />
          )}
        </form.Field>
        <p className="text-muted-foreground text-xs">
          {t('substitution.substituteTeacherHint')}
        </p>
      </div>
    </div>
  );
}

type AutomaticSubstitutionFieldsProps = {
  availableLessons: TeacherLesson[];
  form: SubstitutionFormApi;
  parallelTeachers: { id: string; name: string }[];
  selectedMissingTeacher: string;
  sortedSubstituteOptions: {
    hasH1: boolean;
    hasH2: boolean;
    label: string;
    value: string;
  }[];
  substituteCandidatesLoading: boolean;
  teachers: TeacherItem[];
  onSelectedMissingTeacherChange: (value: string) => void;
};

function AutomaticSubstitutionFields({
  availableLessons,
  form,
  parallelTeachers,
  selectedMissingTeacher,
  sortedSubstituteOptions,
  substituteCandidatesLoading,
  teachers,
  onSelectedMissingTeacherChange,
}: AutomaticSubstitutionFieldsProps) {
  const { t } = useTranslation();
  const formDate = useStore(form.store, (state) => state.values.date);
  const formLessonIds = useStore(form.store, (state) => state.values.lessonIds);
  const handleMissingTeacherChange = (value: string) => {
    // Changing the absent teacher invalidates any previously picked lessons.
    form.setFieldValue('lessonIds', []);
    form.setFieldValue('substituter', null);
    onSelectedMissingTeacherChange(value);
  };

  const toggleLessonInField = (
    field: { state: { value: string[] }; handleChange: (v: string[]) => void },
    lessonId: string,
    checked: boolean
  ) => {
    if (checked) {
      field.handleChange(Array.from(new Set([...field.state.value, lessonId])));
    } else {
      field.handleChange(field.state.value.filter((id) => id !== lessonId));
    }
    // A different lesson set invalidates the chosen substitute.
    form.setFieldValue('substituter', null);
  };

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-2">
        <Label>{t('substitution.missingTeacher')}</Label>
        <Combobox
          emptyMessage={t('substitution.noTeachersFound')}
          onValueChange={handleMissingTeacherChange}
          options={teachers.map((teacher) => ({
            label: `${teacher.firstName} ${teacher.lastName} (${teacher.short})`,
            value: teacher.id,
          }))}
          placeholder={t('substitution.missingTeacherPlaceholder')}
          searchPlaceholder={t('search')}
          value={selectedMissingTeacher}
        />
      </div>

      <div className="space-y-2">
        <Label>{t('substitution.lessons')}</Label>
        <div className="max-h-48 space-y-1 overflow-y-auto border p-1">
          {!selectedMissingTeacher && (
            <p className="text-muted-foreground p-2 text-sm">
              {t('substitution.missingTeacherPlaceholder')}
            </p>
          )}
          {selectedMissingTeacher && substituteCandidatesLoading && (
            <p className="text-muted-foreground p-2 text-sm">
              {t('substitution.loadingLessons')}
            </p>
          )}
          {selectedMissingTeacher &&
            !substituteCandidatesLoading &&
            availableLessons.length === 0 && (
              <p className="text-muted-foreground p-2 text-sm">
                {t('substitution.noLessons')}
              </p>
            )}
          {selectedMissingTeacher &&
            !substituteCandidatesLoading &&
            availableLessons.length > 0 && (
              <form.Field name="lessonIds">
                {(field) =>
                  [...availableLessons]
                    .sort(
                      (a, b) =>
                        (a.period?.period ?? 0) - (b.period?.period ?? 0)
                    )
                    .map((lesson) => (
                      <label
                        className="hover:bg-accent flex items-center gap-2 px-2 py-1 text-xs"
                        htmlFor={`sub-lesson-${lesson.id}`}
                        key={lesson.id}
                      >
                        <Checkbox
                          checked={field.state.value.includes(lesson.id)}
                          id={`sub-lesson-${lesson.id}`}
                          onCheckedChange={(checked) =>
                            toggleLessonInField(field, lesson.id, !!checked)
                          }
                        />
                        <span>{formatLessonLabel(lesson)}</span>
                      </label>
                    ))
                }
              </form.Field>
            )}
        </div>
      </div>

      <div className="space-y-2">
        <Label>{t('substitution.substituteTeacher')}</Label>
        <form.Field name="substituter">
          {(field) => (
            <Combobox
              emptyMessage={
                selectedMissingTeacher && formLessonIds.length > 0
                  ? t('substitution.noAvailableSubstituteTeachers')
                  : t('substitution.selectLessonsFirst')
              }
              key={`substitute-${selectedMissingTeacher}-${formDate?.toISOString() ?? 'no-date'}-${[...formLessonIds].sort().join(',')}`}
              onValueChange={(value) =>
                field.handleChange(value === '__none__' ? null : value || null)
              }
              options={[
                {
                  label: t('substitution.cancelled'),
                  value: '__none__',
                },
                ...parallelTeachers.map((teacher) => ({
                  label: `${t('substitution.merged')} - ${teacher.name}`,
                  value: `__merged__:${teacher.id}`,
                })),
                ...sortedSubstituteOptions,
              ]}
              placeholder={t('substitution.substituteTeacher')}
              searchPlaceholder={t('search')}
              value={field.state.value ?? '__none__'}
            />
          )}
        </form.Field>
        <p className="text-muted-foreground text-xs">
          {t('substitution.substituteTeacherHint')}
        </p>
        {substituteCandidatesLoading && (
          <p className="text-muted-foreground text-xs">
            {t('substitution.loadingSubstituteTeachers')}
          </p>
        )}
      </div>
    </div>
  );
}

function isSubstitutionValid(params: {
  formDate: Date | undefined;
  formLessonIds: string[];
  manual: boolean;
  manualCohort: string;
  manualPeriod: string;
  manualTeacher: string;
}): boolean {
  const {
    formDate,
    formLessonIds,
    manual,
    manualCohort,
    manualPeriod,
    manualTeacher,
  } = params;

  if (manual) {
    return !!formDate && !!manualTeacher && !!manualPeriod && !!manualCohort;
  }

  return !!formDate && formLessonIds.length > 0;
}

type ManualModeToggleProps = {
  manual: boolean;
  onToggle: () => void;
};

function ManualModeToggle({ manual, onToggle }: ManualModeToggleProps) {
  const { t } = useTranslation();

  return (
    <div className="border-border bg-muted/30 mt-3 flex items-center gap-2 border-y px-2 py-2">
      <Hand className="text-muted-foreground h-4 w-4 shrink-0" />
      <div className="flex-1">
        <p className="text-sm font-medium">{t('substitution.manualMode')}</p>
        <p className="text-muted-foreground text-xs">
          {t('substitution.manualModeHint')}
        </p>
      </div>
      <Button
        className="h-8 rounded-none"
        onClick={onToggle}
        size="sm"
        variant={manual ? 'default' : 'outline'}
      >
        {manual
          ? t('substitution.manualModeOn')
          : t('substitution.manualModeOff')}
      </Button>
    </div>
  );
}

type UseSubstitutionOptionsParams = {
  date: Date;
  lessonIds: string[];
  manual: boolean;
  missingTeacherId: string;
  teachers: TeacherItem[];
};

/**
 * The dialog's option sources: the manual-mode lookups, and — in automatic
 * mode — the candidate lessons and substitute teachers for the picked date,
 * absent teacher and lessons.
 */
function useSubstitutionOptions({
  date,
  lessonIds,
  manual,
  missingTeacherId,
  teachers,
}: UseSubstitutionOptionsParams) {
  const { t } = useTranslation();

  const subjectsQuery = useQuery({
    ...orpc.timetable.subjects.queryOptions(),
    enabled: manual,
  });

  const cohortsQuery = useQuery({
    ...orpc.cohort.cohort.queryOptions(),
    enabled: manual,
    select: (data) => sortCohorts(data.items),
  });

  const periodsQuery = useQuery({
    ...orpc.timetable.periods.getAll.queryOptions({ input: {} }),
    enabled: manual,
  });

  const substituteCandidatesQuery = useQuery({
    ...orpc.timetable.lessons.getSubstitutionCandidates.queryOptions({
      input: {
        date,
        missingTeacherId,
        selectedLessonIds: lessonIds,
        teacherIds: teachers.map((teacher) => teacher.id),
      },
    }),
    enabled: !manual && !!date && teachers.length > 0 && !!missingTeacherId,
  });

  const availableLessons = useMemo(() => {
    if (!missingTeacherId) {
      return [];
    }

    return (substituteCandidatesQuery.data?.availableLessons ??
      []) as TeacherLesson[];
  }, [missingTeacherId, substituteCandidatesQuery.data]);

  const parallelTeachers = useMemo(() => {
    const parallelLessons =
      substituteCandidatesQuery.data?.parallelLessons ?? [];
    const lessonIdSet = new Set(lessonIds);
    const selectedLessons = availableLessons.filter((lesson) =>
      lessonIdSet.has(lesson.id)
    );
    const selectedSubjectIds = new Set(
      selectedLessons
        .filter((lesson) => lesson.subject)
        .map((lesson) => lesson.subject?.id)
    );
    const seen = new Map<string, { id: string; name: string }>();

    const addTeachers = (
      teacherList: { id: string; name: string }[] | undefined
    ) => {
      for (const teacher of teacherList ?? []) {
        // Never offer the absent teacher as their own substitute.
        if (teacher.id === missingTeacherId || seen.has(teacher.id)) {
          continue;
        }
        seen.set(teacher.id, { id: teacher.id, name: teacher.name });
      }
    };

    // Co-teachers of the selected lessons: a multi-group practical block is a
    // single lesson carrying several teachers, so there is no sibling lesson
    // for `parallelLessons` to find.
    for (const lesson of selectedLessons) {
      addTeachers(lesson.teachers);
    }

    // Teachers of parallel sibling lessons (split lessons stored separately).
    for (const lesson of parallelLessons) {
      if (!(lesson.subject && selectedSubjectIds.has(lesson.subject.id))) {
        continue;
      }
      addTeachers(lesson.teachers);
    }

    return [...seen.values()];
  }, [
    availableLessons,
    lessonIds,
    missingTeacherId,
    substituteCandidatesQuery.data,
  ]);

  const sortedSubstituteOptions = useMemo(() => {
    const candidates =
      substituteCandidatesQuery.data?.substituteCandidates ?? [];

    const options = candidates.map((candidate) => {
      let tag = '';
      if (candidate.hasH1 && candidate.hasH2) {
        tag = ` - ${t('substitution.nearbyTeacherTag')}`;
      } else if (candidate.hasH1) {
        tag = ` - ${t('substitution.h1Tag')}`;
      } else if (candidate.hasH2) {
        tag = ` - ${t('substitution.h2Tag')}`;
      }

      return {
        hasH1: candidate.hasH1,
        hasH2: candidate.hasH2,
        label: `${candidate.teacher.firstName} ${candidate.teacher.lastName} (${candidate.teacher.short})${tag}`,
        value: candidate.teacher.id,
      };
    });

    return [...options].sort(compareSubOptions);
  }, [substituteCandidatesQuery.data, t]);

  return {
    availableLessons,
    cohortsQuery,
    parallelTeachers,
    periodsQuery,
    sortedSubstituteOptions,
    subjectsQuery,
    substituteCandidatesLoading: substituteCandidatesQuery.isLoading,
  };
}

export function SubstitutionDialog({
  item,
  manual = false,
  onManualChange,
  onOpenChange,
  open,
}: SubstitutionDialogProps) {
  const { i18n, t } = useTranslation();
  const close = () => onOpenChange(false);
  const formId = useId();
  const commentId = useId();
  const createMutation = useCreateSubstitution({ onSaved: close });
  const updateMutation = useUpdateSubstitution({ onSaved: close });
  const manualMutation = useCreateManualSubstitution({ onSaved: close });
  const { data: teachers = [] } = useSubstitutionTeachers(open);
  // Changing the absent teacher is local edit state; the reset that used to
  // seed it is gone, so it starts from the edited item on mount.
  const [selectedMissingTeacher, setSelectedMissingTeacher] = useState<string>(
    () => item?.lessons[0]?.teachers?.[0]?.id ?? ''
  );
  const defaultValues = useMemo(
    () => ({
      ...initialState(item),
      manualCohort: '',
      manualPeriod: '',
      manualSubject: '',
      manualSubstituter: '',
      manualTeacher: '',
    }),
    [item]
  );
  const form = useForm<
    SubstitutionFormValues,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    unknown
  >({
    defaultValues,
    onSubmit: async ({ value }) => {
      const resolvedSubstituter = value.substituter?.startsWith('__merged__:')
        ? value.substituter.slice('__merged__:'.length)
        : value.substituter;
      const {
        manualCohort: _c,
        manualPeriod: _p,
        manualSubject: _s,
        manualSubstituter: _ms,
        manualTeacher: _mt,
        ...payload
      } = { ...value, substituter: resolvedSubstituter };
      if (item) {
        await updateMutation.mutateAsync({
          ...payload,
          id: item.substitution.id,
        });
      } else {
        await createMutation.mutateAsync(payload);
      }
    },
  });

  const {
    comment: formComment,
    date: formDate,
    lessonIds: formLessonIds,
    manualCohort,
    manualPeriod,
    manualSubject,
    manualSubstituter,
    manualTeacher,
  } = useStore(form.store, (state) => state.values);

  const {
    availableLessons,
    cohortsQuery,
    parallelTeachers,
    periodsQuery,
    sortedSubstituteOptions,
    subjectsQuery,
    substituteCandidatesLoading,
  } = useSubstitutionOptions({
    date: formDate,
    lessonIds: formLessonIds,
    manual,
    missingTeacherId: selectedMissingTeacher,
    teachers,
  });

  const isCreate = !item;

  const isValid = isSubstitutionValid({
    formDate,
    formLessonIds,
    manual,
    manualCohort,
    manualPeriod,
    manualTeacher,
  });

  const handleManualSubmit = () => {
    manualMutation.mutateAsync({
      cohortId: manualCohort,
      comment: formComment || null,
      date: formDate,
      periodId: manualPeriod,
      subjectId: manualSubject || null,
      substituter:
        manualSubstituter === '__none__' ? null : manualSubstituter || null,
      teacherId: manualTeacher,
    });
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="flex max-h-[85vh] max-w-2xl flex-col gap-0 rounded-none p-0">
        <div className="flex-1 overflow-y-auto p-5">
          <DialogHeader>
            <DialogTitle>
              {isCreate ? t('substitution.create') : t('substitution.edit')}
            </DialogTitle>
          </DialogHeader>

          {isCreate && (
            <ManualModeToggle
              manual={manual}
              onToggle={() => onManualChange?.(!manual)}
            />
          )}

          <form
            className="mt-3 space-y-3"
            id={formId}
            onSubmit={(e) => {
              e.preventDefault();
              if (manual) {
                handleManualSubmit();
              } else {
                form.handleSubmit();
              }
            }}
          >
            <div className="space-y-2">
              <Label>{t('substitution.date')}</Label>
              <DatePicker
                date={formDate}
                locale={getIntlLocale(i18n.language)}
                onDateChange={(d) => {
                  form.setFieldValue('date', toUTCDate(d ?? new Date()));
                  form.setFieldValue('lessonIds', []);
                  form.setFieldValue('substituter', null);
                }}
                placeholder={t('substitution.datePlaceholder')}
              />
            </div>

            {manual ? (
              <ManualSubstitutionFields
                cohorts={cohortsQuery.data ?? []}
                form={form}
                periods={periodsQuery.data?.items ?? []}
                subjects={subjectsQuery.data?.items ?? []}
                teachers={teachers}
              />
            ) : (
              <AutomaticSubstitutionFields
                availableLessons={availableLessons}
                form={form}
                onSelectedMissingTeacherChange={setSelectedMissingTeacher}
                parallelTeachers={parallelTeachers}
                selectedMissingTeacher={selectedMissingTeacher}
                sortedSubstituteOptions={sortedSubstituteOptions}
                substituteCandidatesLoading={substituteCandidatesLoading}
                teachers={teachers}
              />
            )}

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor={commentId}>{t('substitution.comment')}</Label>
              <form.Field name="comment">
                {(field) => (
                  <Textarea
                    className="rounded-none"
                    id={commentId}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value || null)}
                    placeholder={t('substitution.commentPlaceholder')}
                    value={field.state.value ?? ''}
                  />
                )}
              </form.Field>
            </div>
          </form>
        </div>

        <DialogFooter className="border-border border-t p-3">
          <Button
            className="h-8 rounded-none"
            disabled={
              !isValid || form.state.isSubmitting || manualMutation.isPending
            }
            form={formId}
            type="submit"
          >
            <Save className="h-4 w-4" />
            {isCreate ? t('substitution.create') : t('substitution.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
