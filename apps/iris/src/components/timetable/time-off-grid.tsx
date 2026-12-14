import { cn } from '@filcdev/ui/lib/utils';
import { Ban, Check, HelpCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import {
  type TimeOffCell,
  type TimeOffScope,
  type TimeOffState,
  useSetTimeOff,
  useTimeOff,
} from '@/hooks/timetable-constraints';

type Day = {
  id: string;
  name: string;
  short: string;
  index: number;
};

type Period = {
  id: string;
  period: number;
  startTime: string;
  endTime: string;
};

type TimeOffGridProps = {
  scope: TimeOffScope;
  scopeId: string;
  weekDefinitionId: string;
  days: Day[];
  periods: Period[];
  /** Viewing without `timetableSettings` shows the matrix without edits. */
  readOnly?: boolean;
};

type CellState = 'allowed' | TimeOffState;

const cellKey = (dayDefinitionId: string, periodId: string) =>
  `${dayDefinitionId}:${periodId}`;

export const nextState = (state: CellState): CellState => {
  if (state === 'allowed') {
    return 'maybe';
  }
  return state === 'maybe' ? 'forbidden' : 'allowed';
};

export const bulkState = (states: CellState[]): CellState => {
  if (states.includes('allowed')) {
    return 'maybe';
  }
  return states.includes('maybe') ? 'forbidden' : 'allowed';
};

const stateRank: Record<CellState, number> = {
  allowed: 0,
  maybe: 1,
  forbidden: 2,
};

const stateClasses: Record<CellState, string> = {
  allowed: 'bg-background text-muted-foreground hover:bg-muted',
  maybe: 'bg-warning/15 text-warning hover:bg-warning/25',
  forbidden: 'bg-destructive/15 text-destructive hover:bg-destructive/25',
};

const timeValue = (value: string) => value.slice(0, 5);

type StateIconProps = {
  state: CellState;
  className?: string;
};

function StateIcon({ state, className }: StateIconProps) {
  if (state === 'maybe') {
    return <HelpCircle className={cn('size-4', className)} />;
  }
  if (state === 'forbidden') {
    return <Ban className={cn('size-4', className)} />;
  }
  return <Check className={cn('size-4', className)} />;
}

/**
 * The three-state time-off matrix: a cell cycles allowed → maybe → forbidden,
 * a day header toggles the whole column and a period header the whole row.
 */
export function TimeOffGrid({
  scope,
  scopeId,
  weekDefinitionId,
  days,
  periods,
  readOnly = false,
}: TimeOffGridProps) {
  const { t } = useTranslation();
  const cellsQuery = useTimeOff(scope, scopeId, weekDefinitionId);
  const setMutation = useSetTimeOff();

  // The query also returns overlapping weeks (e.g. an every-week row in the A
  // tab), so a slot shows the strictest state that applies to the selected week.
  const stateBySlot = new Map<string, CellState>();
  for (const cell of cellsQuery.data ?? []) {
    const key = cellKey(cell.dayDefinitionId, cell.periodId);
    const state = cell.state as TimeOffState;
    const previous = stateBySlot.get(key) ?? 'allowed';
    if (stateRank[state] > stateRank[previous]) {
      stateBySlot.set(key, state);
    }
  }

  const stateOf = (dayDefinitionId: string, periodId: string): CellState =>
    stateBySlot.get(cellKey(dayDefinitionId, periodId)) ?? 'allowed';

  const save = (cells: TimeOffCell[], state: CellState) => {
    if (readOnly) {
      return;
    }
    setMutation.mutate({
      cells,
      scope,
      scopeId,
      state: state === 'allowed' ? null : state,
    });
  };

  const cycleCell = (dayDefinitionId: string, periodId: string) => {
    save(
      [{ dayDefinitionId, periodId, weekDefinitionId }],
      nextState(stateOf(dayDefinitionId, periodId))
    );
  };

  const toggleColumn = (dayDefinitionId: string) => {
    const states = periods.map((period) => stateOf(dayDefinitionId, period.id));
    save(
      periods.map((period) => ({
        dayDefinitionId,
        periodId: period.id,
        weekDefinitionId,
      })),
      bulkState(states)
    );
  };

  const toggleRow = (periodId: string) => {
    const states = days.map((day) => stateOf(day.id, periodId));
    save(
      days.map((day) => ({
        dayDefinitionId: day.id,
        periodId,
        weekDefinitionId,
      })),
      bulkState(states)
    );
  };

  const stateLabel = (state: CellState) =>
    t(`timetable.timeOff.state.${state}`);

  return (
    <div className="space-y-3">
      <div className="border-border flex flex-wrap items-center gap-x-4 gap-y-2 border-y px-2 py-1.5">
        <div className="flex flex-wrap gap-3 text-sm">
          {(['allowed', 'maybe', 'forbidden'] as const).map((state) => (
            <span className="flex items-center gap-2" key={state}>
              <span
                className={cn(
                  'inline-flex size-5 items-center justify-center border',
                  stateClasses[state]
                )}
              >
                <StateIcon className="size-3" state={state} />
              </span>
              {stateLabel(state)}
            </span>
          ))}
        </div>
        <p className="text-muted-foreground text-xs sm:ml-auto">
          {t('timetable.timeOff.cycleHint')}
        </p>
      </div>

      <div className="border-border max-h-[70vh] overflow-auto border-y">
        <table
          aria-busy={cellsQuery.isLoading || setMutation.isPending}
          className="w-full min-w-max border-separate border-spacing-0 text-xs"
        >
          <thead>
            <tr>
              <th
                className="bg-muted/80 supports-[backdrop-filter]:bg-muted/60 sticky top-0 left-0 z-30 min-w-32 border-b p-2 text-start font-medium backdrop-blur"
                scope="col"
              >
                {t('timetable.timeOff.period')}
              </th>
              {days.map((day) => (
                <th
                  className="bg-muted/80 supports-[backdrop-filter]:bg-muted/60 sticky top-0 z-20 min-w-20 border-s border-b p-1 backdrop-blur"
                  key={day.id}
                  scope="col"
                >
                  <button
                    aria-label={t('timetable.timeOff.toggleDay', {
                      day: day.name,
                    })}
                    className="hover:bg-background/60 w-full px-2 py-1 text-xs font-medium disabled:opacity-50"
                    disabled={readOnly || setMutation.isPending}
                    onClick={() => toggleColumn(day.id)}
                    title={t('timetable.timeOff.toggleDay', { day: day.name })}
                    type="button"
                  >
                    <span className="hidden sm:inline">{day.name}</span>
                    <span className="sm:hidden">{day.short || day.name}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {periods.map((period) => (
              <tr key={period.id}>
                <th
                  className="bg-background sticky left-0 z-10 border-b p-1 text-start font-normal"
                  scope="row"
                >
                  <button
                    aria-label={t('timetable.timeOff.togglePeriod', {
                      period: period.period,
                    })}
                    className="hover:bg-muted flex w-full items-center gap-2 px-2 py-1 text-start whitespace-nowrap disabled:opacity-50"
                    disabled={readOnly || setMutation.isPending}
                    onClick={() => toggleRow(period.id)}
                    title={t('timetable.timeOff.togglePeriod', {
                      period: period.period,
                    })}
                    type="button"
                  >
                    <span className="w-5 text-center font-medium tabular-nums">
                      {period.period}
                    </span>
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {timeValue(period.startTime)}–{timeValue(period.endTime)}
                    </span>
                  </button>
                </th>
                {days.map((day) => {
                  const state = stateOf(day.id, period.id);
                  const label = stateLabel(state);
                  return (
                    <td
                      className="border-s border-b p-0.5 last:border-e-0"
                      key={day.id}
                    >
                      <button
                        aria-label={t('timetable.timeOff.cell', {
                          day: day.name,
                          period: period.period,
                          state: label,
                        })}
                        aria-pressed={state !== 'allowed'}
                        disabled={readOnly || setMutation.isPending}
                        className={cn(
                          'group flex h-8 w-full items-center justify-center transition-colors',
                          stateClasses[state],
                          readOnly && 'cursor-default'
                        )}
                        onClick={() => cycleCell(day.id, period.id)}
                        title={`${day.name} · ${period.period}. ${label}`}
                        type="button"
                      >
                        <StateIcon
                          className={
                            state === 'allowed'
                              ? 'size-4 opacity-0 transition-opacity group-hover:opacity-40'
                              : undefined
                          }
                          state={state}
                        />
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
