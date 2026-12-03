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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@filcdev/ui/components/tooltip';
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
    <section className="border-border space-y-3 border-b py-4 last:border-b-0">
      <div className="space-y-0.5">
        <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        <p className="text-muted-foreground text-xs">{description}</p>
      </div>
      {children}
    </section>
  );
}

/** Bare `HH:mm` for the text inputs, so the field never depends on the browser's 12/24h locale. */
const toTimeValue = (value: string) => value.slice(0, 5);

/** Accept `8:5` as well as `08:05`, keeping the stored value canonical. */
function normalizeTime(value: string): string {
  const match = /^(\d{1,2}):?(\d{1,2})$/.exec(value.trim());
  if (!match) {
    return value;
  }
  return `${match[1].padStart(2, '0')}:${match[2].padStart(2, '0')}`;
}

function DeleteButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={label}
            onClick={onClick}
            size="icon-sm"
            type="button"
            variant="ghost"
          />
        }
      >
        <Trash className="text-destructive h-4 w-4" />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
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
        endTime: toTimeValue(row.endTime),
        id: row.id,
        key: row.id,
        period: row.period,
        startTime: toTimeValue(row.startTime),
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
          if (!event.currentTarget.reportValidity()) {
            return;
          }
          form.handleSubmit();
        }}
      >
        <div className="border-border max-h-[60vh] overflow-auto border-y">
          <Table className="[&_thead]:bg-muted/60 [&_td]:px-2 [&_td]:py-1 [&_th]:h-9 [&_th]:px-2 [&_th]:text-[11px] [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10">
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">
                  {t('timetable.settings.periods.number')}
                </TableHead>
                <TableHead className="w-40">
                  {t('timetable.settings.periods.start')}
                </TableHead>
                <TableHead className="w-40">
                  {t('timetable.settings.periods.end')}
                </TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              <form.Field mode="array" name="periods">
                {(field) => (
                  <>
                    {field.state.value.map((row, index) => (
                      <TableRow key={row.key}>
                        <TableCell>
                          <form.Field name={`periods[${index}].period`}>
                            {(sub) => (
                              <Input
                                aria-label={t(
                                  'timetable.settings.periods.number'
                                )}
                                className="h-8 w-20 rounded-none tabular-nums"
                                min={1}
                                onChange={(event) =>
                                  sub.handleChange(Number(event.target.value))
                                }
                                type="number"
                                value={sub.state.value}
                              />
                            )}
                          </form.Field>
                        </TableCell>
                        <TableCell>
                          <form.Field name={`periods[${index}].startTime`}>
                            {(sub) => (
                              <Input
                                aria-label={t(
                                  'timetable.settings.periods.start'
                                )}
                                autoComplete="off"
                                className="h-8 w-28 rounded-none tabular-nums"
                                inputMode="numeric"
                                maxLength={5}
                                onBlur={(event) =>
                                  sub.handleChange(
                                    normalizeTime(event.target.value)
                                  )
                                }
                                onChange={(event) =>
                                  sub.handleChange(event.target.value)
                                }
                                pattern="[0-2][0-9]:[0-5][0-9]"
                                placeholder="08:00"
                                required
                                value={sub.state.value}
                              />
                            )}
                          </form.Field>
                        </TableCell>
                        <TableCell>
                          <form.Field name={`periods[${index}].endTime`}>
                            {(sub) => (
                              <Input
                                aria-label={t('timetable.settings.periods.end')}
                                autoComplete="off"
                                className="h-8 w-28 rounded-none tabular-nums"
                                inputMode="numeric"
                                maxLength={5}
                                onBlur={(event) =>
                                  sub.handleChange(
                                    normalizeTime(event.target.value)
                                  )
                                }
                                onChange={(event) =>
                                  sub.handleChange(event.target.value)
                                }
                                pattern="[0-2][0-9]:[0-5][0-9]"
                                placeholder="08:45"
                                required
                                value={sub.state.value}
                              />
                            )}
                          </form.Field>
                        </TableCell>
                        <TableCell>
                          <DeleteButton
                            label={t('timetable.settings.periods.remove')}
                            onClick={() => field.removeValue(index)}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </>
                )}
              </form.Field>
            </TableBody>
          </Table>
        </div>

        <div className="border-border bg-muted/30 flex flex-wrap items-center justify-between gap-2 border-t px-2 py-2">
          <form.Field mode="array" name="periods">
            {(field) => (
              <Button
                className="h-8 rounded-none"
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
            )}
          </form.Field>
          <Button
            className="h-8 rounded-none"
            disabled={save.isPending}
            type="submit"
          >
            <Save />
            {t('timetable.settings.save')}
          </Button>
        </div>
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
          if (!event.currentTarget.reportValidity()) {
            return;
          }
          form.handleSubmit();
        }}
      >
        <div className="border-border max-h-[60vh] overflow-auto border-y">
          <Table className="[&_thead]:bg-muted/60 [&_td]:px-2 [&_td]:py-1 [&_th]:h-9 [&_th]:px-2 [&_th]:text-[11px] [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10">
            <TableHeader>
              <TableRow>
                <TableHead>{t('timetable.settings.days.name')}</TableHead>
                <TableHead className="w-40">
                  {t('timetable.settings.days.short')}
                </TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              <form.Field mode="array" name="days">
                {(field) => (
                  <>
                    {field.state.value.map((row, index) => (
                      <TableRow key={row.key}>
                        <TableCell>
                          <form.Field name={`days[${index}].name`}>
                            {(sub) => (
                              <Input
                                aria-label={t('timetable.settings.days.name')}
                                className="h-8 rounded-none"
                                onChange={(event) =>
                                  sub.handleChange(event.target.value)
                                }
                                required
                                value={sub.state.value}
                              />
                            )}
                          </form.Field>
                        </TableCell>
                        <TableCell>
                          <form.Field name={`days[${index}].short`}>
                            {(sub) => (
                              <Input
                                aria-label={t('timetable.settings.days.short')}
                                className="h-8 w-28 rounded-none"
                                onChange={(event) =>
                                  sub.handleChange(event.target.value)
                                }
                                value={sub.state.value}
                              />
                            )}
                          </form.Field>
                        </TableCell>
                        <TableCell>
                          <DeleteButton
                            label={t('timetable.settings.days.remove')}
                            onClick={() => field.removeValue(index)}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </>
                )}
              </form.Field>
            </TableBody>
          </Table>
        </div>

        <div className="border-border bg-muted/30 flex flex-wrap items-center justify-between gap-2 border-t px-2 py-2">
          <form.Field mode="array" name="days">
            {(field) => (
              <Button
                className="h-8 rounded-none"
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
            )}
          </form.Field>
          <Button
            className="h-8 rounded-none"
            disabled={save.isPending}
            type="submit"
          >
            <Save />
            {t('timetable.settings.save')}
          </Button>
        </div>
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
      <Table className="[&_td]:px-2 [&_td]:py-1.5 [&_td]:text-xs [&_th]:h-9 [&_th]:px-2 [&_th]:text-[11px]">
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
            className="h-8 rounded-none"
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
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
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
        </div>
        <div className="border-border bg-muted/30 mt-3 flex justify-end border-t px-2 py-2">
          <Button
            className="h-8 rounded-none"
            disabled={save.isPending}
            type="submit"
          >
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
    <div className="space-y-0">
      <div className="pb-2">
        <h1 className="text-lg font-semibold tracking-tight">
          {t('timetable.settings.title')}
        </h1>
        <p className="text-muted-foreground text-xs">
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
