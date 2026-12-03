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
      <div className="flex flex-wrap gap-4 text-sm">
        {(['allowed', 'maybe', 'forbidden'] as const).map((state) => (
          <span className="flex items-center gap-2" key={state}>
            <span
              className={cn(
                'inline-flex size-5 items-center justify-center rounded border',
                stateClasses[state]
              )}
            >
              <StateIcon className="size-3" state={state} />
            </span>
            {stateLabel(state)}
          </span>
        ))}
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table
          aria-busy={cellsQuery.isLoading || setMutation.isPending}
          className="w-full border-collapse text-sm"
        >
          <thead>
            <tr className="bg-muted/40 border-b">
              <th className="text-muted-foreground p-1 text-start font-medium">
                {t('timetable.timeOff.period')}
              </th>
              {days.map((day) => (
                <th className="p-1" key={day.id} scope="col">
                  <button
                    aria-label={t('timetable.timeOff.toggleDay', {
                      day: day.name,
                    })}
                    className="hover:bg-muted w-full rounded px-2 py-1 font-medium"
                    onClick={() => toggleColumn(day.id)}
                    title={t('timetable.timeOff.toggleDay', { day: day.name })}
                    type="button"
                  >
                    {day.short || day.name}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {periods.map((period) => (
              <tr className="border-b last:border-b-0" key={period.id}>
                <th className="p-1 text-start font-normal" scope="row">
                  <button
                    aria-label={t('timetable.timeOff.togglePeriod', {
                      period: period.period,
                    })}
                    className="text-muted-foreground hover:bg-muted w-full rounded px-2 py-1 whitespace-nowrap"
                    onClick={() => toggleRow(period.id)}
                    title={t('timetable.timeOff.togglePeriod', {
                      period: period.period,
                    })}
                    type="button"
                  >
                    {period.period}
                  </button>
                </th>
                {days.map((day) => {
                  const state = stateOf(day.id, period.id);
                  const label = stateLabel(state);
                  return (
                    <td className="border-s p-0.5" key={day.id}>
                      <button
                        aria-label={t('timetable.timeOff.cell', {
                          day: day.name,
                          period: period.period,
                          state: label,
                        })}
                        aria-pressed={state !== 'allowed'}
                        className={cn(
                          'group flex h-9 w-full items-center justify-center rounded-sm transition-colors',
                          stateClasses[state]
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
