import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@filcdev/ui/components/table';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useTimetableStatistics } from '@/hooks/timetable-settings';

type StatisticsDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  timetableId: string;
};

type Column<T> = {
  key: string;
  label: string;
  numeric?: boolean;
  value: (row: T) => number | string;
};

function StatTable<T extends { id: string }>({
  columns,
  rows,
}: {
  columns: Column<T>[];
  rows: T[];
}) {
  const [sort, setSort] = useState<{ direction: 1 | -1; key: string }>({
    direction: 1,
    key: columns[0]?.key ?? '',
  });

  const sorted = useMemo(() => {
    const column = columns.find((item) => item.key === sort.key) ?? columns[0];
    if (!column) {
      return rows;
    }
    return [...rows].sort((a, b) => {
      const left = column.value(a);
      const right = column.value(b);
      const compared =
        typeof left === 'number' && typeof right === 'number'
          ? left - right
          : String(left).localeCompare(String(right));
      return compared * sort.direction;
    });
  }, [columns, rows, sort]);

  const toggle = (key: string) =>
    setSort((current) =>
      current.key === key
        ? { direction: current.direction === 1 ? -1 : 1, key }
        : { direction: 1, key }
    );

  if (rows.length === 0) {
    return null;
  }

  return (
    <Table className="[&_td]:px-2 [&_td]:py-1 [&_td]:text-xs [&_th]:h-9 [&_th]:px-2 [&_th]:text-[11px]">
      <TableHeader>
        <TableRow>
          {columns.map((column) => (
            <TableHead
              className={column.numeric ? 'text-right' : undefined}
              key={column.key}
            >
              <button
                className="inline-flex items-center gap-1"
                onClick={() => toggle(column.key)}
                type="button"
              >
                {column.label}
                {sort.key === column.key &&
                  (sort.direction === 1 ? (
                    <ArrowUp className="h-3 w-3" />
                  ) : (
                    <ArrowDown className="h-3 w-3" />
                  ))}
              </button>
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {sorted.map((row) => (
          <TableRow key={row.id}>
            {columns.map((column) => (
              <TableCell
                className={
                  column.numeric ? 'text-right tabular-nums' : undefined
                }
                key={column.key}
              >
                {column.value(row)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <div className="px-3 py-2">
      <div className="text-muted-foreground text-[11px]">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}

export function StatisticsDialog({
  onOpenChange,
  open,
  timetableId,
}: StatisticsDialogProps) {
  const { t } = useTranslation();
  const query = useTimetableStatistics(timetableId, open);
  const data = query.data;

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[88vh] w-[95vw] overflow-y-auto sm:max-w-[min(1400px,95vw)]">
        <DialogHeader>
          <DialogTitle>{t('timetable.statistics.title')}</DialogTitle>
          <DialogDescription>
            {t('timetable.statistics.description')}
          </DialogDescription>
        </DialogHeader>

        {query.isLoading ? (
          <p className="text-muted-foreground text-sm">{t('common.loading')}</p>
        ) : null}
        {!query.isLoading && !data ? (
          <p className="text-destructive text-sm">
            {t('timetable.statistics.loadError')}
          </p>
        ) : null}
        {data ? (
          <div className="space-y-4">
            <div className="border-border grid grid-cols-2 divide-y border-y sm:grid-cols-5 sm:divide-x sm:divide-y-0">
              <Summary
                label={t('timetable.statistics.total.cards')}
                value={data.totals.cards}
              />
              <Summary
                label={t('timetable.statistics.total.periods')}
                value={data.totals.periods}
              />
              <Summary
                label={t('timetable.statistics.total.hard')}
                value={data.totals.violationsHard}
              />
              <Summary
                label={t('timetable.statistics.total.soft')}
                value={data.totals.violationsSoft}
              />
              <Summary
                label={t('timetable.statistics.total.unplaced')}
                value={data.totals.unplaced}
              />
            </div>

            <section className="border-border space-y-2 border-b pb-3 last:border-b-0">
              <h3 className="text-xs font-semibold tracking-wide uppercase">
                {t('timetable.statistics.teacher.title')}
              </h3>
              <StatTable
                columns={[
                  {
                    key: 'name',
                    label: t('timetable.statistics.name'),
                    value: (row) => row.name,
                  },
                  {
                    key: 'cards',
                    label: t('timetable.statistics.teacher.cards'),
                    numeric: true,
                    value: (row) => row.cards,
                  },
                  {
                    key: 'periods',
                    label: t('timetable.statistics.periods'),
                    numeric: true,
                    value: (row) => row.periods,
                  },
                  {
                    key: 'days',
                    label: t('timetable.statistics.days'),
                    numeric: true,
                    value: (row) => row.days,
                  },
                  {
                    key: 'gaps',
                    label: t('timetable.statistics.gaps'),
                    numeric: true,
                    value: (row) => row.gaps,
                  },
                  {
                    key: 'maxGapsPerDay',
                    label: t('timetable.statistics.maxGapsPerDay'),
                    numeric: true,
                    value: (row) => row.maxGapsPerDay,
                  },
                  {
                    key: 'firstPeriod',
                    label: t('timetable.statistics.firstPeriod'),
                    numeric: true,
                    value: (row) => row.firstPeriod ?? '—',
                  },
                  {
                    key: 'lastPeriod',
                    label: t('timetable.statistics.lastPeriod'),
                    numeric: true,
                    value: (row) => row.lastPeriod ?? '—',
                  },
                  {
                    key: 'longestRun',
                    label: t('timetable.statistics.longestRun'),
                    numeric: true,
                    value: (row) => row.longestRun,
                  },
                  {
                    key: 'buildings',
                    label: t('timetable.statistics.buildings'),
                    numeric: true,
                    value: (row) => row.buildings,
                  },
                ]}
                rows={data.teachers}
              />
            </section>

            <section className="border-border space-y-2 border-b pb-3 last:border-b-0">
              <h3 className="text-xs font-semibold tracking-wide uppercase">
                {t('timetable.statistics.class.title')}
              </h3>
              <StatTable
                columns={[
                  {
                    key: 'name',
                    label: t('timetable.statistics.name'),
                    value: (row) => row.name,
                  },
                  {
                    key: 'cards',
                    label: t('timetable.statistics.class.cards'),
                    numeric: true,
                    value: (row) => row.cards,
                  },
                  {
                    key: 'periods',
                    label: t('timetable.statistics.periods'),
                    numeric: true,
                    value: (row) => row.periods,
                  },
                  {
                    key: 'days',
                    label: t('timetable.statistics.days'),
                    numeric: true,
                    value: (row) => row.days,
                  },
                  {
                    key: 'gaps',
                    label: t('timetable.statistics.gaps'),
                    numeric: true,
                    value: (row) => row.gaps,
                  },
                  {
                    key: 'maxGapsPerDay',
                    label: t('timetable.statistics.maxGapsPerDay'),
                    numeric: true,
                    value: (row) => row.maxGapsPerDay,
                  },
                  {
                    key: 'firstPeriod',
                    label: t('timetable.statistics.firstPeriod'),
                    numeric: true,
                    value: (row) => row.firstPeriod ?? '—',
                  },
                  {
                    key: 'lastPeriod',
                    label: t('timetable.statistics.lastPeriod'),
                    numeric: true,
                    value: (row) => row.lastPeriod ?? '—',
                  },
                  {
                    key: 'longestRun',
                    label: t('timetable.statistics.longestRun'),
                    numeric: true,
                    value: (row) => row.longestRun,
                  },
                  {
                    key: 'buildings',
                    label: t('timetable.statistics.buildings'),
                    numeric: true,
                    value: (row) => row.buildings,
                  },
                ]}
                rows={data.classes}
              />
            </section>

            <section className="border-border space-y-2 border-b pb-3 last:border-b-0">
              <h3 className="text-xs font-semibold tracking-wide uppercase">
                {t('timetable.statistics.room.title')}
              </h3>
              <StatTable
                columns={[
                  {
                    key: 'name',
                    label: t('timetable.statistics.name'),
                    value: (row) => row.name,
                  },
                  {
                    key: 'cards',
                    label: t('timetable.statistics.room.cards'),
                    numeric: true,
                    value: (row) => row.cards,
                  },
                  {
                    key: 'usedPeriods',
                    label: t('timetable.statistics.room.usedPeriods'),
                    numeric: true,
                    value: (row) => row.usedPeriods,
                  },
                  {
                    key: 'freePeriods',
                    label: t('timetable.statistics.room.freePeriods'),
                    numeric: true,
                    value: (row) => row.freePeriods,
                  },
                  {
                    key: 'utilisation',
                    label: t('timetable.statistics.room.utilisation'),
                    numeric: true,
                    value: (row) => `${row.utilisation}%`,
                  },
                ]}
                rows={data.rooms}
              />
            </section>

            <section className="border-border space-y-2 border-b pb-3 last:border-b-0">
              <h3 className="text-xs font-semibold tracking-wide uppercase">
                {t('timetable.statistics.subject.title')}
              </h3>
              <StatTable
                columns={[
                  {
                    key: 'name',
                    label: t('timetable.statistics.name'),
                    value: (row) => row.name,
                  },
                  {
                    key: 'periods',
                    label: t('timetable.statistics.subject.periods'),
                    numeric: true,
                    value: (row) => row.periods,
                  },
                  {
                    key: 'classes',
                    label: t('timetable.statistics.subject.classes'),
                    numeric: true,
                    value: (row) => row.classes,
                  },
                  {
                    key: 'teachers',
                    label: t('timetable.statistics.subject.teachers'),
                    numeric: true,
                    value: (row) => row.teachers,
                  },
                ]}
                rows={data.subjects}
              />
            </section>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
