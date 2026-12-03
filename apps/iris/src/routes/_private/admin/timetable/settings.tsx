import { permissions } from '@filcdev/api/permissions';
import { Button } from '@filcdev/ui/components/button';
import { Field, FieldLabel } from '@filcdev/ui/components/field';
import { Input } from '@filcdev/ui/components/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@filcdev/ui/components/table';
import { useForm } from '@tanstack/react-form';
import { createFileRoute } from '@tanstack/react-router';
import { Plus, Save, Trash } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { PermissionGuard } from '@/components/util/permission-guard';
import {
  type DayInput,
  type PeriodInput,
  useReplaceDays,
  useReplacePeriods,
  useTimetableDays,
  useTimetablePeriods,
  useTimetableSettings,
  useTimetableWeeks,
  useUpdateTimetableSettings,
} from '@/hooks/timetable-settings';
import { orpc, prefetch } from '@/utils/orpc';

export const Route = createFileRoute('/_private/admin/timetable/settings')({
  component: SettingsRoute,
  loader: ({ context }) =>
    Promise.all([
      prefetch(context.queryClient, orpc.timetable.settings.get.queryOptions()),
      prefetch(
        context.queryClient,
        orpc.timetable.settings.periods.list.queryOptions()
      ),
      prefetch(
        context.queryClient,
        orpc.timetable.settings.days.list.queryOptions()
      ),
      prefetch(
        context.queryClient,
        orpc.timetable.settings.weeks.list.queryOptions()
      ),
    ]),
});

function SettingsRoute() {
  return (
    <PermissionGuard permission={permissions.timetableSettings}>
      <SettingsPage />
    </PermissionGuard>
  );
}

function Section({
  children,
  description,
  title,
}: {
  children: React.ReactNode;
  description: string;
  title: string;
}) {
  return (
    <section className="space-y-4 rounded-md border p-4">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-muted-foreground text-sm">{description}</p>
      </div>
      {children}
    </section>
  );
}

type PeriodRow = {
  endTime: string;
  id?: string;
  key: string;
  period: number;
  startTime: string;
};

function PeriodsSection() {
  const periodsQuery = useTimetablePeriods();
  const replace = useReplacePeriods();

  if (periodsQuery.isLoading || !periodsQuery.data) {
    return null;
  }

  return (
    <PeriodsForm
      periods={periodsQuery.data.map((row) => ({
        endTime: row.endTime.slice(0, 5),
        id: row.id,
        key: row.id,
        period: row.period,
        startTime: row.startTime.slice(0, 5),
      }))}
      save={replace}
    />
  );
}

function PeriodsForm({
  periods,
  save,
}: {
  periods: PeriodRow[];
  save: ReturnType<typeof useReplacePeriods>;
}) {
  const { t } = useTranslation();
  const form = useForm({
    defaultValues: { periods },
    onSubmit: ({ value }) => {
      const rows: PeriodInput[] = value.periods.map((row) => ({
        endTime: row.endTime,
        id: row.id,
        period: row.period,
        startTime: row.startTime,
      }));
      save.mutate({ periods: rows });
    },
  });

  return (
    <Section
      description={t('timetable.settings.periods.description')}
      title={t('timetable.settings.periods.title')}
    >
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.Field mode="array" name="periods">
          {(field) => (
            <div className="space-y-2">
              {field.state.value.map((row, index) => (
                <div className="flex items-end gap-2" key={row.key}>
                  <form.Field name={`periods[${index}].period`}>
                    {(sub) => (
                      <Field className="w-20">
                        <FieldLabel htmlFor={sub.name}>
                          {t('timetable.settings.periods.number')}
                        </FieldLabel>
                        <Input
                          id={sub.name}
                          min={1}
                          onChange={(event) =>
                            sub.handleChange(Number(event.target.value))
                          }
                          type="number"
                          value={sub.state.value}
                        />
                      </Field>
                    )}
                  </form.Field>
                  <form.Field name={`periods[${index}].startTime`}>
                    {(sub) => (
                      <Field className="flex-1">
                        <FieldLabel htmlFor={sub.name}>
                          {t('timetable.settings.periods.start')}
                        </FieldLabel>
                        <Input
                          id={sub.name}
                          onChange={(event) =>
                            sub.handleChange(event.target.value)
                          }
                          type="time"
                          value={sub.state.value}
                        />
                      </Field>
                    )}
                  </form.Field>
                  <form.Field name={`periods[${index}].endTime`}>
                    {(sub) => (
                      <Field className="flex-1">
                        <FieldLabel htmlFor={sub.name}>
                          {t('timetable.settings.periods.end')}
                        </FieldLabel>
                        <Input
                          id={sub.name}
                          onChange={(event) =>
                            sub.handleChange(event.target.value)
                          }
                          type="time"
                          value={sub.state.value}
                        />
                      </Field>
                    )}
                  </form.Field>
                  <Button
                    aria-label={t('timetable.settings.periods.remove')}
                    onClick={() => field.removeValue(index)}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                  >
                    <Trash className="text-destructive h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button
                onClick={() =>
                  field.pushValue({
                    endTime: '08:45',
                    key: crypto.randomUUID(),
                    period: field.state.value.length + 1,
                    startTime: '08:00',
                  })
                }
                size="sm"
                type="button"
                variant="outline"
              >
                <Plus />
                {t('timetable.settings.periods.add')}
              </Button>
            </div>
          )}
        </form.Field>
        <Button disabled={save.isPending} type="submit">
          <Save />
          {t('timetable.settings.save')}
        </Button>
      </form>
    </Section>
  );
}

type DayRow = {
  days: string | null;
  id?: string;
  key: string;
  name: string;
  short: string;
};

function DaysSection() {
  const daysQuery = useTimetableDays();
  const replace = useReplaceDays();

  if (daysQuery.isLoading || !daysQuery.data) {
    return null;
  }

  return (
    <DaysForm
      days={daysQuery.data.map((row) => ({
        days: null,
        id: row.id,
        key: row.id,
        name: row.name,
        short: row.short,
      }))}
      save={replace}
    />
  );
}

function DaysForm({
  days,
  save,
}: {
  days: DayRow[];
  save: ReturnType<typeof useReplaceDays>;
}) {
  const { t } = useTranslation();
  const form = useForm({
    defaultValues: { days },
    onSubmit: ({ value }) => {
      const rows: DayInput[] = value.days.map((row) => ({
        days: row.days,
        id: row.id,
        name: row.name,
        short: row.short,
      }));
      save.mutate({ days: rows });
    },
  });

  return (
    <Section
      description={t('timetable.settings.days.description')}
      title={t('timetable.settings.days.title')}
    >
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.Field mode="array" name="days">
          {(field) => (
            <div className="space-y-2">
              {field.state.value.map((row, index) => (
                <div className="flex items-end gap-2" key={row.key}>
                  <form.Field name={`days[${index}].name`}>
                    {(sub) => (
                      <Field className="flex-1">
                        <FieldLabel htmlFor={sub.name}>
                          {t('timetable.settings.days.name')}
                        </FieldLabel>
                        <Input
                          id={sub.name}
                          onChange={(event) =>
                            sub.handleChange(event.target.value)
                          }
                          value={sub.state.value}
                        />
                      </Field>
                    )}
                  </form.Field>
                  <form.Field name={`days[${index}].short`}>
                    {(sub) => (
                      <Field className="w-28">
                        <FieldLabel htmlFor={sub.name}>
                          {t('timetable.settings.days.short')}
                        </FieldLabel>
                        <Input
                          id={sub.name}
                          onChange={(event) =>
                            sub.handleChange(event.target.value)
                          }
                          value={sub.state.value}
                        />
                      </Field>
                    )}
                  </form.Field>
                  <Button
                    aria-label={t('timetable.settings.days.remove')}
                    onClick={() => field.removeValue(index)}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                  >
                    <Trash className="text-destructive h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button
                onClick={() =>
                  field.pushValue({
                    days: null,
                    key: crypto.randomUUID(),
                    name: '',
                    short: '',
                  })
                }
                size="sm"
                type="button"
                variant="outline"
              >
                <Plus />
                {t('timetable.settings.days.add')}
              </Button>
            </div>
          )}
        </form.Field>
        <Button disabled={save.isPending} type="submit">
          <Save />
          {t('timetable.settings.save')}
        </Button>
      </form>
    </Section>
  );
}

function WeeksSection() {
  const { t } = useTranslation();
  const weeksQuery = useTimetableWeeks();

  if (weeksQuery.isLoading || !weeksQuery.data) {
    return null;
  }

  const maskLabel = (mask: string) => {
    if (mask === '11') {
      return t('timetable.settings.weeks.all');
    }
    return mask === '10'
      ? t('timetable.settings.weeks.a')
      : t('timetable.settings.weeks.b');
  };

  return (
    <Section
      description={t('timetable.settings.weeks.description')}
      title={t('timetable.settings.weeks.title')}
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('timetable.settings.weeks.name')}</TableHead>
            <TableHead>{t('timetable.settings.weeks.short')}</TableHead>
            <TableHead>{t('timetable.settings.weeks.mask')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {weeksQuery.data.map((week) => (
            <TableRow key={week.id}>
              <TableCell>{week.name}</TableCell>
              <TableCell>{week.short}</TableCell>
              <TableCell>{maskLabel(week.mask)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}

type SettingsValues = {
  defaultTeacherMaxPerDay: number | null;
  defaultTeacherMaxPerWeek: number | null;
  latePeriodThreshold: number;
  longBreakMinutes: number;
};

function DefaultsSection() {
  const settingsQuery = useTimetableSettings();
  const update = useUpdateTimetableSettings();

  if (settingsQuery.isLoading || !settingsQuery.data) {
    return null;
  }

  return (
    <DefaultsForm
      save={update}
      settings={{
        defaultTeacherMaxPerDay: settingsQuery.data.defaultTeacherMaxPerDay,
        defaultTeacherMaxPerWeek: settingsQuery.data.defaultTeacherMaxPerWeek,
        latePeriodThreshold: settingsQuery.data.latePeriodThreshold,
        longBreakMinutes: settingsQuery.data.longBreakMinutes,
      }}
    />
  );
}

function DefaultsForm({
  save,
  settings,
}: {
  save: ReturnType<typeof useUpdateTimetableSettings>;
  settings: SettingsValues;
}) {
  const { t } = useTranslation();
  const numberValue = (value: string, optional: boolean): number | null => {
    if (value === '') {
      return optional ? null : 0;
    }
    return Number(value);
  };
  const form = useForm({
    defaultValues: settings,
    onSubmit: ({ value }) => {
      save.mutate({
        ...value,
        defaultTeacherMaxPerDay: value.defaultTeacherMaxPerDay,
        defaultTeacherMaxPerWeek: value.defaultTeacherMaxPerWeek,
      });
    },
  });

  const numberField = (
    name: keyof SettingsValues,
    label: string,
    optional = false
  ) => (
    <form.Field name={name}>
      {(field) => (
        <Field>
          <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
          <Input
            id={field.name}
            min={optional ? 0 : 1}
            onChange={(event) =>
              field.handleChange(numberValue(event.target.value, optional))
            }
            type="number"
            value={field.state.value ?? ''}
          />
        </Field>
      )}
    </form.Field>
  );

  return (
    <Section
      description={t('timetable.settings.defaults.description')}
      title={t('timetable.settings.defaults.title')}
    >
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        {numberField(
          'longBreakMinutes',
          t('timetable.settings.defaults.longBreakMinutes')
        )}
        {numberField(
          'latePeriodThreshold',
          t('timetable.settings.defaults.latePeriodThreshold')
        )}
        {numberField(
          'defaultTeacherMaxPerDay',
          t('timetable.settings.defaults.defaultTeacherMaxPerDay'),
          true
        )}
        {numberField(
          'defaultTeacherMaxPerWeek',
          t('timetable.settings.defaults.defaultTeacherMaxPerWeek'),
          true
        )}
        <div className="sm:col-span-2">
          <Button disabled={save.isPending} type="submit">
            <Save />
            {t('timetable.settings.save')}
          </Button>
        </div>
      </form>
    </Section>
  );
}

function SettingsPage() {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">
          {t('timetable.settings.title')}
        </h1>
        <p className="text-muted-foreground text-sm">
          {t('timetable.settings.description')}
        </p>
      </div>
      <PeriodsSection />
      <DaysSection />
      <WeeksSection />
      <DefaultsSection />
    </div>
  );
}
